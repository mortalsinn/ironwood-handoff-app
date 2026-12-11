// Checks that a job gets no "Client:" or "Site:" tags (Jeff, Dec 10 2026), in the payload or on screen.
const h = require('./harness');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const { browser, page } = await h.open({ nowMs: Date.UTC(2026, 10, 18, 16, 0), file: process.env.HFILE || undefined, stub: { dealId: '9001', tags: [{ id: '1', name: 'Rail', color_class: 'bg-tag1' }, { id: '2', name: 'Supply & Install', color_class: 'bg-tag2' }] } });
  const pairs = [['projectType', 'NewBuild'], ['scopeOfWork', 'Supply & Install'], ['jobHasTravel', 'No'], ['@count', '1'], ['jobHasStairs', 'No'], ['jobHasRailing', 'Yes'], ['railSystem', 'Wood'], ['railingShape', 'Straight'], ['spindleType', 'Wood'], ['jobHasCustomMetal', 'No'], ['jobHasInteriorGlass', 'No']];
  await page.evaluate(async (pairs) => { for (const [n, v] of pairs) { if (n === '@count') { const b = document.getElementById('subCountBox'); b.value = String(v); b.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('subCountSet').click(); await new Promise(r => setTimeout(r, 600)); continue; } const i = document.querySelector(`#handoffForm input[name="${n}"][value="${v}"]`); if (i) i.click(); await new Promise(r => setTimeout(r, 500)); } }, pairs);
  await sleep(800);
  const meta = await page.evaluate(() => window.dealMeta || {});
  const screen = await page.evaluate(() => (window.getProjectTags ? window.getProjectTags() : []).map(t => t.name));
  const r = await h.generate(page);
  const sent = ((r.payload || {}).project_tags || []).map(t => t.name || t);
  const bad = screen.concat(sent).filter(n => /^(client|site):\s/i.test(n));
  console.log('deal account:', meta.account || '(none)', '| site:', meta.site || '(none)');
  console.log('tags on screen:', screen.join(', ') || '(none)');
  console.log('tags sent:', sent.join(', ') || '(none)');
  console.log(bad.length ? 'FAIL: ' + bad.join(', ') : 'PASS: no Client: or Site: tags');
  await browser.close();
  process.exit(bad.length ? 1 : 0);
})();
