const axios = require('axios');
const { serverConfig } = require('../config') ;
const AppError = require('../utils/errors/app.error');
const { StatusCodes } = require('http-status-codes');
const { BookingRepository } = require('../repositories') ;
const db = require('../models') ;

const bookingRepository = new BookingRepository();

async function createBooking(data){

    const transaction = await db.sequelize.transaction();

    try{

        const flight = await axios.get(`${serverConfig.FLIGHT_SERVICE}/api/v1/flights/${data.flightId}`);
            const flightData = flight.data.data ;

            // Check if the flight exists
            if(data.noOfSeats > flightData.totalSeats){
                throw new AppError('Not enough seats available', StatusCodes.BAD_REQUEST);
            }
            // billing amount 
            const totalbillingAmount = flightData.price * data.noOfSeats ;

            // create booking 
            const bookingPayload = {...data, totalCost : totalbillingAmount };
            const booking = await bookingRepository.create(bookingPayload, transaction); 

            // update the flight service with the new number of seats
            await axios.patch(`${serverConfig.FLIGHT_SERVICE}/api/v1/flights/${data.flightId}/seats`, {
                seats : data.noOfSeats
            });

            await transaction.commit();
            return booking;

    }catch(error){

        await transaction.rollback();
        throw new AppError( 'Error while creating booking due to flight service error' , StatusCodes.INTERNAL_SERVER_ERROR);

    }  
    
}

module.exports = {
    createBooking
}