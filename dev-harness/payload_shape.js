// Payload shape check against live (v15.83) payloads. Exit 0 when every payload passes, else 1.
//   node payload_shape.js <live payload dir> <payload file or dir> [...]
// Each task must have the same keys and value types as a task shape seen in the live payloads; no
// empty or duplicate task names in a list; every task's list in task_lists, milestones and
// list_create_order; valid dates and times inside working hours; person_responsible a stub user id
// or ""; names and notes free of anything that breaks the Deluge JSON parse or a form-encoded call.
const fs = require('fs'), path = require('path'), vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const blk = /\/\* ==== SCHEDULER: BEGIN[\s\S]*?\/\* ==== SCHEDULER: END ==== \*\//.exec(html)[0];
const { HandoffScheduler: S } = vm.runInNewContext(blk + '\n;({ SCHEDULE_CONFIG, HandoffScheduler })', {});
const stub = fs.readFileSync(path.join(__dirname, 'zoho-stub.js'), 'utf8');
const USERS = new Set([...stub.matchAll(/id: '(\d+)', name:/g)].map(m => m[1]));
const files = (p) => fs.statSync(p).isDirectory() ? fs.readdirSync(p).filter(f => f.endsWith('.json')).map(f => path.join(p, f)) : [p];
const [liveDir, ...targets] = process.argv.slice(2);
if (!liveDir || !targets.length) { console.log('usage: node payload_shape.js <live dir> <payloads...>'); process.exit(2); }
const sig = (t) => Object.keys(t).sort().map(k => k + ':' + (Array.isArray(t[k]) ? 'array' : t[k] === null ? 'null' : typeof t[k])).join(',');
const tasksOf = (p) => p.ordered_tasks || [].concat(...Object.keys(p.task_lists || {}).map(k => p.task_lists[k]));
const liveShapes = new Set();
files(liveDir).forEach(f => tasksOf(JSON.parse(fs.readFileSync(f, 'utf8'))).forEach(t => liveShapes.add(sig(t))));
const hm = (s) => { const m = /^(\d{2}):(\d{2})$/.exec(s || ''); return m ? (+m[1]) * 60 + (+m[2]) : NaN; };
const isoOf = (d) => { const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(d || ''); return m ? m[3] + '-' + m[1] + '-' + m[2] : ''; };
// Breaks the hand-built JSON or a form field: quotes, backslashes, control characters (newlines in a name).
const unsafe = (s, allowNl) => /["\\]/.test(s) || (allowNl ? /[\x00-\x09\x0b-\x1f]/ : /[\x00-\x1f]/).test(s);
let failed = 0;
targets.forEach(tp => files(tp).forEach(f => {
  const p = JSON.parse(fs.readFileSync(f, 'utf8'));
  const errs = [];
  const tasks = tasksOf(p);
  const lists = new Set(Object.keys(p.task_lists || {}));
  const msLists = new Set((p.milestones || []).map(m => m.list));
  const order = new Set(p.list_create_order || []);
  const seen = {};
  tasks.forEach((t, i) => {
    const at = '#' + i + ' ' + t.name;
    if (!liveShapes.has(sig(t))) errs.push(at + ': keys or types not in live (' + sig(t) + ')');
    if (!t.name || !String(t.name).trim()) errs.push(at + ': empty name');
    const k = t.list + '|' + t.name;
    if (seen[k]) errs.push(at + ': duplicate name in ' + t.list); seen[k] = 1;
    if (!lists.has(t.list)) errs.push(at + ': list ' + t.list + ' not in task_lists');
    if (p.milestones && !msLists.has(t.list)) errs.push(at + ': list ' + t.list + ' not in milestones');
    if (p.list_create_order && !order.has(t.list)) errs.push(at + ': list ' + t.list + ' not in list_create_order');
    [['start', t.start_date, t.start_time], ['end', t.end_date, t.end_time]].forEach(([w, d, tm]) => {
      const iso = isoOf(d), m = hm(tm);
      if (!iso || isNaN(new Date(iso + 'T12:00:00Z'))) { errs.push(at + ': bad ' + w + ' date ' + d); return; }
      if (!S.isWorkDayIso(iso)) errs.push(at + ': ' + w + ' on a day off ' + d);
      const wd = new Date(iso + 'T12:00:00Z').getUTCDay(), wh = S.config.workingHours[wd];
      if (isNaN(m) || m % 15) errs.push(at + ': bad ' + w + ' time ' + tm);
      else if (wh && (m < hm(wh[0]) || m > hm(wh[1]))) errs.push(at + ': ' + w + ' time ' + tm + ' outside hours');
    });
    if (isoOf(t.start_date) + t.start_time > isoOf(t.end_date) + t.end_time) errs.push(at + ': ends before it starts');
    if (!(t.person_responsible === '' || USERS.has(String(t.person_responsible)))) errs.push(at + ': person_responsible ' + t.person_responsible);
    if (unsafe(String(t.name), false)) errs.push(at + ': unsafe characters in the name');
    if (String(t.name).length > 255) errs.push(at + ': name over 255 characters');
    if (t.description !== undefined && unsafe(String(t.description), true)) errs.push(at + ': unsafe characters in the note');
  });
  Object.keys(p.task_lists || {}).forEach(l => { if (unsafe(l, false) || l.length > 100) errs.push('list name ' + l); });
  (p.milestones || []).forEach(m => { if (!lists.has(m.list)) errs.push('milestone ' + m.name + ' list ' + m.list + ' has no tasks'); });
  if (errs.length) failed++;
  console.log((errs.length ? 'FAIL ' : 'ok   ') + path.basename(f) + ' | ' + tasks.length + ' tasks' + (errs.length ? '\n   ' + errs.slice(0, 8).join('\n   ') : ''));
}));
console.log(failed ? failed + ' payload(s) failed' : 'all payloads pass');
process.exit(failed ? 1 : 0);
