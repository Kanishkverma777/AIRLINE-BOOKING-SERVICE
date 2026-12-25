const axios = require('axios');
const { serverConfig , Queue } = require('../config') ;
const AppError = require('../utils/errors/app.error');
const { StatusCodes } = require('http-status-codes');
const { BookingRepository, SeatBookingRepository } = require('../repositories') ;
const db = require('../models') ;

const { enums } = require('../utils/common');
const { CONFIRMED , CANCELLED } = enums.BOOKING_STATUS;

const bookingRepository = new BookingRepository();
const seatBookingRepository = new SeatBookingRepository();

function toFlightServiceError(error, fallbackMessage) {
    if (error instanceof AppError) {
        return error;
    }
    if (error.response) {
        const message =
            error.response.data?.error?.explanation ||
            error.response.data?.message ||
            'Error while communicating with flight search service';
        return new AppError(message, error.response.status);
    }
    return new AppError(fallbackMessage, StatusCodes.INTERNAL_SERVER_ERROR);
}

// BOOKING SERVICE
async function createBooking(data){

    // Fetch & validate flight and its real seats before opening the SERIALIZABLE transaction
    let flightData;
    let validSeatIds;
    try {
        const [flightRes, seatsRes] = await Promise.all([
            axios.get(`${serverConfig.FLIGHT_SEARCH_SERVICE}/api/v1/flights/${data.flightId}`),
            axios.get(`${serverConfig.FLIGHT_SEARCH_SERVICE}/api/v1/flights/${data.flightId}/seats`),
        ]);
        flightData = flightRes.data.data;
        const flightSeats = seatsRes.data.data?.seats || [];
        validSeatIds = new Set(flightSeats.map((seat) => seat.id));
    } catch (error) {
        throw toFlightServiceError(error, 'Error while creating booking due to flight service error');
    }

    const invalidSeatIds = data.seatIds.filter((seatId) => !validSeatIds.has(seatId));
    if (invalidSeatIds.length > 0) {
        throw new AppError(
            `Invalid seatIds for flight ${data.flightId}: ${invalidSeatIds.join(', ')}`,
            StatusCodes.BAD_REQUEST
        );
    }

    const noOfSeats = data.seatIds.length;
    if (noOfSeats > flightData.totalSeats) {
        throw new AppError('Not enough seats available', StatusCodes.BAD_REQUEST);
    }

    const totalbillingAmount = flightData.price * noOfSeats;

    const transaction = await db.sequelize.transaction({
        isolationLevel: db.Sequelize.Transaction.ISOLATION_LEVELS.SERIALIZABLE,
    });

    try{

        // 1. create booking record
        const bookingPayload = {
            flightId: data.flightId,
            userId: data.userId,
            noOfSeats: noOfSeats,
            totalCost: totalbillingAmount,
        };
        const booking = await bookingRepository.createBooking(bookingPayload, transaction);

        // 2. lock requested seats via UNIQUE (flightId, seatId) before touching Flight Search Service
        const seatBookingRows = data.seatIds.map((seatId) => ({
            bookingId: booking.id,
            userId: data.userId,
            flightId: data.flightId,
            seatId: seatId,
        }));
        await seatBookingRepository.bulkCreateSeatBookings(seatBookingRows, transaction);

        // 3. decrement remaining seat count in Flight Search Service
        await axios.patch(`${serverConfig.FLIGHT_SEARCH_SERVICE}/api/v1/flights/${data.flightId}/seats`, {
            seats : noOfSeats
        });

        await transaction.commit();
        return booking;

    }catch(error){

        await transaction.rollback();
        if (error.name === 'SequelizeUniqueConstraintError') {
            throw new AppError('One or more selected seats are already booked', StatusCodes.CONFLICT);
        }
        if (error.parent?.code === 'ER_LOCK_DEADLOCK' || error.parent?.code === 'ER_LOCK_WAIT_TIMEOUT') {
            throw new AppError('Selected seat is currently being booked by another user, please try again', StatusCodes.CONFLICT);
        }
        throw toFlightServiceError(error, 'Error while creating booking due to flight service error');

    }  
    
}

