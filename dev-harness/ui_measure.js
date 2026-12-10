// Measures how much of the window the plan and the questions get, and counts on-screen chrome.
// node ui_measure.js [file] [WxH,...]
const h = require('./harness');
const file = process.argv[2] || undefined;
const sizes = (process.argv[3] || '1000x650,1440x900,1920x1080').split(',').map(s => s.split('x').map(Number));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const pick = (page, pairs) => page.evaluate(async (pairs) => { for (const [n, v] of pairs) { const i = n === '@' ? document.querySelector(v) : document.querySelector(`#handoffForm input[name="${n}"][value="${v}"]`); if (i) i.click(); await new Promise(r => setTimeout(r, 450)); } }, pairs);
(async () => {
  for (const [w, hh] of sizes) {
    const { browser, page } = await h.open({ file, width: w, height: hh, nowMs: Date.UTC(2026, 10, 18, 16, 0) });
    await pick(page, [['projectType', 'NewBuild'], ['scopeOfWork', 'Supply & Install'], ['jobHasTravel', 'No'], ['jobHasStairs', 'No'], ['jobHasRailing', 'Yes'], ['railSystem', 'Wood'], ['railingShape', 'Straight'], ['spindleType', 'Wood'], ['jobHasCustomMetal', 'No'], ['jobHasInteriorGlass', 'No']]);
    await sleep(800);
    const m = await page.evaluate((process_env_odd) => {
      const list = document.getElementById('projectPreviewList'); const sc = list.parentElement;
      const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
      const all = [...document.querySelectorAll('#appContainer *')].filter(vis);
      const borders = all.filter(e => { const cs = getComputedStyle(e); return ['Top', 'Right', 'Bottom', 'Left'].some(s => parseFloat(cs['border' + s + 'Width']) > 0 && cs['border' + s + 'Style'] !== 'none' && !/rgba\(\d+, \d+, \d+, 0\)/.test(cs['border' + s + 'Color'])); }).length;
      const sizes = new Set(all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(e => getComputedStyle(e).fontSize));
      const buttons = all.filter(e => e.matches('button, select, input:not([type=hidden]), [contenteditable=true]')).length;
      const upper = all.filter(e => getComputedStyle(e).textTransform === 'uppercase' && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).length;
      const odd = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !['12px', '13px', '15px'].includes(getComputedStyle(e).fontSize)).map(e => getComputedStyle(e).fontSize + ' ' + e.tagName + '#' + e.id + '.' + [...e.classList].slice(0, 3).join('.') + ' "' + e.textContent.trim().slice(0, 24) + '"');
      const sections = [...list.querySelectorAll(':scope > div')].filter(vis).length;
      return { sections, odd: process_env_odd ? odd : odd.length, planViewH: sc.clientHeight, planVisibleTasks: [...list.querySelectorAll('li')].filter(vis).length, formViewH: document.getElementById('leftPanel').clientHeight, bordered: borders, fontSizes: [...sizes].sort().join(' '), controls: buttons, uppercase: upper };
    }, !!process.env.ODD);
    console.log(w + 'x' + hh, JSON.stringify(m, null, process.env.ODD ? 1 : 0));
    await browser.close();
  }
})();
