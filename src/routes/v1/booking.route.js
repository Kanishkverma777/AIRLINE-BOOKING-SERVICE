const express = require('express');
const router = express.Router();
const { BookingController } = require('../../controllers');
const { BookingMiddleware } = require('../../middleware');


/**
 * api : /api/v1/booking
 * method : POST
 * access : PUBLIC
 * description : create a new booking
 */

router.post('/', BookingMiddleware.validateCreateRequest, BookingController.createBooking);

/**
 * api : /api/v1/booking/payment
 * method : POST
 * access : PUBLIC
 * description : make payment for a booking
 */

router.post('/payment', BookingMiddleware.validatePaymentRequest, BookingController.makePayment);

module.exports = router;