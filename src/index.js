const express = require('express');

const { serverConfig } = require('./config');  // agr index.js me se export krte h to /index likhne ki need nhi hoti h 
const apiRoutes = require('./routes');
const CRON = require('./utils/common/cron-jobs');

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended : true }));

//routes          
app.use('/api', apiRoutes); 

app.listen(serverConfig.PORT, () => {
  console.log(`Airline Booking Service Server is running on port ${serverConfig.PORT}`);
  // Schedule cron jobs
  CRON.scheduleCrons();
});