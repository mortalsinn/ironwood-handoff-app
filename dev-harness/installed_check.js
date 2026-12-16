// Originally installed on (service.html): filled from the Deal's job project, the note under it, kept by
// hand when changed, back after Reset; no project date leaves the picker empty. node installed_check.js
const h = require('./harness');
const path = require('path');
const FILE = path.join(__dirname, '..', 'service.html');
const DEAL = { id: '9001', Deal_Name: 'Test Customer - RAIL - 12 Test St SW', Stage: 'Closed Won', Owner: { name: 'Sam Sales' }, Account_Name: { name: 'Test Customer' }, Contact_Name: { name: 'Dana Fox', id: 'c1' } };
let bad = 0;
const check = (ok, msg) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + msg); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const read = (page) => page.evaluate(() => ({ btn: document.getElementById('origInstallBtn').innerText.trim(), val: document.getElementById('origInstall').value,
  note: document.getElementById('installNote').classList.contains('hidden') ? '' : document.getElementById('installNote').textContent }));
(async () => {
  const pj = { '11': { project: { name: 'Test Customer - RAIL - 12 Test St SW', end_date: '10-06-2026' }, tasks: [{ name: 'Send Final Invoice', end_date: '09-30-2026' }, { name: 'Installation', end_date: '09-28-2026' }] },
               '12': { project: { name: 'SERVICE - Test Customer - RAIL - 12 Test St SW', end_date: '11-20-2026' }, tasks: [{ name: '[Service] Perform Service Work', end_date: '11-20-2026' }] } };
  let { browser, page } = await h.open({ file: FILE, width: 1440, height: 900, nowMs: Date.UTC(2026, 11, 16, 16, 0),
    stub: { dealId: '9001', deal: DEAL, projects: [{ id: '11', name: pj['11'].project.name }, { id: '12', name: pj['12'].project.name }], pj } });
  await sleep(1500);
  let r = await read(page);
  check(r.val === '2026-09-28', 'filled from the Installation task: ' + r.val + ' / ' + r.btn);
  check(/From the project Test Customer - RAIL - 12 Test St SW\. Change it if needed\./.test(r.note), 'note: ' + r.note);
  if (process.env.SHOTS) { await page.evaluate(() => document.getElementById('installNote').scrollIntoView({ block: 'center' })); await page.screenshot({ path: process.env.SHOTS + '/installed_1440.png' }); }
  // Picked by hand: the note goes.
  await page.evaluate(() => document.getElementById('origInstallBtn').click());
  await page.evaluate(() => document.querySelector('.date-wrap[data-date="origInstall"] [data-act="today"]').click());
  r = await read(page);
  check(r.val === '2026-12-16' && r.note === '', 'changed by hand, note hidden: ' + r.val);
  // Reset brings the project date back.
  await page.evaluate(() => document.getElementById('resetBtn').click()); await sleep(200);
  await page.evaluate(() => document.querySelector('.cfm [data-a="yes"]').click()); await sleep(300);
  r = await read(page);
  check(r.val === '2026-09-28' && r.note !== '', 'after Reset: ' + r.val);
  await browser.close();
  // Only a service project, no dates: the picker is left empty.
  ({ browser, page } = await h.open({ file: FILE, width: 390, height: 844, nowMs: Date.UTC(2026, 11, 16, 16, 0),
    stub: { dealId: '9001', deal: DEAL, projects: [{ id: '12', name: pj['12'].project.name }], pj } }));
  await sleep(1500);
  r = await read(page);
  check(r.val === '' && r.btn === 'Choose a date' && r.note === '', 'no job project: manual picker: ' + r.btn);
  await browser.close();
  console.log(bad ? bad + ' failed' : 'all passed');
  process.exit(bad ? 1 : 0);
})();
