// Minimal stand-in for ZohoEmbededAppSDK so index.html boots outside Zoho CRM.
// Config via window.__ZSTUB (set before this script runs): { dealId, deal, users, onExecute }.
(function () {
  const cfg = window.__ZSTUB || {};
  const log = (window.__ZLOG = window.__ZLOG || []);
  const ok = (v) => Promise.resolve(v);
  const users = cfg.users || [
    { id: '1001', name: 'Thomas Reid', email: 'tom@example.test', zuid: '5001' },
    { id: '1002', name: 'Matthew De Man', email: 'matt@example.test', zuid: '5002' },
    { id: '1003', name: 'Joel Brandt', email: 'joel@example.test', zuid: '5003' },
    { id: '1004', name: 'Jeffery Chan', email: 'jeffery@example.test', zuid: '5004' },
    { id: '1005', name: 'Sam Sales', email: 'sam@example.test', zuid: '5005' }
  ];
  const deal = cfg.deal || { id: cfg.dealId || '9001', Deal_Name: 'Test Customer - RAIL - 12 Test St SW', Stage: 'Closed Won',
    Owner: { name: 'Sam Sales', email: 'sam@example.test' }, Account_Name: { name: 'Test Customer' } };
  let pageLoad = null;
  window.ZOHO = {
    embeddedApp: {
      on: (ev, fn) => { if (ev === 'PageLoad') pageLoad = fn; },
      init: () => { setTimeout(() => pageLoad && pageLoad({ Entity: 'Deals', EntityId: [cfg.dealId || deal.id] }), 10); return ok(); }
    },
    CRM: {
      CONNECTION: { invoke: (name, req) => { log.push(['invoke', req.url, req.method]);
        // Deleting an attachment (the Service widget's undo): removed from window.__ATTACH.
        if (req.method === 'DELETE' && /\/Attachments\/([^/?]+)/.test(req.url)) { const aid = /\/Attachments\/([^/?]+)/.exec(req.url)[1];
          window.__ATTACH = (window.__ATTACH || []).filter(a => a.id !== aid); (window.__DELETED = window.__DELETED || []).push(aid); return ok({ details: { statusMessage: '{}' } }); }
        if (/\/users\//.test(req.url)) return ok({ details: { statusMessage: JSON.stringify({ users: users }) } });
        if (/\/tags/.test(req.url)) return ok({ details: { statusMessage: JSON.stringify({ tags: cfg.tags || [], page_info: { has_next_page: false } }) } });
        // A Zoho Projects project and its tasks (the Service widget's install date): cfg.pj[id] = { project, tasks }.
        { const m = /\/projects\/(\d+)\/(tasks\/)?/.exec(req.url); const pj = m && (cfg.pj || {})[m[1]];
          if (pj) return ok({ details: { statusMessage: JSON.stringify(m[2] ? { tasks: pj.tasks || [] } : { projects: [pj.project] }) } }); }
        return ok({ details: { statusMessage: '{}' } }); } },
      API: {
        // A Contact (the Service widget reads the on-site contact's phone): cfg.contact.
        getRecord: (o) => ok({ data: [o && o.Entity === 'Contacts' ? (cfg.contact || { id: 'c1', Full_Name: 'Dana Fox', Phone: '403-555-0142' })
          : o && o.Entity === 'Service_Requests' ? ((window.__SR || {})[o.RecordID] || {}) : deal] }),
        getAllRecords: () => ok({ data: [] }),
        searchRecord: () => ok({ data: [] }),
        // The Deal's Zoho Projects related list: cfg.projects ([{ name }]) for the Service widget.
        getRelatedRecords: (o) => ok({ data: o && o.RelatedList === 'Zoho_Projects' ? (cfg.projects || []) : [] }),
        // Service Requests records (the Service widget): kept in window.__SR by id; cfg.srFail makes the insert fail.
        insertRecord: (o) => { log.push(['insert', o]);
          if (o && o.Entity === 'Service_Requests') {
            if (cfg.srFail) return ok({ data: [{ code: 'INVALID_DATA', message: 'invalid data', details: { api_name: 'Billing' } }] });
            const sr = (window.__SR = window.__SR || {}); const id = '4797857000099' + String(Object.keys(sr).length + 1).padStart(5, '0');
            sr[id] = Object.assign({ id: id }, o.APIData); window.__LAST_RECORD = sr[id];
            return ok({ data: [{ code: 'SUCCESS', details: { id: id } }] }); }
          return ok({ data: [{ code: 'SUCCESS', details: { id: 'n1' } }] }); },
        updateRecord: (o) => { log.push(['update', o]); return ok({ data: [{ code: 'SUCCESS' }] }); },
        // Attachments (the Service widget's PDF sheet): kept in window.__ATTACH as { Entity, RecordID, Name, size, type }.
        // window.__ATTACH_FAIL = 'Deals' makes the attach to that module fail.
        attachFile: (o) => { const f = (o && o.File) || {};
          if (window.__ATTACH_FAIL === o.Entity) return Promise.reject({ message: 'upload refused' });
          window.__ATT_N = (window.__ATT_N || 0) + 1;
          (window.__ATTACH = window.__ATTACH || []).push({ id: 'att' + window.__ATT_N, Entity: o.Entity, RecordID: o.RecordID, Name: f.Name,
          size: f.Content && f.Content.size, type: f.Content && f.Content.type });
          if (f.Content && f.Content.arrayBuffer) f.Content.arrayBuffer().then(b => { let t = ''; new Uint8Array(b).forEach(x => { t += String.fromCharCode(x); }); window.__LAST_PDF_B64 = btoa(t); });
          return ok({ data: [{ code: 'SUCCESS', details: { id: 'att' + window.__ATT_N } }] }); },
        // Deleting a Service Request (the widget's undo) also drops its attachments, as Zoho does.
        deleteRecord: (o) => { log.push(['delete', o]);
          if (o && o.Entity === 'Service_Requests' && window.__SR) { delete window.__SR[o.RecordID]; window.__ATTACH = (window.__ATTACH || []).filter(a => a.RecordID !== o.RecordID); }
          return ok({ data: [{ code: 'SUCCESS' }] }); },
        getAllUsers: () => ok({ users: users.map(u => ({ id: u.id, full_name: u.name, email: u.email })) }),
        // handoff_progress: window.__PROG (an object) when a test sets it.
        getOrgVariable: () => ok({ Success: { Content: window.__PROG ? JSON.stringify(Object.assign({ deal: cfg.dealId || deal.id, at: Date.now() }, window.__PROG)) : '' } })
      },
      CONFIG: { getCurrentUser: () => ok({ users: [{ full_name: 'Sam Sales' }] }) },
      FUNCTIONS: { execute: (name, req) => {
        log.push(['execute', name, req]);
        // The Deal's Zoho Books estimates (service_deal_estimates): cfg.estimates, or one sample.
        if (name === 'service_deal_estimates') return ok({ code: 'success', details: { output: JSON.stringify(cfg.estimates || [
          { id: '2729689000031323018', number: 'EST-003518', date: '2026-12-11', total: 7261.44, status: 'draft', customer_id: '2729689000031255201' }]) } });
        if (name === 'create_handoff_tasks') { window.__LAST_PAYLOAD = JSON.parse(JSON.parse(req.arguments).payload);
          // window.__EXEC: 'throw' (no answer), or the output text to return (an Error or Warning line).
          if (window.__EXEC === 'throw') return Promise.reject({ message: 'timeout' });
          if (typeof window.__EXEC === 'string') return ok({ code: 'success', details: { output: window.__EXEC } });
          // What the function does with a service request id: the record gets the project id and link.
          const srid = window.__LAST_PAYLOAD.service_request_id;
          if (srid && window.__SR && window.__SR[srid]) Object.assign(window.__SR[srid], { Project_ID: '1768463000099990001',
            Project_Link: 'https://projects.zoho.com/portal/ironwoodstairs#zp/projects/1768463000099990001/tasks/custom-view/1768463000003199003/gantt?group_by=none' });
          return ok({ code: 'success', details: { output: 'Success: stub created 0 tasks' } }); }
        return ok({ code: 'success', details: { output: '' } }); } },
      UI: { Resize: () => ok(), Popup: { close: () => { log.push(['popupClose']); return ok(); }, closeReload: () => { log.push(['popupCloseReload']); return ok(); } }, Record: { open: (o) => { log.push(['open', o]); return ok(true); } } }
    }
  };
})();
