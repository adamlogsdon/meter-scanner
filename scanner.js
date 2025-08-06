// scanner.js
const os   = require('os');
const snmp = require('net-snmp');

const COMMUNITY = process.env.SNMP_COMMUNITY || 'public';

// 1) Standard Printer‐MIB serial‐number
const SERIAL_OID = '1.3.6.1.2.1.43.5.1.1.17.1';

// 2) Your Sharp meter OIDs
const BLACK_OIDS = [
  '1.3.6.1.4.1.18334.1.1.1.5.7.2.2.1.5.1.1',  // Black Copy
  '1.3.6.1.4.1.18334.1.1.1.5.7.2.2.1.5.1.2'   // Black Print
];
const COLOR_OIDS = [
  '1.3.6.1.4.1.18334.1.1.1.5.7.2.2.1.5.2.1',  // Full Color Copy
  '1.3.6.1.4.1.18334.1.1.1.5.7.2.2.1.5.2.2',  // Full Colour Print
  '1.3.6.1.4.1.18334.1.1.1.5.7.2.2.1.5.4.2'   // 2 Color
];

/**
 * Auto‐detect the local /24 (e.g. “192.168.10.0/24”)
 */
function getLocalIpPrefix() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        const [a,b,c] = net.address.split('.');
        return `${a}.${b}.${c}.`;
      }
    }
  }
  throw new Error('Could not determine local IPv4 prefix');
}

/**
 * Scan 1–254 on your /24 for SERIAL + all counters
 */
async function scanNetwork() {
  const base = getLocalIpPrefix();
  const allOids = [SERIAL_OID, ...BLACK_OIDS, ...COLOR_OIDS];
  const results = [];
  const jobs = [];

  for (let i = 1; i < 255; i++) {
    const ip = base + i;
    jobs.push(new Promise(resolve => {
      const session = snmp.createSession(ip, COMMUNITY, { timeout: 2000 });
      session.get(allOids, (err, varbinds) => {
        let serial = 'unknown', mono = 0, color = 0;

        if (!err && Array.isArray(varbinds)) {
          varbinds.forEach(vb => {
            if (vb.oid === SERIAL_OID) {
              serial = vb.value.toString();
            } else {
              const v = parseInt(vb.value, 10) || 0;
              if (BLACK_OIDS.includes(vb.oid)) mono += v;
              else if (COLOR_OIDS.includes(vb.oid)) color += v;
            }
          });
          results.push({ ip, serial, monoCount: mono, colorCount: color });
        }

        session.close();
        resolve();
      });
    }));
  }

  await Promise.all(jobs);
  return results;
}

module.exports = { scanNetwork };
