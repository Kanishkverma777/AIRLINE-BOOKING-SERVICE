const CrudRepository = require('./crud.repository');
const { Booking } = require('../models');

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
        
        const response = await this.model.findByPk(data, { transaction : transaction });
        if(!response) {
            throw new AppError("Not able to find the resource with the given id", StatusCodes.NOT_FOUND );
        }
        return response ;
    
    }

    // booking update logic for transaction
    async update(id , data , transaction ) {  // data --> { key : value }  // id --> 1
        
        const [response] = await this.model.update(data, {
            where: {
                id: id
            }
        }, { transaction : transaction });

        return response ;
        
    }

}

module.exports = BookingRepository;