// Left question pane screenshots: mid-flow (a renovation with 2 sub-projects, railing system answered, shape open)
// and the wall rail material question open. node left_shots.js <outdir> [file] [WxH,...]
const h = require('./harness');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const out = process.argv[2] || '/tmp/left';
const file = process.argv[3] || undefined;
const sizes = (process.argv[4] || '1000x650,1440x900,2400x1250').split(',').map(s => s.split('x').map(Number));
fs.mkdirSync(out, { recursive: true });
const pick = (page, pairs) => page.evaluate(async (pairs) => {
  for (const [n, v] of pairs) { const i = n === '@' ? document.querySelector(v) : document.querySelector(`#handoffForm input[name="${n}"][value="${v}"]`); if (i && !i.checked) i.click(); await new Promise(r => setTimeout(r, 450)); }
}, pairs);
const MID = [['projectType', 'Renovation'], ['scopeOfWork', 'Supply & Install'], ['siteProtection', 'Yes'], ['demoRailsDemo', 'Yes'], ['@', '#demoContinue'], ['jobHasTravel', 'No']];
const shot = async (page, name) => {
  const el = await page.$('#leftPanel');
  await el.screenshot({ path: `${out}/${name}.png` });
};
(async () => {
  for (const [w, hh] of sizes) for (const theme of ['dark', 'light']) {
    const tag = `${w}x${hh}-${theme}`;
    // Mid-flow: job questions answered, 2 sub-projects, railing system answered, shape open.
    let { browser, page, logs } = await h.open({ file, width: w, height: hh, nowMs: Date.UTC(2026, 11, 11, 16, 0) });
    await page.evaluate((t) => document.documentElement.classList.toggle('light', t === 'light'), theme);
    await pick(page, MID);
    await page.evaluate(() => { const b = document.getElementById('subCountBox'); b.value = '2'; b.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('subCountSet').click(); });
    await sleep(700);
    await pick(page, [['jobHasStairs', 'No'], ['jobHasRailing', 'Yes'], ['railSystem', 'Wood']]);
    await sleep(800);
    await page.evaluate(() => { const l = document.getElementById('leftPanel'); l.scrollTop = 0; });
    await sleep(300);
    await shot(page, tag + '-midflow');
    console.log(tag, 'midflow', logs.filter(l => /PAGEERROR/.test(l)).join('; '));
    await browser.close();
    // Short choices: the demolition grid open after site protection, then a stair card open.
    ({ browser, page, logs } = await h.open({ file, width: w, height: hh, nowMs: Date.UTC(2026, 11, 11, 16, 0) }));
    await page.evaluate((t) => document.documentElement.classList.toggle('light', t === 'light'), theme);
    await pick(page, [['projectType', 'Renovation'], ['scopeOfWork', 'Supply & Install'], ['siteProtection', 'Yes'], ['demoRailsDemo', 'Yes']]);
    await sleep(600);
    await page.evaluate(() => { const l = document.getElementById('leftPanel'); l.scrollTop = 0; });
    await sleep(300);
    await shot(page, tag + '-choices');
    await browser.close();
    ({ browser, page, logs } = await h.open({ file, width: w, height: hh, nowMs: Date.UTC(2026, 11, 11, 16, 0) }));
    await page.evaluate((t) => document.documentElement.classList.toggle('light', t === 'light'), theme);
    await pick(page, [['projectType', 'NewBuild'], ['scopeOfWork', 'Supply & Install'], ['jobHasTravel', 'No']]);
    await page.evaluate(() => { const b = document.getElementById('subCountBox'); if (b) { b.value = '1'; b.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('subCountSet').click(); } });
    await sleep(600);
    await pick(page, [['jobHasStairs', 'Yes'], ['stairGrade', 'Finished'], ['finStairType_1', 'Western']]);
    await sleep(800);
    await page.evaluate(() => { const q = document.getElementById('secFinStairs'); if (q) q.scrollIntoView({ block: 'start' }); });
    await sleep(300);
    await shot(page, tag + '-stairs');
    await browser.close();
    // Wall rail material open (no material picked yet).
    ({ browser, page, logs } = await h.open({ file, width: w, height: hh, nowMs: Date.UTC(2026, 11, 11, 16, 0) }));
    await page.evaluate((t) => document.documentElement.classList.toggle('light', t === 'light'), theme);
    await pick(page, [['projectType', 'NewBuild'], ['scopeOfWork', 'Supply & Install'], ['jobHasTravel', 'No']]);
    await page.evaluate(() => { const b = document.getElementById('subCountBox'); if (b) { b.value = '1'; b.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('subCountSet').click(); } });
    await sleep(600);
    await pick(page, [['jobHasStairs', 'No'], ['jobHasRailing', 'Yes'], ['railSystem', 'Wood'], ['railingType', 'WallMount']]);
    await sleep(800);
    await page.evaluate(() => { const q = document.getElementById('qWallRailMat'); if (q) q.scrollIntoView({ block: 'center' }); });
    await sleep(300);
    await shot(page, tag + '-wallrail');
    const m = await page.evaluate(() => ({ hscroll: document.documentElement.scrollWidth > innerWidth + 1 || document.getElementById('leftPanel').scrollWidth > document.getElementById('leftPanel').clientWidth + 1 }));
    console.log(tag, 'wallrail', JSON.stringify(m), logs.filter(l => /PAGEERROR/.test(l)).join('; '));
    await browser.close();
  }
})();
