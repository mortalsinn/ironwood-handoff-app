// Every function of the Service form, clicked through as a person would, in the Deal pop-up size (740 x 640).
// Answers, boxes that open, owners, the schedule (Jeff's 4 h case), Create, the Created lock, SERVICE 2,
// Reset, Print on one letter page, and no page errors. node dev-harness/service_full.js
const h = require('./harness');
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const FILE = process.env.SVCFILE || path.join(__dirname, '..', 'service.html');
const DEAL = { id: '9001', Deal_Name: 'Madison Vercammen - STAIR & RAIL - 12 Test St SW', Stage: 'Closed Won', Owner: { name: 'Sam Sales', email: 'sam@example.test', id: 'u9' },
  Account_Name: { name: 'Madison Vercammen', id: 'a1' }, Contact_Name: { name: 'Madison Vercammen', id: 'c1' } };
const NOW = Date.UTC(2026, 11, 15, 18, 0);
let bad = 0;
const check = (ok, msg) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + msg); };
const click = (page, n, v) => page.evaluate((n, v) => { const i = document.querySelector('input[name="' + n + '"][value="' + v + '"]'); i.click(); }, n, v);
const type = (page, id, v) => page.evaluate((id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, id, v);
const shown = (page, id) => page.evaluate((id) => { const e = document.getElementById(id); return !!e && !e.classList.contains('hidden') && e.getClientRects().length > 0; }, id);
const owner = (page, id) => page.evaluate((id) => { const s = document.getElementById(id); return s.options[s.selectedIndex] ? s.options[s.selectedIndex].text : ''; }, id);
const pickDate = async (page, id, iso) => {
  await page.evaluate((id) => document.querySelector('.date-wrap[data-date="' + id + '"] .pref-btn').click(), id);
  for (let i = 0; i < 24; i++) {
    const done = await page.evaluate((id, iso) => {
      const cal = document.querySelector('.date-wrap[data-date="' + id + '"] .pref-cal');
      const b = cal.querySelector('[data-day="' + iso + '"]');
      if (b) { b.click(); return true; }
      const first = cal.querySelector('[data-day]').getAttribute('data-day');
      cal.querySelector('[data-nav="' + (iso < first ? -1 : 1) + '"]').click();
      return false;
    }, id, iso);
    if (done) break;
  }
  await sleep(150);
};
const planRows = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#planTasks .plan-task')).map(r => ({
  name: r.querySelector('.pt-name').textContent, len: r.querySelector('.pt-len').textContent, when: r.querySelector('.pt-when').textContent })));
const footer = (page) => page.evaluate(() => ({ msg: document.getElementById('ftrMsg').textContent, off: document.getElementById('createBtn').disabled, btn: document.getElementById('createBtn').textContent.trim() }));

