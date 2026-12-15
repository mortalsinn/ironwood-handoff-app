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

test('service tasks: labour only, charged and no charge', () => {
    assert.deepEqual(names(Object.assign({}, base, { materials: 'No' })), [
        '[Service] Schedule Service with Customer', '[Service] Perform Service Work (crew of 2)', '[Service] Service Photos',
        '[Service] Follow Up with Customer', '[Service] Send Final Invoice']);
    assert.deepEqual(names(Object.assign({}, base, { materials: 'No', billing: 'No charge', crew: '1' })), [
        '[Service] Schedule Service with Customer', '[Service] Perform Service Work (crew of 1)', '[Service] Service Photos',
        '[Service] Follow Up with Customer']);
    // Perform Service Work takes the estimated hours, to the quarter hour.
    const perform = P.tasks(Object.assign({}, base, { hours: '2.6' })).find(t => t.name === 'Perform Service Work');
    assert.equal(perform.unit, 'hrs'); assert.equal(perform.amount, 2.5); assert.equal(perform.site, true); assert.equal(perform.esa, true);
});

test('service tasks: wood shop, metal shop and supplier materials', () => {
    const wood = names(Object.assign({}, base, { materials: 'Yes', materialList: 'Oak treads x3\nStain', materialFrom: 'Wood shop' }));
    assert.deepEqual(wood.slice(0, 4), ['[Service] Schedule Service with Customer', '[Service] Order Materials (Oak treads x3, Stain)',
        '[Service] Manufacture Materials (Wood shop)', '[Service] Perform Service Work (crew of 2)']);
    const metal = names(Object.assign({}, base, { materials: 'Yes', materialList: '42" post', materialFrom: 'Metal shop' }));
    assert.ok(metal.indexOf('[Service] Manufacture Materials (Metal shop)') !== -1);
    assert.ok(metal.indexOf('[Service] Order Materials (42 post)') !== -1);          // no quote in a task name
    const sup = names(Object.assign({}, base, { materials: 'Yes', materialList: 'Glass panel', materialFrom: 'Supplier' }));
    assert.ok(sup.indexOf('[Service] Order Materials (Glass panel)') !== -1);
    assert.equal(sup.some(n => /Manufacture/.test(n)), false);
    // Owners by role: materials go to the shop that makes them (picked on screen).
    assert.deepEqual(plain(P.tasks(Object.assign({}, base, { materials: 'Yes', materialList: 'x', materialFrom: 'Metal shop' })).map(t => t.role)),
        ['SCHEDULE', 'MATERIALS', 'MATERIALS', 'SERVICE', 'SERVICE', 'SCHEDULE', 'INVOICE']);
    // A long list is cut to one line.
    const long = P.tasks(Object.assign({}, base, { materials: 'Yes', materialList: 'x'.repeat(300), materialFrom: 'Supplier' }))[1];
    assert.ok(P.taskName(long).length < 130);
});

test('every service task carries its scheduler category; the shared scheduler is unchanged', () => {
    const cats = {};
    P.tasks(Object.assign({}, base, { materials: 'Yes', materialList: 'x', materialFrom: 'Wood shop', billing: 'Charge' })).forEach(t => { cats[t.name] = t.cat; });
    assert.deepEqual(plain(cats), {
        'Schedule Service with Customer': 'scheduling', 'Order Materials': 'ordering', 'Manufacture Materials': 'production',
        'Perform Service Work': 'fixed', 'Service Photos': 'checks', 'Follow Up with Customer': 'closeout', 'Send Final Invoice': 'closeout' });
    // Where the scheduler's own rules name a category, they agree (Perform Service Work is set here only).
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
    assert.deepEqual(plain(P.missing({ materials: 'Yes' })), ['Reported by', 'Site address', 'What needs doing', 'Billing', 'Materials list', 'Source', 'Crew size', 'Estimated hours']);
    assert.deepEqual(plain(P.missing(Object.assign({}, base, { materials: 'No', reportedBy: 'Customer', site: 'x' }))), []);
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
