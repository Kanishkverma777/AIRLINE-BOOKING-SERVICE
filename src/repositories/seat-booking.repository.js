const CrudRepository = require('./crud.repository');
const { SeatBooking } = require('../models');

class SeatBookingRepository extends CrudRepository {
    constructor() {
        super(SeatBooking);
    }

    // inserts seat locks inside the booking transaction (unique index enforces no double-booking)
    async bulkCreateSeatBookings(rows, transaction) {
        const response = await SeatBooking.bulkCreate(rows, { transaction });
        return response;
    }

    // releases seats when a booking is cancelled or expires
    async deleteByBookingId(bookingId, transaction) {
        const response = await SeatBooking.destroy({
            where: {
                bookingId: bookingId,
            },
            transaction,
        });
        return response;
    }
}

module.exports = SeatBookingRepository;
