// Users & Access, Settings (admin only)
(function () {
  const { icon, esc, n, badge, dt } = UI;
  const ROLES = ['Admin', 'Campaign Manager', 'Viewer'];
  const ROLE_HELP = {
    'Admin': 'Full access: users, approvals, sending, settings.',
    'Campaign Manager': 'Create campaigns, upload contacts, design emails. Cannot send.',
    'Viewer': 'Read-only dashboard and reports.'
  };

  function adminOnly(view) {
    if (App.isAdmin()) return false;
    view.innerHTML = UI.errorBox('Only admins can open this page.');
    return true;
  }

  /* ---------- Users & Access ---------- */
  App.page('/users', async (view, p, q, seq) => {
    App.setHeader('Users & Access', 'Create team logins and control what each person can do.');
    if (adminOnly(view)) return;
    view.innerHTML = '<div class="tabs" id="ut"><button class="on" data-t="u">Users</button><button data-t="a">Employee Activity</button></div><div id="ub"></div>';
    const box = view.querySelector('#ub');
    view.querySelectorAll('#ut button').forEach(b => b.onclick = () => {
      view.querySelectorAll('#ut button').forEach(x => x.classList.toggle('on', x === b));
      b.dataset.t === 'u' ? usersTab(box, seq) : activityTab(box, seq);
    });
    await usersTab(box, seq);
  });

  async function usersTab(box, seq) {
    box.innerHTML = UI.loading();
    const users = await api('listUsers');
    if (!App.alive(seq)) return;
    box.innerHTML = '<div class="toolbar"><div class="muted">' + n(users.length) + ' users</div><div style="flex:1"></div><button class="btn btn-primary" id="nu">' + icon('plus') + 'Add User</button></div>' +
      '<div class="card"><div class="table-wrap"><table><thead><tr><th>User</th><th>Username</th><th>Role</th><th>Status</th><th>Last login</th><th>Created</th><th></th></tr></thead><tbody>' +
      users.map(u => '<tr><td><div class="flex" style="flex-wrap:nowrap">' + UI.avatar(u.name || u.username) + '<div><div class="tname">' + esc(u.name) + (u.userId === App.user.userId ? ' <span class="tsub">(you)</span>' : '') +
        '</div><div class="tsub">' + esc(u.email || '') + '</div></div></div></td><td>' + esc(u.username) + '</td><td>' + badge(u.role) + '</td><td>' + badge(u.status) + '</td><td>' + dt(u.lastLogin) + '</td><td>' + UI.dshort(u.createdAt) +
        '</td><td style="white-space:nowrap"><button class="btn btn-sm" data-e="' + esc(u.userId) + '">' + icon('edit') + 'Edit</button> <button class="btn btn-sm" data-r="' + esc(u.userId) + '">Reset password</button> ' +
        (u.userId !== App.user.userId ? '<button class="btn btn-sm btn-danger" data-d="' + esc(u.userId) + '">' + icon('trash') + '</button>' : '') + '</td></tr>').join('') +
      '</tbody></table></div></div><div class="grid g-3 mt">' + ROLES.map(r => '<div class="card">' + badge(r) + '<p class="muted" style="margin:8px 0 0">' + esc(ROLE_HELP[r]) + '</p></div>').join('') + '</div>';
    const reload = () => usersTab(box, seq);
    box.querySelector('#nu').onclick = () => userModal(null, reload);
    box.querySelectorAll('[data-e]').forEach(b => b.onclick = () => userModal(users.find(u => u.userId === b.dataset.e), reload));
    box.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
      const u = users.find(x => x.userId === b.dataset.r);
      UI.modal({ title: 'Reset password - ' + u.username, body: '<div class="field"><label>New password</label><input type="text" id="np" autocomplete="off"><div class="hint">Min 8 characters, letters and numbers. Share it privately; the user is logged out everywhere.</div></div>',
        actions: [{ label: 'Cancel' }, { label: 'Reset', cls: 'btn-primary', onClick: async (c, root) => { await api('resetPassword', { userId: u.userId, password: root.querySelector('#np').value }); UI.toast('Password reset.', 'ok'); } }] });
    });
    box.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => {
      const u = users.find(x => x.userId === b.dataset.d);
      if (!await UI.confirmBox('Delete user', '<p>Delete <b>' + esc(u.name) + '</b> (' + esc(u.username) + ')? They lose access immediately. Their campaigns and history are kept.</p>', 'Delete user', 'btn-danger')) return;
      try { await api('deleteUser', { userId: u.userId }); UI.toast('User deleted.', 'ok'); reload(); } catch (e) { UI.toast(e.message, 'err'); }
    });
  }

  function userModal(u, after) {
    const roleOpts = ROLES.map(r => '<option' + (u && u.role === r ? ' selected' : '') + '>' + r + '</option>').join('');
    UI.modal({ title: u ? 'Edit user' : 'Add user',
      body: '<div class="row"><div class="field"><label>Full name *</label><input type="text" id="fn" value="' + esc(u ? u.name : '') + '"></div><div class="field"><label>Email</label><input type="email" id="em" value="' + esc(u ? u.email : '') + '"></div></div>' +
        (u ? '' : '<div class="row"><div class="field"><label>Username *</label><input type="text" id="un" autocomplete="off"></div><div class="field"><label>Password *</label><input type="text" id="pw" autocomplete="off"><div class="hint">Min 8 chars, letters + numbers.</div></div></div>') +
        '<div class="row"><div class="field"><label>Role *</label><select id="rl">' + roleOpts + '</select><div class="hint" id="rh"></div></div>' +
        (u ? '<div class="field"><label>Status</label><select id="stt"><option' + (u.status === 'Active' ? ' selected' : '') + '>Active</option><option' + (u.status === 'Disabled' ? ' selected' : '') + '>Disabled</option></select></div>' : '') + '</div>',
      actions: [{ label: 'Cancel' }, { label: u ? 'Save' : 'Create user', cls: 'btn-primary', onClick: async (c, root) => {
        const v = id => (root.querySelector('#' + id) || {}).value;
        if (u) await api('updateUser', { userId: u.userId, name: v('fn'), email: v('em'), role: v('rl'), status: v('stt') });
        else await api('createUser', { name: v('fn'), email: v('em'), username: v('un'), password: v('pw'), role: v('rl') });
        UI.toast(u ? 'User updated.' : 'User created.', 'ok'); after();
      } }] });
    const rl = document.querySelector('.modal-bg:last-child #rl'), rh = document.querySelector('.modal-bg:last-child #rh');
    const upd = () => rh.textContent = ROLE_HELP[rl.value]; rl.onchange = upd; upd();
  }

  async function activityTab(box, seq) {
    const state = { q: '', page: 1 };
    box.innerHTML = '<div class="toolbar"><input type="search" id="aq" placeholder="Search user, action, details…"></div><div class="card" id="al"></div>';
    const load = async () => {
      const el = box.querySelector('#al'); el.innerHTML = UI.loading();
      try {
        const r = await api('activityLogs', state);
        if (!App.alive(seq)) return;
        el.innerHTML = r.items.length ? '<div class="table-wrap"><table><thead><tr><th>When</th><th>User</th><th>Action</th><th>Details</th></tr></thead><tbody>' +
          r.items.map(a => '<tr><td style="white-space:nowrap">' + dt(a.at) + '</td><td>' + esc(a.username) + '</td><td><span class="badge b-gray">' + esc(a.action) + '</span></td><td class="tsub" style="max-width:520px;word-break:break-word">' + esc(a.details) + '</td></tr>').join('') +
          '</tbody></table></div>' : UI.emptyState('No activity yet.', 'history');
        if (r.items.length) el.appendChild(UI.pager(r, pg => { state.page = pg; load(); }));
      } catch (e) { el.innerHTML = UI.errorBox(e.message); }
    };
    box.querySelector('#aq').oninput = UI.debounce(e => { state.q = e.target.value; state.page = 1; load(); });
    load();
  }

  /* ---------- Settings ---------- */
  App.page('/settings', async (view, p, q, seq) => {
    App.setHeader('Settings', 'Central sending account, quota limits and sync.');
    if (adminOnly(view)) return;
    const d = await api('getSettings');
    if (!App.alive(seq)) return;
    const s = d.settings;
    view.innerHTML = '<div class="grid g-main mb">' + window.quotaCardHtml(d.quota) +
      '<div class="card"><h2 style="margin-bottom:12px">Central sending account</h2><dl class="kv"><dt>Gmail / Workspace account</dt><dd>' + esc(d.account) + '</dd>' +
      '<dt>Send-as aliases</dt><dd>' + (d.aliases.length ? d.aliases.map(esc).join(', ') : 'None configured') + '</dd><dt>API (Web App) URL</dt><dd style="font-size:12px">' + esc(d.webAppUrl || '-') + '</dd></dl>' +
      '<p class="hint">The account is the Google account that deployed the Apps Script. Its password and OAuth tokens never leave Google - employees only use their MailBaaz logins. To change the account, redeploy the script from another account.</p></div></div>' +
      '<div class="grid g-2"><form class="card" id="sf"><h2 style="margin-bottom:16px">Sending limits</h2>' +
      '<div class="row"><div class="field"><label>Gmail daily quota</label><input type="number" id="gmailDailyQuota" min="1" max="2000" value="' + s.gmailDailyQuota + '"><div class="hint">Workspace ≈ 1,500/day · free Gmail ≈ 100/day for scripts. Live quota is always read from Google.</div></div>' +
      '<div class="field"><label>MailBaaz daily sending cap</label><input type="number" id="appDailyCap" min="1" value="' + s.appDailyCap + '"><div class="hint">Safety margin below the Gmail quota.</div></div></div>' +
      '<div class="row"><div class="field"><label>Default batch size</label><input type="number" id="defaultBatchSize" min="1" value="' + s.defaultBatchSize + '"></div>' +
      '<div class="field"><label>Max seconds per batch run</label><input type="number" id="maxSendSeconds" min="60" max="320" value="' + s.maxSendSeconds + '"><div class="hint">Apps Script stops at 6 min; keep ≤ 300.</div></div></div>' +
      '<h2 style="margin:8px 0 16px">Sender defaults</h2><div class="row"><div class="field"><label>Default sender name</label><input type="text" id="defaultSenderName" value="' + esc(s.defaultSenderName) + '"></div>' +
      '<div class="field"><label>Default Reply-To</label><input type="email" id="defaultReplyTo" value="' + esc(s.defaultReplyTo) + '"></div></div>' +
      '<div class="field"><label>Send from alias</label><select id="fromAlias"><option value="">Main account (' + esc(d.account) + ')</option>' + d.aliases.map(a => '<option' + (a === s.fromAlias ? ' selected' : '') + '>' + esc(a) + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>Company address (email footer)</label><input type="text" id="companyAddress" value="' + esc(s.companyAddress) + '"></div>' +
      '<label class="check field"><input type="checkbox" id="autoUnsubscribeFooter"' + (s.autoUnsubscribeFooter ? ' checked' : '') + '> Add an unsubscribe footer when the email has no {{unsubscribe_url}}</label>' +
      '<h2 style="margin:8px 0 16px">App</h2><div class="row"><div class="field"><label>App name</label><input type="text" id="appName" value="' + esc(s.appName) + '"></div>' +
      '<div class="field"><label>Session length (hours)</label><input type="number" id="sessionHours" min="1" max="72" value="' + s.sessionHours + '"></div></div>' +
      '<div class="field"><label>Public Web App URL (for unsubscribe links)</label><input type="text" id="webAppUrl" value="' + esc(s.webAppUrl) + '" placeholder="https://script.google.com/macros/s/…/exec"><div class="hint">Leave blank to auto-detect.</div></div>' +
      '<button class="btn btn-primary">Save settings</button></form>' +
      '<div class="card"><h2 style="margin-bottom:12px">Reply & bounce sync</h2><p class="muted">MailBaaz reads the central mailbox to find replies and bounces. It never sends anything automatically.</p>' +
      '<div class="field"><label>Look back (days)</label><input type="number" id="syncDays" min="1" max="60" value="' + s.syncDays + '" form="sf"></div>' +
      '<p>Automatic sync every 15 minutes: <b>' + (d.syncTriggerInstalled ? 'ON' : 'OFF') + '</b></p><div class="flex">' +
      (d.syncTriggerInstalled ? '<button class="btn" id="toff">Turn off auto-sync</button>' : '<button class="btn btn-primary" id="ton">Turn on auto-sync</button>') +
      '<a class="btn" href="#/inbox">' + icon('refresh') + 'Sync manually</a></div><p class="hint">Last sync: ' + dt(s.lastSyncAt) + '</p></div></div>';

    view.querySelector('#sf').onsubmit = async e => {
      e.preventDefault();
      const keys = ['gmailDailyQuota', 'appDailyCap', 'defaultBatchSize', 'maxSendSeconds', 'defaultSenderName', 'defaultReplyTo', 'fromAlias', 'companyAddress', 'appName', 'sessionHours', 'webAppUrl', 'syncDays'];
      const settings = {};
      keys.forEach(k => settings[k] = view.querySelector('#' + k).value.trim());
      settings.autoUnsubscribeFooter = view.querySelector('#autoUnsubscribeFooter').checked ? 'true' : 'false';
      try { await api('saveSettings', { settings }); UI.toast('Settings saved.', 'ok'); App.go('#/settings'); } catch (err) { UI.toast(err.message, 'err'); }
    };
    const on = view.querySelector('#ton'), off = view.querySelector('#toff');
    if (on) on.onclick = async () => { try { await api('installSyncTrigger'); UI.toast('Auto-sync turned on.', 'ok'); App.go('#/settings'); } catch (e) { UI.toast(e.message, 'err'); } };
    if (off) off.onclick = async () => { try { await api('removeSyncTrigger'); UI.toast('Auto-sync turned off.', 'ok'); App.go('#/settings'); } catch (e) { UI.toast(e.message, 'err'); } };
  });
})();
