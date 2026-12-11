// Site protection sold (v15.88): Install Site Protection on every renovation railing job where it was
// sold, wood, metal, framed glass, frameless glass and a wall rail on its own; never on a new build,
// a No, or Supply Only. Checked in the plan and the Zoho payload. node siteprot.js
const h = require('./harness');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const pick = (page, pairs) => page.evaluate(async (pairs) => {
  for (const [n, v] of pairs) { const i = n === '@' ? document.querySelector(v) : document.querySelector(`#handoffForm input[name="${n}"][value="${v}"]`); if (i && !(i.checked)) i.click(); await new Promise(r => setTimeout(r, 450)); }
}, pairs);
const RAILS = {
  wood: [['railSystem', 'Wood'], ['railingShape', 'Straight'], ['spindleType', 'Wood']],
  metal: [['railSystem', 'Metal'], ['railingShape', 'Straight'], ['spindleType', 'Metal']],
  'framed glass': [['railSystem', 'Wood'], ['railingShape', 'Straight'], ['spindleType', 'Glass']],
  frameless: [['railSystem', 'Glass'], ['railingShape', 'Straight']],
  'wall rail only (metal)': [['railingType', 'WallMount'], ['wallRailMaterial', 'Metal'], ['railingShape', 'Straight']]
};
const CASES = [];
Object.keys(RAILS).forEach(k => CASES.push({ name: 'reno, sold, ' + k, reno: true, sp: 'Yes', scope: 'Supply & Install', rail: RAILS[k], want: 1 }));
CASES.push({ name: 'reno, not sold, wood', reno: true, sp: 'No', scope: 'Supply & Install', rail: RAILS.wood, want: 0 });
CASES.push({ name: 'new build, wood', reno: false, scope: 'Supply & Install', rail: RAILS.wood, want: 0 });
CASES.push({ name: 'reno, supply only, wood', reno: true, scope: 'Supply Only', rail: RAILS.wood, want: 0 });
(async () => {
  let bad = 0;
  for (const c of CASES) {
    const { browser, page, logs } = await h.open({ nowMs: Date.UTC(2026, 11, 11, 16, 0) });
    const pre = [['projectType', c.reno ? 'Renovation' : 'NewBuild'], ['scopeOfWork', c.scope]];
    if (c.reno && c.scope !== 'Supply Only') pre.push(['siteProtection', c.sp], ['@', '#demoContinue']);
    if (c.scope !== 'Supply Only') pre.push(['jobHasTravel', 'No']);
    await pick(page, pre);
    await page.evaluate(() => { const b = document.getElementById('subCountBox'); if (b) { b.value = '1'; b.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('subCountSet').click(); } });
    await sleep(600);
    await pick(page, [['jobHasStairs', 'No'], ['jobHasRailing', 'Yes'], ...c.rail, ['jobHasCustomMetal', 'No'], ['jobHasInteriorGlass', 'No']]);
    await sleep(900);
    const plan = await page.evaluate(() => { const js = window.computeJobSchedule(); let n = 0; js.lanes.forEach(l => l.rows.forEach(r => { if (/Install Site Protection/.test(r.name)) n++; })); return n; });
    const g = await h.generate(page);
    let p = g.payload;
    if (!p && g.checkOpen) { await page.evaluate(() => document.querySelector('#schedCheckOverlay [data-sc="planned"]').click()); await sleep(2500); p = await page.evaluate(() => window.__LAST_PAYLOAD); }
    const sent = p ? (p.ordered_tasks || []).filter(t => /Install Site Protection/.test(t.name)).length : -1;
    const ok = plan === c.want && sent === c.want;
    if (!ok) bad++;
    console.log((ok ? 'ok   ' : 'FAIL ') + c.name + ' | plan ' + plan + ' | payload ' + sent + ' | want ' + c.want);
    const errs = logs.filter(l => /PAGEERROR/.test(l)); if (errs.length) console.log('   ' + errs.join('; '));
    await browser.close();
  }
  console.log(bad ? bad + ' failed' : 'all passed');
})();
