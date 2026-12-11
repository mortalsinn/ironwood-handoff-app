// Wall rail material (v15.84) through the real form: the four combinations and a wall rail on its own,
// each checked for its tasks in the Zoho payload and 0 screen/payload mismatches. node wallrail.js
const h = require('./harness');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const pick = (page, pairs) => page.evaluate(async (pairs) => {
  for (const [n, v] of pairs) { const i = document.querySelector(`#handoffForm input[name="${n}"][value="${v}"]`); if (i && !i.checked) i.click(); await new Promise(r => setTimeout(r, 450)); }
}, pairs);
const NB = [['projectType', 'NewBuild'], ['scopeOfWork', 'Supply & Install'], ['jobHasTravel', 'No']];
const END = [['jobHasCustomMetal', 'No'], ['jobHasInteriorGlass', 'No']];
const WOOD = [['railSystem', 'Wood']], METAL = [['railSystem', 'Metal']];
const wall = (m) => [['railingType', 'WallMount'], ['wallRailMaterial', m]];
const SHAPE = [['railingShape', 'Straight']], SPIN = [['spindleType', 'Metal']];
const CASES = [
  { name: 'wood wall + wood railing', a: [...WOOD, ...wall('Wood'), ...SHAPE, ...SPIN], has: ['Manufacture Railing Package', 'Install Railing', 'metal wall brackets'], not: ['Wall Rail'] },
  { name: 'metal wall + metal railing', a: [...METAL, ...wall('Metal'), ...SHAPE, ...SPIN], has: ['Schedule Fabrication', 'Install Full Metal Railing'], not: ['Wall Rail', 'Manufacture Railing Package', 'Install Railing '] },
  { name: 'wood wall + metal railing', a: [...METAL, ...wall('Wood'), ...SHAPE, ...SPIN], has: ['Wood Shop: Make Wall Rail', 'QA - Wood Wall Rail', 'Install Wood Wall Rail', 'Order Wood Components', 'metal wall brackets'], not: ['Manufacture Railing Package', 'Metal Wall Rail'] },
  { name: 'metal wall + wood railing', a: [...WOOD, ...wall('Metal'), ...SHAPE, ...SPIN], has: ['Fabricate Metal Wall Rail', 'Receive Coated Metal Wall Rail', 'Install Metal Wall Rail', 'Manufacture Railing Package', 'incl. wall brackets'], not: ['Wood Wall Rail', 'metal wall brackets'] },
  { name: 'wall rail only, wood', a: [...wall('Wood'), ...SHAPE], has: ['Manufacture Railing Package', 'Install Railing', 'metal wall brackets'], not: ['Metal Wall Rail', 'Wood Wall Rail'] },
  { name: 'wall rail only, metal', a: [...wall('Metal'), ...SHAPE], has: ['Railing Site Measure', 'Schedule Install', 'Fabricate Metal Wall Rail', 'Install Metal Wall Rail', 'incl. wall brackets'], not: ['Manufacture Railing Package', 'Install Railing '] }
];
(async () => {
  let bad = 0;
  for (const c of CASES) {
    const { browser, page, logs } = await h.open({ file: process.env.HFILE || undefined, nowMs: Date.UTC(2026, 11, 11, 16, 0) });
    await pick(page, NB); await sleep(400);
    await page.evaluate(() => { const b = document.getElementById('subCountBox'); if (b) { b.value = '1'; b.dispatchEvent(new Event('input', { bubbles: true })); const s = document.getElementById('subCountSet'); if (s) s.click(); } });
    await sleep(600);
    await pick(page, [['jobHasStairs', 'No'], ['jobHasRailing', 'Yes'], ...c.a, ...END]);
    await sleep(900);
    const screen = await page.evaluate(() => { const js = window.computeJobSchedule(); const all = []; js.lanes.forEach(l => l.rows.forEach(r => all.push(r))); if (js.tail) all.push(js.tail);
      return all.map(r => r.name + '|' + r.startDate + ' ' + r.startTime + '|' + r.endDate + ' ' + r.endTime); });
    const g = await h.generate(page);
    let p = g.payload;
    if (!p && g.checkOpen) { await page.evaluate(() => document.querySelector('#schedCheckOverlay [data-sc="planned"]').click()); await sleep(2500); p = await page.evaluate(() => window.__LAST_PAYLOAD); }
    const ts = p ? (p.ordered_tasks || [].concat(...Object.keys(p.task_lists).map(k => p.task_lists[k]))) : [];
    const names = ts.map(t => t.name + ' ' + (t.description || ''));
    const sent = ts.map(t => t.name + '|' + t.start_date + ' ' + t.start_time + '|' + t.end_date + ' ' + t.end_time);
    const mism = sent.filter(x => screen.indexOf(x) === -1).length + screen.filter(x => sent.indexOf(x) === -1).length;
    const blob = names.join('\n') + '\n' + ts.map(t => t.name).join('\n');
    const missing = c.has.filter(n => blob.indexOf(n) === -1), extra = c.not.filter(n => blob.indexOf(n) !== -1);
    if (p && process.env.DUMP) require('fs').writeFileSync(process.env.DUMP + '/wallrail-' + c.name.replace(/[^a-z]+/gi, '-') + '.json', JSON.stringify(p, null, 1));
    const ok = p && !missing.length && !extra.length && mism === 0;
    if (!ok) bad++;
    console.log((ok ? 'ok   ' : 'FAIL ') + c.name + ' | tasks ' + ts.length + ' | mismatches ' + mism + (missing.length ? ' | missing ' + missing.join(', ') : '') + (extra.length ? ' | unexpected ' + extra.join(', ') : ''));
    const errs = logs.filter(l => /PAGEERROR/.test(l)); if (errs.length) console.log('   ' + errs.join('; '));
    await browser.close();
  }
  console.log(bad ? bad + ' failed' : 'all passed');
})();
