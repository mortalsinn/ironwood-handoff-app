// Separate project (v15.81): unticked sends "Production", ticked with "Service" sends "Service"; the
// draft keeps both; screenshots at 1440 light, unticked and ticked. node projname.js <outdir>
const h = require('./harness');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const out = process.argv[2] || '/tmp';
const JOB = [['projectType', 'NewBuild'], ['scopeOfWork', 'Supply Only'], ['jobHasTravel', 'No'], ['@count', '1'], ['jobHasStairs', 'No'], ['jobHasRailing', 'Yes'],
  ['railSystem', 'Wood'], ['railingShape', 'Straight'], ['spindleType', 'Wood'], ['jobHasCustomMetal', 'No'], ['jobHasInteriorGlass', 'No']];
const pick = (page, pairs) => page.evaluate(async (pairs) => {
  for (const [n, v] of pairs) { if (n === '@count') { const b = document.getElementById('subCountBox'); b.value = String(v); b.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('subCountSet').click(); await new Promise(r => setTimeout(r, 600)); continue; } const i = document.querySelector(`#handoffForm input[name="${n}"][value="${v}"]`); if (i) i.click(); await new Promise(r => setTimeout(r, 500)); }
}, pairs);
const shot = async (page, name) => {
  await page.evaluate(() => document.getElementById('projNameWrap').scrollIntoView({ block: 'center' }));
  await sleep(300);
  await page.screenshot({ path: `${out}/${name}` });
};
(async () => {
  let { browser, page, logs } = await h.open({ width: 1440, height: 1000 });
  await page.evaluate(() => document.documentElement.classList.add('light'));
  await pick(page, JOB); await sleep(800);
  console.log('unticked preview:', await page.evaluate(() => document.getElementById('projNamePreview').textContent));
  await shot(page, 'projname-unticked-1440-light.png');
  let g = await h.generate(page); await sleep(2000);
  let p = g.payload || await page.evaluate(() => window.__LAST_PAYLOAD);
  console.log('unticked payload project_name_suffix:', JSON.stringify(p && p.project_name_suffix));
  await browser.close();

  ({ browser, page, logs } = await h.open({ width: 1440, height: 1000 }));
  await page.evaluate(() => document.documentElement.classList.add('light'));
  await pick(page, JOB); await sleep(500);
  await page.evaluate(() => { document.getElementById('projSeparate').click(); });
  await sleep(300);
  console.log('ticked default preview:', await page.evaluate(() => document.getElementById('projNamePreview').textContent));
  await page.evaluate(() => { const i = document.getElementById('projSuffix'); i.value = 'Service'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(300);
  console.log('ticked preview:', await page.evaluate(() => document.getElementById('projNamePreview').textContent));
  await shot(page, 'projname-ticked-1440-light.png');
  const draft = await page.evaluate(() => JSON.stringify(window.buildDraftObject()));
  g = await h.generate(page); await sleep(2000);
  p = g.payload || await page.evaluate(() => window.__LAST_PAYLOAD);
  console.log('ticked payload project_name_suffix:', JSON.stringify(p && p.project_name_suffix));
  await browser.close();

  ({ browser, page, logs } = await h.open({ width: 1440, height: 1000, draft }));
  await sleep(600);
  console.log('draft reload:', JSON.stringify(await page.evaluate(() => ({ on: document.getElementById('projSeparate').checked, ending: document.getElementById('projSuffix').value, preview: document.getElementById('projNamePreview').textContent }))));
  console.log(logs.filter(l => /PAGEERROR/.test(l)).join('; ') || 'no page errors');
  await browser.close();
})();
