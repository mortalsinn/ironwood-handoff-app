// Create Service Project (service.html): the task builder, the name, the description and the shared
// scheduler. Run: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const svc = fs.readFileSync(path.join(root, 'service.html'), 'utf8');
const idx = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const dg = fs.readFileSync(path.join(root, 'deluge_handoff_function.dg'), 'utf8');
const SCHED = /\/\* ==== SCHEDULER: BEGIN[\s\S]*?\/\* ==== SCHEDULER: END ==== \*\//;
const PLAN = /\/\* ==== SERVICE PLAN: BEGIN[\s\S]*?\/\* ==== SERVICE PLAN: END ==== \*\//;
const { HandoffScheduler: S } = vm.runInNewContext(SCHED.exec(svc)[0] + '\n;({ HandoffScheduler })', {});
const { ServicePlan: P } = vm.runInNewContext(PLAN.exec(svc)[0] + '\n;({ ServicePlan })', {});
const names = (f) => JSON.parse(JSON.stringify(P.tasks(f).map(t => P.taskName(t))));
const plain = (v) => JSON.parse(JSON.stringify(v));   // out of the vm realm, for deepEqual
const base = { type: 'Repair', billing: 'Charge', work: 'Fix it', crew: '2', hours: '3' };

test('the Service widget schedules with the Handoff scheduler, unchanged', () => {
    assert.equal(SCHED.exec(svc)[0], SCHED.exec(idx)[0], 'run node scripts/sync-service-scheduler.js');
});

test('service tasks: one owner; the work, and the final invoice on a charged service', () => {
    // Front desk (Dec 16 2026): Order/Manufacture Materials is always first, 3 days, with the materials notes.
    assert.deepEqual(names(Object.assign({}, base, { materials: 'No' })), ['[Service] Order/Manufacture Materials', '[Service] Perform Service Work (crew of 2)', '[Service] Follow Up with Customer', '[Service] Send Final Invoice']);
    assert.deepEqual(names(Object.assign({}, base, { materials: 'No', billing: 'No charge', crew: '1', materialNotes: 'One oak spindle' })), ['[Service] Order/Manufacture Materials (One oak spindle)', '[Service] Perform Service Work (crew of 1)', '[Service] Follow Up with Customer']);
    const fd = P.tasks(Object.assign({}, base, { materials: 'No', billing: 'No charge', hours: '', crew: '' }));
    assert.equal(JSON.stringify(plain(fd.map(t => [t.name, t.unit, t.amount]))), '[["Order/Manufacture Materials","days",3],["Perform Service Work","days",1],["Follow Up with Customer","days",1]]');
    // Materials needed: one Order/Manufacture Materials task first (spec 1.3), for the same owner.
    assert.deepEqual(names(Object.assign({}, base, { materials: 'Yes', materialList: 'Oak treads x3', materialFrom: 'Wood shop', billing: 'No charge' })),
        ['[Service] Order/Manufacture Materials (Wood shop: Oak treads x3)', '[Service] Perform Service Work (crew of 2)', '[Service] Follow Up with Customer']);
    assert.deepEqual(plain(P.tasks(Object.assign({}, base, { materials: 'Yes', materialList: 'x', materialFrom: 'Supplier', billing: 'Charge' })).map(t => t.role)), ['SERVICE', 'SERVICE', 'SERVICE', 'INVOICE']);
    assert.ok(P.taskName(P.tasks(Object.assign({}, base, { materials: 'Yes', materialList: 'y'.repeat(300), materialFrom: 'Supplier' }))[0]).length < 130);
    assert.deepEqual(plain(P.tasks(Object.assign({}, base, { billing: 'Charge' })).map(t => t.role)), ['SERVICE', 'SERVICE', 'SERVICE', 'INVOICE']);
    // Perform Service Work takes the estimated hours, to the quarter hour.
    const perform = P.tasks(Object.assign({}, base, { hours: '2.6' })).find(t => t.name === 'Perform Service Work');
    assert.equal(perform.unit, 'hrs'); assert.equal(perform.amount, 2.5); assert.equal(perform.site, true); assert.equal(perform.esa, true);
});

test('the service owner from the parts: Tom stairs only, Jeffery full metal, Joel the rest', () => {
    const own = (parts) => plain(P.ownerTerms(parts));
    assert.deepEqual(own([{ name: 'Treads, risers or stringers', mat: '' }]), ['thomas', 'tom']);
    assert.deepEqual(own([{ name: 'Handrail', mat: 'Metal' }, { name: 'Spindles', mat: 'Metal' }]), ['jeffery', 'jeffrey']);
    assert.deepEqual(own([{ name: 'Posts', mat: 'Metal' }]), ['jeffery', 'jeffrey']);
    assert.deepEqual(own([{ name: 'Glass panels', mat: 'Metal frame' }]), ['jeffery', 'jeffrey']);
    assert.deepEqual(own([{ name: 'Wall rail', mat: 'Metal' }]), ['jeffery', 'jeffrey']);
    // Metal spindles go in wood railings too: spindles alone are Joel's.
    assert.deepEqual(own([{ name: 'Spindles', mat: 'Metal' }]), ['joel']);
    assert.deepEqual(own([{ name: 'Handrail', mat: 'Wood' }, { name: 'Spindles', mat: 'Metal' }]), ['joel']);
    assert.deepEqual(own([{ name: 'Glass panels', mat: 'Wood frame' }]), ['joel']);
    assert.deepEqual(own([{ name: 'Handrail', mat: 'Metal' }, { name: 'Posts', mat: 'Wood' }]), ['joel']);
    assert.deepEqual(own([{ name: 'Handrail', mat: 'Metal' }, { name: 'Treads, risers or stringers', mat: '' }]), ['joel']);   // mixed: Joel, changeable
    assert.deepEqual(own([]), ['joel']);
    // The CRM Product picklist follows the parts.
    assert.deepEqual(plain(P.products({ parts: [{ name: 'Spindles', mat: 'Metal' }, { name: 'Handrail', mat: 'Wood' }, { name: 'Treads, risers or stringers', mat: '' }] })), ['Wood railing', 'Stairs']);
    assert.deepEqual(plain(P.products({ parts: [{ name: 'Handrail', mat: 'Metal' }, { name: 'Glass panels', mat: 'Metal frame' }] })), ['Metal railing', 'Glass railing']);
    // The front desk (Dec 16 2026): who called, the railing type (Not sure is an answer), the site and what
    // the caller said. Parts, materials, billing, labour and the date are optional.
    assert.deepEqual(plain(P.missing(Object.assign({}, base, { materials: 'No', reportedBy: 'Customer', site: 'x', railType: 'Not sure', parts: [{ name: 'Spindles', mat: '' }] }))), []);
    assert.deepEqual(plain(P.missing({ work: '', site: '' })), ['Reported by', 'Site address', 'Railing type', 'What needs doing']);
    assert.deepEqual(plain(P.ownerTerms([{ name: 'Handrail', mat: 'Metal' }], 'Not sure')), plain(P.ownerTerms([{ name: 'Handrail', mat: 'Metal' }], '')));
    // The project and its milestone belong to the service owner; no Schedule or Materials owner remains.
    assert.ok(/const owner = ownerOf\('SERVICE'\);/.test(svc));
    assert.ok(!/ownSchedule|ownMaterials/.test(svc));
});

