// Contacts, Templates, Replies, Bounces, Sending History
(function () {
  const { icon, esc, n, badge, dt, ago } = UI;
  const CONTACT_STATUSES = ['Pending', 'Sent', 'Replied', 'Bounced', 'Failed', 'Unsubscribed', 'Sending'];

  /* ---------- reusable contacts table ---------- */
  window.ContactsTable = function (box, opts) {
    const state = { q: opts.q || '', status: opts.status || '', page: 1, campaignId: opts.campaignId || '' };
    box.innerHTML = '<div class="toolbar"><input type="search" class="cq" placeholder="Search email, name, company, phone…"><div style="flex:1"></div>' +
      '<button class="btn btn-sm cexp">' + icon('download') + 'Export</button></div><div class="tabs ctabs"></div><div class="cbody">' + UI.loading() + '</div>';
    const body = box.querySelector('.cbody');
    const load = async () => {
      body.innerHTML = UI.loading();
      try {
        const r = await api('listContacts', { campaignId: state.campaignId, status: state.status, q: state.q, page: state.page, pageSize: 25 });
        const c = r.counts;
        box.querySelector('.ctabs').innerHTML = ['', ...CONTACT_STATUSES].filter(s => !s || c[s] || s === state.status || s === 'Bounced').map(s =>
          '<button data-s="' + s + '" class="' + (s === state.status ? 'on' : '') + '">' + (s === 'Sending' ? 'Unconfirmed' : (s || 'All')) + (s === 'Bounced' ? '' : '<span>' + n(c[s || 'All'] || 0) + '</span>') + '</button>').join('');
        box.querySelectorAll('.ctabs button').forEach(b => b.onclick = () => { state.status = b.dataset.s; state.page = 1; load(); });
        if (!r.items.length) { body.innerHTML = UI.emptyState('No contacts match.', 'users'); return; }
        body.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Contact</th><th>Company</th>' + (state.campaignId ? '' : '<th>Campaign</th>') +
          '<th>Status</th><th>Sent at</th><th>Note</th><th></th></tr></thead><tbody>' + r.items.map(x =>
            '<tr><td><a href="#" data-h="' + esc(x.email) + '" class="tname">' + esc(x.email) + '</a><div class="tsub">' + esc(x.name || '') + (x.phone ? ' · ' + esc(x.phone) : '') + '</div></td><td>' + esc(x.company || '-') + '</td>' +
            (state.campaignId ? '' : '<td><a href="#/campaigns/' + esc(x.campaignId) + '">' + esc(x.campaignName) + '</a></td>') +
            '<td>' + badge(x.status) + (x.bounceType ? ' ' + badge(x.bounceType, x.bounceType + ' bounce') : '') + '</td><td>' + dt(x.sentAt) + '</td><td class="tsub" style="max-width:240px">' + esc(x.error || '') + '</td>' +
            '<td style="white-space:nowrap">' + (App.canEdit() && x.status !== 'Unsubscribed' ? '<button class="btn btn-sm" data-u="' + esc(x.email) + '" data-c="' + esc(x.campaignId) + '">Unsubscribe</button> ' : '') +
            (App.isAdmin() && !x.sentAt && x.status !== 'Sending' ? '<button class="btn btn-sm btn-danger" data-d="' + esc(x.contactId) + '">' + icon('trash') + '</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>';
        body.appendChild(UI.pager(r, pg => { state.page = pg; load(); }));
        body.querySelectorAll('[data-h]').forEach(a => a.onclick = e => { e.preventDefault(); contactHistory(a.dataset.h); });
        body.querySelectorAll('[data-u]').forEach(b => b.onclick = async () => {
          if (!await UI.confirmBox('Unsubscribe', '<p>Unsubscribe <b>' + esc(b.dataset.u) + '</b>? They will be excluded from all current and future campaigns.</p>', 'Unsubscribe', 'btn-danger')) return;
          try { await api('unsubscribeContact', { email: b.dataset.u, campaignId: b.dataset.c }); UI.toast('Unsubscribed.', 'ok'); load(); } catch (e) { UI.toast(e.message, 'err'); }
        });
        body.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => {
          if (!await UI.confirmBox('Delete contact', '<p>Delete this unsent contact from the campaign? This cannot be undone.</p>', 'Delete', 'btn-danger')) return;
          try { await api('deleteContact', { contactId: b.dataset.d }); UI.toast('Contact deleted.', 'ok'); load(); } catch (e) { UI.toast(e.message, 'err'); }
        });
      } catch (e) { body.innerHTML = UI.errorBox(e.message); }
    };
    box.querySelector('.cq').value = state.q;
    box.querySelector('.cq').oninput = UI.debounce(e => { state.q = e.target.value; state.page = 1; load(); });
    box.querySelector('.cexp').onclick = async ev => {
      const b = ev.currentTarget; b.disabled = true;
      try {
        const rows = [['Email', 'Name', 'Company', 'Phone', 'Campaign', 'Status', 'Bounce', 'Sent At', 'Note']];
        let page = 1, pages = 1;
        do {
          const r = await api('listContacts', { campaignId: state.campaignId, status: state.status, q: state.q, page, pageSize: 200 });
          r.items.forEach(x => rows.push([x.email, x.name, x.company, x.phone, x.campaignName, x.status, x.bounceType, x.sentAt, x.error]));
          pages = r.pages; page++;
        } while (page <= pages);
        UI.downloadCSV('mailbaaz-contacts.csv', rows);
      } catch (e) { UI.toast(e.message, 'err'); } finally { b.disabled = false; }
    };
    load();
    return { reload: load };
  };

  async function contactHistory(email) {
    const m = UI.modal({ title: email, wide: true, body: UI.loading() });
    try {
      const h = await api('contactHistory', { email });
      const b = m.root.querySelector('.modal-b');
      b.innerHTML = (h.unsubscribed ? '<div class="alert alert-warn">This address is unsubscribed and excluded from all campaigns.' +
        (App.isAdmin() ? ' <button class="btn btn-sm" id="resub">Re-subscribe</button>' : '') + '</div>' : '') +
        '<h3>Campaigns</h3><div class="table-wrap mt mb"><table><thead><tr><th>Campaign</th><th>Status</th><th>Sent</th></tr></thead><tbody>' +
        (h.campaigns.map(x => '<tr><td><a href="#/campaigns/' + esc(x.campaignId) + '">' + esc(x.campaignName) + '</a></td><td>' + badge(x.status) + '</td><td>' + dt(x.sentAt) + '</td></tr>').join('') || '<tr><td colspan="3" class="muted">None</td></tr>') +
        '</tbody></table></div><h3>Sending log</h3><div class="table-wrap mt mb"><table><thead><tr><th>When</th><th>Campaign</th><th>Result</th><th>Error</th></tr></thead><tbody>' +
        (h.logs.map(l => '<tr><td>' + dt(l.at) + '</td><td>' + esc(l.campaignName) + '</td><td>' + badge(l.status) + '</td><td class="tsub">' + esc(l.error) + '</td></tr>').join('') || '<tr><td colspan="4" class="muted">No sends yet</td></tr>') +
        '</tbody></table></div><h3>Replies</h3><div class="mt mb">' + (h.replies.length ? window.replyItemsHtml(h.replies) : '<span class="muted">No replies</span>') + '</div>' +
        '<h3>Bounces</h3><div class="mt">' + (h.bounces.map(x => '<div>' + badge(x.type) + ' ' + dt(x.bouncedAt) + ' - <span class="muted">' + esc(x.reason) + '</span></div>').join('') || '<span class="muted">No bounces</span>') + '</div>';
      b.querySelectorAll('.ri').forEach(el => el.onclick = () => { m.close(); App.go('#/inbox?open=' + el.dataset.id); });
      const rs = b.querySelector('#resub');
      if (rs) rs.onclick = async () => { try { await api('resubscribeContact', { email }); UI.toast('Re-subscribed.', 'ok'); m.close(); } catch (e) { UI.toast(e.message, 'err'); } };
    } catch (e) { m.root.querySelector('.modal-b').innerHTML = UI.errorBox(e.message); }
  }
  window.contactHistory = contactHistory;

  /* ---------- Contacts page ---------- */
  App.page('/contacts', async (view, p, q, seq) => {
    App.setHeader('Contacts', 'Search, filter and manage every contact across campaigns.');
    const camps = await api('listCampaigns');
    if (!App.alive(seq)) return;
    view.innerHTML = '<div class="tabs" id="mt"><button class="on" data-m="c">Contacts</button><button data-m="u">Unsubscribe list</button></div>' +
      '<div class="toolbar" id="tb"><select id="camp"><option value="">All campaigns</option>' + camps.map(c => '<option value="' + esc(c.campaignId) + '"' + (q.campaign === c.campaignId ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') +
      '</select><div style="flex:1"></div>' + (App.canEdit() ? '<button class="btn btn-primary" id="up">' + icon('upload') + 'Upload Contacts</button>' : '') + '</div><div class="card" id="box"></div>';
    const box = view.querySelector('#box');
    const showContacts = () => window.ContactsTable(box, { campaignId: view.querySelector('#camp').value, status: q.status });
    view.querySelector('#camp').onchange = showContacts;
    view.querySelectorAll('#mt button').forEach(b => b.onclick = () => {
      view.querySelectorAll('#mt button').forEach(x => x.classList.toggle('on', x === b));
      view.querySelector('#tb').classList.toggle('hidden', b.dataset.m === 'u');
      b.dataset.m === 'u' ? unsubList(box) : showContacts();
    });
    showContacts();
    const upBtn = view.querySelector('#up');
    if (upBtn) upBtn.onclick = () => uploadModal(camps, showContacts);
    if (q.upload && App.canEdit()) uploadModal(camps, showContacts);
  });

  function uploadModal(camps, after) {
    const open = camps.filter(c => ['Completed', 'Archived'].indexOf(c.status) < 0);
    if (!open.length) { UI.toast('Create a campaign first - contacts are always uploaded into a campaign.', 'err'); App.go('#/campaigns/new'); return; }
    let parsed = null;
    const m = UI.modal({ title: 'Upload contacts', wide: true,
      body: '<div class="field"><label>Campaign</label><select id="uc">' + open.map(c => '<option value="' + esc(c.campaignId) + '">' + esc(c.name) + ' (' + esc(c.status) + ')</option>').join('') + '</select></div><div id="uz"></div>',
      actions: [{ label: 'Cancel' }, { label: 'Upload', cls: 'btn-primary', onClick: async (close, root) => {
        if (!parsed || !parsed.unique.length) { UI.toast('Choose a CSV with valid contacts first.', 'err'); return false; }
        const cid = root.querySelector('#uc').value;
        close();
        const r = await window.uploadWithOverlay(cid, parsed.unique);
        UI.toast(window.importSummary(r), 'ok');
        after();
      } }] });
    window.ContactUploader(m.root.querySelector('#uz'), x => parsed = x);
  }

  function unsubList(box) {
    const state = { q: '', page: 1 };
    box.innerHTML = '<div class="toolbar"><input type="search" id="uq" placeholder="Search email…"><div style="flex:1"></div>' +
      (App.canEdit() ? '<button class="btn" id="ua">' + icon('unsub') + 'Add to unsubscribe list</button>' : '') + '</div><div id="ub"></div>';
    const load = async () => {
      const b = box.querySelector('#ub'); b.innerHTML = UI.loading();
      try {
        const r = await api('listUnsubscribes', state);
        b.innerHTML = r.items.length ? '<div class="table-wrap"><table><thead><tr><th>Email</th><th>Campaign</th><th>Source</th><th>Reason</th><th>Date</th></tr></thead><tbody>' +
          r.items.map(u => '<tr><td class="tname">' + esc(u.email) + '</td><td>' + esc(u.campaignName || '-') + '</td><td>' + esc(u.source) + '</td><td>' + esc(u.reason || '-') + '</td><td>' + dt(u.at) + '</td></tr>').join('') + '</tbody></table></div>'
          : UI.emptyState('Nobody has unsubscribed yet.', 'unsub');
        if (r.items.length) b.appendChild(UI.pager(r, pg => { state.page = pg; load(); }));
      } catch (e) { b.innerHTML = UI.errorBox(e.message); }
    };
    box.querySelector('#uq').oninput = UI.debounce(e => { state.q = e.target.value; state.page = 1; load(); });
    const ua = box.querySelector('#ua');
    if (ua) ua.onclick = () => UI.modal({ title: 'Add to unsubscribe list', body: '<div class="field"><label>Email</label><input type="email" id="ue"></div><div class="field"><label>Reason</label><input type="text" id="ur" placeholder="Requested by phone"></div>',
      actions: [{ label: 'Cancel' }, { label: 'Unsubscribe', cls: 'btn-danger', onClick: async (c, root) => { await api('unsubscribeContact', { email: root.querySelector('#ue').value, reason: root.querySelector('#ur').value }); UI.toast('Added.', 'ok'); load(); } }] });
    load();
  }

  /* ---------- Templates ---------- */
  App.page('/templates', async (view, p, q, seq) => {
    App.setHeader('Email Templates', 'Reusable email designs for your campaigns.');
    const list = await api('listTemplates');
    if (!App.alive(seq)) return;
    view.innerHTML = '<div class="toolbar"><div style="flex:1"></div>' + (App.canEdit() ? '<button class="btn btn-primary" id="nt">' + icon('plus') + 'New Template</button>' : '') + '</div>' +
      (list.length ? '<div class="grid g-3">' + list.map(t => '<div class="card"><iframe class="preview-frame" sandbox="" style="height:220px;pointer-events:none" data-p="' + esc(t.templateId) + '"></iframe>' +
        '<h3 class="mt">' + esc(t.name) + '</h3><div class="tsub">' + esc(t.subject || 'No default subject') + '</div><div class="tsub">By ' + esc(t.createdByName || '-') + ' · ' + UI.dshort(t.updatedAt) + '</div>' +
        '<div class="flex mt">' + (App.canEdit() ? '<button class="btn btn-sm" data-e="' + esc(t.templateId) + '">' + icon('edit') + 'Edit</button><button class="btn btn-sm btn-danger" data-x="' + esc(t.templateId) + '">' + icon('trash') + '</button>'
          : '<button class="btn btn-sm" data-e="' + esc(t.templateId) + '">' + icon('eye') + 'View</button>') + '</div></div>').join('') + '</div>'
        : '<div class="card">' + UI.emptyState('No templates yet.', 'layers') + '</div>');
    view.querySelectorAll('[data-p]').forEach(f => { f.srcdoc = UI.renderPreview(list.find(t => t.templateId === f.dataset.p).htmlContent); });
    const reload = () => App.go('#/templates');
    const nt = view.querySelector('#nt'); if (nt) nt.onclick = () => templateModal(null, reload);
    view.querySelectorAll('[data-e]').forEach(b => b.onclick = () => templateModal(list.find(t => t.templateId === b.dataset.e), reload));
    view.querySelectorAll('[data-x]').forEach(b => b.onclick = async () => {
      if (!await UI.confirmBox('Delete template', '<p>Delete this template? Campaigns already using its HTML are not affected.</p>', 'Delete', 'btn-danger')) return;
      try { await api('deleteTemplate', { templateId: b.dataset.x }); UI.toast('Template deleted.', 'ok'); reload(); } catch (e) { UI.toast(e.message, 'err'); }
    });
    if (q.new && App.canEdit()) templateModal(null, reload);
  });

  function templateModal(t, after) {
    const ro = !App.canEdit();
    const m = UI.modal({ title: t ? (ro ? t.name : 'Edit template') : 'New template', wide: true,
      body: '<div class="row"><div class="field"><label>Template name *</label><input type="text" id="tn" value="' + esc(t ? t.name : '') + '"' + (ro ? ' disabled' : '') + '></div>' +
        '<div class="field"><label>Default subject</label><input type="text" id="ts" value="' + esc(t ? t.subject : '') + '"' + (ro ? ' disabled' : '') + '></div></div>' +
        '<div class="editor"><div><label>Email content *</label>' + (ro ? '' : '<div id="tbh"></div>') + '<div class="html-mode"><textarea class="code" id="th"' + (ro ? ' disabled' : '') + '>' + esc(t ? t.htmlContent : '') + '</textarea><div class="hint">Merge fields: {{first_name|there}} {{name}} {{company}} {{email}} {{phone}} {{unsubscribe_url}}</div></div></div>' +
        '<div><label>Preview <span class="hint" style="font-weight:400">(sample contact: Ravi Sharma, ABC Logistics)</span></label><iframe class="preview-frame" id="tp" sandbox="allow-popups" style="height:520px"></iframe></div></div>',
      actions: ro ? [{ label: 'Close' }] : [{ label: 'Cancel' }, { label: 'Save template', cls: 'btn-primary', onClick: async (c, root) => {
        await api('saveTemplate', { templateId: t ? t.templateId : '', name: root.querySelector('#tn').value, subject: root.querySelector('#ts').value, htmlContent: root.querySelector('#th').value });
        UI.toast('Template saved.', 'ok'); after();
      } }] });
    const ta = m.root.querySelector('#th'), pv = m.root.querySelector('#tp');
    const r = () => pv.srcdoc = UI.renderPreview(ta.value);
    ta.oninput = UI.debounce(r, 250);
    if (!ro) window.EmailBuilder.mount(m.root.querySelector('#tbh'), ta, { getCampaignName: () => (m.root.querySelector('#tn') || {}).value || '' });
    r();
  }

  /* ---------- Replies / Inbox ---------- */
  App.page('/inbox', async (view, p, q, seq) => {
    App.setHeader('Inbox / Replies', 'Replies from campaign contacts, synced from the central mailbox.');
    const camps = await api('listCampaigns');
    if (!App.alive(seq)) return;
    const state = { q: '', campaignId: '', unread: false, page: 1 };
    view.innerHTML = '<div class="toolbar"><input type="search" id="rq" placeholder="Search sender, subject, message…"><select id="rc"><option value="">All campaigns</option>' +
      camps.map(c => '<option value="' + esc(c.campaignId) + '">' + esc(c.name) + '</option>').join('') + '</select><label class="check"><input type="checkbox" id="ru"> Unread only</label><div style="flex:1"></div>' +
      '<span class="muted" id="ls"></span>' + (App.isAdmin() ? '<button class="btn btn-primary" id="sync">' + icon('refresh') + 'Sync Inbox</button>' : '') + '</div><div class="card" id="rl">' + UI.loading() + '</div>';
    const load = async () => {
      const box = view.querySelector('#rl');
      try {
        const r = await api('listReplies', state);
        if (!App.alive(seq)) return;
        view.querySelector('#ls').textContent = r.lastSyncAt ? 'Last synced ' + ago(r.lastSyncAt) : 'Never synced';
        if (!r.items.length) { box.innerHTML = UI.emptyState('No replies found.', 'reply'); return; }
        box.innerHTML = '<div class="table-wrap"><table><thead><tr><th></th><th>From</th><th>To</th><th>Subject</th><th>Campaign</th><th>Received</th></tr></thead><tbody>' +
          r.items.map(x => '<tr class="click" data-id="' + esc(x.replyId) + '"' + (x.read ? '' : ' style="font-weight:700"') + '><td style="width:20px">' + (x.read ? '' : '<span class="unread-dot"></span>') + '</td><td>' +
            '<div class="flex" style="flex-wrap:nowrap">' + UI.avatar(x.from) + '<span>' + esc(x.from) + '</span></div></td><td class="tsub">' + esc(x.to) + '</td><td><div>' + esc(x.subject || '(no subject)') + '</div><div class="tsub" style="font-weight:400">' + esc(x.snippet) +
            '</div></td><td>' + esc(x.campaignName || '-') + '</td><td style="white-space:nowrap">' + dt(x.receivedAt) + '</td></tr>').join('') + '</tbody></table></div>';
        box.appendChild(UI.pager(r, pg => { state.page = pg; load(); }));
        box.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => openReply(tr.dataset.id, load));
      } catch (e) { box.innerHTML = UI.errorBox(e.message); }
    };
    view.querySelector('#rq').oninput = UI.debounce(e => { state.q = e.target.value; state.page = 1; load(); });
    view.querySelector('#rc').onchange = e => { state.campaignId = e.target.value; state.page = 1; load(); };
    view.querySelector('#ru').onchange = e => { state.unread = e.target.checked; state.page = 1; load(); };
    const sb = view.querySelector('#sync');
    if (sb) sb.onclick = async () => {
      sb.disabled = true; sb.innerHTML = '<span class="spinner white"></span> Syncing…';
      try {
        const r = await api('syncMailbox');
        UI.toast('Sync done: ' + n(r.newReplies) + ' new replies, ' + n(r.newBounces) + ' new bounces (' + n(r.hardBounces || 0) + ' hard).', 'ok');
        App.refreshMeta(); load();
      } catch (e) { UI.toast(e.message, 'err'); }
      finally { sb.disabled = false; sb.innerHTML = icon('refresh') + 'Sync Inbox'; }
    };
    await load();
    if (q.open) openReply(q.open, load);
  });

  async function openReply(id, after) {
    const m = UI.modal({ title: 'Conversation', wide: true, body: UI.loading('Loading conversation…'), onClose: () => { App.refreshMeta(); if (after) after(); } });
    try {
      const r = await api('getReply', { replyId: id });
      const msgs = r.thread.length ? r.thread : [{ from: r.from, to: r.to, date: r.receivedAt, subject: r.subject, body: r.body, fromMe: false }];
      m.root.querySelector('.modal-h h2').textContent = r.subject || 'Conversation';
      m.root.querySelector('.modal-b').innerHTML = '<dl class="kv mb"><dt>From</dt><dd><a href="#" id="hist">' + esc(r.from) + '</a></dd><dt>To</dt><dd>' + esc(r.to) + '</dd><dt>Campaign</dt><dd>' +
        (r.campaignId ? '<a href="#/campaigns/' + esc(r.campaignId) + '">' + esc(r.campaignName || r.campaignId) + '</a>' : '-') + '</dd><dt>Received</dt><dd>' + dt(r.receivedAt) + '</dd></dl>' +
        (r.threadError ? '<div class="alert alert-warn">' + esc(r.threadError) + '</div>' : '') +
        '<h3 style="margin-bottom:10px">Full conversation (' + msgs.length + ' message' + (msgs.length > 1 ? 's' : '') + ')</h3>' +
        msgs.map(x => '<div class="thread-msg ' + (x.fromMe ? 'me' : '') + '"><div class="hd"><span><b>' + esc(x.from) + '</b> → ' + esc(x.to) + '</span><span>' + dt(x.date) + '</span></div><pre>' + esc(x.body) + '</pre></div>').join('') +
        '<a class="btn" target="_blank" rel="noopener" href="' + esc(r.gmailUrl) + '">' + icon('mail') + 'Open in Gmail (central account)</a>';
      m.root.querySelector('#hist').onclick = e => { e.preventDefault(); m.close(); contactHistory(r.from); };
    } catch (e) { m.root.querySelector('.modal-b').innerHTML = UI.errorBox(e.message); }
  }

  /* ---------- Bounces ---------- */
  App.page('/bounces', async (view, p, q, seq) => {
    App.setHeader('Bounce Management', 'Delivery failures detected in the central mailbox. Hard bounces are excluded from all future campaigns automatically.');
    const state = { q: '', type: '', page: 1 };
    view.innerHTML = '<div class="alert alert-info">Only real delivery-failure notices count as bounces. Errors while sending (e.g. invalid address, Gmail errors) appear as <b>Failed</b> on the campaign, not here.</div>' +
      '<div class="grid g-3 mb" id="bc"></div><div class="toolbar"><input type="search" id="bq" placeholder="Search email or reason…"><select id="bt"><option value="">All types</option><option>Hard</option><option>Soft</option></select><div style="flex:1"></div>' +
      '<span class="muted" id="bls"></span>' + (App.isAdmin() ? '<button class="btn btn-primary" id="bsync">' + icon('refresh') + 'Sync Bounces</button>' : '') +
      '<button class="btn" id="bx">' + icon('download') + 'Export</button></div><div class="card" id="bl">' + UI.loading() + '</div>';
    let last = null;
    const load = async () => {
      const box = view.querySelector('#bl');
      try {
        const r = await api('listBounces', state);
        if (!App.alive(seq)) return;
        last = r;
        view.querySelector('#bls').textContent = r.lastSyncAt ? 'Last synced ' + ago(r.lastSyncAt) : 'Never synced';
        const c = r.counts;
        view.querySelector('#bc').innerHTML = card('alert', 'c-red', n((c.Hard || 0) + (c.Soft || 0)), 'Total bounces') + card('x', 'c-red', n(c.Hard || 0), 'Hard (excluded)') + card('clock', 'c-amber', n(c.Soft || 0), 'Soft (temporary)');
        if (!r.items.length) { box.innerHTML = UI.emptyState('No bounces recorded.', 'bounce'); return; }
        box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Email</th><th>Type</th><th>Bounce date</th><th>Reason</th><th>Campaign</th></tr></thead><tbody>' +
          r.items.map(b => '<tr><td><a href="#" data-h="' + esc(b.email) + '" class="tname">' + esc(b.email) + '</a></td><td>' + badge(b.type, b.type + ' bounce') + '</td><td style="white-space:nowrap">' + dt(b.bouncedAt) +
            '</td><td class="tsub" style="max-width:420px">' + esc(b.reason) + '</td><td>' + (b.campaignId ? '<a href="#/campaigns/' + esc(b.campaignId) + '">' + esc(b.campaignName) + '</a>' : '-') + '</td></tr>').join('') + '</tbody></table></div>';
        box.appendChild(UI.pager(r, pg => { state.page = pg; load(); }));
        box.querySelectorAll('[data-h]').forEach(a => a.onclick = e => { e.preventDefault(); contactHistory(a.dataset.h); });
      } catch (e) { box.innerHTML = UI.errorBox(e.message); }
    };
    view.querySelector('#bq').oninput = UI.debounce(e => { state.q = e.target.value; state.page = 1; load(); });
    view.querySelector('#bt').onchange = e => { state.type = e.target.value; state.page = 1; load(); };
    const bs = view.querySelector('#bsync');
    if (bs) bs.onclick = async () => {
      bs.disabled = true; bs.innerHTML = '<span class="spinner white"></span> Syncing…';
      try {
        const r = await api('syncMailbox');
        UI.toast('Sync done: ' + n(r.newBounces) + ' new bounces (' + n(r.hardBounces || 0) + ' hard).', 'ok');
        App.refreshMeta(); load();
      } catch (e) { UI.toast(e.message, 'err'); }
      finally { bs.disabled = false; bs.innerHTML = icon('refresh') + 'Sync Bounces'; }
    };
    view.querySelector('#bx').onclick = async () => {
      const rows = [['Email', 'Type', 'Bounced At', 'Reason', 'Campaign']];
      let page = 1, pages = 1;
      try {
        do { const r = await api('listBounces', Object.assign({}, state, { page, pageSize: 200 })); r.items.forEach(b => rows.push([b.email, b.type, b.bouncedAt, b.reason, b.campaignName])); pages = r.pages; page++; } while (page <= pages);
        UI.downloadCSV('mailbaaz-bounces.csv', rows);
      } catch (e) { UI.toast(e.message, 'err'); }
    };
    await load();
  });
  function card(ic, col, v, l) { return '<div class="card stat mini"' + UI.tipAttr(l) + '><div class="ic ' + col + '">' + icon(ic) + '</div><div><div class="v">' + v + '</div><div class="l">' + esc(l) + '</div></div></div>'; }

  /* ---------- Sending history ---------- */
  App.page('/history', async (view, p, q, seq) => {
    App.setHeader('Sending History', 'Every manual batch, who sent it and what happened.');
    const state = { page: 1 };
    view.innerHTML = '<div class="card" id="hl">' + UI.loading() + '</div>';
    const load = async () => {
      const box = view.querySelector('#hl');
      try {
        const r = await api('sendingHistory', state);
        if (!App.alive(seq)) return;
        if (!r.items.length) { box.innerHTML = UI.emptyState('No batches have been sent yet.', 'history'); return; }
        box.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Started</th><th>Campaign</th><th>Sent by</th><th class="num">Requested</th><th class="num">Sent</th><th class="num">Failed</th><th class="num">Skipped</th><th>Stop reason</th><th class="num">Quota before → after</th></tr></thead><tbody>' +
          r.items.map(b => '<tr class="click" data-id="' + esc(b.batchId) + '"><td style="white-space:nowrap">' + dt(b.startedAt) + '</td><td class="tname">' + esc(b.campaignName) + '</td><td>' + esc(b.sentBy) + '</td><td class="num">' + n(b.requested) +
            '</td><td class="num">' + n(b.sent) + '</td><td class="num">' + n(b.failed) + '</td><td class="num">' + n(b.skipped) + '</td><td class="tsub">' + esc(b.stopReason) + '</td><td class="num">' + esc(b.quotaBefore) + ' → ' + esc(b.quotaAfter) + '</td></tr>').join('') + '</tbody></table></div>';
        box.appendChild(UI.pager(r, pg => { state.page = pg; load(); }));
        box.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => batchModal(tr.dataset.id));
      } catch (e) { box.innerHTML = UI.errorBox(e.message); }
    };
    await load();
  });

  function batchModal(batchId) {
    const m = UI.modal({ title: 'Batch ' + batchId, wide: true, body: UI.loading() });
    const st = { batchId, page: 1, status: '' };
    const load = async () => {
      const b = m.root.querySelector('.modal-b');
      try {
        const r = await api('batchLogs', st);
        b.innerHTML = '<div class="tabs">' + ['', 'Sent', 'Failed'].map(s => '<button data-s="' + s + '" class="' + (s === st.status ? 'on' : '') + '">' + (s || 'All') + '</button>').join('') + '</div>' +
          (r.items.length ? '<div class="table-wrap"><table><thead><tr><th>Email</th><th>Result</th><th>Time</th><th>Error</th></tr></thead><tbody>' +
            r.items.map(l => '<tr><td>' + esc(l.email) + '</td><td>' + badge(l.status) + '</td><td>' + dt(l.at) + '</td><td class="tsub">' + esc(l.error) + '</td></tr>').join('') + '</tbody></table></div>' : UI.emptyState('No records.'));
        if (r.items.length) b.appendChild(UI.pager(r, pg => { st.page = pg; load(); }));
        b.querySelectorAll('[data-s]').forEach(x => x.onclick = () => { st.status = x.dataset.s; st.page = 1; load(); });
      } catch (e) { b.innerHTML = UI.errorBox(e.message); }
    };
    load();
  }
})();
