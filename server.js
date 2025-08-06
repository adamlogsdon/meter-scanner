// server.js
const express = require('express');
const bodyParser = require('body-parser');
const app = express();
const PORT = 3000;

app.use(bodyParser.json());

app.post('/api/readings', (req, res) => {
  console.log('Received meter data:', JSON.stringify(req.body, null, 2));
  // you could also write to a file or DB here
  res.json({ status: 'ok', received: req.body.devices.length });
});

app.listen(PORT, () => {
  console.log(`Mock API listening at http://localhost:${PORT}/api/readings`);
});
