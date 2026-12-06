const express = require('express');
const router = express.Router();
const { BookingController } = require('../../controllers');


/**
 * api : /api/v1/booking
 * method : POST
 * access : PUBLIC
 * description : create a new booking
 */

router.post('/',BookingController.createBooking);

/**
 * api : /api/v1/booking/payment
 * method : POST
 * access : PUBLIC
 * description : make payment for a booking
 */

router.post('/payment',BookingController.makePayment);

module.exports = router;