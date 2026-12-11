// UI screenshots of a realistic filled job (renovation, 2 sub-projects: finished stair + railing, then a
// railing; notes and tags) at popup, 1440, 1920 and 390, light and dark. node ui_shots.js <outdir> [file] [sizes]
// sizes: comma list of WxH (default 1000x650,1440x900,1920x1080,390x844).
const h = require('./harness');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const out = process.argv[2] || '/tmp/ui';
const file = process.argv[3] || undefined;
const sizes = (process.argv[4] || '1000x650,1440x900,1920x1080,390x844').split(',').map(s => s.split('x').map(Number));
fs.mkdirSync(out, { recursive: true });
const pick = (page, pairs) => page.evaluate(async (pairs) => {
  for (const [n, v] of pairs) { const i = n === '@' ? document.querySelector(v) : document.querySelector(`#handoffForm input[name="${n}"][value="${v}"]`); if (i) i.click(); await new Promise(r => setTimeout(r, 450)); }
}, pairs);
const setDate = (page, id, iso) => page.evaluate((id, v) => { const i = document.getElementById(id); i.value = v; i.dispatchEvent(new Event('change', { bubbles: true })); }, id, iso);
const RENO = [['projectType', 'Renovation'], ['scopeOfWork', 'Supply & Install'], ['siteProtection', 'Yes'], ['demoRailsDemo', 'Yes'], ['demoRailsDisp', 'Yes'], ['@', '#demoContinue'], ['jobHasTravel', 'No']];
const STAIRRAIL = [['jobHasStairs', 'Yes'], ['stairGrade', 'Finished'], ['finStairType_1', 'Western'], ['finStairShape_1', 'Straight'], ['finRise_1', 'Closed'], ['finCustomTreads_1', 'Yes'], ['jobHasRailing', 'Yes'], ['railSystem', 'Wood'], ['railingShape', 'Straight'], ['spindleType', 'Wood'], ['jobHasCustomMetal', 'No'], ['jobHasInteriorGlass', 'No']];
const RAIL = [['jobHasStairs', 'No'], ['jobHasRailing', 'Yes'], ['railSystem', 'Wood'], ['railingShape', 'Straight'], ['spindleType', 'Wood'], ['jobHasCustomMetal', 'No'], ['jobHasInteriorGlass', 'No']];
const TAGS = [{ id: '1', name: 'Rail', color_class: 'bg-tag1' }, { id: '2', name: 'Priority', color_class: 'bg-tag2' }, { id: '3', name: 'Oak', color_class: 'bg-tag5' }];
const deal = { id: '9001', Deal_Name: 'Hendricks - RAIL + STAIR - 412 Elbow Dr SW', Stage: 'Closed Won', Owner: { name: 'Sam Sales', email: 'sam@example.test' }, Account_Name: { name: 'Hendricks' } };
// Builds the job once and returns two drafts (sub-project 2 mid-way, and every question answered), so
// every size starts from the same filled form.
const build = async () => {
  const { browser, page, logs } = await h.open({ file, width: 1440, height: 900, nowMs: Date.UTC(2026, 10, 18, 16, 0), stub: { dealId: '9001', deal, tags: TAGS } });
  await page.evaluate(() => { const t = document.querySelector('#notesContainer textarea'); t.value = 'Customer wants the oak sample before staining. Gate code 4411.'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  await pick(page, RENO);
  await page.evaluate(() => { const b = document.getElementById('subCountBox'); b.value = '2'; b.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('subCountSet').click(); });
  await sleep(700);
  await pick(page, STAIRRAIL);
  await setDate(page, 'preferredInstall', '2027-01-22');
  await sleep(800);
  await page.evaluate(async () => { for (const n of ['Priority', 'Oak']) { const b = [...document.querySelectorAll('#tagQuickPicks button, #tagQuickPicks span')].find(x => x.textContent.trim().startsWith(n)); if (b) { b.click(); await new Promise(r => setTimeout(r, 300)); } } });
  await sleep(1500);
  await page.evaluate(() => window.openSubProject(1)); await sleep(4500);
  await pick(page, RAIL.slice(0, 4)); await sleep(800);
  const midway = await page.evaluate(() => JSON.stringify(window.buildDraftObject()));
  await pick(page, RAIL.slice(4)); await setDate(page, 'prefStart', '2027-01-11'); await setDate(page, 'preferredInstall', '2027-02-05'); await sleep(900);
  const done = await page.evaluate(() => JSON.stringify(window.buildDraftObject()));
  const errs = logs.filter(l => /PAGEERROR/.test(l));
  await browser.close();
  return { midway, done, errs };
};
const shoot = async (w, hh, theme, draft, name, extra) => {
  const { browser, page, logs } = await h.open({ file, width: w, height: hh, draft, nowMs: Date.UTC(2026, 10, 18, 16, 0), stub: { dealId: '9001', deal, tags: TAGS } });
  await page.evaluate((t) => { document.documentElement.classList.toggle('light', t === 'light'); }, theme);
  await sleep(900);
  const tag = `${w}x${hh}-${theme}`;
  await page.screenshot({ path: `${out}/${tag}-${name}.png` });
  if (extra) await extra(page, tag);
  const m = await page.evaluate(() => ({ hscroll: document.documentElement.scrollWidth > innerWidth + 1 }));
  console.log(tag, name, JSON.stringify(m), logs.filter(l => /PAGEERROR/.test(l)).join('; '));
  await browser.close();
};
(async () => {
  const { midway, done, errs } = await build();
  if (errs.length) console.log('build errors:', errs.join('; '));
  for (const [w, hh] of sizes) {
    for (const theme of ['dark', 'light']) {
      await shoot(w, hh, theme, midway, '1-midway');
      await shoot(w, hh, theme, done, '2-done', async (page, tag) => {
        await page.evaluate(() => { const l = document.getElementById('leftPanel'); if (l) l.scrollTop = l.scrollHeight; window.scrollTo(0, document.body.scrollHeight); });
        await sleep(400);
        await page.screenshot({ path: `${out}/${tag}-3-bottom.png` });
        if (w < 768) {
          // Phone: the plan sits under the questions.
          await page.evaluate(() => { const r = document.getElementById('rightPanel'); if (r) r.scrollIntoView({ block: 'start' }); });
          await sleep(300);
          await page.screenshot({ path: `${out}/${tag}-4-plan.png` });
        }
        if (w >= 1000) {
          // Two sections open, the pointer on a task (duration box shows), Add a section open.
          await page.evaluate(() => { const l = document.getElementById('leftPanel'); if (l) l.scrollTop = 0; document.querySelectorAll('#projectPreviewList > div').forEach((b, i) => { if (i < 2) { const c = b.querySelector('.blk-chev'); if (c) c.click(); } }); const o = document.getElementById('addBlockOpen'); if (o) o.click(); });
          await sleep(500);
          const li = await page.$('#projectPreviewList > div li');
          if (li) await li.hover();
          await sleep(300);
          await page.screenshot({ path: `${out}/${tag}-4-open.png` });
          const more = await page.$('#moreBtn');
          if (more) { await more.click(); await sleep(300); await page.screenshot({ path: `${out}/${tag}-5-menu.png` }); await page.keyboard.press('Escape'); await sleep(200); }
          await page.evaluate(() => { const b = document.getElementById('milestoneBtn'); if (b) b.click(); }); await sleep(900);
          await page.screenshot({ path: `${out}/${tag}-6-timeline.png` });
          await page.keyboard.press('Escape'); await sleep(300);
          await page.evaluate(() => { const o = document.getElementById('milestoneOverlay'); if (o) o.classList.add('hidden'); });
          // The answered list opened.
          await page.evaluate(() => { const b = document.getElementById('answeredBar'); const l = document.getElementById('leftPanel'); if (b && /show/i.test(b.textContent)) b.click(); if (l) l.scrollTop = 0; });
          await sleep(600);
          await page.screenshot({ path: `${out}/${tag}-7-answered.png` });
          // Generate, through the check window when it opens, to the success screen.
          await page.evaluate(() => document.getElementById('saveBtn').click()); await sleep(2500);
          await page.evaluate(() => { const o = document.getElementById('schedCheckOverlay'); if (o && !o.classList.contains('hidden')) { const q = o.querySelector('[data-sc="squeeze"]:not(.hidden)') || o.querySelector('[data-sc="planned"]'); if (q) q.click(); } });
          await sleep(3500);
          await page.screenshot({ path: `${out}/${tag}-8-success.png` });
        }
      });
    }
  }
})();
