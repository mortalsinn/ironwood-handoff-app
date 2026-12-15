// Network test copy of the Ironwood Handoff widget, for coworkers on the office network.
// http://<this computer>:5050  (Jeff's desktop: http://192.168.1.195:5050)
//
// - Serves the CURRENT index.html from disk on every request, so a refresh shows the latest dev.
// - The Zoho SDK is replaced by zoho-stub.js: sample deals and people, and nothing is ever sent
//   to Zoho. Generate shows the payload that would have been sent, in a panel.
// - Run: node dev-harness/serve.js   (systemd user service: handoff-testcopy.service)
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = +process.env.PORT || 5050;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = path.join(__dirname, '..');
const INDEX = path.join(ROOT, 'index.html');
const STUB = path.join(__dirname, 'zoho-stub.js');
const SDK_TAG = '<script defer src="https://live.zwidgets.com/js-sdk/1.2/ZohoEmbededAppSDK.min.js"></script>';

// Sample deals. Names are made up; the widget reads the address from the deal name.
const DEALS = [
    { id: '9101', title: 'Renovation, wood railing', note: 'Answer: Renovation, wood railing, straight, wood spindles.',
      deal: { Deal_Name: 'Sample Homeowner - RAIL - 101 Sample Street SW', Account_Name: { name: 'Sample Homeowner' } } },
    { id: '9102', title: 'Finished stair, two sub-projects', note: 'Set 2 sub-projects: a finished stair in the first, a railing in the second.',
      deal: { Deal_Name: 'Sample Builder - STAIRS + RAIL - 202 Example Avenue NW', Account_Name: { name: 'Sample Builder Ltd' } } },
    { id: '9103', title: 'Glass railing', note: 'Answer: railing, glass (framed or frameless).',
      deal: { Deal_Name: 'Sample Owner - GLASS RAIL - 303 Demo Road SE', Account_Name: { name: 'Sample Owner' } } }
];

const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const BANNER_CSS = `
#tcBanner { position: fixed; top: 6px; left: 50%; transform: translateX(-50%); z-index: 99999; pointer-events: none;
  background: #b45309; color: #fff; font: 600 12px/1.2 system-ui, sans-serif; padding: 5px 12px; border-radius: 999px;
  box-shadow: 0 2px 10px rgba(0,0,0,.35); white-space: nowrap; }
#tcPanel { position: fixed; inset: 0; z-index: 100000; background: rgba(2,6,23,.82); display: none; align-items: center; justify-content: center; padding: 24px; }
#tcPanel.open { display: flex; }
#tcPanel .box { background: #0f172a; color: #e2e8f0; border: 1px solid #334155; border-radius: 14px; width: min(1100px, 100%); max-height: 100%;
  display: flex; flex-direction: column; font: 13px/1.45 system-ui, sans-serif; box-shadow: 0 10px 40px rgba(0,0,0,.5); }
#tcPanel header { display: flex; align-items: center; justify-content: space-between; padding: 14px 18px; border-bottom: 1px solid #1e293b; }
#tcPanel header b { font-size: 15px; }
#tcPanel .body { overflow: auto; padding: 14px 18px; }
#tcPanel table { width: 100%; border-collapse: collapse; margin: 6px 0 14px; }
#tcPanel th, #tcPanel td { text-align: left; padding: 4px 8px; border-bottom: 1px solid #1e293b; vertical-align: top; }
#tcPanel th { color: #94a3b8; font-weight: 600; font-size: 12px; }
#tcPanel h4 { margin: 12px 0 4px; font-size: 13px; color: #7dd3fc; }
#tcPanel pre { white-space: pre-wrap; word-break: break-word; background: #020617; padding: 10px; border-radius: 8px; font-size: 11.5px; }
#tcPanel button { background: #0284c7; color: #fff; border: 0; border-radius: 8px; padding: 7px 14px; font-weight: 600; cursor: pointer; }
`;

