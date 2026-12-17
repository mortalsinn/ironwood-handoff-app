// Create Service Project (service.html): the stub deal opens it, the form is filled, and the payload
// sent to create_handoff_tasks is checked: name, tasks, owners, tags, description, and the shape
// (payload_shape.js against the live Handoff payloads in $LIVE, when given). Screenshots with SHOTS=<dir>.
// node service_check.js
const h = require('./harness');
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const FILE = process.env.SVCFILE || path.join(__dirname, '..', 'service.html');
const DEAL = { id: '9001', Deal_Name: 'Test Customer - RAIL - 12 Test St SW', Stage: 'Closed Won', Owner: { name: 'Sam Sales', email: 'sam@example.test' },
  Account_Name: { name: 'Test Customer' }, Contact_Name: { name: 'Dana Fox', id: 'c1' } };
let bad = 0;
const check = (ok, msg) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + msg); };
const fill = (page, o) => page.evaluate(async (o) => {
  const pick = (n, v) => { const i = document.querySelector('input[name="' + n + '"][value="' + v + '"]'); if (i && !i.checked) i.click(); };
  const type = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
  ['reportedBy', 'urgency', 'area', 'type', 'cause', 'billing', 'materials', 'materialFrom'].forEach(n => { if (o[n]) pick(n, o[n]); });
  // What needs service: each part, then its material (a wood handrail when the case names none).
  { const rt = document.querySelector('input[name="railType"][value="' + (o.railType || 'Wood railing') + '"]'); if (!rt.checked) { rt.click(); } }
  (o.parts || [{ name: 'Handrail', mat: 'Wood' }]).forEach(pt => {
    const row = document.querySelector('.part[data-part="' + pt.name + '"]');
    const box = row.querySelector('input[name="part"]'); if (!box.checked) box.click();
    if (pt.mat) { const m = row.querySelector('.mats input[value="' + pt.mat + '"]'); if (m && !m.checked) m.click(); }
  });
  ['contactName', 'contactPhone', 'siteAddress', 'access', 'location', 'work', 'materialList', 'crew', 'hours', 'specs'].forEach(id => { if (o[id] != null) type(id, o[id]); });
  await new Promise(r => setTimeout(r, 300));
}, o);
// Pick a day in one of the calendars (data-date id), moving months as needed.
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
  await sleep(200);
};
const FULL = { reportedBy: 'Builder', urgency: 'Urgent', access: 'Lockbox 4412. Call Dana first.', area: 'Main stair', location: 'Upper landing',
  parts: [{ name: 'Spindles', mat: 'Wood' }, { name: 'Treads, risers or stringers' }], type: 'Repair', work: 'Two balusters loose on the upper landing.\nRe-glue and re-pin.', cause: 'Workmanship',
  billing: 'Charge', materials: 'Yes', materialList: 'Oak balusters x2\nBrass pins', materialFrom: 'Wood shop', crew: '2', hours: '3', specs: 'Match the stain on site.' };
