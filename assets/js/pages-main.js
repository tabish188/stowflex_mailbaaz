// Dashboard, Reports, Profile
(function () {
  const { icon, esc, n, pct, badge, ago, dshort } = UI;

  function legendRow(color, label, v, total) {
    return '<div><i style="background:' + color + '"></i>' + esc(label) + '<b>' + n(v) + '</b><span class="lp">' + (total ? Math.round(v / total * 1000) / 10 : 0) + '%</span></div>';
  }

  function statCard(ic, color, value, label, extra) {
    return '<div class="card stat ' + (extra || '') + '"' + UI.tipAttr(label) + '><div class="ic ' + color + '">' + icon(ic) + '</div><div><div class="v">' + value + '</div><div class="l">' + esc(label) + '</div></div></div>';
  }
  function miniStat(ic, color, value, label) {
    return '<div class="card stat mini"' + UI.tipAttr(label) + '><div class="ic ' + color + '">' + icon(ic) + '</div><div><div class="v">' + value + '</div><div class="l">' + esc(label) + '</div></div></div>';
  }

  const ENVELOPE_ART = '<svg class="qc-art" viewBox="0 0 260 170" fill="none" aria-hidden="true"><defs>' +
    '<linearGradient id="ev1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#86efac"/><stop offset="1" stop-color="#15803d"/></linearGradient>' +
    '<linearGradient id="ev2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bbf7d0"/><stop offset="1" stop-color="#22c55e"/></linearGradient>' +
    '<filter id="evg" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="10"/></filter></defs>' +
    '<ellipse cx="175" cy="95" rx="70" ry="45" fill="#4ade80" opacity=".35" filter="url(#evg)"/>' +
    '<g transform="rotate(-14 175 100)"><rect x="110" y="55" width="130" height="88" rx="12" fill="url(#ev1)"/>' +
    '<path d="M112 62 175 108 238 62" stroke="#dcfce7" stroke-width="4" stroke-linejoin="round" fill="none" opacity=".9"/>' +
    '<path d="M110 133 160 96M240 133 190 96" stroke="#14532d" stroke-width="3" opacity=".35"/>' +
    '<rect x="110" y="55" width="130" height="88" rx="12" stroke="#bbf7d0" stroke-width="2" opacity=".6"/></g>' +
    '<path d="M20 120 C60 110 70 70 110 60" stroke="#86efac" stroke-width="2" stroke-dasharray="5 6" opacity=".8"/>' +
    '<path d="M98 34 140 22 118 58 112 44z" fill="url(#ev2)"/><path d="M112 44 140 22" stroke="#15803d" stroke-width="1.5"/></svg>';

  function quotaCard(q) {
    const used = q.usedToday, cap = q.appDailyCap;
    const pctUsed = cap ? Math.min(100, used / cap * 100) : 0;
    const exhausted = q.remaining <= 0;
    return '<div class="card quota-card">' +
      '<div class="qc-main"><div class="qc-top"><span class="qc-pill">Today\'s Email Quota</span>' +
      '<span class="pill qc-can ' + (exhausted ? 'red' : '') + '"' + UI.tipAttr('Can send now') + '>' + (exhausted ? 'Limit reached' : 'Can send now: ' + n(q.remaining)) + '</span></div>' +
      '<div class="big">' + n(used) + ' <small>of</small> ' + n(cap) + ' <small>sent</small></div>' +
      '<div class="qc-barrow"><div class="bar"><div style="width:' + Math.max(pctUsed, used ? 1.5 : 0) + '%"></div></div><b>' + (Math.round(pctUsed * 100) / 100) + '%</b></div>' +
      '<div class="q-live"><div' + UI.tipAttr('Live Gmail remaining') + '><span class="qi2">' + icon('mail') + '</span><div><span>Live Gmail remaining</span><b>' + (q.quotaError ? '-' : n(q.gmailRemaining)) + '</b><em>of ' + n(q.gmailDailyQuota) + ' · live from Google</em></div></div>' +
      '<div' + UI.tipAttr('MailBaaz cap left') + '><span class="qi2">' + icon('send') + '</span><div><span>MailBaaz cap left</span><b>' + n(q.appRemaining) + '</b><em>of ' + n(cap) + ' daily cap</em></div></div></div>' +
      (q.quotaError ? '<div class="meta"><span>Could not read Gmail quota: ' + esc(q.quotaError) + '</span></div>' : '') + '</div></div>';
  }
  window.quotaCardHtml = quotaCard;

  function campaignRows(list) {
    if (!list.length) return '<tr><td colspan="8">' + UI.emptyState('No campaigns yet.', 'send') + '</td></tr>';
    return list.map(c => '<tr class="click" data-id="' + esc(c.campaignId) + '"><td><div class="tname">' + esc(c.name) + '</div><div class="tsub">' +
      dshort(c.createdAt) + ' • By ' + esc(c.createdByName || '-') + '</div></td><td class="num">' + n(c.stats.total) + '</td><td class="num">' + n(c.stats.sent) +
      '</td><td class="num">' + n(c.stats.replied) + '</td><td><span class="rate">' + pct(c.stats.replyRate) + '</span></td><td class="num">' + n(c.stats.bounced) +
      '</td><td>' + badge(c.status) + '</td><td style="width:140px"><div class="progress"><div style="width:' + c.stats.completion + '%"></div></div><div class="tsub">' + c.stats.completion + '% done</div></td></tr>').join('');
  }
  window.campaignRowsHtml = campaignRows;
  window.campaignTableHead = '<thead><tr><th>Campaign Name</th><th class="num">Contacts</th><th class="num">Sent</th><th class="num">Replies</th><th>Reply Rate</th><th class="num">Bounced</th><th>Status</th><th>Progress</th></tr></thead>';

  function replyItems(list) {
    if (!list.length) return UI.emptyState('No replies yet. Use “Sync Inbox” on the Replies page.', 'reply');
    return '<div class="rlist">' + list.map(r => '<div class="ri" data-id="' + esc(r.replyId) + '">' + UI.avatar(r.from) +
      '<div class="body"><div class="em">' + esc(r.from) + '</div><div class="sn">' + esc(r.subject || r.snippet) + '</div></div>' +
      '<div class="tm">' + esc(ago(r.receivedAt)) + '<br>' + (r.read ? '' : '<span class="unread-dot"></span>') + '</div></div>').join('') + '</div>';
  }
  window.replyItemsHtml = replyItems;

  App.page('/dashboard', async (view, p, q, seq) => {
    App.setHeader(App.greeting(), 'Here\'s the complete overview of your email campaigns.', 'Welcome back');
    const d = await api('dashboard');
    if (!App.alive(seq)) return;
    const t = d.totals;
    const series = d.chart.map(x => ({ label: new Date(x.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), value: x.sent }));
    const b = d.breakdown;
    const totalB = b.delivered + b.bounced + b.pending;
    const share = v => totalB ? ' (' + (Math.round(v / totalB * 1000) / 10) + '%)' : '';
    view.innerHTML =
      '<div class="grid g-6 mb">' +
      statCard('mail', 'c-green', n(t.contacts), 'Contacts') +
      statCard('send', 'c-blue', n(t.sent), 'Sent') +
      statCard('calendar', 'c-amber', n(t.pending), 'Pending') +
      statCard('reply', 'c-green', n(t.replies), 'Replies', 'hl-green') +
      statCard('alert', 'c-red', n(t.bounced), 'Bounced') +
      statCard('user', 'c-blue', pct(t.deliveryRate), 'Delivery') + '</div>' +
      '<div class="grid g-4 mb">' +
      miniStat('layers', 'c-purple', n(t.campaigns), 'Campaigns') +
      miniStat('fail', 'c-red', n(t.failed), 'Failed') +
      miniStat('unsub', 'c-gray', n(t.unsubscribed), 'Unsubscribed') +
      miniStat('trend', 'c-green', n(t.monthlyUsage), 'Sent This Month') + '</div>' +
      '<div class="grid g-main mb">' + quotaCard(d.quota) +
      '<div class="card"><h2 class="ctitle">' + icon('bolt') + 'Quick Actions</h2><div class="qa">' +
      (App.canEdit() ? '<a class="btn btn-primary" href="#/campaigns/new">' + icon('plus') + 'New Campaign</a>' +
        '<a class="btn" href="#/contacts?upload=1">' + icon('upload') + 'Upload Contacts</a>' +
        '<a class="btn" href="#/templates?new=1">' + icon('template') + 'Create Template</a>'
        : '<a class="btn btn-primary" href="#/reports">' + icon('chart') + 'Reports</a><a class="btn" href="#/campaigns">' + icon('send') + 'Campaigns</a><a class="btn" href="#/inbox">' + icon('mail') + 'Replies</a>') +
      (App.isAdmin() ? '<a class="btn" href="#/users">' + icon('team') + 'Team Access</a>' : '<a class="btn" href="#/history">' + icon('history') + 'History</a>') +
      '</div></div></div>' +
      '<div class="grid g-main mb"><div class="card"><div class="card-head"><h2 class="ctitle" style="margin:0">' + icon('bars') + 'Email Performance <span class="muted" style="font-weight:500" id="rangeLbl">(Last 30 Days)</span></h2>' +
      '<select id="range" class="sel-sm"><option value="7">Last 7 days</option><option value="30" selected>Last 30 days</option><option value="90">Last 90 days</option></select></div><div class="chart" id="chartBox">' + UI.lineChart(series) + '</div></div>' +
      '<div class="card"><h2 class="ctitle">' + icon('target') + 'Campaign Response</h2><div class="donut-wrap">' +
      UI.donut([{ value: b.delivered, color: '#16a34a', label: 'Delivered' }, { value: b.bounced, color: '#ef4444', label: 'Bounced' }, { value: b.pending, color: '#cbd5e1', label: 'Pending' }],
        n(t.sent), 'Sent') +
      '<div class="legend">' + legendRow('#16a34a', 'Delivered', b.delivered, t.sent) + legendRow('#2563eb', 'Replies', b.replied, t.sent) +
      legendRow('#ef4444', 'Bounced', b.bounced, t.sent) + legendRow('#94a3b8', 'Unsubscribed', t.unsubscribed, t.sent) + '</div></div></div></div>' +
      '<div class="grid g-main"><div class="card"><div class="card-head"><h2>Recent Campaigns</h2><a href="#/campaigns">View All Campaigns →</a></div>' +
      '<div class="table-wrap"><table>' + window.campaignTableHead + '<tbody id="rc">' + campaignRows(d.recentCampaigns) + '</tbody></table></div></div>' +
      '<div class="card"><div class="card-head"><h2>Recent Replies <span class="muted" style="font-weight:500">(' + n(t.replies) + ')</span></h2><a href="#/inbox">View All →</a></div>' +
      replyItems(d.recentReplies) + '</div></div>';
    view.querySelectorAll('#rc tr[data-id]').forEach(tr => tr.onclick = () => App.go('#/campaigns/' + tr.dataset.id));
    view.querySelector('#range').onchange = async ev => {
      const days = Number(ev.target.value);
      view.querySelector('#rangeLbl').textContent = '(Last ' + days + ' Days)';
      try {
        const r = await api('reports', { days });
        view.querySelector('#chartBox').innerHTML = UI.lineChart(r.series.map(x => ({ label: new Date(x.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), value: x.sent })));
      } catch (e) { UI.toast(e.message, 'err'); }
    };
    view.querySelectorAll('.ri').forEach(el => el.onclick = () => App.go('#/inbox?open=' + el.dataset.id));
  });

  /* ---------------- Reports ---------------- */
  App.page('/reports', async (view, p, q, seq) => {
    App.setHeader('Reports', 'Campaign-level analytics from live sending records.');
    const days = Number(q.days || 30);
    const r = await api('reports', { days });
    if (!App.alive(seq)) return;
    const t = r.totals;
    const series = r.series.map(x => ({ label: new Date(x.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), value: x.sent }));
    view.innerHTML = '<div class="toolbar"><select id="days">' + [7, 30, 90, 180, 365].map(d => '<option value="' + d + '"' + (d === days ? ' selected' : '') + '>Last ' + d + ' days</option>').join('') +
      '</select><button class="btn" id="exp">' + icon('download') + 'Export CSV</button></div>' +
      '<div class="grid g-6 mb">' + statCard('users', 'c-green', n(t.total), 'Contacts') + statCard('send', 'c-blue', n(t.sent), 'Sent') +
      statCard('calendar', 'c-amber', n(t.pending), 'Pending') + statCard('reply', 'c-green', n(t.replied), 'Replied') +
      statCard('alert', 'c-red', n(t.bounced), 'Bounced') + statCard('fail', 'c-red', n(t.failed), 'Failed') + '</div>' +
      '<div class="grid g-3 mb">' + statCard('check', 'c-green', pct(t.deliveryRate), 'Delivery') + statCard('reply', 'c-blue', pct(t.replyRate), 'Reply Rate') +
      statCard('gauge', 'c-purple', pct(t.completion), 'Overall Completion') + '</div>' +
      '<div class="grid g-main mb"><div class="card"><h2 style="margin-bottom:12px">Emails sent per day</h2><div class="chart">' + UI.lineChart(series) + '</div></div>' +
      '<div class="card"><h2 style="margin-bottom:14px">Outcome mix</h2>' + UI.barChart([
        { label: 'Delivered', value: Math.max(0, t.sent - t.bounced), color: '#16a34a' }, { label: 'Replied', value: t.replied, color: '#2563eb' },
        { label: 'Hard bounces', value: r.bounceTypes.Hard || 0, color: '#dc2626' }, { label: 'Soft bounces', value: r.bounceTypes.Soft || 0, color: '#f59e0b' },
        { label: 'Failed', value: t.failed, color: '#b91c1c' }, { label: 'Unsubscribed', value: t.unsubscribed, color: '#64748b' }]) + '</div></div>' +
      '<div class="card"><h2 style="margin-bottom:12px">Campaign analytics</h2><div class="table-wrap"><table><thead><tr><th>Campaign</th><th>Status</th><th class="num">Contacts</th><th class="num">Sent</th><th class="num">Pending</th><th class="num">Replies</th><th class="num">Bounced</th><th class="num">Failed</th><th class="num">Unsub</th><th class="num">Delivery</th><th class="num">Reply</th><th class="num">Done</th></tr></thead><tbody>' +
      (r.campaigns.length ? r.campaigns.map(c => '<tr class="click" data-id="' + esc(c.campaignId) + '"><td class="tname">' + esc(c.name) + '</td><td>' + badge(c.status) + '</td><td class="num">' + n(c.stats.total) +
        '</td><td class="num">' + n(c.stats.sent) + '</td><td class="num">' + n(c.stats.pending) + '</td><td class="num">' + n(c.stats.replied) + '</td><td class="num">' + n(c.stats.bounced) +
        '</td><td class="num">' + n(c.stats.failed) + '</td><td class="num">' + n(c.stats.unsubscribed) + '</td><td class="num">' + pct(c.stats.deliveryRate) + '</td><td class="num">' + pct(c.stats.replyRate) +
        '</td><td class="num">' + pct(c.stats.completion) + '</td></tr>').join('') : '<tr><td colspan="12">' + UI.emptyState('No campaigns to report on yet.', 'chart') + '</td></tr>') +
      '</tbody></table></div></div>';
    view.querySelector('#days').onchange = e => App.go('#/reports?days=' + e.target.value);
    view.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => App.go('#/campaigns/' + tr.dataset.id));
    view.querySelector('#exp').onclick = () => UI.downloadCSV('mailbaaz-report.csv', [['Campaign', 'Status', 'Contacts', 'Sent', 'Pending', 'Replies', 'Bounced', 'Failed', 'Unsubscribed', 'Delivery %', 'Reply %', 'Completion %']]
      .concat(r.campaigns.map(c => [c.name, c.status, c.stats.total, c.stats.sent, c.stats.pending, c.stats.replied, c.stats.bounced, c.stats.failed, c.stats.unsubscribed, c.stats.deliveryRate, c.stats.replyRate, c.stats.completion])));
  });

  /* ---------------- Profile ---------------- */
  App.page('/profile', async (view) => {
    App.setHeader('My Profile');
    const u = App.user;
    view.innerHTML = '<div class="grid g-2"><div class="card"><h2 style="margin-bottom:14px">Account</h2><dl class="kv"><dt>Name</dt><dd>' + esc(u.name) + '</dd><dt>Username</dt><dd>' + esc(u.username) +
      '</dd><dt>Email</dt><dd>' + esc(u.email || '-') + '</dd><dt>Role</dt><dd>' + badge(u.role) + '</dd></dl></div>' +
      '<div class="card"><h2 style="margin-bottom:14px">Change password</h2><form id="pf"><div class="field"><label>Current password</label><input type="password" id="op" autocomplete="current-password"></div>' +
      '<div class="field"><label>New password</label><input type="password" id="np" autocomplete="new-password"><div class="hint">Min 8 characters with letters and numbers.</div></div>' +
      '<div class="field"><label>Confirm new password</label><input type="password" id="cp" autocomplete="new-password"></div><button class="btn btn-primary">Update password</button></form></div></div>';
    view.querySelector('#pf').onsubmit = async e => {
      e.preventDefault();
      const np = view.querySelector('#np').value;
      if (np !== view.querySelector('#cp').value) return UI.toast('New passwords do not match.', 'err');
      try {
        await api('changePassword', { oldPassword: view.querySelector('#op').value, newPassword: np });
        Session.clear(); sessionStorage.setItem('mailbaaz_msg', 'Password changed. Please log in with your new password.');
        location.replace('index.html');
      } catch (err) { UI.toast(err.message, 'err'); }
    };
  });
})();
