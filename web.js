// web.js
require('dotenv').config();                   // if you use a .env file
const express    = require('express');
const bodyParser = require('body-parser');
const { scanNetwork } = require('./scanner');
const nodemailer = require('nodemailer');

const app = express();
app.use(bodyParser.json());
app.use('/', express.static(__dirname + '/public'));

// ─── SMTP SETUP ────────────────────────────────────────────────────────────────
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'mail.evolvemail.co.uk',
  port: parseInt(process.env.SMTP_PORT, 10) || 587,
  secure: false,                // STARTTLS
  auth: {
    user: process.env.SMTP_USER || 'evolve.scanner@evolvemail.co.uk',
    pass: process.env.SMTP_PASS,
  },
  tls: { rejectUnauthorized: false }
});

// helper to send the email
async function sendReportEmail(devices) {
  const rows = devices.map(d =>
    `<tr>
      <td>${d.ip}</td>
      <td>${d.serial}</td>
      <td>${d.monoCount}</td>
      <td>${d.colorCount}</td>
    </tr>`
  ).join('');

  const html = `
    <h2>Meter Readings</h2>
    <table border="1" cellpadding="4" cellspacing="0">
      <thead>
        <tr><th>IP</th><th>Serial</th><th>Mono</th><th>Color</th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;

  await transporter.sendMail({
    from: process.env.SMTP_USER || 'evolve.scanner@evolvemail.co.uk',
    to: process.env.MAIL_TO   || 'meterreadings@evolveds.co.uk',
    subject: 'Nightly Meter Readings Report',
    html
  });
}

// ─── API: trigger a scan (and email) ─────────────────────────────────────────
app.get('/api/scan', async (req, res) => {
  try {
    const devices = await scanNetwork();

    // fire-and-forget the email, but catch errors
    sendReportEmail(devices)
      .catch(err => console.error('✉️  Email error:', err));

    res.json({ success: true, devices });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── (optional) keep your existing central‐portal post endpoint ───────────────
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

// ─── START SERVER ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Listening on http://localhost:${PORT}`));