test('every service task carries its scheduler category; the shared scheduler is unchanged', () => {
    const cats = {};
    P.tasks(Object.assign({}, base, { billing: 'Charge', materials: 'Yes', materialList: 'x', materialFrom: 'Wood shop' })).forEach(t => { cats[t.name] = t.cat; });
    assert.deepEqual(plain(cats), { 'Order/Manufacture Materials': 'ordering', 'Perform Service Work': 'fixed', 'Follow Up with Customer': 'closeout', 'Send Final Invoice': 'closeout' });
    Object.keys(cats).forEach(n => { const c = S.categoryOf('[Service] ' + n); if (c !== 'other') assert.equal(c, cats[n], n); });
    assert.ok(Object.keys(cats).every(n => S.config.categories[cats[n]]), 'known categories');
});

test('service project name: SERVICE, then SERVICE 2 and up, within 150 characters', () => {
    const deal = 'Andrew May - Riser Bars - Supply and Install';
    assert.equal(P.projectName(deal, []), 'SERVICE - ' + deal);
    assert.equal(P.projectName(deal, [deal + ' - Production']), 'SERVICE - ' + deal);
    assert.equal(P.projectName(deal, [deal + ' - Production', 'SERVICE - ' + deal]), 'SERVICE 2 - ' + deal);
    assert.equal(P.projectName(deal, ['SERVICE - ' + deal, 'SERVICE 3 - ' + deal]), 'SERVICE 4 - ' + deal);
    assert.equal(P.projectName(deal, ['SERVICE - Someone Else']), 'SERVICE - ' + deal);
    const longName = P.projectName('x'.repeat(200), []);
    assert.equal(longName.length, 150); assert.ok(longName.startsWith('SERVICE - '));
});

test('service tags, description sections and the request post', () => {
    assert.deepEqual(plain(P.tags({ billing: 'Charge' })), ['Service']);
    assert.deepEqual(plain(P.tags({ billing: 'No charge' })), ['Service', 'No Charge']);
    const full = Object.assign({}, base, {
        reportedBy: 'Builder', reportedLabel: 'Tue, Dec 15, 2026', urgency: 'Urgent',
        contactName: 'Dana Fox', contactPhone: '403-555-0142', site: '12 Elm St SW', access: 'Lockbox 4412',
        area: 'Main stair', location: 'Upper landing', parts: [{ name: 'Spindles', mat: 'Metal' }, { name: 'Treads, risers or stringers', mat: '' }], origInstallLabel: 'Thu, Jun 25, 2026',
        work: 'Loose baluster\nRe-pin', cause: 'Workmanship', dateLabel: 'Wed, Dec 23, 2026',
        materials: 'Yes', materialList: 'Oak baluster', materialFrom: 'Wood shop', specs: 'Match stain' });
    assert.equal(P.description(full), [
        'Request\nReported by: Builder\nDate reported: Tue, Dec 15, 2026\nUrgency: Urgent',
        'Contact & Site\nContact: Dana Fox, 403-555-0142\nSite: 12 Elm St SW\nAccess:\nLockbox 4412',
        'What & Where\nArea: Main stair, Upper landing\nParts: Spindles (metal), Treads, risers or stringers\nOriginally installed: Thu, Jun 25, 2026',
        'Service\nType: Repair\nWhat needs doing:\nLoose baluster\nRe-pin\nLikely cause: Workmanship\nPreferred date: Wed, Dec 23, 2026',
        'Billing\nCharge',
        'Materials\nFrom the wood shop\nOak baluster',
        'Labour\nCrew of 2, 3 h estimated',
        'Specs & Shop Instructions\nMatch stain'].join('\n\n'));
    // Empty answers are left out, whole sections too.
    const bare = P.description(Object.assign({}, base, { materials: 'No', site: '12 Elm St SW' }));
    assert.equal(bare, 'Contact & Site\nSite: 12 Elm St SW\n\nService\nType: Repair\nWhat needs doing:\nFix it\n\nBilling\nCharge\n\nMaterials\nTo be confirmed by the service owner\n\nLabour\nCrew of 2, 3 h estimated');
    assert.equal(P.requestMeta(full), 'Reported by Builder, Tue, Dec 15, 2026, Urgent');
    assert.deepEqual(plain(P.missing({ materials: 'Yes' })), ['Reported by', 'Site address', 'Railing type', 'What needs doing']);
    assert.deepEqual(plain(P.missing(Object.assign({}, base, { materials: 'No', reportedBy: 'Customer', site: 'x', date: '2026-12-20', railType: 'Wood railing', parts: [{ name: 'Handrail', mat: 'Wood' }] }))), []);
});

