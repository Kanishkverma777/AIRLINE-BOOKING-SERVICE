const CrudRepository = require('./crud.repository');
const { Booking } = require('../models');

class BookingRepository extends CrudRepository {
    constructor() {
        super(Booking);
    }

    // booking creation logic
    async createBooking(data, transaction) {
        const response = await Booking.create(data, { transaction : transaction });
        return response;
    }
}

module.exports = BookingRepository;