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

module.exports = router;