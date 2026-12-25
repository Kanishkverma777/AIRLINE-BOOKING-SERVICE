const dotenv = require('dotenv');
dotenv.config();

module.exports = {
  PORT: process.env.PORT,
  FLIGHT_SEARCH_SERVICE: process.env.FLIGHT_SEARCH_SERVICE,
  QUEUE_NAME: process.env.QUEUE_NAME,
  RABBITMQ_URL: process.env.RABBITMQ_URL,
};