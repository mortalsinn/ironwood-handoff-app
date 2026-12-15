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

test('every service task has its scheduler category', () => {
    const cats = {};
    P.tasks(Object.assign({}, base, { materials: 'Yes', materialList: 'x', materialFrom: 'Wood shop' })).forEach(t => { cats[t.name] = S.categoryOf(P.taskName(t)); });
    assert.deepEqual(cats, {
        'Schedule Service with Customer': 'scheduling', 'Order Materials': 'ordering', 'Manufacture Materials': 'production',
        'Perform Service Work': 'fixed', 'Service Photos': 'checks', 'Follow Up with Customer': 'closeout', 'Send Final Invoice': 'closeout' });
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
    assert.deepEqual(plain(P.missing({ materials: 'Yes' })), ['Reported by', 'Site address', 'What needs doing', 'Billing', 'Materials', 'Material from', 'Labour']);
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