test('the function takes a service project name as sent; a handoff is unchanged', () => {
    assert.ok(/fullNameIn = ifnull\(payloadData\.get\("project_name"\),""\)\.trim\(\);/.test(dg));
    assert.ok(/if\(fullNameIn != ""\)\s*\{\s*projectName = fullNameIn;/.test(dg));
    // The name is settled before the idempotency check reads it.
    assert.ok(dg.indexOf('fullNameIn = ') < dg.indexOf('existingProj.get("name") == projectName'));
});

test('the function posts the widget Status posts first; a handoff sends none', () => {
    assert.ok(/extraPosts = payloadData\.get\("status_posts"\);/.test(dg));
    assert.ok(dg.indexOf('extraPosts = ') < dg.indexOf('posts.add({"title":"Deal description"'));
    assert.ok(dg.indexOf('posts = List();') < dg.indexOf('extraPosts = '));
});

test('the Service Requests record: every answer, the Deal links, empty ones left out', () => {
    const f = Object.assign({}, base, { reportedBy: 'Builder', urgency: 'Urgent', contactName: 'Dana Fox', contactPhone: '403-555-0142', site: '12 Elm St SW',
        access: 'Lockbox', area: 'Main stair', location: 'Upper landing', parts: [{ name: 'Handrail', mat: 'Wood' }, { name: 'Treads, risers or stringers', mat: '' }], work: 'Fix it', cause: 'Workmanship',
        materials: 'Yes', materialList: 'Oak baluster', materialFrom: 'Wood shop', crew: '2', hours: '3.5', specs: 'Match stain' });
    const r = plain(P.record(f, { name: 'SERVICE - X', dealId: '11', contactId: '22', accountId: '33', ownerId: '44', reportedIso: '2026-12-15', origInstallIso: '2026-06-25', dateIso: '2026-12-23' }));
    assert.deepEqual(r, { Name: 'SERVICE - X', Deal: { id: '11' }, Contact: { id: '22' }, Account: { id: '33' }, Owner: { id: '44' }, Status: 'Requested',
        Billing: 'Charge', Service_Type: 'Repair', Reported_By: 'Builder', Date_Reported: '2026-12-15', Urgency: 'Urgent', On_site_Contact: 'Dana Fox',
        Site_Phone: '403-555-0142', Site_Address: '12 Elm St SW', Site_Access: 'Lockbox', Area: 'Main stair', Location: 'Upper landing',
        Areas: ['Main stair'], Product: ['Wood railing', 'Stairs'], Product_Details: 'Handrail (wood)\nTreads, risers or stringers', Original_Install_Date: '2026-06-25', What_Needs_Doing: 'Fix it', Likely_Cause: 'Workmanship',
        Materials_Needed: 'Yes', Materials: 'Oak baluster', Material_From: 'Wood shop', Crew_Size: 2, Estimated_Hours: 3.5, Shop_Instructions: 'Match stain',
        Preferred_Date: '2026-12-23' });
    const bare = plain(P.record(Object.assign({}, base, { materials: 'No' }), { name: 'SERVICE - X', dealId: '11' }));
    assert.deepEqual(Object.keys(bare), ['Name', 'Deal', 'Status', 'Billing', 'Service_Type', 'What_Needs_Doing', 'Crew_Size', 'Estimated_Hours']);
    // Every field name is one of the module's.
    const FIELDS = ['Name', 'Deal', 'Contact', 'Account', 'Owner', 'Status', 'Billing', 'Service_Type', 'Reported_By', 'Date_Reported', 'Urgency', 'On_site_Contact',
        'Site_Phone', 'Site_Address', 'Site_Access', 'Area', 'Areas', 'Location', 'Product', 'Original_Install_Date', 'What_Needs_Doing', 'Likely_Cause', 'Materials_Needed',
        'Materials', 'Material_From', 'Crew_Size', 'Estimated_Hours', 'Shop_Instructions', 'Preferred_Date', 'Project_ID', 'Project_Link',
        'Product_Details', 'Other_Details', 'Caller_Details', 'Cause_Details', 'Billing_Notes'];
    Object.keys(r).forEach(k => assert.ok(FIELDS.indexOf(k) !== -1, k));
    // The widget saves the record before the project and never creates a project without it.
    assert.ok(svc.indexOf("insertRequest(ServicePlan.record(") < svc.indexOf("payload.service_request_id = recId;"));
    assert.ok(/Nothing was created\./.test(svc) && /const undo = async/.test(svc));
});

test('the function links the Service Requests record; fill_service_from_deal fills only empty fields', () => {
    assert.ok(/srId = ifnull\(payloadData\.get\("service_request_id"\),""\)/.test(dg));
    assert.ok(/zoho\.crm\.updateRecord\("Service_Requests",srId\.toLong\(\),srMap\)/.test(dg));
    assert.ok(/srMap\.put\("Project_Link","https:\/\/projects\.zoho\.com\/portal\/" \+ portalId \+ "#zp\/projects\/" \+ newProjectId \+ "\/tasks\/custom-view\/1768463000003199003\/gantt\?group_by=none"\)/.test(dg));
    const fill = fs.readFileSync(path.join(root, 'deluge_fill_service.dg'), 'utf8');
    assert.ok(/void automation\.fill_service_from_deal\(String recordId\)/.test(fill));
    ['Contact', 'Account', 'On_site_Contact', 'Site_Phone', 'Site_Address', 'Owner', 'Name', 'Status', 'Date_Reported'].forEach(k => assert.ok(fill.indexOf('upd.put("' + k + '"') !== -1, k));
    // Each text field is filled only when empty.
    ['On_site_Contact', 'Site_Phone', 'Site_Address', 'Name'].forEach(k => assert.ok(fill.indexOf('ifnull(rec.get("' + k + '"),"").trim() == ""') !== -1, k));
    assert.ok(/rec\.get\("Contact"\) == null/.test(fill) && /rec\.get\("Account"\) == null/.test(fill));
    const code = fill.split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
    assert.equal(/\bcontinue;|\bbreak;/.test(code), false);
    let depth = 0; for (const c of code.replace(/"(\\.|[^"\\])*"/g, '""')) { if (c === '{') depth++; if (c === '}') depth--; assert.ok(depth >= 0); }
    assert.equal(depth, 0);
});

test('the Service widget puts its project in the Service group; a handoff sends no group', () => {
    assert.ok(/project_group: 'Service',/.test(svc));
    assert.ok(!/project_group/.test(idx));
    assert.ok(/groupName = ifnull\(payloadData\.get\("project_group"\),""\)\.trim\(\);/.test(dg));
    assert.ok(/groupParams\.put\("group_id",groupId\);/.test(dg));
    // A separate call after the project exists: a group problem never stops the project.
    assert.ok(dg.indexOf('newProjectId = createResponse') < dg.indexOf('groupName = ifnull'));
    assert.ok(/msNote = msNote \+ docNote \+ groupNote;/.test(dg));
});

test('an "Other" answer and the notes under a choice carry what was typed', () => {
    const f = { reportedBy: 'Other trade', area: 'Other', location: 'Upper hall', parts: [{ name: 'Treads, risers or stringers', mat: '' }, { name: 'Other', mat: '' }], partOther: 'Newel cap', type: 'Other', cause: 'Other trades',
                work: 'Fix it', billing: 'Charge', materials: 'No', crew: '1', hours: '2', site: '1 Elm St',
                other: { area: 'Loft landing', type: 'Touch-up' },
                notes: { reportedBy: 'Painter, Sam 403-555-0100', cause: 'Drywaller dented the spindles', billing: 'PO 4471' } };
    const d = P.description(f);
    assert.ok(d.includes('Reported by: Other trade (Painter, Sam 403-555-0100)'));
    assert.ok(d.includes('Area: Other (Loft landing), Upper hall'));
    assert.ok(d.includes('Parts: Treads, risers or stringers, Other: Newel cap'), d);
    assert.ok(d.includes('Type: Other (Touch-up)'));
    assert.ok(d.includes('Likely cause: Other trades (Drywaller dented the spindles)'));
    assert.ok(d.includes('Billing\nCharge\nPO 4471'));
    assert.equal(P.requestMeta(f), 'Reported by Other trade (Painter, Sam 403-555-0100)');
    const r = P.record(f, { name: 'SERVICE - X' });
    assert.equal(r.Other_Details, 'Area: Loft landing\nService type: Touch-up');
    assert.equal(r.Product_Details, 'Treads, risers or stringers\nOther: Newel cap');
    assert.deepEqual(plain(P.missing(Object.assign({}, f, { partOther: '', date: '2026-12-20' })).filter(x => x === 'Other part')), ['Other part']);
    assert.equal(r.Caller_Details, 'Painter, Sam 403-555-0100');
    assert.equal(r.Cause_Details, 'Drywaller dented the spindles');
    assert.equal(r.Billing_Notes, 'PO 4471');
    assert.equal(r.Area, 'Other');                       // the picklist keeps its own value
    // Nothing typed: no extra fields, the description unchanged.
    const bare = P.record(Object.assign({}, f, { other: {}, notes: {} }), { name: 'X' });
    assert.equal(bare.Other_Details, undefined); assert.equal(bare.Cause_Details, undefined);
});

test('Service Request status follows the project, forward only; manual records get the widget address rule', () => {
    const sync = fs.readFileSync(path.join(root, 'deluge_sync_service_status.dg'), 'utf8');
    assert.ok(/void schedule\.sync_service_status\(\)/.test(sync));
    assert.ok(/rank = \{"Requested":0,"Scheduled":1,"In progress":2,"Done":3\};/.test(sync));
    assert.ok(/statusKey = status;\s*if\(status == ""\)\s*\{\s*statusKey = "Requested";\s*\}\s*if\(rank\.containKey\(statusKey\) && ifnull\(rank\.get\(newStatus\),0\) > ifnull\(rank\.get\(statusKey\),0\)\)/.test(sync), 'never moves a status back, never moves one set by hand to something else');
    assert.ok(/if\(closed == total\)\s*\{\s*newStatus = "Done";/.test(sync));
    assert.ok(/connection:"zoho_projects_connection"/.test(sync));
    // Cancelled: never touched; a deleted project (6404) marks its request Cancelled.
    assert.ok(/if\(inScope && pid != ""\)/.test(sync));
    assert.ok(/if\(status == "Done" && ifnull\(rec\.get\("Billing"\),""\) == "Charge" && ifnull\(rec\.get\("Invoice_Notice_Sent"\),""\) == "" && createdDay >= 20261215\)\s*\{\s*inScope = true;/.test(sync));
    // Deluge has no while or throw.
    assert.equal(/\bwhile\s*\(|\bthrow\b/.test(sync.split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n')), false);
    assert.ok(/if\(errCode == "6404"\)\s*\{\s*if\(status != "Done"\)\s*\{\s*zoho\.crm\.updateRecord\("Service_Requests",rec\.get\("id"\)\.toLong\(\),\{"Status":"Cancelled"\}\);/.test(sync));
    // create_handoff_tasks moves a new request to Scheduled, only from Requested or blank.
    assert.ok(/srMap\.put\("Status","Scheduled"\);/.test(dg));
    assert.ok(/ifnull\(srNow\.get\("Status"\),""\) == "Requested"/.test(dg));
    // fill_service_from_deal: the part of the Deal name after the scope, as the widget does.
    const fill = fs.readFileSync(path.join(root, 'deluge_fill_service.dg'), 'utf8');
    assert.ok(/parts = dealName\.replaceAll\(" \\\| "," - "\)\.toList\(" - "\);/.test(fill));
    assert.ok(/supply only\|tbc\|tbd\|budget/.test(fill) && /supply only\|tbc\|tbd\|budget/.test(svc));
});

test('the assignment email says what was assigned: service or first task, never "up first"', () => {
    assert.ok(!/up first|You are first/i.test(dg));
    assert.ok(/kickoffSubject = "Service assigned to you: " \+ projectName;/.test(dg));
    assert.ok(/kickoffSubject = "First task assigned to you: " \+ projectName;/.test(dg));
    assert.ok(/job_address: String\(f\.site \|\| ''\)\.trim\(\),/.test(svc));
});

test('the parts on screen: a row per part, materials once picked, notes and Other', () => {
    assert.ok(/\$\('parts'\)\.innerHTML = ServicePlan\.PARTS\.map/.test(svc));
    assert.ok(!/id="partNotes"/.test(svc) && /id="partOther" class="txt part-other hidden"/.test(svc), 'Other opens a Which part box beside it; no second description box');
    assert.ok(!/data-choices="product"/.test(svc), 'the Product buttons are gone');
    assert.deepEqual(plain(P.PARTS.map(p => p.name)), ['Handrail', 'Posts', 'Spindles', 'Glass panels', 'Wall rail', 'Treads, risers or stringers', 'Other']);
});

test('when each task runs: the work on the service date at its own hours, never stretched', () => {
    const NOW = Date.UTC(2026, 11, 15, 18, 0);                 // Tue Dec 15 2026, 12:00 PM Calgary
    const run = (over) => { const f = Object.assign({}, base, { materials: 'No', billing: 'No charge', hours: '4', crew: '1' }, over);
        const rows = P.tasks(f); const w = P.when(f, rows, over.now || NOW, S); return { rows, w, at: (n) => w.times[rows.findIndex(r => r.name === n)] }; };
    const dt = (m) => S.fmt.dayTime(m);
    // Jeff's case: 4 h on Wed Dec 30 is 4 h, 8:00 AM to 12:00 PM, not 9 days.
    let r = run({ date: '2026-12-30' });
    assert.equal(dt(r.at('Perform Service Work').start), 'Wed, Dec 30, 8:00 AM');
    assert.equal(dt(r.at('Perform Service Work').end), 'Wed, Dec 30, 12:00 PM');
    assert.equal(r.at('Perform Service Work').minutes, 240);
    assert.equal(r.w.fit[0], 'ok');
    assert.ok(r.at('Follow Up with Customer').start >= r.at('Perform Service Work').end);
    assert.equal(dt(r.at('Follow Up with Customer').start), 'Thu, Dec 31, 8:00 AM');       // the next whole working day
    assert.equal(dt(r.at('Follow Up with Customer').end), 'Thu, Dec 31, 5:00 PM');
    // Hours over a working day carry into the next day, still exact.
    r = run({ date: '2026-12-30', hours: '12' });
    assert.equal(r.at('Perform Service Work').minutes, 720);
    assert.equal(dt(r.at('Perform Service Work').end), 'Thu, Dec 31, 11:00 AM');
    assert.ok(/to Thu, Dec 31, 11:00 AM\./.test(r.w.fit[1]), r.w.fit[1]);
    // A weekend: the working day before, said plainly.
    r = run({ date: '2026-12-19' });
    assert.equal(dt(r.at('Perform Service Work').start), 'Fri, Dec 18, 8:00 AM');
    assert.equal(r.w.fit[0], 'warn'); assert.ok(/Sat, Dec 19 is a weekend\. Perform Service Work is on Fri, Dec 18\./.test(r.w.fit[1]), r.w.fit[1]);
    // A holiday names it.
    r = run({ date: '2026-12-25' });
    assert.ok(/Christmas/.test(r.w.fit[1]), r.w.fit[1]);
    assert.equal(dt(r.at('Perform Service Work').start), 'Thu, Dec 24, 8:00 AM');
    // A date in the past stops Create.
    r = run({ date: '2026-12-14' });
    assert.equal(r.w.fit[0], 'bad');
    // Today, after closing: the next morning, said plainly.
    r = run({ date: '2026-12-15', now: Date.UTC(2026, 11, 16, 0, 30) });      // Tue 6:30 PM
    assert.equal(dt(r.at('Perform Service Work').start), 'Wed, Dec 16, 8:00 AM');
    assert.equal(r.w.fit[0], 'warn'); assert.equal(r.w.fit[1], 'Perform Service Work moves to Wed, Dec 16, 8:00 AM: no working time is left on Tue, Dec 15.');
    // A Saturday date seen on that Saturday: the Friday before has passed, so the Monday after.
    r = run({ date: '2026-12-19', now: Date.UTC(2026, 11, 19, 17, 0) });
    assert.equal(dt(r.at('Perform Service Work').start), 'Mon, Dec 21, 8:00 AM');
    assert.ok(/is a weekend\. Perform Service Work is on Mon, Dec 21/.test(r.w.fit[1]), r.w.fit[1]);
    // Seen Friday at 2 PM: 4 h no longer fits before Friday's 4 PM close, so the Monday, said plainly.
    r = run({ date: '2026-12-19', now: Date.UTC(2026, 11, 18, 20, 0) });
    assert.equal(dt(r.at('Perform Service Work').start), 'Mon, Dec 21, 8:00 AM');
    assert.ok(/Perform Service Work is on Mon, Dec 21/.test(r.w.fit[1]), r.w.fit[1]);
    // Saturday seen Friday 9 AM (Dec 16 2026 rule): materials never push the visit; the work keeps the Friday
    // and the note says materials have no time.
    r = run({ date: '2026-12-19', now: Date.UTC(2026, 11, 18, 15, 0), materials: 'Yes', materialFrom: 'Wood shop', materialList: 'oak' });
    assert.equal(dt(r.at('Perform Service Work').start), 'Fri, Dec 18, 9:00 AM');
    assert.ok(/^Sat, Dec 19 is a weekend\. Perform Service Work is on Fri, Dec 18\. Order\/Manufacture Materials has no time before the service date \(3 days planned\)\.$/.test(r.w.fit[1]), r.w.fit[1]);
    // Seen Friday at 9 AM: it still fits on the Friday.
    r = run({ date: '2026-12-19', now: Date.UTC(2026, 11, 18, 15, 0) });
    assert.equal(dt(r.at('Perform Service Work').start), 'Fri, Dec 18, 9:00 AM');
    // Today, during the day: from now, on the quarter hour.
    r = run({ date: '2026-12-15' });
    assert.equal(dt(r.at('Perform Service Work').start), 'Tue, Dec 15, 12:00 PM');
    assert.equal(r.at('Perform Service Work').minutes, 240);
    // Materials: from now to the close of the day before the service; the work keeps its hours.
    r = run({ date: '2026-12-30', materials: 'Yes', materialList: 'Oak tread', materialFrom: 'Wood shop', billing: 'Charge' });
    const m = r.at('Order/Manufacture Materials'), wk = r.at('Perform Service Work');
    assert.equal(dt(m.start), 'Wed, Dec 23, 8:00 AM'); assert.equal(dt(m.end), 'Tue, Dec 29, 5:00 PM'); assert.equal(m.keptDays, 3);
    assert.equal(dt(wk.start), 'Wed, Dec 30, 8:00 AM'); assert.equal(wk.minutes, 240);
    assert.deepEqual(plain(r.rows.map(x => x.name)), ['Order/Manufacture Materials', 'Perform Service Work', 'Follow Up with Customer', 'Send Final Invoice']);
    assert.ok(r.at('Send Final Invoice').start >= r.at('Follow Up with Customer').end);
    assert.equal(r.at('Send Final Invoice').minutes, 120);
    // Materials with too little time: a warning, the work still on its date.
    r = run({ date: '2026-12-16', materials: 'Yes', materialList: 'x', materialFrom: 'Supplier' });
    assert.equal(r.w.fit[0], 'warn'); assert.ok(/Order\/Manufacture Materials has 5 h before the service date \(3 days planned\)/.test(r.w.fit[1]), r.w.fit[1]);
    assert.equal(dt(r.at('Perform Service Work').start), 'Wed, Dec 16, 8:00 AM');
    // Every task in every case starts and ends inside working hours, and the work is never stretched.
    ['2026-12-16', '2026-12-18', '2026-12-21', '2027-01-04', '2027-02-15'].forEach(d => ['1', '0.25', '9', '20'].forEach(h => {
        const x = run({ date: d, hours: h, materials: 'Yes', materialList: 'x', materialFrom: 'Metal shop', billing: 'Charge' });
        assert.equal(x.at('Perform Service Work').minutes, Math.round(parseFloat(h) * 60), d + ' ' + h);
        x.w.times.forEach((t, i) => { assert.ok(t.end >= t.start, d + ' ' + h + ' row ' + i); if (i) assert.ok(t.start >= x.w.times[i - 1].end, 'order');
            assert.equal(t.start % 15, 0, 'quarter hour start ' + d + ' ' + h + ' row ' + i); });
        const mm = x.at('Order/Manufacture Materials'); assert.ok(mm.keptDays === 3 || /warn/.test(x.w.fit[0]), 'materials 3 days or a warning ' + d);
    }));
});

test('glass panels: the frame is optional at the front desk', () => {
    assert.deepEqual(plain(P.missing(Object.assign({}, base, { materials: 'No', reportedBy: 'Customer', site: 'x', date: '2026-12-20', railType: 'Wood railing', parts: [{ name: 'Glass panels', mat: '' }] }))), []);
});

test('several areas: all listed, Area keeps the first for the picklist', () => {
    const f = Object.assign({}, base, { materials: 'No', areas: ['Main stair', 'Upper railing', 'Other'], area: 'Main stair', location: 'Landing', other: { area: 'Loft' } });
    assert.ok(P.description(f).includes('Areas: Main stair, Upper railing, Other (Loft), Landing'), P.description(f));
    const r = P.record(f, { name: 'X' });
    assert.equal(r.Area, 'Main stair'); assert.deepEqual(plain(r.Areas), ['Main stair', 'Upper railing', 'Other']);
    assert.ok(/data-choices="area" data-multi="1"/.test(svc));
});

test('railing type: full metal is Jeffery, no railing is Tom, wood is Joel; saved and described', () => {
    const own = (parts, rt) => plain(P.ownerTerms(parts, rt));
    assert.deepEqual(own([{ name: 'Spindles', mat: 'Metal' }], 'Full metal railing'), ['jeffery', 'jeffrey']);
    assert.deepEqual(own([{ name: 'Handrail', mat: 'Metal' }], 'Wood railing'), ['joel']);
    assert.deepEqual(own([{ name: 'Treads, risers or stringers', mat: '' }], 'No railing'), ['thomas', 'tom']);
    assert.deepEqual(own([{ name: 'Treads, risers or stringers', mat: '' }], 'Wood railing'), ['thomas', 'tom']);
    assert.deepEqual(own([{ name: 'Handrail', mat: 'Metal' }, { name: 'Treads, risers or stringers', mat: '' }], 'Full metal railing'), ['joel']);   // mixed
    const f = Object.assign({}, base, { materials: 'No', railType: 'Full metal railing', parts: [{ name: 'Spindles', mat: 'Metal' }] });
    assert.equal(P.record(f, { name: 'X' }).Railing_Type, 'Full metal railing');
    assert.deepEqual(plain(P.products(f)), ['Metal railing']);
    assert.ok(P.description(f).includes('Railing: Full metal railing\nParts: Spindles (metal)'));
});

test('estimates: read by service_deal_estimates, no secrets in the repo; Escape closes the pop-up', () => {
    const fn = fs.readFileSync(path.join(root, 'deluge_service_estimates.dg'), 'utf8');
    assert.ok(/string standalone\.service_deal_estimates\(String dealId\)/.test(fn));
    assert.ok(/zcrm_potential_id=" \+ dealId/.test(fn));
    assert.ok(/<ZOHO_CLIENT_SECRET>/.test(fn) && /<ZOHO_BOOKS_REFRESH_TOKEN>/.test(fn), 'placeholders only in the repo copy');
    assert.ok(/FUNCTIONS\.execute\('service_deal_estimates'/.test(svc));
    const f = Object.assign({}, base, { materials: 'No', billing: 'Charge', estimate: { id: '27', number: 'EST-1', total: 120.5, status: 'sent' } });
    const r = P.record(f, { name: 'X' });
    assert.equal(r.Estimate_Number, 'EST-1'); assert.equal(r.Estimate_Total, 120.5); assert.ok(/#\/quotes\/27$/.test(r.Estimate_Link));
    assert.ok(P.description(f).includes('Estimate: EST-1, $120.50 (Sent)'));
    assert.equal(P.record(Object.assign({}, f, { billing: 'No charge' }), { name: 'X' }).Estimate_Number, undefined);
    assert.ok(/e\.key !== 'Escape'/.test(svc) && /ZOHO\.CRM\.UI\.Popup\.close\(\)/.test(svc));
});

test('the service sheet PDF is uploaded last, after CRM Notes.txt, so the project Feed shows it', () => {
    const dg = fs.readFileSync(path.join(__dirname, '..', 'deluge_handoff_function.dg'), 'utf8');
    const svc = fs.readFileSync(path.join(__dirname, '..', 'service.html'), 'utf8');
    assert.ok(/payload\.sheet_file = fname;/.test(svc));
    assert.ok(/sheetFileName = ifnull\(payloadData\.get\("sheet_file"\),""\)\.trim\(\);/.test(dg));
    // Held back in the attachment loop, uploaded after the notes file.
    assert.ok(/if\(sheetFileName != "" && attName == sheetFileName\)\s*\{\s*sheetFile = attFile;\s*sheetHeld = true;\s*\}\s*else/.test(dg));
    assert.ok(dg.indexOf('notesFile = notesText.toFile("CRM Notes.txt");') < dg.indexOf('if(sheetHeld)'));
    assert.ok(/"content":sheetFile,/.test(dg) && /sheetFileName\.replaceAll\("\\\+","%2B"\)/.test(dg));
});

test('accounting: a heads-up at Create for a charged service, Ready to invoice when the work is done', () => {
    const f = { site: '724 Somerset Dr SW', dateLabel: 'Wed, Dec 30, 2026', type: 'Repair', work: 'Two spindles dented.\nStain to match.',
        estimate: { id: '2729689000031323018', number: 'EST-003518', total: 7261.44, status: 'draft' }, notes: { billing: 'PO 4471 & <rush>' } };
    const m = P.accountingEmail(f, { name: 'SERVICE - Laura Epp - Rail', dealName: 'Laura Epp - Rail', owner: 'Joel Brandt', invoice: 'Jeffery Chan' });
    assert.equal(m.subject, 'Charged service created: SERVICE - Laura Epp - Rail');
    assert.ok(/Two spindles dented\.<br>Stain to match\./.test(m.html));
    assert.ok(/PO 4471 &amp; &lt;rush&gt;/.test(m.html));                                   // escaped
    assert.ok(/<a href="https:\/\/books\.zoho\.com\/app\/752973616#\/quotes\/2729689000031323018">EST-003518, \$7,261\.44 \(Draft\)<\/a>/.test(m.html));
    assert.ok(/href="__PROJECT_LINK__"/.test(m.html) && /Jeffery Chan/.test(m.html) && /Joel Brandt/.test(m.html));
    assert.ok(/None linked/.test(P.accountingEmail(Object.assign({}, f, { estimate: null }), { name: 'X' }).html));
    assert.equal(/<td[^>]*>Billing notes<\/td>/.test(P.accountingEmail(Object.assign({}, f, { notes: {} }), { name: 'X' }).html), false);   // empty rows left out
    // The widget sends it only for a charged service; the function sends it once per Service Request.
    assert.ok(/if \(fNow\.billing === 'Charge'\) \{[\s\S]*?payload\.accounting_email = ServicePlan\.accountingEmail\(/.test(svc));
    assert.ok(/acctDue = acctRec != null && ifnull\(acctRec\.get\("Accounting_Notice_Sent"\),""\) == "";/.test(dg));
    assert.ok(/\{"Accounting_Notice_Sent":zoho\.currenttime/.test(dg));
    // A failed send clears the Ready to invoice mark so the next run tries again.
    assert.ok(/catch \(eSend\)\s*\{\s*zoho\.crm\.updateRecord\("Service_Requests",rec\.get\("id"\)\.toLong\(\),\{"Invoice_Notice_Sent":null\}\);/.test(fs.readFileSync(path.join(__dirname, '..', 'deluge_sync_service_status.dg'), 'utf8')));
    assert.ok(/svcType = "Other: " \+ od\.subString\(14,od\.length\(\)\);/.test(fs.readFileSync(path.join(__dirname, '..', 'deluge_sync_service_status.dg'), 'utf8')));
    assert.ok(/to :"accounting@ironwoodstairs\.com"/.test(dg) && /Attachments :file:sheetFile/.test(dg) && /replaceAll\("__PROJECT_LINK__",/.test(dg));
    // Ready to invoice: charged, the work task closed, not sent before; the time is recorded so it goes once.
    const sync = fs.readFileSync(path.join(__dirname, '..', 'deluge_sync_service_status.dg'), 'utf8');
    assert.ok(/if\(ifnull\(t\.get\("name"\),""\)\.contains\("Perform Service Work"\)\)\s*\{\s*workDone = true;/.test(sync));
    assert.ok(/if\(ready && ifnull\(rec\.get\("Billing"\),""\) == "Charge" && ifnull\(rec\.get\("Invoice_Notice_Sent"\),""\) == ""\)/.test(sync));
    assert.ok(/nSubject = "Ready to invoice: " \+ nName;/.test(sync) && /to :"accounting@ironwoodstairs\.com"/.test(sync));
    assert.ok(/\{"Invoice_Notice_Sent":zoho\.currenttime\.toString\("yyyy-MM-dd'T'HH:mm:ss"\) \+ "-06:00"\}/.test(sync));
    assert.ok(sync.indexOf('Invoice_Notice_Sent":zoho') < sync.indexOf('newStatus = "Scheduled";'));     // before the status moves to Done
    // Nothing between a sendmail bracket and its parameters (Deluge rejects a comment there).
    [dg, sync].forEach(code => { for (const mm of code.matchAll(/sendmail\s*\[([\s\S]*?)\]/g)) assert.equal(/\/\//.test(mm[1]), false); });
    // No null assignments and no doubled regex backslashes in the sync.
    assert.equal(/= null;/.test(sync), false);
});

test('the pop-up sizes itself to the screen; the shortcut command passes the Deal id', () => {
    assert.ok(/const fitWindow = \(\) => \{[\s\S]*?ZOHO\.CRM\.UI\.Resize\(\{ width: w, height: h \}\)/.test(svc));
    assert.ok(/Math\.max\(560, Math\.min\(860, aw - 40\)\)/.test(svc) && /Math\.max\(560, Math\.min\(1040, ah - 110\)\)/.test(svc));
    assert.ok(/passed\.dealId/.test(svc) && /fitWindow\(\);/.test(svc));
});

test('stair parts alone are Tom\'s, whatever the railing type', () => {
    const tread = [{ name: 'Treads, risers or stringers' }];
    ['Full metal railing', 'Wood railing', 'No railing', ''].forEach(rt => assert.equal(JSON.stringify(P.ownerTerms(tread, rt)), '["thomas","tom"]', rt));
    assert.equal(JSON.stringify(P.ownerTerms([{ name: 'Handrail', mat: 'Metal' }], 'Full metal railing')), '["jeffery","jeffrey"]');
    assert.equal(JSON.stringify(P.ownerTerms([{ name: 'Handrail', mat: 'Metal' }].concat(tread), 'Full metal railing')), '["joel"]');
});

test('round 2: the heads-up is marked before it is sent; a long sheet is scaled no more than it must be', () => {
    assert.ok(/acctMark = zoho\.crm\.updateRecord\("Service_Requests",srId\.toLong\(\),\{"Accounting_Notice_Sent":zoho\.currenttime/.test(dg));
    assert.ok(dg.indexOf('acctMark = zoho.crm.updateRecord') < dg.indexOf('to :"accounting@ironwoodstairs.com"'));
    assert.ok(/catch \(eAc\)\s*\{\s*zoho\.crm\.updateRecord\("Service_Requests",srId\.toLong\(\),\{"Accounting_Notice_Sent":null\}\);/.test(dg));
    assert.ok(/const fits = \(sc\) => sheetHeight\(PAGE_W_IN \/ sc\) \* sc <= PAGE_H_PX;/.test(svc));
    assert.ok(/if \(restoredAt && !pending\(\)\)/.test(svc));
});

test('Zoho Deluge: no loop over ifnull(...) (Zoho refuses the save with "Expecting ;"); .keys() and .get() are fine', () => {
    ['deluge_handoff_function.dg', 'deluge_sync_service_status.dg', 'deluge_fill_service.dg'].forEach(f => {
        const code = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
        for (const m of code.matchAll(/for each\s+\w+\s+in\s+([^\n]+)/g)) assert.equal(/^ifnull\(/.test(m[1].trim()), false, f + ': ' + m[0]);
    });
});

test('originally installed on: from the job project, else left to pick by hand', () => {
    const t = (name, end_date) => ({ name, end_date });
    const job = { name: 'Findlay Group - RAIL - 256 Grizzly', end_date: '10-06-2026', tasks: [t('Send Final Invoice', '09-30-2026'), t('Installation', '09-28-2026')] };
    assert.deepEqual(plain(P.installedOn([job], '2026-12-16')), { iso: '2026-09-28', from: 'Findlay Group - RAIL - 256 Grizzly' });
    // No Installation task: the final invoice task; a bracket prefix is read through.
    const glass = { name: 'Zsolt Vigh - Glass', end_date: '10-06-2026', tasks: [t('[Admin] [S&I] Send Final Invoice', '10-05-2026'), t('[Int Glass] [S&I] Confirm Schedule Installation', '10-01-2026')] };
    assert.equal(P.installedOn([glass], '2026-12-16').iso, '2026-10-05');
    // No tasks with a date: the project end date.
    assert.equal(P.installedOn([{ name: 'Old job', end_date: '11-06-2024', tasks: [] }], '2026-12-16').iso, '2024-11-06');
    // Service projects never count; the latest finished job wins; future dates are not installed yet.
    const svc = { name: 'SERVICE - Findlay Group', end_date: '12-01-2026', tasks: [t('[Service] Perform Service Work', '12-01-2026')] };
    const future = { name: 'Phase 2', end_date: '01-20-2027', tasks: [t('Installation', '01-15-2027')] };
    assert.equal(P.installedOn([job, svc, future, glass], '2026-12-16').iso, '2026-10-05');
    assert.equal(P.installedOn([svc, future], '2026-12-16'), null);
    assert.equal(P.installedOn([], '2026-12-16'), null);
    assert.equal(P.installedOn([{ name: 'No dates', tasks: [] }], '2026-12-16'), null);
    // Geoff Wilcox (Dec 16 2026): the install task is "Install Full Metal Railing", completed Dec 10; the
    // final invoice is planned for today. The install day wins, by when it was completed.
    const geoff = { name: 'Geoff Wilcox - RAIL - 5840 Bow Crescent NW - Production', end_date: '12-01-2026', tasks: [
        { name: '[Welding] Schedule Full Metal Install', end_date: '10-26-2026', completed_time: '11-26-2026' },
        { name: '[Welding] Install Full Metal Railing', end_date: '11-26-2026', completed_time: '12-10-2026' },
        { name: '[Welding] QA - Full Metal Install', end_date: '12-11-2026', completed_time: '12-10-2026' },
        { name: '[Admin] Send Final Invoice', end_date: '12-16-2026', completed_time: '12-11-2026' }] };
    assert.equal(P.installedOn([geoff], '2026-12-16').iso, '2026-12-10');
    ['Install Railing', 'Install Finished Stair [Western, Straight]', 'Installation'].forEach(n =>
        assert.equal(P.installedOn([{ name: 'J', end_date: '', tasks: [{ name: '[Rail] ' + n, end_date: '11-02-2026' }, { name: 'Send Final Invoice', end_date: '11-20-2026' }] }], '2026-12-16').iso, '2026-11-02', n));
});

test('audit Dec 16: pencilled dates say so; Not sure lets the parts decide the product; drafts skip owner-only answers', () => {
    const f = { work: 'x', site: 'y', dateLabel: 'Tue, Dec 22, 2026', datePencilled: true, billing: 'No charge', materials: 'No', parts: [], railType: 'Not sure' };
    const d = P.description(f);
    assert.ok(/Visit: pencilled in for Tue, Dec 22, 2026; the service owner books the date with the customer/.test(d) && !/Preferred date/.test(d), d);
    assert.ok(/Preferred date: Tue, Dec 22, 2026/.test(P.description(Object.assign({}, f, { datePencilled: false }))));
    assert.equal(JSON.stringify(plain(P.products({ railType: 'Not sure', parts: [{ name: 'Handrail', mat: 'Metal' }, { name: 'Posts', mat: 'Metal' }] }))), '["Metal railing"]');
    assert.ok(/const visible = \(el\) => el && !el\.closest\('#ownerOnly'\);/.test(svc) && /if \(el\.id && visible\(el\)\) d\.values/.test(svc));
    assert.ok(/install_date_title: f\.datePencilled \? 'Visit' : 'Preferred date'/.test(svc));
    assert.ok(/try \{ localStorage\.removeItem\(pendingKey\(\)\); \} catch \(e\) \{\}\n\s*estPending = '';/.test(svc), 'Reset forgets an unfinished try');
});
