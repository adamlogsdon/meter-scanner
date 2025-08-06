#!/usr/bin/env node

/**
 * scanner.js
 *
 * Usage:
 *   node scanner.js -u https://your-api.example.com/api/readings
 *
 * Builds a list of { ip, serial, monoCount, colorCount } and POSTs to your API.
 */

const os      = require('os');
const snmp    = require('net-snmp');
const axios   = require('axios');
const { program } = require('commander');

// ─── Configuration ─────────────────────────────────────────────────────────────

// Standard Printer MIB: prtGeneralSerialNumber.1
const SERIAL_OID = '1.3.6.1.2.1.43.5.1.1.17.1';

// Konica-Minolta meter OIDs:
const BLACK_OIDS = [
  '1.3.6.1.4.1.18334.1.1.1.5.7.2.2.1.5.1.1', // Black Copy
  '1.3.6.1.4.1.18334.1.1.1.5.7.2.2.1.5.1.2', // Black Print
];
const COLOR_OIDS = [
  '1.3.6.1.4.1.18334.1.1.1.5.7.2.2.1.5.2.1', // Full Color Copy
  '1.3.6.1.4.1.18334.1.1.1.5.7.2.2.1.5.2.2', // Full Colour Print
  '1.3.6.1.4.1.18334.1.1.1.5.7.2.2.1.5.4.2', // 2 Color
];

// SNMP settings
const SNMP_OPTIONS = {
  version: snmp.Version2c,
  timeout: 5_000,
  retries: 1,
  // you can add (e.g.) backoff or transport here
};
const COMMUNITY = 'public';

// ─── CLI ───────────────────────────────────────────────────────────────────────

program
  .requiredOption('-u, --api-url   <url>',    'API URL to POST readings to')
  .option('-c, --concurrency <n>',  'number of parallel SNMP sessions', parseInt, 20)
  .parse(process.argv);

const { apiUrl, concurrency } = program.opts();

// ─── Helpers ───────────────────────────────────────────────────────────────────

/** Get first non-internal IPv4 and return its /24 prefix, e.g. "192.168.1." */
function detectLocalPrefix() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const ni of nets[name]) {
      if (ni.family === 'IPv4' && !ni.internal) {
        return ni.address.split('.').slice(0, 3).join('.') + '.';
      }
    }
  }
  throw new Error('No non-internal IPv4 interface found');
}

/** Perform SNMP GET on an IP for a list of OIDs */
function snmpGet(ip, oids) {
  return new Promise((resolve, reject) => {
    const session = snmp.createSession(ip, COMMUNITY, SNMP_OPTIONS);
    session.get(oids, (err, varbinds) => {
      session.close();
      if (err) return reject(err);
      resolve(varbinds.map(vb => vb.value));
    });
  });
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function scanNetwork() {
  const prefix = detectLocalPrefix();
  const ips = Array.from({ length: 254 }, (_, i) => prefix + (i + 1));
  const results = [];

  // simple concurrency pool
  const pool = [];
  for (const ip of ips) {
    const job = (async () => {
      try {
        // fetch serial, black counts, color counts
        const [serial]      = await snmpGet(ip, [SERIAL_OID]);
        const blackValues   = await snmpGet(ip, BLACK_OIDS);
        const colorValues   = await snmpGet(ip, COLOR_OIDS);

        const monoCount  = blackValues.reduce((a, b) => a + b, 0);
        const colorCount = colorValues.reduce((a, b) => a + b, 0);

        results.push({
          ip,
          serial: String(serial),
          monoCount,
          colorCount
        });
        console.log(`→ ${ip}  SNMP OK`);
      } catch (err) {
        // timeout, no SNMP agent, etc
        // console.debug(`× ${ip}  ${err.message}`);
      }
    })();

    pool.push(job);
    if (pool.length >= concurrency) {
      await Promise.race(pool).catch(() => {});
      // remove settled
      for (let i = pool.length - 1; i >= 0; i--) {
        if (pool[i].isFulfilled || pool[i].isRejected) pool.splice(i, 1);
      }
    }
  }

  // wait for all
  await Promise.allSettled(pool);
  return results;
}

(async () => {
  try {
    console.log('⤷ Detecting local network…');
    const devices = await scanNetwork();
    console.log(`⤷ Found ${devices.length} devices; sending to ${apiUrl}…`);
    await axios.post(apiUrl, { devices });
    console.log('✅ Done');
  } catch (err) {
    console.error('‼️  ERROR:', err.message);
    process.exit(1);
  }
})();
