const axios = require('axios');
const { serverConfig , Queue } = require('../config') ;
const AppError = require('../utils/errors/app.error');
const { StatusCodes } = require('http-status-codes');
const { BookingRepository } = require('../repositories') ;
const db = require('../models') ;

const { enums } = require('../utils/common');
const { CONFIRMED , CANCELLED } = enums.BOOKING_STATUS;

const bookingRepository = new BookingRepository();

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

    const transaction = await db.sequelize.transaction();

    try{

        const flight = await axios.get(`${serverConfig.FLIGHT_SEARCH_SERVICE}/api/v1/flights/${data.flightId}`);
            const flightData = flight.data.data ;

            // Check if the flight exists
            if(data.noOfSeats > flightData.totalSeats){
                throw new AppError('Not enough seats available', StatusCodes.BAD_REQUEST);
            }
            // billing amount 
            const totalbillingAmount = flightData.price * data.noOfSeats ;

            // create booking 
            const bookingPayload = {...data, totalCost : totalbillingAmount };
            const booking = await bookingRepository.createBooking(bookingPayload, transaction); 

            // update the flight service with the new number of seats
            await axios.patch(`${serverConfig.FLIGHT_SEARCH_SERVICE}/api/v1/flights/${data.flightId}/seats`, {
                seats : data.noOfSeats
            });

            await transaction.commit();
            return booking;

    }catch(error){

        await transaction.rollback();
        throw toFlightServiceError(error, 'Error while creating booking due to flight service error');

    }  
    
}

// PAYMENT SERVICE
async function makePayment(data){

    const transaction = await db.sequelize.transaction();
    try{
        const bookingDetails = await bookingRepository.get(data.bookingId , transaction);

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

        await Queue.sendData({ 

            content : `Booking created successfully of booking id ${data.bookingId}`,
            recipientEmail : data.recipientEmail,
            subject : 'Booking Confirmation' ,
            text : `Your booking has been confirmed with booking id ${data.bookingId}`
                
        });

        await transaction.commit();


    }catch(error){

        await transaction.rollback();
        throw error;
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