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
    assert.deepEqual(names(Object.assign({}, base, { materials: 'No' })), ['[Service] Perform Service Work (crew of 2)', '[Service] Follow Up with Customer', '[Service] Send Final Invoice']);
    assert.deepEqual(names(Object.assign({}, base, { materials: 'No', billing: 'No charge', crew: '1' })), ['[Service] Perform Service Work (crew of 1)', '[Service] Follow Up with Customer']);
    // Materials needed: one Order/Manufacture Materials task first (spec 1.3), for the same owner.
    assert.deepEqual(names(Object.assign({}, base, { materials: 'Yes', materialList: 'Oak treads x3', materialFrom: 'Wood shop', billing: 'No charge' })),
        ['[Service] Order/Manufacture Materials (Wood shop: Oak treads x3)', '[Service] Perform Service Work (crew of 2)', '[Service] Follow Up with Customer']);
    assert.deepEqual(plain(P.tasks(Object.assign({}, base, { materials: 'Yes', materialList: 'x', materialFrom: 'Supplier', billing: 'Charge' })).map(t => t.role)), ['SERVICE', 'SERVICE', 'SERVICE', 'INVOICE']);
    assert.ok(P.taskName(P.tasks(Object.assign({}, base, { materials: 'Yes', materialList: 'y'.repeat(300), materialFrom: 'Supplier' }))[0]).length < 130);
    assert.deepEqual(plain(P.tasks(Object.assign({}, base, { billing: 'Charge' })).map(t => t.role)), ['SERVICE', 'SERVICE', 'INVOICE']);
    // Perform Service Work takes the estimated hours, to the quarter hour.
    const perform = P.tasks(Object.assign({}, base, { hours: '2.6' })).find(t => t.name === 'Perform Service Work');
    assert.equal(perform.unit, 'hrs'); assert.equal(perform.amount, 2.5); assert.equal(perform.site, true); assert.equal(perform.esa, true);
});

