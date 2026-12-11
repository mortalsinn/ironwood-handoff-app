// Wall rail material question at 1440, dark and light; an older draft loads as Wood. node wallrail_shot.js <outdir>
const h = require('./harness');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const out = process.argv[2] || '/tmp';
const pick = (page, pairs) => page.evaluate(async (pairs) => {
  for (const [n, v] of pairs) { const i = document.querySelector(`#handoffForm input[name="${n}"][value="${v}"]`); if (i && !i.checked) i.click(); await new Promise(r => setTimeout(r, 450)); }
}, pairs);
(async () => {
  let draft = null;
  for (const theme of ['dark', 'light']) {
    const { browser, page, logs } = await h.open({ width: 1440, height: 1000 });
    if (theme === 'light') await page.evaluate(() => document.documentElement.classList.add('light'));
    await pick(page, [['projectType', 'NewBuild'], ['scopeOfWork', 'Supply & Install'], ['jobHasTravel', 'No']]);
    await page.evaluate(() => { const b = document.getElementById('subCountBox'); if (b) { b.value = '1'; b.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('subCountSet').click(); } });
    await sleep(600);
    await pick(page, [['jobHasStairs', 'No'], ['jobHasRailing', 'Yes'], ['railSystem', 'Wood'], ['railingType', 'WallMount']]);
    if (theme === 'light') await pick(page, [['wallRailMaterial', 'Metal']]);
    await sleep(700);
    const st = await page.evaluate(() => ({ q: !document.getElementById('qWallRailMat').classList.contains('hidden'),
      shapeShown: !document.getElementById('railTypeStep').classList.contains('hidden') }));
    console.log(theme, 'question shown:', st.q, '| shape step shown:', st.shapeShown);
    await page.evaluate(() => document.getElementById('qWallRailMat').scrollIntoView({ block: 'center' }));
    await sleep(300);
    await page.screenshot({ path: `${out}/wallrail-q-1440-${theme}.png` });
    if (theme === 'dark') { const d = JSON.parse(await page.evaluate(() => JSON.stringify(window.buildDraftObject()))); delete d.form.wallRailMaterial; draft = JSON.stringify(d); }
    console.log(logs.filter(l => /PAGEERROR/.test(l)).join('; ') || 'no page errors');
    await browser.close();
  }
  const { browser, page } = await h.open({ width: 1440, height: 1000, draft });
  await sleep(700);
  console.log('older draft:', await page.evaluate(() => (document.querySelector('input[name="wallRailMaterial"]:checked') || {}).value || 'none'),
              '| shape step shown:', await page.evaluate(() => !document.getElementById('railTypeStep').classList.contains('hidden')));
  await browser.close();
})();
