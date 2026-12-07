const cron = require('node-cron');
const { BookingService } = require('../../services');

function scheduleCrons() {
    // Schedule a cron job to run every 30 minutes
    cron.schedule('*/30 * * * * ', async () => {
        await BookingService.cancelUnpaidBookings();
    });
}

module.exports = {
    scheduleCrons
};