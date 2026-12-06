const { BookingService } = require('../services')

const { StatusCodes } = require('http-status-codes');
const { successResponse , errorResponse } = require ('../utils/common');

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


module.exports = {
    createBooking
}