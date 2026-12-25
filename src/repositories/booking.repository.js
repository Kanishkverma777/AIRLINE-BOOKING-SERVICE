const CrudRepository = require('./crud.repository');
const { Booking } = require('../models');
const { Op } = require('sequelize');
const { StatusCodes } = require('http-status-codes');
const AppError = require('../utils/errors/app.error');

const { enums } = require('../utils/common');
const { CONFIRMED , CANCELLED } = enums.BOOKING_STATUS;

class BookingRepository extends CrudRepository {
    constructor() {
        super(Booking);
    }

    // booking creation logic for transaction
    async createBooking(data, transaction) {

        const response = await Booking.create(data, { transaction : transaction });
        return response;
    }

    // booking retrieval logic for transaction
    async get(data, transaction) {
        
        const response = await Booking.findByPk(data, { transaction : transaction });
        if(!response) {
            throw new AppError("Not able to find the resource with the given id", StatusCodes.NOT_FOUND );
        }
        return response ;
    
    }

    // booking update logic for transaction
    async update(id , data , transaction ) {  // data --> { key : value }  // id --> 1
        
        const [response] = await Booking.update(data, {
            where: {
                id: id
            },
            transaction : transaction
        });

        return response ;
        
    }

    // fetch unpaid expired bookings so seats can be restored before cancelling
    async getExpiredBookings(timestamp) {

        const response = await Booking.findAll({
            where: {
                [Op.and]: [
                    {
                        createdAt: {
                            [Op.lt]: timestamp
                        }
                    },
                    {
                        status: {
                            [Op.ne]: CONFIRMED
                        }
                    },
                    {
                        status: {
                            [Op.ne]: CANCELLED
                        }
                    }
                ]
            }
        });
        return response;
    }

}

module.exports = BookingRepository;