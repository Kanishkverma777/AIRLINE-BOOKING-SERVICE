const { BookingService } = require('../services')

const { StatusCodes } = require('http-status-codes');
const { successResponse , errorResponse } = require ('../utils/common');

const inMemoryDB = {} ;

/**
 * POST : /api/v1/booking  
 * req-body : { flightId : 1 , userId : 1 , seatIds : [1, 2] }
 */

async function createBooking(req, res) {

    try{

        const seatIds = req.body.seatIds.map(Number);
        const booking = await BookingService.createBooking({
            flightId : Number(req.body.flightId),
            userId : Number(req.body.userId),
            noOfSeats : seatIds.length,
            seatIds : seatIds,
        });
        return res
                .status(StatusCodes.CREATED)
                .json({ ...successResponse, data: booking });

    } catch(error){ 

        return res
                .status(error.statusCode || StatusCodes.INTERNAL_SERVER_ERROR)
                .json({ ...errorResponse, error });
    }  
}

/**
 * POST : /api/v1/booking/payment  
 * req-body : { bookingId : 1 , userId : 1 , totalCost : 1000 , recipientEmail : 'user@example.com' , passengerName : 'John Doe' } 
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
            recipientEmail : req.body.recipientEmail.trim(),
            passengerName : req.body.passengerName,
        });

        inMemoryDB[idempotencyKey] = idempotencyKey ; // Mark the idempotency key as used

        return res
                .status(StatusCodes.CREATED)
                .json({
                    ...successResponse,
                    data: booking,
                    message: "Payment successful your booking is confirmed",
                });

    } catch(error){ 

        return res
                .status(error.statusCode || StatusCodes.INTERNAL_SERVER_ERROR)
                .json({ ...errorResponse, error });
    }  
}

module.exports = {
    createBooking,
    makePayment
}