test('the service owner by product: Tom stairs, Jeffery metal, Joel other railings', () => {
    assert.deepEqual(plain(P.ownerTerms(['Stairs'])), ['thomas', 'tom']);
    assert.deepEqual(plain(P.ownerTerms(['Metal railing'])), ['jeffery', 'jeffrey']);
    ['Wood railing', 'Glass railing', 'Wall rail', 'Other'].forEach(p => assert.deepEqual(plain(P.ownerTerms([p])), ['joel'], p));
    assert.deepEqual(plain(P.ownerTerms(['Wood railing', 'Glass railing'])), ['joel']);
    assert.deepEqual(plain(P.ownerTerms(['Stairs', 'Metal railing'])), ['joel']);     // mixed: Joel, changeable on screen
    assert.deepEqual(plain(P.ownerTerms([])), ['joel']);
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
    assert.ok(/cat: r\.cat \|\| S\.categoryOf\(r\.name\)/.test(svc));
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
        area: 'Main stair', location: 'Upper landing', product: ['Wood railing', 'Stairs'], origInstallLabel: 'Thu, Jun 25, 2026',
        work: 'Loose baluster\nRe-pin', cause: 'Workmanship', dateLabel: 'Wed, Dec 23, 2026',
        materials: 'Yes', materialList: 'Oak baluster', materialFrom: 'Wood shop', specs: 'Match stain' });
    assert.equal(P.description(full), [
        'Request\nReported by: Builder\nDate reported: Tue, Dec 15, 2026\nUrgency: Urgent',
        'Contact & Site\nContact: Dana Fox, 403-555-0142\nSite: 12 Elm St SW\nAccess:\nLockbox 4412',
        'What & Where\nArea: Main stair, Upper landing\nProduct: Wood railing, Stairs\nOriginal install: Thu, Jun 25, 2026',
        'Service\nType: Repair\nWhat needs doing:\nLoose baluster\nRe-pin\nLikely cause: Workmanship\nPreferred date: Wed, Dec 23, 2026',
        'Billing\nCharge',
        'Materials\nFrom the wood shop\nOak baluster',
        'Labour\nCrew of 2, 3 h estimated',
        'Specs & Shop Instructions\nMatch stain'].join('\n\n'));
    // Empty answers are left out, whole sections too.
    const bare = P.description(Object.assign({}, base, { materials: 'No', site: '12 Elm St SW' }));
    assert.equal(bare, 'Contact & Site\nSite: 12 Elm St SW\n\nService\nType: Repair\nWhat needs doing:\nFix it\n\nBilling\nCharge\n\nMaterials\nNone (labour only)\n\nLabour\nCrew of 2, 3 h estimated');
    assert.equal(P.requestMeta(full), 'Reported by Builder, Tue, Dec 15, 2026, Urgent');
    assert.deepEqual(plain(P.missing({ materials: 'Yes' })), ['Reported by', 'Site address', 'What needs doing', 'Billing', 'Materials list', 'Source', 'Crew size', 'Estimated hours', 'Preferred service date']);
    assert.deepEqual(plain(P.missing(Object.assign({}, base, { materials: 'No', reportedBy: 'Customer', site: 'x', date: '2026-12-20' }))), []);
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
        access: 'Lockbox', area: 'Main stair', location: 'Upper landing', product: ['Wood railing', 'Stairs'], work: 'Fix it', cause: 'Workmanship',
        materials: 'Yes', materialList: 'Oak baluster', materialFrom: 'Wood shop', crew: '2', hours: '3.5', specs: 'Match stain' });
    const r = plain(P.record(f, { name: 'SERVICE - X', dealId: '11', contactId: '22', accountId: '33', ownerId: '44', reportedIso: '2026-12-15', origInstallIso: '2026-06-25', dateIso: '2026-12-23' }));
    assert.deepEqual(r, { Name: 'SERVICE - X', Deal: { id: '11' }, Contact: { id: '22' }, Account: { id: '33' }, Owner: { id: '44' }, Status: 'Requested',
        Billing: 'Charge', Service_Type: 'Repair', Reported_By: 'Builder', Date_Reported: '2026-12-15', Urgency: 'Urgent', On_site_Contact: 'Dana Fox',
        Site_Phone: '403-555-0142', Site_Address: '12 Elm St SW', Site_Access: 'Lockbox', Area: 'Main stair', Location: 'Upper landing',
        Product: ['Wood railing', 'Stairs'], Original_Install_Date: '2026-06-25', What_Needs_Doing: 'Fix it', Likely_Cause: 'Workmanship',
        Materials_Needed: 'Yes', Materials: 'Oak baluster', Material_From: 'Wood shop', Crew_Size: 2, Estimated_Hours: 3.5, Shop_Instructions: 'Match stain',
        Preferred_Date: '2026-12-23' });
    const bare = plain(P.record(Object.assign({}, base, { materials: 'No' }), { name: 'SERVICE - X', dealId: '11' }));
    assert.deepEqual(Object.keys(bare), ['Name', 'Deal', 'Status', 'Billing', 'Service_Type', 'What_Needs_Doing', 'Materials_Needed', 'Crew_Size', 'Estimated_Hours']);
    // Every field name is one of the module's.
    const FIELDS = ['Name', 'Deal', 'Contact', 'Account', 'Owner', 'Status', 'Billing', 'Service_Type', 'Reported_By', 'Date_Reported', 'Urgency', 'On_site_Contact',
        'Site_Phone', 'Site_Address', 'Site_Access', 'Area', 'Location', 'Product', 'Original_Install_Date', 'What_Needs_Doing', 'Likely_Cause', 'Materials_Needed',
        'Materials', 'Material_From', 'Crew_Size', 'Estimated_Hours', 'Shop_Instructions', 'Preferred_Date', 'Project_ID', 'Project_Link'];
    Object.keys(r).forEach(k => assert.ok(FIELDS.indexOf(k) !== -1, k));
    // The widget saves the record before the project and never creates a project without it.
    assert.ok(svc.indexOf("insertRequest(ServicePlan.record(") < svc.indexOf("payload.service_request_id = recId;"));
    assert.ok(/No project was created\./.test(svc));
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

