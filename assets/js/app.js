// app shell & router
(function () {
  const { icon, esc, LOGO } = UI;
  const ROLE = { ADMIN: 'Admin', MANAGER: 'Campaign Manager', VIEWER: 'Viewer' };

  const NAV = [
    { href: '#/dashboard', label: 'Dashboard', ic: 'home' },
    { href: '#/campaigns', label: 'Campaigns', ic: 'send' },
    { href: '#/campaigns/new', label: 'Create Campaign', ic: 'plus', roles: [ROLE.ADMIN, ROLE.MANAGER] },
    { href: '#/contacts', label: 'Contacts', ic: 'users' },
    { href: '#/templates', label: 'Templates', ic: 'layers' },
    { href: '#/inbox', label: 'Replies', ic: 'mail', count: 'unread' },
    { href: '#/bounces', label: 'Bounces', ic: 'bounce' },
    { href: '#/reports', label: 'Reports', ic: 'chart' },
    { href: '#/history', label: 'Sending History', ic: 'history' },
    { sep: 'Administration', roles: [ROLE.ADMIN] },
    { href: '#/users', label: 'Users & Access', ic: 'team', roles: [ROLE.ADMIN] },
    { href: '#/settings', label: 'Settings', ic: 'gear', roles: [ROLE.ADMIN] }
  ];

  const routes = [];
  let renderSeq = 0;

  const App = {
    ROLE,
    user: null,
    counts: { unread: 0 },
    page(pattern, fn) {
      const keys = [];
      const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (m, k) => { keys.push(k); return '([^/]+)'; }) + '$');
      routes.push({ re, keys, fn });
    },
    isAdmin() { return App.user && App.user.role === ROLE.ADMIN; },
    canEdit() { return App.user && (App.user.role === ROLE.ADMIN || App.user.role === ROLE.MANAGER); },
    go(hash) { if (location.hash === hash) App.route(); else location.hash = hash; },
    alive(seq) { return seq === renderSeq; },
    setHeader(title, sub, eyebrow) {
      document.getElementById('greet').innerHTML = (eyebrow ? '<div class="eyebrow">' + eyebrow + '</div>' : '') + '<h1>' + title + '</h1>' + (sub ? '<div class="sub">' + sub + '</div>' : '');
    },
    greeting() {
      const h = new Date().getHours();
      const g = h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening';
      return g + ', ' + esc(String(App.user.name || App.user.username).split(' ')[0]) + ' 👋';
    },

    start() {
      App.user = Session.user();
      if (!App.user) return location.replace('index.html');
      document.getElementById('sbBrand').innerHTML = LOGO + '<div><div class="b1">StowFlex</div><div class="b2">MailBaaz</div></div>';
      document.getElementById('hamb').innerHTML = icon('menu');
      document.getElementById('bell').innerHTML = icon('bell');
      document.getElementById('acct').innerHTML = icon('mail') + '<span>Loading…</span>';
      App.renderNav();
      App.renderUser();
      if (window.isLocalMode && isLocalMode()) {
        const bar = document.createElement('div');
        bar.className = 'alert alert-warn flex between';
        bar.innerHTML = '<span><b>Local mode:</b> data is saved in this browser only and emails are <b>not</b> really sent (quota is simulated). Connect Apps Script in <code>config.js</code> for real sending.</span>' +
          '<span class="flex"><button class="btn btn-sm" id="lob">View simulated outbox</button><button class="btn btn-sm btn-danger" id="lrs">Reset local data</button></span>';
        document.querySelector('.main').insertBefore(bar, document.querySelector('.topbar'));
        bar.querySelector('#lob').onclick = () => {
          const o = LocalBackend.outbox();
          UI.modal({ title: 'Simulated outbox (' + o.length + ')', wide: true, body: o.length ? '<div class="table-wrap"><table><thead><tr><th>To</th><th>Subject</th><th>Time</th></tr></thead><tbody>' +
            o.map(x => '<tr><td>' + UI.esc(x.to) + '</td><td>' + UI.esc(x.subject) + '</td><td>' + UI.dt(x.at) + '</td></tr>').join('') + '</tbody></table></div>' : UI.emptyState('Nothing "sent" yet.') });
        };
        bar.querySelector('#lrs').onclick = async () => {
          if (await UI.confirmBox('Reset local data', '<p>Delete all local campaigns, contacts and users from this browser? This cannot be undone.</p>', 'Reset', 'btn-danger')) { Session.clear(); LocalBackend.reset(); }
        };
      }
      const sb = document.getElementById('sidebar'), bd = document.getElementById('backdrop');
      const closeSb = () => { sb.classList.remove('open'); bd.classList.add('hidden'); };
      document.getElementById('hamb').onclick = () => { sb.classList.add('open'); bd.classList.remove('hidden'); };
      bd.onclick = closeSb;
      sb.addEventListener('click', e => { if (e.target.closest('a')) closeSb(); });
      window.addEventListener('hashchange', App.route);
      App.route();
      App.refreshMeta();
      setInterval(App.refreshMeta, 5 * 60 * 1000);
      // verify session server-side (role changes / revocation)
      api('me').then(r => { Session.set(Object.assign(Session.get() || {}, { user: r.user })); if (r.user.role !== App.user.role) location.reload(); }).catch(() => { });
    },

    async refreshMeta() {
      try {
        const [q, r] = await Promise.all([api('quota'), api('listReplies', { unread: true, pageSize: 1 })]);
        document.getElementById('acct').innerHTML = icon('mail') + '<span>' + esc(q.account || 'Sending account') + '</span>';
        App.counts.unread = r.total;
        App.renderNav();
        const bell = document.getElementById('bell');
        bell.innerHTML = icon('bell') + (r.total ? '<span class="dot"></span>' : '');
      } catch (e) { /* non-blocking */ }
    },

    renderNav() {
      const cur = location.hash || '#/dashboard';
      const role = App.user.role;
      document.getElementById('nav').innerHTML = NAV.filter(i => !i.roles || i.roles.indexOf(role) >= 0).map(i => {
        if (i.sep) return '<div class="sep">' + esc(i.sep) + '</div>';
        let active = cur === i.href || (i.href !== '#/campaigns/new' && cur.indexOf(i.href + '/') === 0 && cur !== '#/campaigns/new');
        if (i.href === '#/campaigns' && cur === '#/campaigns/new') active = false;
        const c = i.count && App.counts[i.count] ? '<span class="count">' + UI.n(App.counts[i.count]) + '</span>' : '';
        return '<a href="' + i.href + '" class="' + (active ? 'active' : '') + '">' + icon(i.ic) + '<span>' + esc(i.label) + '</span>' + c + '</a>';
      }).join('');
    },

    renderUser() {
      const u = App.user;
      const chip = document.getElementById('userChip');
      chip.innerHTML = '<div class="avatar" style="background:#0b3d2e">' + esc(UI.initials(u.name || u.username)) + '</div>' +
        '<div class="who"><div class="nm">' + esc(u.name || u.username) + '</div><div class="rl">' + esc(u.role) + '</div></div>' +
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>';
      chip.onclick = e => {
        e.stopPropagation();
        let m = chip.querySelector('.menu');
        if (m) return m.remove();
        m = document.createElement('div');
        m.className = 'menu';
        m.innerHTML = '<a href="#/profile">My profile & password</a><button id="lo">Log out</button>';
        chip.appendChild(m);
        m.querySelector('#lo').onclick = App.logout;
        setTimeout(() => document.addEventListener('click', function h() { m.remove(); document.removeEventListener('click', h); }), 0);
      };
    },

    async logout() {
      try { await api('logout', {}, { noRedirect: true }); } catch (e) { }
      Session.clear();
      location.replace('index.html');
    },

    route() {
      const hash = (location.hash || '#/dashboard').slice(1);
      const [path, qs] = hash.split('?');
      const query = Object.fromEntries(new URLSearchParams(qs || ''));
      App.renderNav();
      document.querySelectorAll('.modal-bg').forEach(m => m.remove());
      const view = document.getElementById('view');
      const seq = ++renderSeq;
      window.scrollTo(0, 0);
      for (const r of routes) {
        const m = path.match(r.re);
        if (m) {
          const params = {};
          r.keys.forEach((k, i) => params[k] = decodeURIComponent(m[i + 1]));
          view.innerHTML = UI.loading();
          Promise.resolve(r.fn(view, params, query, seq)).catch(err => {
            if (App.alive(seq)) view.innerHTML = UI.errorBox(err.message || String(err));
          });
          return;
        }
      }
      App.go('#/dashboard');
    }
  };

  window.App = App;
})();
