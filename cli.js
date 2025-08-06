#!/usr/bin/env node
require('dotenv').config();
const { scanNetwork } = require('./scanner');
const axios = require('axios');

const API_URL = process.env.API_URL || 'https://<your-domain>/api/readings';

(async () => {
  try {
    const devices = await scanNetwork();
    if (!devices.length) {
      console.log('No devices found.');
      process.exit(0);
    }
    console.log(`Found ${devices.length} devices, posting to ${API_URL}…`);
    const resp = await axios.post(API_URL, { devices });
    console.log('Server response:', resp.data);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
})();