const REQ = { reportedBy: 'Customer' };
const create = async (page) => {
  await page.evaluate(() => { window.__LAST_PAYLOAD = null; document.getElementById('createBtn').click(); });
  await page.waitForFunction(() => /Created/.test(document.getElementById('createBtn').textContent) && document.getElementById('spOverlay').classList.contains('hidden')
    || !document.getElementById('spErr').classList.contains('hidden'), { timeout: 30000 }).catch(() => {});
  await sleep(300);
  return page.evaluate(() => ({ p: window.__LAST_PAYLOAD, rec: window.__LAST_RECORD || null, msg: document.getElementById('ftrMsg').textContent,
    links: { request: !!document.getElementById('openRequest'), project: (document.querySelector('#ftrMsg a.ftr-link') || {}).href || '' } }));
};
const names = (p) => (p.ordered_tasks || []).map(t => t.name);
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'svc-'));
  // 1. Wood-shop materials, charged, with a preferred date.
  let { browser, page, logs } = await h.open({ file: FILE, width: 1440, height: 900, nowMs: Date.UTC(2026, 11, 15, 16, 0), stub: { dealId: '9001', deal: DEAL } });
  await sleep(500);
  let st = await page.evaluate(() => ({ off: document.getElementById('createBtn').disabled, why: document.getElementById('ftrMsg').textContent, hdr: document.getElementById('hdrJob').textContent }));
  check(st.off && st.why === 'Required: Reported by, Railing type, What needs doing.', 'Create off until the required answers: "' + st.why + '"');
  check(st.hdr === 'Test Customer - RAIL - 12 Test St SW', 'header shows the deal name');
  const pre = await page.evaluate(() => ({ name: document.getElementById('contactName').value, phone: document.getElementById('contactPhone').value,
    site: document.getElementById('siteAddress').value, reported: document.getElementById('reported').value }));
  check(pre.name === 'Dana Fox' && pre.phone === '403-555-0142' && pre.site === '12 Test St SW', 'contact and site prefilled from the Deal: ' + JSON.stringify(pre));
  check(pre.reported === '2026-12-15' || /^\d{4}-\d{2}-\d{2}$/.test(pre.reported), 'date reported defaults to today: ' + pre.reported);
  await fill(page, FULL);
  await pickDate(page, 'origInstall', '2026-06-25');
  await pickDate(page, 'svcDate', '2026-12-23');
  const owners = await page.evaluate(() => ['ownService', 'ownInvoice'].map(id => { const s = document.getElementById(id); return s.options[s.selectedIndex].text; }));
  check(owners.join(',') === 'Joel Brandt,Jeffery Chan', 'owners default (wood railing and stairs: Joel): ' + owners.join(', '));
  if (process.env.SHOTS) {
    for (const [w, hh] of [[1440, 900], [740, 640], [390, 844]]) {
      await page.setViewport({ width: w, height: hh });
      await sleep(300);
      await page.screenshot({ path: process.env.SHOTS + '/service-' + w + '.png' });
    }
    await page.setViewport({ width: 1440, height: 900 });
  }
  let r = await create(page);
  let p = r.p;
  check(!!p, 'payload sent: "' + r.msg + '"');
  const rec = r.rec || {};
  check(p && rec.id && p.service_request_id === rec.id, 'service_request_id in the payload: ' + (p && p.service_request_id));
  check(rec.Name === p.project_name && rec.Deal && rec.Deal.id === '9001' && rec.Contact && rec.Contact.id === 'c1' && rec.Status === 'Requested'
    && rec.Billing === 'Charge' && rec.Service_Type === 'Repair' && rec.Reported_By === 'Builder' && rec.Urgency === 'Urgent' && rec.On_site_Contact === 'Dana Fox'
    && rec.Site_Phone === '403-555-0142' && rec.Site_Address === '12 Test St SW' && rec.Area === 'Main stair' && rec.Location === 'Upper landing'
    && JSON.stringify(rec.Product) === '["Wood railing","Stairs"]' && rec.Original_Install_Date === '2026-06-25' && rec.Likely_Cause === 'Workmanship'
    && rec.Materials_Needed === 'Yes' && rec.Material_From === 'Wood shop' && rec.Crew_Size === 2 && rec.Estimated_Hours === 3 && rec.Preferred_Date === '2026-12-23'
    && /Oak balusters/.test(rec.Materials) && /Match the stain/.test(rec.Shop_Instructions) && /Lockbox/.test(rec.Site_Access) && /^\d{4}-\d{2}-\d{2}$/.test(rec.Date_Reported),
    'Service Requests record: every answer, Deal and Contact linked');
  check(r.links.request && /zp\/projects\/1768463000099990001/.test(r.links.project), 'links to the record and the project');
  check(p && p.project_name === 'SERVICE - Test Customer - RAIL - 12 Test St SW', 'project name ' + (p && p.project_name));
  check(p && JSON.stringify(names(p)) === JSON.stringify(['[Service] Order/Manufacture Materials (Wood shop: Oak balusters x2, Brass pins)', '[Service] Perform Service Work (crew of 2)', '[Service] Follow Up with Customer', '[Service] Send Final Invoice']), 'tasks: ' + (p && names(p).join(' | ')));
  check(p && JSON.stringify(p.project_tags.map(t => t.name)) === '["Service"]', 'tags: Service');
  check(p && p.milestones.length === 1 && p.milestones[0].name === 'Service' && p.list_create_order[0] === 'Service tasks', 'one milestone Service');
  const sections = p ? p.project_description.split('\n\n').map(x => x.split('\n')[0]) : [];
  check(JSON.stringify(sections) === JSON.stringify(['Request', 'Contact & Site', 'What & Where', 'Service', 'Billing', 'Materials', 'Labour', 'Specs & Shop Instructions']), 'description sections: ' + sections.join(' | '));
  check(p && /Reported by: Builder \(Dana Fox, Test Customer, 403-555-0142\)\n/.test(p.project_description) && /Contact: Dana Fox, 403-555-0142/.test(p.project_description) && /Area: Main stair, Upper landing/.test(p.project_description)
    && /Parts: Spindles \(wood\), Treads, risers or stringers/.test(p.project_description) && /Originally installed: Thu, Jun 25, 2026/.test(p.project_description) && /Likely cause: Workmanship/.test(p.project_description)
    && /Urgency: Urgent/.test(p.project_description) && !/\\n/.test(p.project_description), 'description has every answer, real line breaks');
  check(p && p.status_posts && p.status_posts.length === 1 && p.status_posts[0].title === 'Service request' && p.status_posts[0].body === p.project_description
    && /^Reported by Builder \(Dana Fox, Test Customer, 403-555-0142\), /.test(p.status_posts[0].meta), 'Service request Status post: ' + (p && p.status_posts && p.status_posts[0].meta));
  const perform = p && p.ordered_tasks.find(t => /Perform Service Work/.test(t.name));
  check(perform && perform.end_date === '12-23-2026', 'service work ends on the preferred date: ' + (perform && perform.end_date + ' ' + perform.end_time));
  check(perform && perform.person_responsible === '1003', 'service work owner Joel');
  if (p) fs.writeFileSync(path.join(tmp, 'service-wood-charge.json'), JSON.stringify(p));
  if (process.env.SHOTS && p) {
    await page.screenshot({ path: process.env.SHOTS + '/service-created-1440.png' });
  }
  await browser.close();

  // 2. Labour only, no charge.
  ({ browser, page, logs } = await h.open({ file: FILE, nowMs: Date.UTC(2026, 11, 15, 16, 0) }));
  await sleep(500);
  await fill(page, { reportedBy: 'Customer', type: 'Warranty', billing: 'No charge', work: 'Adjust the gate latch.', materials: 'No', crew: '1', hours: '1.5' });
  await pickDate(page, 'svcDate', '2026-12-23');
  r = await create(page); p = r.p;
  check(p && JSON.stringify(names(p)) === JSON.stringify(['[Service] Order/Manufacture Materials', '[Service] Perform Service Work (crew of 1)', '[Service] Follow Up with Customer']), 'labour only, no charge: ' + (p && names(p).join(' | ')));
  check(p && JSON.stringify(p.project_tags.map(t => t.name)) === '["Service","No Charge"]', 'tags: Service, No Charge');
  check(p && /Materials\nTo be confirmed by the service owner/.test(p.project_description) && /Billing\nNo charge/.test(p.project_description) && /What & Where\nRailing: Wood railing\nParts: Handrail \(wood\)\n\n/.test(p.project_description) && !/Contact: |Location|Access:/.test(p.project_description.replace(/Contact & Site/, '')), 'description: labour only, no charge, empty answers left out');
  if (p) fs.writeFileSync(path.join(tmp, 'service-labour.json'), JSON.stringify(p));
  await browser.close();

  // 3. Metal shop materials; the Deal already has a service project: SERVICE 2.
  ({ browser, page, logs } = await h.open({ file: FILE, nowMs: Date.UTC(2026, 11, 15, 16, 0), stub: { dealId: '9001', deal: DEAL, projects: [{ name: 'Test Customer - RAIL - 12 Test St SW - Production' }, { name: 'SERVICE - Test Customer - RAIL - 12 Test St SW' }] } }));
  await sleep(500);
  await fill(page, { reportedBy: 'Ironwood staff', billing: 'Charge', work: 'Replace a bent post.', materials: 'Yes', materialList: '42" post', materialFrom: 'Metal shop', crew: '2', hours: '4', railType: 'Full metal railing', parts: [{ name: 'Handrail', mat: 'Metal' }, { name: 'Posts', mat: 'Metal' }] });
  await pickDate(page, 'svcDate', '2026-12-23');
  const svcOwner = await page.evaluate(() => { const s = document.getElementById('ownService'); return s.options[s.selectedIndex].text; });
  check(svcOwner === 'Jeffery Chan', 'metal railing: service owner Jeffery');
  r = await create(page); p = r.p;
  check(p && p.project_name === 'SERVICE 2 - Test Customer - RAIL - 12 Test St SW', 'second service: ' + (p && p.project_name));
  check(p && names(p)[0] === '[Service] Order/Manufacture Materials (Metal shop: 42 post)', 'metal: materials task first, quotes dropped: ' + (p && names(p)[0]));
  check(p && p.project_owner === '1004' && p.ordered_tasks.slice(0, 2).every(t => t.person_responsible === '1004'), 'project, materials and work owned by Jeffery');
  if (p) fs.writeFileSync(path.join(tmp, 'service-metal.json'), JSON.stringify(p));
  await browser.close();

  // 4. Supplier materials: ordered, not made.
  ({ browser, page, logs } = await h.open({ file: FILE, nowMs: Date.UTC(2026, 11, 15, 16, 0) }));
  await sleep(500);
  await fill(page, { reportedBy: 'Other trade', billing: 'Charge', work: 'Loose tread.', materials: 'Yes', materialList: 'Oak tread', materialFrom: 'Supplier', crew: '2', hours: '2', railType: 'No railing', parts: [{ name: 'Treads, risers or stringers' }] });
  await pickDate(page, 'svcDate', '2026-12-23');
  r = await create(page); p = r.p;
  check(p && JSON.stringify(names(p)) === JSON.stringify(['[Service] Order/Manufacture Materials (Supplier: Oak tread)', '[Service] Perform Service Work (crew of 2)', '[Service] Follow Up with Customer', '[Service] Send Final Invoice']), 'stairs: materials, the work, the follow-up and the invoice');
  check(p && p.ordered_tasks[0].person_responsible === '1001' && p.ordered_tasks[1].person_responsible === '1001' && p.ordered_tasks[2].person_responsible === '1001' && p.ordered_tasks[3].person_responsible === '1004', 'stairs: Tom owns materials, work and follow-up, Jeffery the invoice');
  if (p) fs.writeFileSync(path.join(tmp, 'service-supplier.json'), JSON.stringify(p));
  const errs = logs.filter(l => /PAGEERROR/.test(l));
  check(!errs.length, 'no page errors ' + errs.join('; '));
  await browser.close();

  // 5. The record insert fails: no project, the error in view.
  ({ browser, page, logs } = await h.open({ file: FILE, nowMs: Date.UTC(2026, 11, 15, 16, 0), stub: { dealId: '9001', deal: DEAL, srFail: true } }));
  await sleep(500);
  await fill(page, { reportedBy: 'Customer', billing: 'Charge', work: 'Fix.', materials: 'No', crew: '1', hours: '1' });
  await pickDate(page, 'svcDate', '2026-12-23');
  r = await create(page);
  check(!r.p && /Zoho CRM rejected the Billing field\./.test(r.msg) && /Nothing was created\./.test(r.msg), 'record insert fails: no project, "' + r.msg + '"');
  await browser.close();

  // Shape: the same task keys and types as a live Handoff payload, lists, hours, names.
  if (process.env.LIVE) {
    try { execFileSync('node', [path.join(__dirname, 'payload_shape.js'), process.env.LIVE, tmp], { stdio: 'inherit' }); check(true, 'payload_shape.js'); }
    catch (e) { check(false, 'payload_shape.js'); }
  }
  console.log(bad ? bad + ' failed' : 'all passed');
  process.exit(bad ? 1 : 0);
})();