// PAYMENT SERVICE
async function makePayment(data){

    const transaction = await db.sequelize.transaction();
    let bookingDetails;
    let bookedSeatRows = [];

    try{
        bookingDetails = await bookingRepository.get(data.bookingId , transaction);

        if(bookingDetails.status == CANCELLED ){
            throw new AppError('This booking has been cancelled , please try again', StatusCodes.BAD_REQUEST);
        }

        if(bookingDetails.status == CONFIRMED ){
            throw new AppError('This booking has already been confirmed and paid', StatusCodes.BAD_REQUEST);
        }
        
        const bookingTime = new Date(bookingDetails.createdAt);
        const currentTime = new Date();
        if(currentTime - bookingTime > 600000 ) { // 10 minutes in milliseconds
            await cancelBooking(data.bookingId);
            throw new AppError('Payment time has expired for this booking , please try again', StatusCodes.BAD_REQUEST);
        }

        if(bookingDetails.totalCost != data.totalCost){
            throw new AppError('The amount paid does not match the booking amount', StatusCodes.BAD_REQUEST);
        }

         if(bookingDetails.userId != data.userId){
            throw new AppError('The user is not the owner of this booking', StatusCodes.BAD_REQUEST);
        }

        // we assume that the payment is successful and we update the booking status
        await bookingRepository.update(data.bookingId , { status : CONFIRMED } , transaction);
        bookedSeatRows = await seatBookingRepository.getByBookingId(data.bookingId, transaction);

        await transaction.commit();

    }catch(error){

        await transaction.rollback();
        throw error;
    }

    // Enrich confirmation email after commit (never roll back or fail a committed payment)
    let flightData = {};
    let seatLabels = [];
    try {
        const [flightRes, seatsRes] = await Promise.all([
            axios.get(`${serverConfig.FLIGHT_SEARCH_SERVICE}/api/v1/flights/${bookingDetails.flightId}`),
            axios.get(`${serverConfig.FLIGHT_SEARCH_SERVICE}/api/v1/flights/${bookingDetails.flightId}/seats`),
        ]);
        flightData = flightRes.data?.data || {};
        const seatsById = new Map((seatsRes.data?.data?.seats || []).map((seat) => [seat.id, seat]));
        seatLabels = bookedSeatRows
            .map((row) => seatsById.get(row.seatId))
            .filter(Boolean)
            .map((seat) => ({ row: seat.row, col: seat.col, type: seat.type }));
    } catch (error) {
        console.error(`Error fetching flight/seat details for booking ${bookingDetails.id}:`, error.message);
    }

    try {
        await Queue.sendData({
            type: 'BOOKING_CONFIRMATION',
            recipientEmail: data.recipientEmail,
            passengerName: data.passengerName,
            bookingId: bookingDetails.id,
            status: CONFIRMED,
            flightNumber: flightData.flightNumber,
            departureAirportId: flightData.departureAirportId,
            arrivalAirportId: flightData.arrivalAirportId,
            departureTime: flightData.departureTime,
            arrivalTime: flightData.arrivalTime,
            boardingGate: flightData.boardingGate,
            seats: seatLabels,
            noOfSeats: bookingDetails.noOfSeats,
            totalCost: bookingDetails.totalCost,
            currency: 'INR',
        });
    } catch (error) {
        console.error(`Error publishing BOOKING_CONFIRMATION for booking ${bookingDetails.id}:`, error.message);
    }
}

// adding seats to the flight search service when the booking is cancelled

async  function cancelBooking(bookingId){

    const transaction = await db.sequelize.transaction();

    try{

        const bookingDetails = await bookingRepository.get(bookingId , transaction);
        if(bookingDetails.status == CANCELLED || bookingDetails.status == CONFIRMED ){
            await transaction.commit();
            return true ;
        }

        await axios.patch(`${serverConfig.FLIGHT_SEARCH_SERVICE}/api/v1/flights/${bookingDetails.flightId}/seats`, {
            seats : bookingDetails.noOfSeats,
            decrease : false 
        }); 

        // delete seat locks so cancelled/expired seats can be booked again
        await seatBookingRepository.deleteByBookingId(bookingId, transaction);

        await bookingRepository.update(bookingId , { status : CANCELLED } , transaction);
        await transaction.commit();
        

    }catch(error){

        await transaction.rollback();
        throw toFlightServiceError(error, 'Error while cancelling booking due to flight service error');
    }
}

// CRON JOBS

async function cancelUnpaidBookings(){

    try{

        const time = new Date( Date.now() - 600000 ); // 10 minutes in milliseconds
        const expiredBookings = await bookingRepository.getExpiredBookings(time);
        const processedIds = [];

        for (const booking of expiredBookings) {
            try {
                await cancelBooking(booking.id);
                processedIds.push(booking.id);
            } catch (error) {
                console.log(`Error while cancelling expired booking ${booking.id}`, error);
            }
        }

        return processedIds;

    }catch(error){

        console.log('Error while cancelling unpaid bookings', error);
    }

}

module.exports = {
    createBooking,
    makePayment,
    cancelUnpaidBookings
}