(async () => {
  const { browser, page, logs } = await h.open({ file: FILE, width: 740, height: 640, nowMs: NOW, stub: { dealId: '9001', deal: DEAL } });
  await sleep(700);

  // Filled from the Deal
  const pre = await page.evaluate(() => ['contactName', 'contactPhone', 'siteAddress', 'reported'].map(id => document.getElementById(id).value));
  check(pre[0] === 'Madison Vercammen' && pre[2] === '12 Test St SW' && pre[3] === '2026-12-15', 'filled from the Deal: ' + pre.join(' | '));

  // Required list and Create off
  let ft = await footer(page);
  check(ft.off && /Reported by/.test(ft.msg) && /What needs doing/.test(ft.msg) && /Preferred service date/.test(ft.msg), 'Create off, required list: ' + ft.msg);

  // Each item in the required list is a link to its question
  const links = await page.evaluate(() => Array.from(document.querySelectorAll('#ftrMsg .ftr-jump')).map(b => b.dataset.go));
  check(links.length >= 6 && links.indexOf('What needs doing') !== -1, 'required list items are links: ' + links.join(', '));
  for (const [go, want] of [['What needs doing', 'work'], ['Crew size', 'crew'], ['Preferred service date', 'svcDateBtn'], ['Reported by', 'reportedBy']]) {
    await page.evaluate((go) => document.querySelector('#ftrMsg .ftr-jump[data-go="' + go + '"]').click(), go);
    await sleep(900);
    const got = await page.evaluate(() => { const a = document.activeElement; const r = a.getBoundingClientRect(); const main = document.querySelector('.svc-main').getBoundingClientRect();
      return { id: a.id || a.name, inView: r.top >= main.top - 1 && r.bottom <= main.bottom + 1 }; });
    check(got.id === want && got.inView, 'link "' + go + '" scrolls to and focuses its question (' + got.id + ', in view ' + got.inView + ')');
  }

  // Notes boxes open under Reported by, Likely cause and Billing, with an example for the answer picked
  for (const [n, v, box, hintRe] of [['reportedBy', 'Builder', 'reportedByNotesBox', /caller/i], ['cause', 'Wear', 'causeNotesBox', /worn/i], ['billing', 'Charge', 'billingNotesBox', /PO number/]]) {
    check(!(await shown(page, box)), n + ' notes hidden before a choice');
    await click(page, n, v); await sleep(100);
    const ph = await page.evaluate((b) => document.querySelector('#' + b + ' input').placeholder, box);
    check(await shown(page, box) && hintRe.test(ph), n + ' notes open with an example: "' + ph + '"');
  }
  await click(page, 'cause', 'Other trades'); await sleep(80);
  check(/Drywaller/.test(await page.evaluate(() => document.getElementById('causeNotes').placeholder)), 'cause example follows the answer');
  // Caller details come from the Deal for a customer or builder, with a note to confirm
  await click(page, 'reportedBy', 'Customer'); await sleep(100);
  let cd = await page.evaluate(() => [document.getElementById('reportedByNotes').value, !document.getElementById('callerNote').classList.contains('hidden')]);
  check(cd[0] === 'Madison Vercammen, 403-555-0142' && cd[1], 'Customer: caller filled from the Deal, "confirm or change" shown: ' + cd[0]);
  await click(page, 'reportedBy', 'Ironwood staff'); await sleep(100);
  cd = await page.evaluate(() => [document.getElementById('reportedByNotes').value, !document.getElementById('callerNote').classList.contains('hidden')]);
  check(cd[0] === '' && !cd[1], 'Ironwood staff: the Deal fill is taken back out');
  await click(page, 'reportedBy', 'Builder'); await sleep(100);
  await type(page, 'reportedByNotes', 'Sam, Brookfield site super, 403-555-0100');
  await click(page, 'reportedBy', 'Customer'); await sleep(100); await click(page, 'reportedBy', 'Builder'); await sleep(100);
  cd = await page.evaluate(() => [document.getElementById('reportedByNotes').value, !document.getElementById('callerNote').classList.contains('hidden')]);
  check(cd[0] === 'Sam, Brookfield site super, 403-555-0100' && !cd[1], 'a typed caller is kept when the answer changes, note hidden');
  await type(page, 'causeNotes', 'Drywaller dented two spindles');
  await type(page, 'billingNotes', 'PO 4471');
  // Estimate: a charged service lists the Deal's Books estimates to link one
  await sleep(300);
  const est = await page.evaluate(() => ({ shown: !document.getElementById('estBox').classList.contains('hidden'),
    opts: Array.from(document.querySelectorAll('#estList .choice')).map(l => l.textContent.trim()), href: document.getElementById('estNew').href }));
  check(est.shown && est.opts.length === 2 && /EST-003518 · Fri, Dec 11 · \$7,261\.44 · Draft/.test(est.opts[1]) && /quotes\/new\?customer_id=2729689000031255201/.test(est.href), 'estimates listed for a charged service: ' + est.opts.join(' | '));
  await page.evaluate(() => document.querySelector('#estList input[value="2729689000031323018"]').click()); await sleep(100);

  // What needs service: materials show once a part is picked; the owner follows the parts
  const pick = (name, mat) => page.evaluate((name, mat) => { const row = document.querySelector('.part[data-part="' + name + '"]');
    const box = row.querySelector('input[name="part"]'); if (mat === null) { box.click(); return; } if (!box.checked) box.click();
    if (mat) row.querySelector('.mats input[value="' + mat + '"]').click(); }, name, mat);
  const matsShown = (name) => page.evaluate((name) => { const m = document.querySelector('.part[data-part="' + name + '"] .mats'); return !!m && !m.classList.contains('hidden'); }, name);
  check(!(await matsShown('Spindles')), 'materials hidden until the part is picked');
  // Railing type: full metal starts each part as Metal and makes Jeffery the owner
  await click(page, 'railType', 'Full metal railing'); await sleep(80);
  await pick('Handrail', ''); await sleep(80);
  const hm = await page.evaluate(() => (document.querySelector('.part[data-part="Handrail"] .mats input:checked') || {}).value);
  check(hm === 'Metal' && await owner(page, 'ownService') === 'Jeffery Chan', 'full metal railing: handrail starts Metal, owner Jeffery (' + hm + ')');
  await pick('Handrail', null);
  await click(page, 'railType', 'Wood railing'); await sleep(80);
  await pick('Spindles', ''); await sleep(80);
  check(await matsShown('Spindles'), 'Spindles picked: Wood / Metal show');
  ft = await footer(page);
  check(/Spindles material/.test(ft.msg), 'a part without its material is listed as required: ' + ft.msg);
  await pick('Spindles', 'Metal'); await sleep(80);
  check(await owner(page, 'ownService') === 'Joel Brandt', 'metal spindles only: Joel (they go in wood railings too)');
  await pick('Handrail', 'Metal'); await sleep(80);
  check(await owner(page, 'ownService') === 'Joel Brandt', 'railing type Wood: Joel, even with a metal handrail');
  await pick('Handrail', 'Wood'); await sleep(80);
  check(await owner(page, 'ownService') === 'Joel Brandt', 'wood handrail, metal spindles: Joel');
  await pick('Handrail', null); await pick('Spindles', null); await pick('Treads, risers or stringers', ''); await sleep(80);
  check(await owner(page, 'ownService') === 'Thomas Reid', 'stair parts only: Tom');
  check(!(await matsShown('Spindles')), 'unpicking a part hides its materials');
  await pick('Spindles', 'Metal'); await pick('Other', ''); await sleep(80);
  check(await page.evaluate(() => !document.getElementById('partOther').classList.contains('hidden')), 'Other opens its Which part box');
  check(/Other part/.test((await footer(page)).msg), 'Other part is required once Other is picked');
  await type(page, 'partOther', 'Newel cap');
  check(await owner(page, 'ownService') === 'Joel Brandt', 'stairs and railing parts: Joel');

  // Other boxes
  await click(page, 'area', 'Main stair'); await click(page, 'area', 'Upper railing'); await sleep(80);
  const areas = await page.evaluate(() => Array.from(document.querySelectorAll('input[name="area"]:checked')).map(i => i.value));
  check(JSON.stringify(areas) === '["Main stair","Upper railing"]', 'several areas can be picked: ' + areas.join(', '));
  await click(page, 'area', 'Main stair'); await click(page, 'area', 'Upper railing'); await sleep(80);
  await click(page, 'area', 'Other'); await sleep(80);
  check(await shown(page, 'areaOtherBox'), 'Area: Other opens its box');
  await type(page, 'areaOther', 'Loft landing');

  // Materials
  check(!(await shown(page, 'matBox')), 'materials box closed on No (the default)');
  await click(page, 'materials', 'Yes'); await sleep(80);
  check(await shown(page, 'matBox'), 'materials box opens on Yes');
  await type(page, 'materialList', '2 oak spindles'); await click(page, 'materialFrom', 'Wood shop');

  // Labour checks
  await type(page, 'crew', '1.5'); await type(page, 'hours', '0.1'); await sleep(80);
  const errs = await page.evaluate(() => [document.getElementById('crewErr').textContent, document.getElementById('hoursErr').textContent]);
  check(/whole number/.test(errs[0]) && /quarter hours/.test(errs[1]), 'crew and hours checked under each field');
  await type(page, 'crew', '1'); await type(page, 'hours', '4');
  await type(page, 'work', 'Two spindles dented on the upper landing. Replace and stain to match.');

  // Jeff's case: 4 h on Wed Dec 30
  await pickDate(page, 'svcDate', '2026-12-30');
  let rows = await planRows(page);
  const work = rows.find(r => /Perform Service Work/.test(r.name));
  check(work && work.len === '4 h' && /Wed, Dec 30, 8:00 AM to Wed, Dec 30, 12:00 PM/.test(work.when), 'Perform Service Work is 4 h on Dec 30: ' + (work && work.len + ' ' + work.when));
  const lens = rows.map(r => r.len);
  check(JSON.stringify(lens) === '["2 days","4 h","1 day","2 h"]', 'every task at its own length (materials 2 days, work 4 h, follow-up 1 day, invoice 2 h): ' + rows.map(r => r.name + ' ' + r.len).join(' | '));
  const mat = rows[0].when, fu = rows[2].when;
  check(/Thu, Dec 24, 8:00 AM to Tue, Dec 29, 5:00 PM/.test(mat), 'materials finish the working day before the service: ' + mat);
  check(/Thu, Dec 31, 8:00 AM to Thu, Dec 31, 5:00 PM/.test(fu), 'follow-up the next whole working day: ' + fu);
  check(rows.every(r => !/:\d[1-46-9] [AP]M|:[0-5][1-46-9] [AP]M/.test(r.when) && !/:(0[1-9]|1[0-46-9]|2[0-46-9]|3[1-46-9]|4[0-46-9]|5[0-9]) [AP]M/.test(r.when)), 'every time on the quarter hour');
  check(JSON.stringify(rows.map(r => r.name.replace(/ \(.*/, ''))) === '["Order/Manufacture Materials","Perform Service Work","Follow Up with Customer","Send Final Invoice"]', 'tasks: ' + rows.map(r => r.name).join(' | '));
  const fit = await page.evaluate(() => document.getElementById('planFit').textContent);
  check(/Perform Service Work: Wed, Dec 30, 8:00 AM to 12:00 PM/.test(fit), 'plan states the service time: ' + fit);

  // A weekend date says so
  await pickDate(page, 'svcDate', '2026-12-19');
  check(/Sat, Dec 19 is a weekend/.test(await page.evaluate(() => document.getElementById('planFit').textContent)), 'weekend date explained');
  await pickDate(page, 'svcDate', '2026-12-30');

  ft = await footer(page);
  check(!ft.off && ft.msg === '', 'Create on once everything is answered' + (ft.msg ? ': ' + ft.msg : ''));

  // Overlaps at the pop-up size
  const overl = await page.evaluate(() => { const els = Array.from(document.querySelectorAll('#svcForm .choice, #svcForm input:not([type=hidden]):not([type=radio]):not([type=checkbox]), #svcForm textarea, #svcForm select')).filter(e => e.getClientRects().length);
    let n = 0; for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i].getBoundingClientRect(), b = els[j].getBoundingClientRect();
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) n++; } return n; });
  check(overl === 0, 'no controls overlap at 740 x 640 (' + overl + ')');
  check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'no sideways scroll');

  // Print: one letter page with the notes
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'svcfull-'));
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await page.emulateMediaType('print');
  const pdf = path.join(tmp, 'print.pdf');
  await page.pdf({ path: pdf, format: 'letter', printBackground: true, preferCSSPageSize: true });
  const pages = execFileSync('pdfinfo', [pdf]).toString().match(/Pages:\s+(\d+)/)[1];
  const txt = execFileSync('pdftotext', [pdf, '-']).toString();
  check(pages === '1', 'Print fits one letter page (' + pages + ')');
  check(/PO 4471/.test(txt) && /Drywaller dented/.test(txt) && /Newel cap/.test(txt) && /Loft landing/.test(txt), 'Print carries the notes and the parts');
  await page.emulateMediaType('screen');
  if (process.env.SHOTS) fs.copyFileSync(pdf, path.join(process.env.SHOTS, 'service-print.pdf'));

  // All or nothing: a failure before the project exists leaves nothing behind; the card says why.
  const failCard = () => page.evaluate(() => ({ shown: !document.getElementById('spOverlay').classList.contains('hidden') && !document.getElementById('spErr').classList.contains('hidden'),
    title: document.getElementById('spTitle').textContent, text: document.getElementById('spErrText').textContent, retry: document.getElementById('spRetry').textContent,
    sr: Object.keys(window.__SR || {}).length, att: (window.__ATTACH || []).length, pending: Object.keys(localStorage).filter(k => /service_pending/.test(k)).length }));
  const waitFail = () => page.waitForFunction(() => !document.getElementById('spErr').classList.contains('hidden'), { timeout: 60000 }).catch(() => {});
  // a. The function answers Error: the record, its PDF and the Deal PDF are removed.
  await page.evaluate(() => { window.__EXEC = 'Error: Could not create Zoho Project.'; document.getElementById('createBtn').click(); });
  await waitFail();
  let fc = await failCard();
  check(fc.shown && fc.title === 'Service project not created' && /Zoho Projects did not create the project: Could not create Zoho Project\. Nothing was created\.$/.test(fc.text) && fc.retry === 'Try again',
    'function error: red card "Service project not created", reason shown: ' + fc.text);
  check(fc.sr === 0 && fc.att === 0 && fc.pending === 0 && (await page.evaluate(() => (window.__DELETED || []).length)) === 1, 'function error: record, record PDF and Deal PDF removed (' + JSON.stringify(fc) + ')');
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'svc-fail-card.png') });
  await page.keyboard.press('Escape'); await sleep(150);
  const fft = await footer(page);
  check(!fft.off && fft.btn === 'Create Service Project' && /Nothing was created/.test(fft.msg) && await page.evaluate(() => document.getElementById('spOverlay').classList.contains('hidden')),
    'Escape closes the card; the reason stays in the footer and Create is on');
  check(await page.evaluate(() => !!window.ZOHO && !window.__ZLOG.some(x => x[0] === 'popupClose')), 'Escape on the card does not close the pop-up');
  // b. The Deal PDF fails: nothing made; Try again with a partial project answer: the card says not finished, record kept.
  await page.evaluate(() => { window.__EXEC = undefined; window.__ATTACH_FAIL = 'Deals'; document.getElementById('createBtn').click(); });
  await waitFail();
  fc = await failCard();
  check(fc.title === 'Service project not created' && /^The service sheet PDF was not saved: Upload refused\. Nothing was created\.$/.test(fc.text) && fc.sr === 0 && fc.att === 0,
    'PDF failure: nothing created, record removed: ' + fc.text);
  check(!(await page.evaluate(() => window.__ZLOG.some(x => x[0] === 'execute' && x[1] === 'create_handoff_tasks' && window.__EXEC_SEEN))), 'PDF failure: the project function never ran');
  const execBefore = await page.evaluate(() => window.__ZLOG.filter(x => x[0] === 'execute' && x[1] === 'create_handoff_tasks').length);
  await page.evaluate(() => { window.__ATTACH_FAIL = null; window.__EXEC = 'Warning: The project is in Zoho Projects, but 1 task(s) could not be created: [Service] Send Final Invoice.'; document.getElementById('spRetry').click(); });
  await page.waitForFunction(() => /not finished/.test(document.getElementById('spTitle').textContent), { timeout: 60000 }).catch(() => {});
  fc = await failCard();
  check(fc.title === 'Service project not finished' && /^The project was created\. 1 task was not added: Send Final Invoice\. Create again finishes it; nothing is duplicated\.$/.test(fc.text) && fc.retry === 'Create again' && fc.sr === 1 && fc.att === 2 && fc.pending === 1,
    'Try again ran Create; a partial project keeps the record and PDFs: ' + JSON.stringify(fc));
  check((await page.evaluate(() => window.__ZLOG.filter(x => x[0] === 'execute' && x[1] === 'create_handoff_tasks').length)) === execBefore + 1, 'Try again called the function once');
  await page.click('#spClose'); await sleep(150);
  // c. No answer and the function never reached the project: nothing made (after following its progress).
  await page.evaluate(() => { localStorage.removeItem(Object.keys(localStorage).find(k => /service_pending/.test(k))); window.__SR = {}; window.__ATTACH = []; window.__DELETED = [];
    window.__EXEC = 'throw'; window.__PROG = { stage: 1, done: 0, total: 12 }; document.getElementById('createBtn').click(); });
  await waitFail();
  fc = await failCard();
  check(fc.title === 'Service project not created' && /^Zoho Projects did not create the project: Timeout\. Nothing was created\.$/.test(fc.text) && fc.sr === 0 && fc.att === 0,
    'no answer, stage 1 only: nothing created: ' + fc.text);
  await page.click('#spClose'); await sleep(150);
  await page.evaluate(() => { window.__EXEC = undefined; window.__PROG = null; window.__SR = {}; window.__ATTACH = []; window.__ATT_N = 0; window.__LAST_RECORD = null; });

  // Create
  await page.evaluate(() => { window.__LAST_PAYLOAD = null; document.getElementById('createBtn').click(); });
  await page.waitForFunction(() => /Created/.test(document.getElementById('createBtn').textContent), { timeout: 20000 }).catch(() => {});
  await sleep(300);
  const res = await page.evaluate(() => ({ p: window.__LAST_PAYLOAD, rec: window.__LAST_RECORD, msg: document.getElementById('ftrMsg').textContent, btn: document.getElementById('createBtn').textContent.trim(), off: document.getElementById('createBtn').disabled }));
  const p = res.p || {}, rec = res.rec || {};
  check(p.project_name === 'SERVICE - Madison Vercammen - STAIR & RAIL - 12 Test St SW', 'project name ' + p.project_name);
  check(p.project_group === 'Service' && p.job_address === '12 Test St SW', 'Service group and site address sent');
  check(p.sheet_file === 'SERVICE - Madison Vercammen - STAIR & RAIL - 12 Test St SW.pdf', 'sheet file name sent for the last upload: ' + p.sheet_file);
  check(p.accounting_email && p.accounting_email.subject === 'Charged service created: SERVICE - Madison Vercammen - STAIR & RAIL - 12 Test St SW'
    && /EST-003518, \$7,261\.44 \(Draft\)/.test(p.accounting_email.html) && /PO 4471/.test(p.accounting_email.html) && /Jeffery Chan/.test(p.accounting_email.html), 'charged: accounting heads-up in the payload');
  if (process.env.SHOTS && p.accounting_email) fs.writeFileSync(path.join(process.env.SHOTS, 'acct-email.html'), '<meta charset="utf-8"><body style="font-family:Arial;max-width:640px;margin:24px">' + p.accounting_email.html.replace('__PROJECT_LINK__', '#') + '</body>');
  const pw = (p.ordered_tasks || []).find(t => /Perform Service Work/.test(t.name)) || {};
  check(pw.start_date === '12-30-2026' && pw.end_date === '12-30-2026' && pw.start_time === '08:00' && pw.end_time === '12:00', 'Zoho task: Perform Service Work Dec 30 8:00 AM to 12:00 PM (' + [pw.start_date, pw.start_time, pw.end_date, pw.end_time].join(' ') + ')');
  check(Math.abs((pw.days || 0) - 4 / 9) < 0.01, 'Zoho task length 4 h (' + pw.days + ' days)');
  check(p.project_owner === '1003' && (p.ordered_tasks || []).filter(t => !/Invoice/.test(t.name)).every(t => t.person_responsible === '1003'), 'Joel owns the project and the service tasks');
  check(((p.ordered_tasks || []).find(t => /Invoice/.test(t.name)) || {}).person_responsible === '1004', 'Jeffery owns the invoice');
  check(/Parts: Spindles \(metal\), Treads, risers or stringers, Other: Newel cap/.test(p.project_description || ''), 'description: the parts');
  check(/Reported by: Builder \(Sam, Brookfield site super, 403-555-0100\)/.test(p.project_description || '') && /Likely cause: Other trades \(Drywaller dented two spindles\)/.test(p.project_description || '') && /Billing\nCharge\nPO 4471/.test(p.project_description || ''), 'description: caller, cause and billing notes');
  check(rec.Caller_Details === 'Sam, Brookfield site super, 403-555-0100' && rec.Cause_Details === 'Drywaller dented two spindles' && rec.Billing_Notes === 'PO 4471'
    && rec.Product_Details === 'Spindles (metal)\nTreads, risers or stringers\nOther: Newel cap' && JSON.stringify(rec.Product) === '["Wood railing","Stairs","Other"]' && rec.Other_Details === 'Area: Loft landing' && rec.Preferred_Date === '2026-12-30' && rec.Estimated_Hours === 4, 'Service Request record: every note and detail field');
  check(/Project created/.test(res.msg) && res.off && /Created/.test(res.btn), 'Created shown, button locked');
  check(rec.Estimate_Number === 'EST-003518' && rec.Estimate_Total === 7261.44 && /quotes\/2729689000031323018$/.test(rec.Estimate_Link || '')
    && /Estimate: EST-003518, \$7,261\.44 \(Draft\)/.test(p.project_description || ''), 'estimate linked on the record and in the description');
  const att = await page.evaluate(() => window.__ATTACH || []);
  check(att.length === 2 && att[0].Entity === 'Service_Requests' && att[0].RecordID === rec.id && att[1].Entity === 'Deals' && att[1].RecordID === '9001'
    && att.every(a => a.Name === 'SERVICE - Madison Vercammen - STAIR & RAIL - 12 Test St SW.pdf' && a.type === 'application/pdf' && a.size > 20000 && a.size < 3000000), 'service sheet PDF attached to the Service Request and the Deal: ' + JSON.stringify(att));
  check(!/not attached/.test(res.msg), 'no sheet warning');
  const pdfB64 = await page.evaluate(() => window.__LAST_PDF_B64 || '');
  if (pdfB64) { const pf = path.join(tmp, 'sheet.pdf'); fs.writeFileSync(pf, Buffer.from(pdfB64, 'base64'));
    const sp = execFileSync('pdfinfo', [pf]).toString().match(/Pages:\s+(\d+)/)[1];
    check(sp === '1', 'attached sheet is one letter page (' + sp + ')');
    if (process.env.SHOTS) fs.copyFileSync(pf, path.join(process.env.SHOTS, 'service-sheet.pdf')); }

  // Created lock holds until an answer changes, then SERVICE 2
  await pickDate(page, 'svcDate', '2026-12-30'); await sleep(100);
  check((await footer(page)).off, 'same date picked again: still locked');
  await type(page, 'specs', 'Bring touch-up kit'); await sleep(120);
  const nm = await page.evaluate(() => document.getElementById('planName').textContent);
  check(!(await footer(page)).off && /^SERVICE 2 - /.test(nm), 'an answer changed: Create again, next name ' + nm);

  // Reset: Cancel keeps everything; Reset clears and refills from the Deal
  await page.evaluate(() => document.getElementById('resetBtn').click()); await sleep(100);
  check(await page.evaluate(() => !!document.querySelector('.cfm-wrap')), 'Reset asks first');
  await page.evaluate(() => document.querySelector('.cfm [data-a="no"]').click()); await sleep(100);
  check(await page.evaluate(() => document.getElementById('work').value.length > 0), 'Cancel keeps the answers');
  await page.evaluate(() => document.getElementById('resetBtn').click()); await sleep(100);
  await page.evaluate(() => document.querySelector('.cfm [data-a="yes"]').click()); await sleep(200);
  const after = await page.evaluate(() => ({ work: document.getElementById('work').value, picked: document.querySelectorAll('#svcForm input:checked').length,
    vals: Array.from(document.querySelectorAll('#svcForm input:checked')).map(i => i.name + '=' + i.value), site: document.getElementById('siteAddress').value,
    contact: document.getElementById('contactName').value, date: document.getElementById('svcDate').value, reported: document.getElementById('reported').value,
    boxes: Array.from(document.querySelectorAll('.other-box')).filter(b => !b.classList.contains('hidden')).length, mat: !document.getElementById('matBox').classList.contains('hidden') }));
  check(after.work === '' && after.date === '' && after.boxes === 0 && !after.mat, 'Reset clears answers, dates and boxes');
  check(JSON.stringify(after.vals.sort()) === JSON.stringify(['materials=No', 'type=Repair', 'urgency=Normal']), 'Reset puts the defaults back: ' + after.vals.join(', '));
  check(after.site === '12 Test St SW' && after.contact === 'Madison Vercammen' && after.reported === '2026-12-15', 'Reset refills from the Deal');
  ft = await footer(page);
  check(ft.off && /Reported by/.test(ft.msg), 'after Reset, Create off again: ' + ft.msg);

  const errsPage = logs.filter(l => /PAGEERROR|Uncaught/i.test(l));
  check(errsPage.length === 0, 'no page errors' + (errsPage.length ? ': ' + errsPage.join(' | ') : ''));
  await browser.close();
  console.log(bad ? bad + ' failed' : 'all passed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
