// web.js
const express = require('express');
const bodyParser = require('body-parser');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { scanNetwork } = require('./scanner');  // your existing scanner.js
const upload = multer({ dest: 'uploads/' });

const app = express();
app.use(bodyParser.json());

// ensure uploads folder exists
fs.mkdirSync(path.join(__dirname, 'uploads'), { recursive: true });

// serve the static UI
app.use('/', express.static(path.join(__dirname, 'public')));

// API: trigger a scan
app.get('/api/scan', async (req, res) => {
  try {
    const devices = await scanNetwork();
    res.json({ success: true, devices });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// API: submit to central portal
app.post('/api/post', async (req, res) => {
  try {
    const { apiUrl, devices } = req.body;
    const axios = require('axios');
    const resp  = await axios.post(apiUrl, { devices });
    res.json({ success: true, data: resp.data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// API: receive a CSV upload (field name = "file")
app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, error: 'No file uploaded' });
  }
  // move/rename the temp file to a fixed location
  const from = req.file.path;
  const to = path.join(__dirname, 'uploads', 'readings.csv');
  fs.rename(from, to, err => {
    if (err) return res.status(500).json({ success: false, error: err.message });
    res.json({ success: true, message: 'File uploaded' });
  });
});

// Serve the latest readings.csv for download
app.get('/readings.csv', (req, res) => {
  const file = path.join(__dirname, 'uploads', 'readings.csv');
  if (!fs.existsSync(file)) {
    return res.status(404).send('No readings.csv available');
  }
  res.download(file);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Meter-scanner UI listening on http://localhost:${PORT}`));
