// Campaigns: list, create/edit, details, manual sending
(function () {
  const { icon, esc, n, pct, badge, dt, dshort } = UI;
  const STATUSES = ['Draft', 'Pending Approval', 'Approved', 'In Progress', 'Paused', 'Completed', 'Rejected', 'Archived'];

  /* ---------- reusable CSV dropzone ---------- */
  window.ContactUploader = function (box, onParsed) {
    box.innerHTML = '<div class="tabs up-tabs"><button type="button" class="on" data-m="file">Upload file (unlimited)</button><button type="button" data-m="manual">Type / paste emails (max 100)</button></div>' +
      '<div class="up-file"><div class="dropzone" tabindex="0">' + icon('upload') + '<div style="font-weight:700;margin-top:6px">Drop your CSV or Excel file here or click to browse</div>' +
      '<div class="hint">.csv, .xlsx or .xls · Required column: <b>email</b>. Optional: name, company, phone. Other columns become merge fields, e.g. {{city}}. Up to 50,000 rows per file - upload more files for more.</div>' +
      '<input type="file" accept=".csv,.xlsx,.xls,text/csv" hidden></div></div>' +
      '<div class="up-manual hidden"><textarea class="code" style="min-height:180px" placeholder="One contact per line:\nravi@abc.com\npankaj@velox.in, Pankaj Kumar, Velox India\nanita@retailkart.in, Anita, RetailKart, +91 98xxxxxx"></textarea>' +
      '<div class="flex between mt"><span class="hint mcount">0 / 100 lines</span><button type="button" class="btn btn-primary btn-sm muse">Use these contacts</button></div></div>' +
      '<div class="csv-res mt"></div>';
    const dz = box.querySelector('.dropzone'), inp = box.querySelector('input'), res = box.querySelector('.csv-res');
    const show = m => {
      res.innerHTML = '<div class="alert alert-success"><b>' + esc(m.fileName) + '</b> - ' + n(m.unique.length) + ' valid unique contacts ready.' +
        (m.localDuplicates ? ' ' + n(m.localDuplicates) + ' duplicate rows removed.' : '') + (m.localInvalid ? ' ' + n(m.localInvalid) + ' invalid emails skipped.' : '') +
        (m.headers.length ? '<div class="hint">Columns → email: <b>' + esc(m.mapping.email) + '</b>, name: <b>' + esc(m.mapping.name) + '</b>, company: <b>' + esc(m.mapping.company) + '</b>, phone: <b>' + esc(m.mapping.phone) + '</b>' +
          (m.customFields.length ? ' · extra merge fields: ' + m.customFields.map(f => '{{' + esc(f) + '}}').join(', ') : '') + '</div>' : '') + '</div>';
      onParsed(m);
    };
    const handle = async file => {
      res.innerHTML = UI.loading('Reading file…');
      try { show(await UI.readContactsFile(file)); } catch (e) { res.innerHTML = UI.errorBox(e.message); onParsed(null); }
    };
    dz.onclick = () => inp.click();
    dz.onkeydown = e => { if (e.key === 'Enter') inp.click(); };
    inp.onchange = () => inp.files[0] && handle(inp.files[0]);
    dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); };
    dz.ondragleave = () => dz.classList.remove('over');
    dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); if (e.dataTransfer.files[0]) handle(e.dataTransfer.files[0]); };
    const ta = box.querySelector('.up-manual textarea'), mc = box.querySelector('.mcount');
    ta.oninput = () => { const k = ta.value.split(/\r?\n/).filter(l => l.trim()).length; mc.textContent = k + ' / 100 lines'; mc.style.color = k > 100 ? '#dc2626' : ''; };
    box.querySelector('.muse').onclick = () => { try { show(UI.parseManual(ta.value)); } catch (e) { res.innerHTML = UI.errorBox(e.message); onParsed(null); } };
    box.querySelectorAll('.up-tabs button').forEach(b => b.onclick = () => {
      box.querySelectorAll('.up-tabs button').forEach(x => x.classList.toggle('on', x === b));
      box.querySelector('.up-file').classList.toggle('hidden', b.dataset.m !== 'file');
      box.querySelector('.up-manual').classList.toggle('hidden', b.dataset.m !== 'manual');
      res.innerHTML = ''; onParsed(null);
    });
  };

  window.uploadWithOverlay = async function (campaignId, contacts) {
    const done = UI.overlay('<h2>Uploading contacts…</h2><div id="upp" class="muted">0 / ' + n(contacts.length) + '</div><div class="muted">Please keep this tab open.</div>');
    try {
      return await UI.uploadContacts(campaignId, contacts, (d, t) => { const el = document.getElementById('upp'); if (el) el.textContent = n(d) + ' / ' + n(t); });
    } finally { done(); }
  };
  window.importSummary = r => n(r.added) + ' added · ' + n(r.duplicates) + ' duplicates skipped · ' + n(r.invalid) + ' invalid' +
    (r.unsubscribed ? ' · ' + n(r.unsubscribed) + ' unsubscribed excluded' : '') + (r.hardBounced ? ' · ' + n(r.hardBounced) + ' hard-bounced excluded' : '');

  /* ---------- list ---------- */
  App.page('/campaigns', async (view, p, q, seq) => {
    App.setHeader('Campaigns', 'All email campaigns and their live progress.');
    view.innerHTML = '<div class="toolbar"><input type="search" id="q" placeholder="Search campaigns…" value="' + esc(q.q || '') + '"><select id="st"><option value="">All statuses</option>' +
      STATUSES.map(s => '<option' + (q.status === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select><div style="flex:1"></div>' +
      (App.canEdit() ? '<a class="btn btn-primary" href="#/campaigns/new">' + icon('plus') + 'New Campaign</a>' : '') + '</div><div class="card" id="list">' + UI.loading() + '</div>';
    const load = async () => {
      const list = await api('listCampaigns', { q: view.querySelector('#q').value, status: view.querySelector('#st').value });
      if (!App.alive(seq)) return;
      view.querySelector('#list').innerHTML = '<div class="table-wrap"><table>' + window.campaignTableHead + '<tbody>' + window.campaignRowsHtml(list) + '</tbody></table></div>';
      view.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => App.go('#/campaigns/' + tr.dataset.id));
    };
    view.querySelector('#q').oninput = UI.debounce(() => load().catch(e => UI.toast(e.message, 'err')));
    view.querySelector('#st').onchange = () => load().catch(e => UI.toast(e.message, 'err'));
    await load();
  });

  /* ---------- create / edit ---------- */
  async function campaignForm(view, seq, existing) {
    if (!App.canEdit()) { view.innerHTML = UI.errorBox('Viewers cannot create campaigns.'); return; }
    App.setHeader(existing ? 'Edit Campaign' : 'Create Campaign', existing ? esc(existing.name) : 'Set up the campaign, upload contacts and design your email.');
    const [quota, templates, managers] = await Promise.all([api('quota'), api('listTemplates'), api('listManagers').catch(() => [])]);
    if (!App.alive(seq)) return;
    const e = existing || { name: '', description: '', subject: '', senderName: '', replyTo: '', htmlContent: '', dailyTarget: quota.appDailyCap, stats: { total: 0 } };
    let parsed = null;
    view.innerHTML =
      '<div class="crumb"><a href="#/campaigns">Campaigns</a> / ' + (existing ? esc(existing.name) + ' / Edit' : 'New') + '</div>' +
      '<div class="grid g-2 mb"><div class="card"><h2 style="margin-bottom:16px">1. Campaign details</h2>' +
      '<div class="field"><label>Campaign Name *</label><input type="text" id="name" maxlength="120" value="' + esc(e.name) + '" placeholder="B2B Warehousing – Dec 2026"></div>' +
      '<div class="field"><label>Campaign Description</label><textarea id="desc" rows="3" placeholder="Who is this for and what is the goal?">' + esc(e.description) + '</textarea></div>' +
      '<div class="row"><div class="field"><label>Sender Name *</label><input type="text" id="sender" value="' + esc(e.senderName || '') + '" placeholder="StowFlex Team"></div>' +
      '<div class="field"><label>Reply-To Address</label><input type="email" id="replyTo" value="' + esc(e.replyTo || '') + '" placeholder="sales@stowflex.com"><div class="hint">Leave blank to receive replies in the central mailbox.</div></div></div>' +
      '<div class="row"><div class="field"><label>Daily Sending Target *</label><input type="number" id="target" min="1" max="' + quota.appDailyCap + '" value="' + esc(e.dailyTarget || quota.appDailyCap) + '">' +
      '<div class="hint">Max ' + n(quota.appDailyCap) + ' (app limit). Live Gmail quota left today: ' + n(quota.gmailRemaining) + '. Sending never exceeds either.</div></div>' +
      '<div class="field"><label>Total Contacts</label><input type="text" id="total" value="' + n(e.stats.total) + '" disabled><div class="hint">Calculated from uploaded contacts.</div></div></div>' +
      (App.isAdmin() && managers.length ? '<div class="field"><label>Assign to</label><select id="assign">' + managers.map(m => '<option value="' + esc(m.userId) + '"' +
        ((e.assignedTo || App.user.userId) === m.userId ? ' selected' : '') + '>' + esc(m.name) + ' (' + esc(m.role) + ')</option>').join('') + '</select></div>' : '') +
      '</div><div class="card"><h2 style="margin-bottom:16px">2. Add contacts</h2><div id="upl"></div>' +
      (existing ? '<div class="hint mt">New contacts are added to the ' + n(e.stats.total) + ' already in this campaign. Duplicates are skipped automatically.</div>' : '') + '</div></div>' +
      '<div class="card mb"><div class="card-head"><h2>3. Design email</h2><div class="flex"><select id="tpl" style="width:auto"><option value="">Load a template…</option>' +
      templates.map(t => '<option value="' + esc(t.templateId) + '">' + esc(t.name) + '</option>').join('') + '</select></div></div>' +
      '<div class="field"><label>Email Subject *</label><input type="text" id="subject" maxlength="200" value="' + esc(e.subject) + '" placeholder="Storage solutions for {{company}}"></div>' +
      '<div class="editor"><div><label>Email Content *</label><div id="ebhost"></div><div class="html-mode"><div class="merge-tags">' +
      ['{{first_name|there}}', '{{name}}', '{{company}}', '{{email}}', '{{phone}}', '{{unsubscribe_url}}'].map(t => '<button type="button" data-t="' + t + '">' + t + '</button>').join('') +
      '</div><textarea class="code" id="html" spellcheck="false">' + esc(e.htmlContent) + '</textarea><div class="hint" id="hlen"></div></div></div>' +
      '<div><div class="flex between" style="margin-bottom:8px"><label style="margin:0">Email Preview</label><div class="tabs" style="margin:0"><button type="button" class="on" data-v="d">Desktop</button><button type="button" data-v="m">Mobile</button></div></div>' +
      '<div class="hint" style="margin-bottom:6px">Subject: <b id="psub"></b></div><div class="hint" id="pwho" style="margin-bottom:6px"></div><iframe class="preview-frame" id="pv" sandbox="allow-popups" title="Email preview" style="height:560px"></iframe></div></div></div>' +
      '<div class="card flex between"><span class="muted">' + (App.isAdmin() ? 'As admin, no approval is needed - save and the campaign is ready to send.' : 'After submitting, an admin must approve before any email is sent.') + '</span>' +
      '<div class="flex"><a class="btn" href="' + (existing ? '#/campaigns/' + esc(existing.campaignId) : '#/campaigns') + '">Cancel</a><button class="btn" id="save">Save Draft</button>' +
      '<button class="btn btn-primary" id="submit">' + icon('send') + (App.isAdmin() ? 'Save & Ready to Send' : 'Save & Submit for Approval') + '</button></div></div>';

    window.ContactUploader(view.querySelector('#upl'), m => {
      parsed = m;
      if (typeof refresh === 'function') setTimeout(refresh, 0);
      view.querySelector('#total').value = n(e.stats.total + (m ? m.unique.length : 0)) + (m ? ' (incl. new upload)' : '');
    });
    const html = view.querySelector('#html'), pv = view.querySelector('#pv'), subj = view.querySelector('#subject');
    var refresh = () => {
      if (!document.body.contains(pv)) return;
      const first = parsed && parsed.unique && parsed.unique[0];
      const sample = first ? { Email: first.email, Name: first.name, Company: first.company, Phone: first.phone, custom: first.custom } : null;
      pv.srcdoc = UI.renderPreview(html.value, sample);
      view.querySelector('#psub').textContent = UI.renderPreview(subj.value, sample).replace(/&amp;/g, '&') || '-';
      view.querySelector('#pwho').innerHTML = first
        ? 'Previewing as your first contact: <b>' + esc(first.name || first.email) + '</b>. Every contact gets their own name/company.'
        : 'Previewing with a <b>sample contact (Ravi Sharma, ABC Logistics)</b>. Real emails use each contact\'s own name/company.';
      view.querySelector('#hlen').textContent = n(html.value.length) + ' / 45,000 characters';
    };
    html.oninput = UI.debounce(refresh, 250); subj.oninput = UI.debounce(refresh, 250);
    const builder = window.EmailBuilder.mount(view.querySelector('#ebhost'), html, { getCampaignName: () => (view.querySelector('#name') || {}).value || '' });
    view.querySelector('#name').addEventListener('input', UI.debounce(() => builder.refresh(), 400));
    refresh();
    view.querySelectorAll('[data-t]').forEach(b => b.onclick = () => {
      const s = html.selectionStart, t = b.dataset.t;
      html.value = html.value.slice(0, s) + t + html.value.slice(html.selectionEnd);
      html.focus(); html.selectionStart = html.selectionEnd = s + t.length; refresh();
    });
    view.querySelectorAll('[data-v]').forEach(b => b.onclick = () => {
      view.querySelectorAll('[data-v]').forEach(x => x.classList.toggle('on', x === b));
      pv.classList.toggle('mobile', b.dataset.v === 'm');
    });
    view.querySelector('#tpl').onchange = ev => {
      const t = templates.find(x => x.templateId === ev.target.value);
      if (!t) return;
      html.value = t.htmlContent; if (t.subject && !subj.value) subj.value = t.subject;
      window.EmailBuilder.mount(view.querySelector('#ebhost'), html, { getCampaignName: () => (view.querySelector('#name') || {}).value || '' });
      refresh(); UI.toast('Template "' + t.name + '" loaded.', 'ok');
    };

    const collect = () => {
      const d = { name: view.querySelector('#name').value.trim(), description: view.querySelector('#desc').value.trim(), subject: subj.value.trim(),
        senderName: view.querySelector('#sender').value.trim(), replyTo: view.querySelector('#replyTo').value.trim(), htmlContent: html.value,
        dailyTarget: Number(view.querySelector('#target').value), templateId: view.querySelector('#tpl').value || (existing && existing.templateId) || '' };
      const a = view.querySelector('#assign'); if (a) d.assignedTo = a.value;
      if (!d.name) throw new Error('Campaign name is required.');
      if (!d.subject) throw new Error('Email subject is required.');
      if (!d.senderName) throw new Error('Sender name is required.');
      if (d.replyTo && !UI.validEmail(d.replyTo)) throw new Error('Reply-To must be a valid email.');
      if (!d.dailyTarget || d.dailyTarget < 1 || d.dailyTarget > quota.appDailyCap) throw new Error('Daily target must be between 1 and ' + quota.appDailyCap + '.');
      if (!d.htmlContent.trim()) throw new Error('Email HTML content is required.');
      if (d.htmlContent.length > 45000) throw new Error('Email HTML is too long (max 45,000 characters).');
      if (!existing && !(parsed && parsed.unique.length) && view.__submit) throw new Error('Add at least one valid contact (file or typed) before continuing.');
      return d;
    };
    const save = async submit => {
      view.__submit = submit;
      let d;
      try { d = collect(); } catch (err) { return UI.toast(err.message, 'err'); }
      const btns = view.querySelectorAll('#save,#submit'); btns.forEach(b => b.disabled = true);
      try {
        let id;
        if (existing) { await api('updateCampaign', Object.assign({ campaignId: existing.campaignId }, d)); id = existing.campaignId; }
        else id = (await api('createCampaign', d)).campaignId;
        if (parsed && parsed.unique.length) {
          const r = await window.uploadWithOverlay(id, parsed.unique);
          UI.toast('Contacts: ' + window.importSummary(r), 'ok');
        }
        if (submit && App.isAdmin()) {
          const cur = await api('getCampaign', { campaignId: id });
          if (['Draft', 'Rejected', 'Pending Approval'].indexOf(cur.status) >= 0) await api('approveCampaign', { campaignId: id });
          UI.toast('Campaign ready - click SEND NEXT BATCH to send.', 'ok');
        } else if (submit) { await api('submitCampaign', { campaignId: id }); UI.toast('Submitted for admin approval.', 'ok'); }
        else UI.toast('Campaign saved as draft.', 'ok');
        App.go('#/campaigns/' + id);
      } catch (err) { UI.toast(err.message, 'err'); btns.forEach(b => b.disabled = false); }
    };
    view.querySelector('#save').onclick = () => save(false);
    view.querySelector('#submit').onclick = () => save(true);
  }

  App.page('/campaigns/new', (view, p, q, seq) => campaignForm(view, seq, null));
  App.page('/campaigns/:id/edit', async (view, p, q, seq) => {
    const c = await api('getCampaign', { campaignId: p.id });
    if (!App.alive(seq)) return;
    if (!c.permissions.edit) { view.innerHTML = UI.errorBox('This campaign cannot be edited in its current status (' + c.status + ').'); return; }
    return campaignForm(view, seq, c);
  });

  /* ---------- details ---------- */
  App.page('/campaigns/:id', async (view, p, q, seq) => {
    const c = await api('getCampaign', { campaignId: p.id });
    if (!App.alive(seq)) return;
    const s = c.stats, pm = c.permissions, quota = c.quota;
    App.setHeader(esc(c.name) + ' ' + badge(c.status), esc(c.description || c.subject));
    const targetLeft = Math.max(0, (c.dailyTarget || quota.appDailyCap) - s.sentToday);
    const defaultBatch = Math.min(quota.defaultBatchSize, quota.appDailyCap);
    const nextBatch = Math.min(defaultBatch, quota.remaining, targetLeft, s.pending);

    const act = [];
    if (pm.edit) act.push('<a class="btn" href="#/campaigns/' + esc(c.campaignId) + '/edit">' + icon('edit') + 'Edit</a>');
    if (pm.upload) act.push('<button class="btn" id="aUp">' + icon('upload') + 'Add Contacts</button>');
    if (pm.submit && !pm.admin && c.status !== 'Pending Approval') act.push('<button class="btn btn-primary" id="aSub">Submit for Approval</button>');
    if (pm.approve) act.push('<button class="btn btn-primary" id="aApp">' + icon('check') + (c.status === 'Pending Approval' ? 'Approve' : 'Mark Ready to Send') + '</button>');
    if (pm.admin && c.status === 'Pending Approval') act.push('<button class="btn btn-danger" id="aRej">Reject</button>');
    if (pm.admin && ['Approved', 'In Progress'].indexOf(c.status) >= 0) act.push('<button class="btn" id="aPause">' + icon('pause') + 'Pause</button>');
    if (pm.admin && c.status === 'Paused') act.push('<button class="btn" id="aResume">' + icon('play') + 'Resume</button>');
    if (pm.admin) act.push('<button class="btn" id="aTest">' + icon('mail') + 'Send Test</button>');
    if (pm.admin && s.sent) act.push('<button class="btn" id="aBnc">' + icon('bounce') + 'Check Bounces</button>');
    if (pm.admin && s.failed) act.push('<button class="btn" id="aRetry">' + icon('refresh') + 'Retry Failed</button>');
    if (pm.admin && c.status !== 'Archived') act.push('<button class="btn btn-danger" id="aDel">' + icon('trash') + (s.sent ? 'Archive' : 'Delete') + '</button>');

    let sendHtml = '';
    if (pm.send) {
      if (quota.remaining <= 0) {
        sendHtml = '<div class="card mb limit-box">' + icon('clock') + '<h2>Daily Sending Limit Reached</h2><p>You have completed today\'s sending quota.</p>' +
          '<p class="muted">Your remaining contacts will be available for sending after quota replenishment.</p><p class="muted">' + n(s.pending) + ' contacts pending.</p></div>';
      } else {
        sendHtml = '<div class="card mb send-panel"><div class="facts"><div' + UI.tipAttr('Pending contacts') + '><b>' + n(s.pending) + '</b><span>Pending contacts</span></div><div' + UI.tipAttr('Quota left today') + '><b>' + n(quota.remaining) + '</b><span>Quota left today</span></div>' +
          '<div' + UI.tipAttr('Campaign target left today') + '><b>' + n(targetLeft) + '</b><span>Campaign target left today</span></div><div' + UI.tipAttr('Sent today (campaign)') + '><b>' + n(s.sentToday) + '</b><span>Sent today (campaign)</span></div></div>' +
          '<div class="flex"><div><label style="font-size:12px">Batch size</label><input type="number" id="bsize" min="1" max="' + quota.appDailyCap + '" value="' + defaultBatch + '" style="width:110px"></div>' +
          '<button class="btn btn-send" id="sendBtn"' + (nextBatch <= 0 ? ' disabled' : '') + '>' + icon('send') + 'SEND NEXT BATCH</button></div>' +
          (targetLeft <= 0 ? '<div class="alert alert-warn" style="width:100%;margin:0">This campaign reached its daily target of ' + n(c.dailyTarget) + ' today. Continue tomorrow.</div>' : '') +
          (!s.pending ? '<div class="alert alert-info" style="width:100%;margin:0">No pending contacts.</div>' : '') + '</div>';
      }
    } else if (c.status === 'Pending Approval') {
      sendHtml = '<div class="alert alert-warn">Waiting for admin approval. No emails will be sent until an admin approves and clicks Send.</div>';
    }

    view.innerHTML = '<div class="crumb"><a href="#/campaigns">Campaigns</a> / ' + esc(c.name) + '</div>' +
      '<div class="flex mb">' + act.join('') + '</div>' +
      (c.status === 'Rejected' && c.notes ? '<div class="alert alert-error"><b>Rejected:</b> ' + esc(c.notes) + '</div>' : '') +
      (s.unconfirmed ? '<div class="alert alert-warn"><b>' + n(s.unconfirmed) + ' unconfirmed contact(s).</b> A batch stopped while these were being sent, so MailBaaz cannot be sure they were delivered and will not resend them automatically.' +
        (pm.admin ? ' <div class="flex mt"><button class="btn btn-sm" id="uSent">Mark as Sent (recommended)</button><button class="btn btn-sm" id="uPend">Move back to Pending (may duplicate)</button></div>' : '') + '</div>' : '') +
      sendHtml +
      '<div class="grid g-6 mb">' +
      st('users', 'c-green', n(s.total), 'Contacts') + st('send', 'c-blue', n(s.sent), 'Sent') + st('calendar', 'c-amber', n(s.pending), 'Pending') +
      st('reply', 'c-green', n(s.replied), 'Replies') + st('alert', 'c-red', n(s.bounced), 'Bounced') + st('fail', 'c-red', n(s.failed), 'Failed') + '</div>' +
      '<div class="grid g-4 mb">' + st('unsub', 'c-gray', n(s.unsubscribed), 'Unsubscribed') + st('check', 'c-green', pct(s.deliveryRate), 'Delivery Rate') +
      st('reply', 'c-blue', pct(s.replyRate), 'Reply Rate') + st('gauge', 'c-purple', pct(s.completion), 'Completion') + '</div>' +
      '<div class="card mb"><div class="flex between"><b>Campaign progress</b><span class="muted">' + n(s.total - s.pending - s.unconfirmed) + ' of ' + n(s.total) + ' processed</span></div>' +
      '<div class="progress mt"><div style="width:' + s.completion + '%"></div></div></div>' +
      '<div class="tabs" id="tabs"><button class="on" data-t="contacts">Contacts</button><button data-t="preview">Email Preview</button><button data-t="batches">Sending Batches</button><button data-t="info">Details</button></div>' +
      '<div class="card" id="tab"></div>';

    const tab = view.querySelector('#tab');
    const tabs = {
      contacts: () => window.ContactsTable(tab, { campaignId: c.campaignId }),
      preview: () => {
        tab.innerHTML = '<div class="hint">Subject: <b>' + esc(UI.renderPreview(c.subject).replace(/&amp;/g, '&')) + '</b> · From: <b>' + esc(c.senderName) + '</b>' +
          (c.replyTo ? ' · Reply-To: <b>' + esc(c.replyTo) + '</b>' : '') + '</div><iframe class="preview-frame mt" sandbox="" style="height:560px"></iframe>';
        tab.querySelector('iframe').srcdoc = UI.renderPreview(c.htmlContent);
      },
      batches: () => {
        tab.innerHTML = c.batches.length ? '<div class="table-wrap"><table><thead><tr><th>Started</th><th>By</th><th class="num">Sent</th><th class="num">Failed</th><th class="num">Skipped</th><th>Stop reason</th><th class="num">Quota before → after</th></tr></thead><tbody>' +
          c.batches.map(b => '<tr><td>' + dt(b.startedAt) + '</td><td>' + esc(b.sentBy) + '</td><td class="num">' + n(b.sent) + '</td><td class="num">' + n(b.failed) + '</td><td class="num">' + n(b.skipped) +
            '</td><td>' + esc(b.stopReason) + '</td><td class="num">' + esc(b.quotaBefore) + ' → ' + esc(b.quotaAfter) + '</td></tr>').join('') + '</tbody></table></div>'
          : UI.emptyState('No batches sent yet.', 'history');
      },
      info: () => {
        tab.innerHTML = '<dl class="kv"><dt>Campaign ID</dt><dd>' + esc(c.campaignId) + '</dd><dt>Subject</dt><dd>' + esc(c.subject) + '</dd><dt>Sender name</dt><dd>' + esc(c.senderName) +
          '</dd><dt>Reply-To</dt><dd>' + esc(c.replyTo || 'Central mailbox') + '</dd><dt>Daily target</dt><dd>' + n(c.dailyTarget) + '</dd><dt>Created</dt><dd>' + dt(c.createdAt) + ' by ' + esc(c.createdByName) +
          '</dd><dt>Approved</dt><dd>' + (c.approvedAt ? dt(c.approvedAt) + ' by ' + esc(c.approvedBy) : '-') + '</dd><dt>Last sent</dt><dd>' + dt(c.lastSentAt) + '</dd><dt>Sending account</dt><dd>' + esc(quota.account) + '</dd></dl>';
      }
    };
    view.querySelectorAll('#tabs button').forEach(b => b.onclick = () => {
      view.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b)); tabs[b.dataset.t]();
    });
    tabs.contacts();

    const reload = () => App.go('#/campaigns/' + c.campaignId);
    const on = (id, fn) => { const el = view.querySelector('#' + id); if (el) el.onclick = fn; };
    const run = async (action, payload, msg) => { try { await api(action, Object.assign({ campaignId: c.campaignId }, payload || {})); UI.toast(msg, 'ok'); reload(); } catch (e) { UI.toast(e.message, 'err'); } };

    on('aSub', () => run('submitCampaign', {}, 'Submitted for approval.'));
    on('aApp', async () => { if (await UI.confirmBox('Approve campaign', '<p>Approve <b>' + esc(c.name) + '</b> for sending? Emails still go out only when an admin clicks <b>Send Next Batch</b>.</p>', 'Approve')) run('approveCampaign', {}, 'Campaign approved.'); });
    on('aRej', () => UI.modal({ title: 'Reject campaign', body: '<div class="field"><label>Reason (shown to the campaign manager)</label><textarea id="rr"></textarea></div>',
      actions: [{ label: 'Cancel' }, { label: 'Reject', cls: 'btn-danger', onClick: async (cl, root) => { await api('rejectCampaign', { campaignId: c.campaignId, reason: root.querySelector('#rr').value }); UI.toast('Campaign rejected.', 'ok'); reload(); } }] }));
    on('aPause', () => run('pauseCampaign', {}, 'Campaign paused.'));
    on('aResume', () => run('pauseCampaign', { resume: true }, 'Campaign resumed.'));
    on('aRetry', async () => { if (await UI.confirmBox('Retry failed', '<p>Move ' + n(s.failed) + ' failed contacts back to Pending? Invalid, duplicate and excluded addresses stay failed.</p>', 'Retry')) run('retryFailed', {}, 'Failed contacts re-queued.'); });
    on('uSent', () => run('resolveUnconfirmed', { mode: 'sent' }, 'Marked as sent.'));
    on('uPend', async () => { if (await UI.confirmBox('Move back to Pending?', '<p>These contacts may already have received the email. Moving them to Pending can cause duplicates.</p>', 'Move to Pending', 'btn-danger')) run('resolveUnconfirmed', { mode: 'pending' }, 'Moved to pending.'); });
    on('aDel', async () => {
      const arch = s.sent > 0;
      if (await UI.confirmBox(arch ? 'Archive campaign' : 'Delete campaign', arch ? '<p>This campaign has sending history, so it will be <b>archived</b> (records kept for reporting).</p>' : '<p>Permanently delete <b>' + esc(c.name) + '</b> and its ' + n(s.total) + ' contacts? This cannot be undone.</p>', arch ? 'Archive' : 'Delete', 'btn-danger')) {
        try { await api('deleteCampaign', { campaignId: c.campaignId }); UI.toast(arch ? 'Archived.' : 'Deleted.', 'ok'); App.go('#/campaigns'); } catch (e) { UI.toast(e.message, 'err'); }
      }
    });
    on('aTest', () => UI.modal({ title: 'Send test email', body: '<div class="field"><label>Send a test to</label><input type="email" id="te" value="' + esc(App.user.email || '') + '"><div class="hint">Uses 1 email from today\'s Gmail quota. Merge fields use the first contact in this campaign.</div></div>',
      actions: [{ label: 'Cancel' }, { label: 'Send test', cls: 'btn-primary', onClick: async (cl, root) => { await api('sendTest', { campaignId: c.campaignId, to: root.querySelector('#te').value }); UI.toast('Test email sent.', 'ok'); } }] }));
    on('aUp', () => {
      let parsed = null;
      const m = UI.modal({ title: 'Add contacts to ' + c.name, wide: true, body: '<div id="mu"></div>', actions: [{ label: 'Cancel' }, { label: 'Upload', cls: 'btn-primary', onClick: async () => {
        if (!parsed || !parsed.unique.length) { UI.toast('Choose a CSV with valid contacts first.', 'err'); return false; }
        m.close();
        const r = await window.uploadWithOverlay(c.campaignId, parsed.unique);
        UI.toast(window.importSummary(r), 'ok'); reload();
      } }] });
      window.ContactUploader(m.root.querySelector('#mu'), x => parsed = x);
    });
    /* Reads bounce notices from the central mailbox, then returns this campaign's up-to-date totals */
    const checkBounces = async () => { await api('syncMailbox'); return (await api('getCampaign', { campaignId: c.campaignId })).stats; };
    const bounceText = x => n(x.bounced) + ' bounced out of ' + n(x.sent) + ' sent (' + n(x.hardBounced) + ' hard). Delivery rate ' + pct(x.deliveryRate) + '.';
    on('aBnc', async () => {
      const b = view.querySelector('#aBnc');
      b.disabled = true; b.innerHTML = '<span class="spinner"></span> Checking…';
      try { const x = await checkBounces(); UI.toast(bounceText(x), 'ok'); if (App.alive(seq)) reload(); }
      catch (e) { UI.toast(e.message, 'err'); b.disabled = false; b.innerHTML = icon('bounce') + 'Check Bounces'; }
    });
    on('sendBtn', async () => {
      const req = Math.max(1, Math.min(Number(view.querySelector('#bsize').value) || defaultBatch, quota.appDailyCap));
      const will = Math.min(req, quota.remaining, targetLeft, s.pending);
      const ok = await UI.confirmBox('Send next batch', '<p>You are about to send <b>up to ' + n(will) + ' emails</b> for <b>' + esc(c.name) + '</b> from <b>' + esc(quota.account) + '</b>.</p>' +
        '<ul class="muted"><li>Quota left today: ' + n(quota.remaining) + '</li><li>Already-sent contacts are never emailed again.</li><li>Large batches run in several rounds of about 5 minutes. MailBaaz continues by itself until this batch is done.</li></ul><p><b>This cannot be undone.</b></p>', 'Send now');
      if (!ok) return;
      const done = UI.overlay('<h2>Sending batch…</h2><div class="muted" id="sendProg">0 of ' + n(will) + ' sent. Please keep this tab open.</div>' +
        '<button type="button" class="btn mt" id="sendStop">Stop after this round</button>');
      const prog = document.getElementById('sendProg'), stopBtn = document.getElementById('sendStop');
      let stop = false;
      stopBtn.onclick = () => { stop = true; stopBtn.disabled = true; stopBtn.textContent = 'Stopping after this round…'; };
      // Apps Script ends each run after a few minutes, so keep starting rounds until the confirmed number is sent
      const sum = { sent: 0, failed: 0, skipped: 0, seconds: 0 };
      let r = null;
      try {
        for (;;) {
          const x = await api('sendBatch', { campaignId: c.campaignId, batchSize: will - sum.sent });
          Object.keys(sum).forEach(k => sum[k] += x[k] || 0);
          if (r && !x.stopReason) {   // a later round had nothing left to send
            r = Object.assign({}, r, { quota: x.quota || r.quota, stopReason: x.message || (x.messages && x.messages.title) || 'Batch complete' });
            break;
          }
          r = x;
          const timedOut = /^Time limit/.test(x.stopReason || '');
          if (!timedOut) break;
          if (stop) { r.stopReason = 'Stopped by you'; break; }
          if (!(x.sent || x.failed || x.skipped) || x.pendingLeft <= 0 || sum.sent >= will) break;
          prog.textContent = n(sum.sent) + ' of ' + n(will) + ' sent. Next round is running, please keep this tab open.';
        }
      } catch (e) {
        done();
        UI.toast(e.message, 'err');
        if (!r) return reload();
        r.stopReason = 'Error: ' + e.message;
      }
      done();
      showSendResult(Object.assign({}, r, sum), reload);
      const box = document.getElementById('bncRes');
      if (box) checkBounces().then(x => { box.textContent = bounceText(x) + ' More can arrive later, use Check Bounces again.'; })
        .catch(e => { box.textContent = 'Could not check bounces: ' + e.message; });
    });
  });

  function st(ic, col, v, l) { return '<div class="card stat mini"' + UI.tipAttr(l) + '><div class="ic ' + col + '">' + icon(ic) + '</div><div><div class="v">' + v + '</div><div class="l">' + esc(l) + '</div></div></div>'; }

  function showSendResult(r, after) {
    let body;
    if (r.limitReached && !r.sent) {
      body = '<div class="limit-box">' + icon('clock') + '<h2>' + esc(r.messages.title) + '</h2><p>' + esc(r.messages.line1) + '</p><p class="muted">' + esc(r.messages.line2) + '</p></div>';
    } else if (r.targetReached || r.nothingPending) {
      body = '<div class="alert alert-info">' + esc(r.message) + '</div>';
    } else {
      body = '<div class="grid g-3 mb">' + st('send', 'c-green', n(r.sent), 'Sent') + st('fail', 'c-red', n(r.failed), 'Failed') + st('unsub', 'c-gray', n(r.skipped), 'Skipped / excluded') + '</div>' +
        '<dl class="kv"><dt>Stopped because</dt><dd>' + esc(r.stopReason) + '</dd><dt>Pending left</dt><dd>' + n(r.pendingLeft) + '</dd><dt>Quota left today</dt><dd>' + n(r.quota.remaining) + '</dd><dt>Duration</dt><dd>' + r.seconds + ' s</dd><dt>Bounces</dt><dd id="bncRes">Checking the mailbox…</dd></dl>' +
        (r.unconfirmed ? '<div class="alert alert-warn mt">' + n(r.unconfirmed) + ' contact(s) unconfirmed - review on the campaign page.</div>' : '') +
        (r.limitReached ? '<div class="limit-box">' + icon('clock') + '<h2>' + esc(r.messages.title) + '</h2><p>' + esc(r.messages.line1) + '</p><p class="muted">' + esc(r.messages.line2) + '</p></div>' : '');
    }
    UI.modal({ title: 'Batch result', body, onClose: after, actions: [{ label: 'Done', cls: 'btn-primary' }] });
  }

  const DEFAULT_HTML = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1f2937">
  <div style="background:#0b3d2e;padding:20px 24px;border-radius:10px 10px 0 0">
    <span style="color:#ffffff;font-size:20px;font-weight:bold">StowFlex</span>
  </div>
  <div style="padding:24px;border:1px solid #e5e7eb;border-top:0;border-radius:0 0 10px 10px">
    <p>Hi {{first_name}},</p>
    <p>Growing brands like <b>{{company}}</b> use StowFlex for flexible warehousing and 3PL fulfilment - pay only for the space you use.</p>
    <p><a href="https://stowflex.com" style="background:#16a34a;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">Get a free quote</a></p>
    <p>Just reply to this email and our team will get back to you.</p>
    <p>Regards,<br>Team StowFlex</p>
  </div>
</div>`;
})();