test('an "Other" answer carries what was typed: description, request line and Other Details', () => {
    const f = { reportedBy: 'Other trade', area: 'Other', location: 'Upper hall', product: ['Stairs', 'Other'], type: 'Other', cause: 'Other trades',
                work: 'Fix it', billing: 'Charge', materials: 'No', crew: '1', hours: '2', site: '1 Elm St',
                other: { reportedBy: 'Painter', area: 'Loft landing', product: 'Newel cap', type: 'Touch-up', cause: 'Drywaller' } };
    const d = P.description(f);
    assert.ok(d.includes('Reported by: Other trade (Painter)'));
    assert.ok(d.includes('Area: Other (Loft landing), Upper hall'));
    assert.ok(d.includes('Product: Stairs, Other (Newel cap)'));
    assert.ok(d.includes('Type: Other (Touch-up)'));
    assert.ok(d.includes('Likely cause: Other trades (Drywaller)'));
    assert.equal(P.requestMeta(f), 'Reported by Other trade (Painter)');
    const r = P.record(f, { name: 'SERVICE - X' });
    assert.equal(r.Other_Details, 'Reported by: Painter\nArea: Loft landing\nProduct: Newel cap\nService type: Touch-up\nLikely cause: Drywaller');
    assert.equal(r.Area, 'Other');                       // the picklist keeps its own value
    // Nothing typed: no Other Details, the description unchanged.
    assert.equal(P.record(Object.assign({}, f, { other: {} }), { name: 'X' }).Other_Details, undefined);
});

test('Service Request status follows the project, forward only; manual records get the widget address rule', () => {
    const sync = fs.readFileSync(path.join(root, 'deluge_sync_service_status.dg'), 'utf8');
    assert.ok(/void schedule\.sync_service_status\(\)/.test(sync));
    assert.ok(/rank = \{"Requested":0,"Scheduled":1,"In progress":2,"Done":3\};/.test(sync));
    assert.ok(/if\(ifnull\(rank\.get\(newStatus\),0\) > ifnull\(rank\.get\(status\),0\)\)/.test(sync), 'never moves a status back');
    assert.ok(/if\(closed == total\)\s*\{\s*newStatus = "Done";/.test(sync));
    assert.ok(/connection:"zoho_projects_connection"/.test(sync));
    // Cancelled: never touched; a deleted project (6404) marks its request Cancelled.
    assert.ok(/if\(status != "Done" && status != "Cancelled" && pid != ""\)/.test(sync));
    assert.ok(/if\(errCode == "6404"\)\s*\{\s*zoho\.crm\.updateRecord\("Service_Requests",rec\.get\("id"\)\.toLong\(\),\{"Status":"Cancelled"\}\);/.test(sync));
    // create_handoff_tasks moves a new request to Scheduled, only from Requested or blank.
    assert.ok(/srMap\.put\("Status","Scheduled"\);/.test(dg));
    assert.ok(/ifnull\(srNow\.get\("Status"\),""\) == "Requested"/.test(dg));
    // fill_service_from_deal: the part of the Deal name after the scope, as the widget does.
    const fill = fs.readFileSync(path.join(root, 'deluge_fill_service.dg'), 'utf8');
    assert.ok(/parts = dealName\.replaceAll\(" \\\\\| "," - "\)\.toList\(" - "\);/.test(fill));
    assert.ok(/supply only\|tbc\|tbd\|budget/.test(fill) && /supply only\|tbc\|tbd\|budget/.test(svc));
});

test('the assignment email says what was assigned: service or first task, never "up first"', () => {
    assert.ok(!/up first|You are first/i.test(dg));
    assert.ok(/kickoffSubject = "Service assigned to you: " \+ projectName;/.test(dg));
    assert.ok(/kickoffSubject = "First task assigned to you: " \+ projectName;/.test(dg));
    assert.ok(/job_address: String\(f\.site \|\| ''\)\.trim\(\),/.test(svc));
});
