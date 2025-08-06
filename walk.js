// walk.js
// Usage:
//   npm install net-snmp commander
//   node walk.js --host 192.168.10.184 [--community public] [--root 1.3.6.1.4.1.798] [--max 1]

const snmp = require('net-snmp');
const { program } = require('commander');

program
  .requiredOption('--host <ip>', 'Target device IP')
  .option('--community <c>', 'SNMP community', 'public')
  .option('--root <oid>', 'OID subtree to walk', '1.3.6.1.4.1.798')
  .option('--max <n>', 'Max-repetitions (bulk size)', '1')
  .parse(process.argv);

const { host, community, root, max } = program.opts();
const maxRep = parseInt(max, 10);

// Create an SNMP v2c session
const session = snmp.createSession(host, community, {
  version: snmp.Version2c,
  timeout: 2000
});

console.log(`Walking ${root} on ${host} (community="${community}", max-rep=${maxRep})\n`);

session.walk(
  root,
  maxRep,
  // feed callback: can receive a single varbind or an array of varbinds
  (vb) => {
    if (Array.isArray(vb)) {
      vb.forEach(v => {
        if (!snmp.isVarbindError(v)) {
          console.log(`${v.oid} = ${v.value}`);
        }
      });
    } else {
      if (!snmp.isVarbindError(vb)) {
        console.log(`${vb.oid} = ${vb.value}`);
      }
    }
  },
  // done callback
  (err) => {
    if (err) console.error('\nWalk failed:', err);
    else    console.log('\nWalk complete.');
    session.close();
  }
);
