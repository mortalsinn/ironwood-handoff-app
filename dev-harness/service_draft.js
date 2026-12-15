// node dev-harness/service_draft.js -- Fill half the form, close (new page, same browser storage), reopen: the answers come back.
const path = require('path');
const h = require(process.argv[2] ? path.resolve(process.argv[2], 'harness') : path.join(__dirname, 'harness'));
const puppeteer = null;
const DEAL = { id: '9001', Deal_Name: 'M - STAIR & RAIL - 12 Test St SW', Stage: 'Closed Won', Owner: { name: 'Sam', email: 's@x.test' }, Account_Name: { name: 'M' }, Contact_Name: { name: 'Dana Fox', id: 'c1' } };
(async () => {
  const { browser, page } = await h.open({ file: process.argv[3] ? path.resolve(process.argv[3]) : path.join(__dirname, '..', 'service.html'), width: 740, height: 640, nowMs: Date.UTC(2026, 11, 15, 18, 0), stub: { dealId: '9001', deal: DEAL } });
  await new Promise(r => setTimeout(r, 1200));
  const fresh = await page.evaluate(() => document.getElementById('ftrMsg').textContent);
  await page.evaluate(() => {
    document.querySelector('input[name="reportedBy"][value="Builder"]').click();
    const row = document.querySelector('.part[data-part="Spindles"]'); row.querySelector('input[name="part"]').click(); row.querySelector('.mats input[value="Metal"]').click();
    const w = document.getElementById('work'); w.value = 'Two spindles dented'; w.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('crew').value = '2'; document.getElementById('crew').dispatchEvent(new Event('input', { bubbles: true }));
  });
  await new Promise(r => setTimeout(r, 800));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 1500));
  const back = await page.evaluate(() => ({ msg: document.getElementById('ftrMsg').textContent, work: document.getElementById('work').value, crew: document.getElementById('crew').value,
    rb: (document.querySelector('input[name="reportedBy"]:checked') || {}).value, sp: document.querySelector('.part[data-part="Spindles"] input[name="part"]').checked,
    mat: (document.querySelector('.part[data-part="Spindles"] .mats input:checked') || {}).value, matsShown: !document.querySelector('.part[data-part="Spindles"] .mats').classList.contains('hidden'),
    caller: document.getElementById('reportedByNotes').value }));
  console.log('fresh open msg:', JSON.stringify(fresh));
  console.log('reopened:', JSON.stringify(back));
  // Reset clears it
  await page.evaluate(() => document.getElementById('resetBtn').click()); await new Promise(r => setTimeout(r, 150));
  await page.evaluate(() => document.querySelector('.cfm [data-a="yes"]').click()); await new Promise(r => setTimeout(r, 800));
  await page.reload({ waitUntil: 'domcontentloaded' }); await new Promise(r => setTimeout(r, 1500));
  console.log('after reset + reopen:', JSON.stringify(await page.evaluate(() => ({ msg: document.getElementById('ftrMsg').textContent, work: document.getElementById('work').value }))));
  await browser.close();
})();