// Runs after the stub: show the payload instead of calling Zoho.
const PANEL_JS = `
(function () {
  var who = {};
  (window.__ZSTUB.users || []).forEach(function (u) { who[u.id] = u.name; });
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function show(p) {
    var el = document.getElementById('tcPanel');
    var tasks = p.ordered_tasks || [].concat.apply([], Object.keys(p.task_lists || {}).map(function (k) { return (p.task_lists[k] || []).map(function (t) { t.list = t.list || k; return t; }); }));
    var h = '<p>Nothing was sent to Zoho. This is what would be created.</p>';
    // The Service widget saves a Service Requests record first; show it above the project.
    var rec = p.service_request_id && window.__SR ? window.__SR[p.service_request_id] : null;
    if (rec) {
      h += '<h4>Service Requests record (' + esc(p.service_request_id) + ')</h4><table>';
      Object.keys(rec).forEach(function (k) { if (k === 'id') return; var v = rec[k];
        h += '<tr><th>' + esc(k) + '</th><td>' + esc(v && typeof v === 'object' ? (Array.isArray(v) ? v.join(', ') : (v.id || JSON.stringify(v))) : v) + '</td></tr>'; });
      h += '</table><h4>Project: ' + esc(p.project_name || '') + '</h4>';
    }
    h += '<table><tr><th>Install date</th><td>' + esc(p.install_date_label || 'none') + '</td><th>Schedule</th><td>' + esc(p.schedule_mode === 'install_date' ? 'Back from the install date' : 'Planned days from today') + '</td></tr>';
    h += '<tr><th>Project start</th><td>' + esc(p.project_start) + '</td><th>Project end</th><td>' + esc(p.project_end) + '</td></tr></table>';
    if (p.milestones && p.milestones.length) {
      h += '<h4>Milestones</h4><table><tr><th>Name</th><th>Start</th><th>End</th></tr>';
      p.milestones.slice().reverse().forEach(function (m) { h += '<tr><td>' + esc(m.name) + '</td><td>' + esc(m.start_date) + '</td><td>' + esc(m.end_date) + '</td></tr>'; });
      h += '</table>';
    }
    h += '<h4>Tasks (' + tasks.length + ')</h4><table><tr><th>Task list</th><th>Task</th><th>Owner</th><th>Start</th><th>End</th></tr>';
    tasks.forEach(function (t) {
      h += '<tr><td>' + esc(t.list || '') + '</td><td>' + esc(t.name) + '</td><td>' + esc(t.owner_name || who[t.person_responsible] || '') + '</td><td>'
        + esc(t.start_date) + ' ' + esc(t.start_time || '') + '</td><td>' + esc(t.end_date) + ' ' + esc(t.end_time || '') + '</td></tr>';
    });
    h += '</table><details><summary>Full payload (JSON)</summary><pre>' + esc(JSON.stringify(p, null, 2)) + '</pre></details>';
    el.querySelector('.body').innerHTML = h;
    el.classList.add('open');
  }
  var ex = window.ZOHO.CRM.FUNCTIONS.execute;
  window.ZOHO.CRM.FUNCTIONS.execute = function (name, req) {
    return ex(name, req).then(function (r) {
      if (name === 'create_handoff_tasks' && window.__LAST_PAYLOAD) setTimeout(function () { show(window.__LAST_PAYLOAD); }, 300);
      return r;
    });
  };
  document.addEventListener('click', function (e) { if (e.target && e.target.id === 'tcClose') document.getElementById('tcPanel').classList.remove('open'); });
})();
`;

