// Copies the working-hours scheduler (the SCHEDULER block of index.html) into service.html, so the
// Service widget schedules with exactly the same calendar. tests/service.test.js fails when the two
// copies differ.   node scripts/sync-service-scheduler.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const re = /\/\* ==== SCHEDULER: BEGIN[\s\S]*?\/\* ==== SCHEDULER: END ==== \*\//;
const src = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const block = re.exec(src);
if (!block) { console.error('SCHEDULER block not found in index.html'); process.exit(1); }
const file = path.join(root, 'service.html');
const dst = fs.readFileSync(file, 'utf8');
if (!re.test(dst)) { console.error('SCHEDULER block not found in service.html'); process.exit(1); }
const out = dst.replace(re, () => block[0]);
if (out === dst) { console.log('service.html scheduler already current'); process.exit(0); }
fs.writeFileSync(file, out);
console.log('service.html scheduler updated from index.html');
