const { BookingService } = require('../services')

const { StatusCodes } = require('http-status-codes');
const { successResponse , errorResponse } = require ('../utils/common');

const inMemoryDB = {} ;

/**
 * POST : /api/v1/booking  
 * req-body : { flightId : 1 } that the id of the flightNumber
 */

async function createBooking(req, res) {

    try{

        const booking = await BookingService.createBooking({
            flightId : req.body.flightId,
            userId : req.body.userId,
            noOfSeats : req.body.noOfSeats,
        });
        successResponse.data = booking;
        return res
                .status(StatusCodes.CREATED)
                .json( successResponse );

    } catch(error){ 

        errorResponse.error = error;
        return res
                .status(error.statusCode || StatusCodes.INTERNAL_SERVER_ERROR)
                .json( errorResponse );
    }  
}

/**
 * POST : /api/v1/booking/payment  
 * req-body : { bookingId : 1 , userId : 1 , totalCost : 1000 } 
 */

async function makePayment(req, res) {

    try{

        // idempotency key implementation can be done here to avoid duplicate payment requests
        const idempotencyKey = req.headers['x-idempotency-key'];

        if(!idempotencyKey){
            return res
                .status(StatusCodes.BAD_REQUEST)
                .json({
                    success : false,
                    message : "Idempotency key is required in the request header"});  
        }

        if(inMemoryDB[idempotencyKey]){
            return res
                .status(StatusCodes.BAD_REQUEST)
                .json( {
                    success : false,
                    message : "Duplicate payment request detected. Please do not retry the same request."});  
        }

        const booking = await BookingService.makePayment({
            bookingId : req.body.bookingId,
            userId : req.body.userId,
            totalCost : req.body.totalCost,
        });

        inMemoryDB[idempotencyKey] = idempotencyKey ; // Mark the idempotency key as used

        successResponse.data = booking;
        return res
                .status(StatusCodes.CREATED)
                .json({
                    successResponse,
                    message : "Payment successful your booking is confirmed ",
                } );

    } catch(error){ 

        errorResponse.error = error;
        return res
                .status(error.statusCode || StatusCodes.INTERNAL_SERVER_ERROR)
                .json( errorResponse );
    }  
}

module.exports = {
    createBooking,
    makePayment
}