function pickerPage() {
    const items = DEALS.map(d => `<li><a href="/deal/${d.id}/crm">${esc(d.title)}</a><div class="n">${esc(d.deal.Deal_Name)}</div><div class="n">${esc(d.note)}</div></li>`).join('');
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Handoff Test Copy</title><style>
body { margin: 0; background: #0f172a; color: #e2e8f0; font: 15px/1.5 system-ui, sans-serif; }
main { max-width: 760px; margin: 0 auto; padding: 32px 16px; }
h1 { font-size: 22px; margin: 0 0 4px; } p { color: #94a3b8; }
.b { display: inline-block; background: #b45309; color: #fff; font-weight: 600; font-size: 12px; padding: 4px 10px; border-radius: 999px; }
ul { list-style: none; padding: 0; } li { background: #111c33; border: 1px solid #334155; border-radius: 12px; padding: 14px 16px; margin: 10px 0; }
a { color: #7dd3fc; font-weight: 600; font-size: 16px; text-decoration: none; } a:hover { text-decoration: underline; } .n { color: #94a3b8; font-size: 13px; }
</style></head><body><main><span class="b">Test copy: sample data, nothing is sent to Zoho</span>
<h1>Ironwood Handoff, test copy</h1><p>Pick a sample deal. It opens a Deal page like CRM, with the Handoff to Production menu. The forms are the current development version. Generate shows what would be sent to Zoho; nothing is sent.
Each browser keeps its own draft per deal; Reset in the form starts over.</p><ul>${items}</ul></main></body></html>`;
}

// A CRM-like Deal page for the test copy: the "Handoff to Production" menu opens the widgets in a
// pop-up the size Zoho uses, so the buttons can be tried the way people meet them in CRM.
function crmPage(d) {
    const name = esc(d.deal.Deal_Name);
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name}</title><style>
body { margin: 0; background: #f4f5f7; color: #1f2937; font: 14px/1.5 system-ui, sans-serif; }
.tb { background: #b45309; color: #fff; font-weight: 600; font-size: 12px; padding: 6px 16px; }
header { background: #fff; border-bottom: 1px solid #e5e7eb; padding: 16px 24px; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
header a.back { color: #6b7280; text-decoration: none; font-size: 20px; } h1 { font-size: 20px; margin: 0; flex: 1; min-width: 240px; }
.btn { border: 1px solid #d1d5db; background: #fff; border-radius: 6px; padding: 7px 14px; font: inherit; cursor: pointer; }
.btn.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
.split { position: relative; display: inline-flex; } .split .btn:first-child { border-radius: 6px 0 0 6px; } .split .btn:last-child { border-radius: 0 6px 6px 0; border-left: 0; padding: 7px 10px; }
.menu { position: absolute; right: 0; top: 40px; background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; box-shadow: 0 8px 24px rgba(0,0,0,.12); min-width: 230px; padding: 6px; display: none; z-index: 5; }
.menu.open { display: block; } .menu button { display: block; width: 100%; text-align: left; background: none; border: 0; padding: 9px 12px; border-radius: 6px; font: inherit; cursor: pointer; }
.menu button:hover { background: #f3f4f6; } .menu .muted { color: #9ca3af; cursor: default; } .menu hr { border: 0; border-top: 1px solid #f1f2f4; margin: 4px 0; }
main { padding: 24px; } .card { background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 20px; max-width: 760px; }
.row { display: flex; gap: 24px; padding: 6px 0; } .row b { width: 140px; color: #6b7280; font-weight: 500; }
.ov { position: fixed; inset: 0; background: rgba(15,23,42,.55); display: none; align-items: center; justify-content: center; z-index: 10; }
.ov.open { display: flex; } .win { background: #fff; border-radius: 10px; overflow: hidden; width: min(1000px, 96vw); height: min(650px, 92vh); display: flex; flex-direction: column; box-shadow: 0 20px 60px rgba(0,0,0,.35); }
.win.full { width: 98vw; height: 96vh; } .wh { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid #e5e7eb; font-weight: 600; }
.wh span { flex: 1; } .win iframe { border: 0; flex: 1; width: 100%; }
</style></head><body><div class="tb">Test copy: a mock CRM Deal page. Nothing is sent to Zoho.</div>
<header><a class="back" href="/">&larr;</a><h1>${name}</h1>
<button class="btn primary" type="button">Send Email</button><button class="btn" type="button">Edit</button>
<div class="split"><button class="btn" type="button" data-open="/deal/${d.id}">Handoff to Production</button><button class="btn" type="button" id="mt" aria-label="More">&#9662;</button>
<div class="menu" id="menu"><button type="button" data-open="/deal/${d.id}">Handoff to Production</button><button type="button" class="muted" title="Not in the test copy">Rename Attachments</button>
<hr><button type="button" data-open="/deal/${d.id}/service">Create Service Project</button></div></div></header>
<main><div class="card"><div class="row"><b>Deal Owner</b>Sam Sales</div><div class="row"><b>Stage</b>Closed Won</div><div class="row"><b>Note</b>${esc(d.note)}</div></div></main>
<div class="ov" id="ov"><div class="win" id="win"><div class="wh"><span id="wt"></span><button class="btn" type="button" id="wf">Full screen</button><button class="btn" type="button" id="wc">Close</button></div><iframe id="wf_frame" title="Widget"></iframe></div></div>
<script>
const menu = document.getElementById('menu'), ov = document.getElementById('ov'), win = document.getElementById('win'), fr = document.getElementById('wf_frame');
document.getElementById('mt').onclick = (e) => { e.stopPropagation(); menu.classList.toggle('open'); };
document.addEventListener('click', () => menu.classList.remove('open'));
document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { menu.classList.remove('open'); document.getElementById('wt').textContent = b.textContent; fr.src = b.dataset.open; win.classList.remove('full'); ov.classList.add('open'); });
document.getElementById('wc').onclick = () => { ov.classList.remove('open'); fr.src = 'about:blank'; };
document.getElementById('wf').onclick = () => win.classList.toggle('full');
</script></body></html>`;
}

function widgetPage(d, file) {
    let html = fs.readFileSync(file || INDEX, 'utf8');
    const cfg = {
        dealId: d.id,
        deal: Object.assign({ id: d.id, Stage: 'Closed Won', Owner: { name: 'Sam Sales', email: 'sam@example.test' } }, d.deal),
        users: [
            { id: '1001', name: 'Thomas Reid', email: 'tom@example.test', zuid: '5001' },
            { id: '1002', name: 'Matthew De Man', email: 'matt@example.test', zuid: '5002' },
            { id: '1003', name: 'Joel Brandt', email: 'joel@example.test', zuid: '5003' },
            { id: '1004', name: 'Jeffery Chan', email: 'jeffery@example.test', zuid: '5004' },
            { id: '1005', name: 'Sam Sales', email: 'sam@example.test', zuid: '5005' }
        ]
    };
    const inject = `<style>${BANNER_CSS}</style>
<script>window.__ZSTUB = ${JSON.stringify(cfg)};</script>
<script src="/zoho-stub.js"></script>
<script>${PANEL_JS}</script>`;
    if (html.indexOf(SDK_TAG) === -1) throw new Error('Zoho SDK tag not found in index.html');
    html = html.replace(SDK_TAG, inject);
    const body = `<div id="tcBanner">Test copy: sample data, nothing is sent to Zoho</div>
<div id="tcPanel" role="dialog" aria-modal="true"><div class="box"><header><b>What would be sent to Zoho</b><button type="button" id="tcClose">Close</button></header><div class="body"></div></div></div>`;
    html = html.replace(/<body([^>]*)>/, (m) => m + body);
    return html;
}

const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const send = (code, type, body) => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };
    try {
        if (url.pathname === '/' || url.pathname === '/index.html') return send(200, 'text/html; charset=utf-8', pickerPage());
        if (url.pathname === '/zoho-stub.js') return send(200, 'application/javascript; charset=utf-8', fs.readFileSync(STUB, 'utf8'));
        const cr = /^\/deal\/(\d+)\/crm\/?$/.exec(url.pathname);
        if (cr) {
            const d = DEALS.find(x => x.id === cr[1]);
            if (!d) return send(404, 'text/plain; charset=utf-8', 'No such sample deal.');
            return send(200, 'text/html; charset=utf-8', crmPage(d));
        }
        // The Service page (service.html) on the same sample deals: /deal/<id>/service
        const sv = /^\/deal\/(\d+)\/service\/?$/.exec(url.pathname);
        if (sv) {
            const d = DEALS.find(x => x.id === sv[1]);
            if (!d) return send(404, 'text/plain; charset=utf-8', 'No such sample deal.');
            return send(200, 'text/html; charset=utf-8', widgetPage(d, path.join(ROOT, 'service.html')));
        }
        const m = /^\/deal\/(\d+)\/?$/.exec(url.pathname);
        if (m) {
            const d = DEALS.find(x => x.id === m[1]);
            if (!d) return send(404, 'text/plain; charset=utf-8', 'No such sample deal.');
            return send(200, 'text/html; charset=utf-8', widgetPage(d));
        }
        if (url.pathname === '/health') return send(200, 'text/plain; charset=utf-8', 'ok');
        send(404, 'text/plain; charset=utf-8', 'Not found.');
    } catch (e) {
        console.error(new Date().toISOString(), req.url, e.message);
        send(500, 'text/plain; charset=utf-8', 'Test copy error: ' + e.message);
    }
});
server.listen(PORT, HOST, () => console.log(`Handoff test copy on http://${HOST}:${PORT}`));
