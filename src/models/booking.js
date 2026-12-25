'use strict';
const {
  Model
} = require('sequelize');

const { enums } = require('../utils/common');
const { CONFIRMED, CANCELLED, PENDING , INITIATED } = enums.BOOKING_STATUS;
module.exports = (sequelize, DataTypes) => {
  class Booking extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      this.hasMany(models.SeatBooking, {
        foreignKey: 'bookingId',
        as: 'seatBookings',
      });
    }
  }
  Booking.init({
    flightId:{ 
      type: DataTypes.INTEGER,
      allowNull: false
    },
    userId: { 
      type: DataTypes.INTEGER,
      allowNull: false
    },
    noOfSeats: { 
      type: DataTypes.INTEGER,
      defaultValue: 1,
      allowNull: false
    },
    totalCost: { 
      type: DataTypes.INTEGER,
      allowNull: false
    },
    status: { 
      type: DataTypes.ENUM, 
      values: [CONFIRMED, CANCELLED, PENDING, INITIATED],
      defaultValue: INITIATED,
      allowNull: false
    }
  }, {
    sequelize,
    modelName: 'Booking',
  });
  return Booking;
};