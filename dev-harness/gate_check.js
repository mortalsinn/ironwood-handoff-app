// v15.88 tester fixes in the real form: the wall rail listed once, no wall rail section before its
// material, Generate held until every question (and every sub-project) is answered, no finished or
// metal stairs on Supply Only, and the interior glass wording per sub-project. node gate_check.js
const h = require('./harness');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const pick = (page, pairs) => page.evaluate(async (pairs) => {
  for (const [n, v] of pairs) {
    if (n === '@count') { const b = document.getElementById('subCountBox'); b.value = String(v); b.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('subCountSet').click(); await new Promise(r => setTimeout(r, 700)); continue; }
    const i = n === '@' ? document.querySelector(v) : document.querySelector(`#handoffForm input[name="${n}"][value="${v}"]`);
    if (i && !i.checked) i.click(); await new Promise(r => setTimeout(r, 450));
  }
}, pairs);
const gate = (page) => page.evaluate(() => ({ off: document.getElementById('saveBtn').disabled, why: document.getElementById('genReason').textContent, title: document.getElementById('saveBtn').title }));
const planNames = (page) => page.evaluate(() => { const js = window.computeJobSchedule(); const a = []; js.lanes.forEach(l => l.rows.forEach(r => a.push(r.name))); return a; });
let bad = 0;
const check = (ok, msg) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + msg); };
(async () => {
  // A. Renovation, metal railing, wall rail: the gate at each stage, the wall rail before and after its material.
  let { browser, page, logs } = await h.open({ nowMs: Date.UTC(2026, 11, 11, 16, 0) });
  // A ticked demolition box turned Generate on here before v15.88 (a ticked box counted as a plan).
  await pick(page, [['projectType', 'Renovation'], ['scopeOfWork', 'Supply & Install'], ['siteProtection', 'Yes'], ['demoRailsDemo', 'Yes'], ['@', '#demoContinue']]);
  await sleep(500);
  let g = await gate(page);
  check(g.off && !!g.why, 'Generate off after the demolition question: "' + g.why + '"');
  await pick(page, [['jobHasTravel', 'No'], ['@count', '1'], ['jobHasStairs', 'No'], ['jobHasRailing', 'Yes'], ['railSystem', 'Metal'], ['railingType', 'WallMount']]);
  await sleep(800);
  g = await gate(page);
  check(g.off && /railing/.test(g.why), 'Generate off mid railing: "' + g.why + '"');
  // v15.90: Railing Shape is asked before the wall rail material; the material is still required.
  const shapeVis = await page.evaluate(() => { const st = document.getElementById('railTypeStep'); return !!st && !st.classList.contains('hidden') && st.getClientRects().length > 0; });
  check(shapeVis, 'Railing Shape visible with Wall Mount ticked and no material picked');
  let names = await planNames(page);
  check(!names.some(n => /Wall Rail/.test(n)), 'no wall rail section before its material (' + names.filter(n => /Wall Rail/.test(n)).join(', ') + ')');
  await pick(page, [['wallRailMaterial', 'Wood'], ['railingShape', 'Straight'], ['spindleType', 'Metal']]);
  await sleep(800);
  const sum = await page.evaluate(() => (document.querySelector('#railSystemStep .q-sum-value') || {}).textContent || '');
  check((sum.match(/Wall Mount Handrail/g) || []).length === 1, 'railing system summary lists the wall rail once: "' + sum + '"');
  names = await planNames(page);
  check(names.some(n => /Wood Wall Rail/.test(n)), 'Wood Wall Rail once Wood is picked');
  await pick(page, [['jobHasCustomMetal', 'No'], ['jobHasInteriorGlass', 'No']]);
  await sleep(900);
  g = await gate(page);
  check(!g.off && !g.why, 'Generate on once everything is answered');
  const chips = await page.evaluate(() => document.getElementById('jsChips').textContent);
  check(/Site protection/.test(chips), 'site protection on the job summary');
  check(names.some(n => /Install Site Protection/.test(n)), 'Install Site Protection in the plan');
  await browser.close();

  // A2. Wood + Wall Mount, no material: Railing Shape visible; shape answered, Generate still waits for the material.
  ({ browser, page, logs } = await h.open({ nowMs: Date.UTC(2026, 11, 11, 16, 0) }));
  await pick(page, [['projectType', 'NewBuild'], ['scopeOfWork', 'Supply & Install'], ['jobHasTravel', 'No'], ['@count', '1'], ['jobHasStairs', 'No'], ['jobHasRailing', 'Yes'], ['railSystem', 'Wood'], ['railingType', 'WallMount']]);
  await sleep(700);
  const vis2 = await page.evaluate(() => { const st = document.getElementById('railTypeStep'); return !st.classList.contains('hidden') && st.getClientRects().length > 0; });
  check(vis2, 'Wood + Wall Mount, no material: Railing Shape visible');
  await pick(page, [['railingShape', 'Straight'], ['spindleType', 'Wood'], ['jobHasCustomMetal', 'No'], ['jobHasInteriorGlass', 'No']]);
  await sleep(900);
  g = await gate(page);
  const matShown = await page.evaluate(() => { const q = document.getElementById('qWallRailMat'); return !q.classList.contains('hidden') && q.getClientRects().length > 0; });
  check(g.off && /railing/.test(g.why) && matShown, 'everything else answered, material missing: Generate off, material still asked ("' + g.why + '")');
  await pick(page, [['wallRailMaterial', 'Wood']]);
  await sleep(900);
  g = await gate(page);
  check(!g.off, 'material picked: Generate on');
  await browser.close();

  // B. Supply only: finished and metal stairs not offered; a finished tick from before adds nothing.
  ({ browser, page, logs } = await h.open({ nowMs: Date.UTC(2026, 11, 11, 16, 0) }));
  await pick(page, [['projectType', 'NewBuild'], ['scopeOfWork', 'Supply & Install'], ['jobHasTravel', 'No'], ['@count', '1'], ['jobHasStairs', 'Yes'], ['stairGrade', 'Finished']]);
  await sleep(600);
  await pick(page, [['scopeOfWork', 'Supply Only']]);
  await sleep(800);
  const so = await page.evaluate(() => ['Finished', 'Steel'].map(v => { const r = document.querySelector('input[name="stairGrade"][value="' + v + '"]').closest('label');
    return { off: r.classList.contains('opt-off'), why: r.querySelector('.opt-desc').textContent }; }));
  check(so.every(x => x.off && /Not on Supply Only/.test(x.why)), 'finished and metal stairs not offered on Supply Only: ' + JSON.stringify(so.map(x => x.why)));
  names = await planNames(page);
  check(!names.some(n => /Finished Stair|Metal Stair/.test(n)), 'no finished or metal stair tasks on Supply Only');
  await pick(page, [['scopeOfWork', 'Supply & Install']]);
  await sleep(800);
  const back = await page.evaluate(() => !document.querySelector('input[name="stairGrade"][value="Finished"]').closest('label').classList.contains('opt-off')
    && document.querySelector('input[name="stairGrade"][value="Finished"]').checked);
  check(back, 'Supply & Install offers finished stairs again, tick kept');
  await browser.close();

  // C. Two sub-projects: the second unvisited holds Generate; interior glass is worded per sub-project.
  ({ browser, page, logs } = await h.open({ nowMs: Date.UTC(2026, 11, 11, 16, 0) }));
  await pick(page, [['projectType', 'NewBuild'], ['scopeOfWork', 'Supply & Install'], ['jobHasTravel', 'No'], ['@count', '2'],
    ['jobHasStairs', 'Yes'], ['stairGrade', 'Construction'], ['constStairType_1', 'Western'], ['constStairShape_1', 'Straight'], ['jobHasRailing', 'No'], ['jobHasCustomMetal', 'No']]);
  await sleep(900);
  const glassQ = await page.evaluate(() => { const q = document.getElementById('gateInteriorGlass'); return q.querySelector('.q-title').textContent.trim(); });
  check(/in this sub-project \(mirrors, shower glass\)\?/.test(glassQ), 'interior glass asked in a stairs-only sub-project: "' + glassQ + '"');
  await pick(page, [['jobHasInteriorGlass', 'No']]);
  await sleep(900);
  g = await gate(page);
  check(g.off && /Finish Sub-project 2 first/.test(g.why), 'Generate off while sub-project 2 is unopened: "' + g.why + '"');
  console.log(logs.filter(l => /PAGEERROR/.test(l)).join('; ') || 'no page errors');
  await browser.close();
  console.log(bad ? bad + ' failed' : 'all passed');
  process.exit(bad ? 1 : 0);
})();
