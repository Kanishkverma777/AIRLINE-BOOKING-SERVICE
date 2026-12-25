const amqplib = require('amqplib');
const { QUEUE_NAME , RABBITMQ_URL } = require('./server.config');

let channel , connection ;

async function connectQueue() {
  try {
    connection = await amqplib.connect(RABBITMQ_URL);
    channel = await connection.createChannel();

    await channel.assertQueue(QUEUE_NAME);

    connection.on('close', () => {
      channel = null;
      connection = null;
    });
  } catch (error) {
    channel = null;
    connection = null;
    console.error('Error connecting to RabbitMQ:', error);
  }
}

async function sendData(data) {
    if (!channel) {
        throw new Error('RabbitMQ channel is not initialized');
    }

    const sent = channel.sendToQueue(QUEUE_NAME, Buffer.from(JSON.stringify(data)), {
        persistent: true,
    });
    if (!sent) {
        throw new Error(`Failed to queue message to ${QUEUE_NAME}`);
    }

    console.log('Message sent to', QUEUE_NAME, ':', data);
}

module.exports = { connectQueue , sendData };