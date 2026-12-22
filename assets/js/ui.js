// UI helpers, icons, charts, CSV
(function () {
  const P = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7z"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c3 .2 5.5 2.3 5.5 5.8"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5z"/><path d="m3 13 9 5 9-5"/><path d="m3 17.5 9 5 9-5"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    reply: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5A5.5 5.5 0 0 1 20 14.5v0A5.5 5.5 0 0 1 14.5 20H11"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><circle cx="12" cy="16.5" r=".6" fill="currentColor"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 16v4h16v-4"/>',
    template: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>',
    team: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5"/><path d="M13 14.4c.9-.3 1.9-.4 3-.4 3 0 5.5 2 5.5 5"/>',
    bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    bounce: '<path d="M4 12h12"/><path d="m12 7 5 5-5 5"/><path d="M20 4v16"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    unsub: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
    fail: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
    gauge: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="m12 18 4-6"/>',
    trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    refresh: '<path d="M20 11A8 8 0 0 0 6.3 5.7L4 8"/><path d="M4 3v5h5"/><path d="M4 13a8 8 0 0 0 13.7 5.3L20 16"/><path d="M20 21v-5h-5"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m14 6 4 4"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>',
    pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
    play: '<path d="M7 4v16l13-8L7 4z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    download: '<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    inbox: '<path d="M3 13h5l2 3h4l2-3h5"/><path d="M5 5h14l2 8v6H3v-6l2-8z"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
    bars: '<path d="M5 20v-6"/><path d="M10 20V9"/><path d="M15 20v-9"/><path d="M20 20V4"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6l-8-3z"/><path d="m9 12 2 2 4-4"/>'
  };

  function icon(name, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + (P[name] || '') + '</svg>';
  }

  const LOGO = '<svg viewBox="0 0 48 48" fill="none"><path d="M44 4 4 21.5l15 5.5" fill="#22c55e"/><path d="M44 4 19 27l3 15 7.5-9.5" fill="#16a34a"/><path d="M44 4 29.5 32.5 41 38 44 4z" fill="#4ade80"/><path d="M19 27l3 15 4-11" fill="#0f7a37"/></svg>';

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const TIPS = {
    'Total Contacts': 'Unique email addresses across all your campaigns. The same person in 2 campaigns counts once.',
    'Contacts': 'Number of contacts in this campaign (or campaigns shown). Duplicates are removed at upload.',
    'Emails Sent': 'Emails successfully handed to Gmail for delivery. Failed and pending emails are not counted.',
    'Sent': 'Emails successfully handed to Gmail for delivery. Failed and pending emails are not counted.',
    'Pending': 'Contacts still waiting to be emailed. They go out when an admin clicks Send Next Batch.',
    'Pending contacts': 'Contacts in this campaign still waiting to be emailed. Each batch sends to the next ones in line.',
    'Replies': 'Replies received from campaign contacts in the central mailbox. Updated when the inbox is synced.',
    'Replied': 'Contacts who replied to a campaign email. Each person is counted once.',
    'Bounced': 'Emails returned as undeliverable (hard + soft). Hard bounces are excluded from future campaigns.',
    'Delivery Rate': 'Share of sent emails that did not bounce. (Sent − Bounced) ÷ Sent.',
    'Delivery': 'Share of sent emails that did not bounce. (Sent - Bounced) / Sent.',
    'Reply Rate': 'Share of sent emails that got a reply. Replied contacts ÷ Sent.',
    'Campaigns': 'Total campaigns you can see, in any status: draft, approved, in progress or completed.',
    'Failed Emails': 'Emails Gmail rejected at send time (e.g. invalid address). These are not bounces and can be retried.',
    'Failed': 'Emails Gmail rejected at send time (e.g. invalid address). These are not bounces and can be retried.',
    'Unsubscribed': 'People who opted out via the unsubscribe link or were removed manually. They never get emails again.',
    'Sent This Month': 'Emails sent by MailBaaz in the current calendar month, from the daily usage log.',
    'Completion': 'Share of this campaign\'s contacts already processed (sent, failed or excluded).',
    'Overall Completion': 'Share of all contacts already processed across campaigns (sent, failed or excluded).',
    'Total bounces': 'All delivery-failure notices found in the central mailbox for addresses you emailed.',
    'Hard (excluded)': 'Permanent failures, e.g. address does not exist. These addresses are blocked from all future campaigns.',
    'Soft (temporary)': 'Temporary failures, e.g. mailbox full or server busy. The address is not blocked.',
    'Skipped / excluded': 'Contacts not emailed because they unsubscribed, hard-bounced earlier or were duplicates.',
    'Quota left today': 'How many more emails can be sent today: the lower of live Gmail quota and MailBaaz cap.',
    'Campaign target left today': 'How many more emails this campaign may send today under its daily sending target.',
    'Sent today (campaign)': 'Emails this campaign has already sent today.',
    'Live Gmail remaining': 'Read live from Google (MailApp.getRemainingDailyQuota). It is the real number of emails Gmail still allows today.',
    'MailBaaz cap left': 'Your own safety limit (Settings → daily cap) minus emails MailBaaz already sent today.',
    'Can send now': 'The maximum the next batch can send right now: the lower of Live Gmail remaining and MailBaaz cap left.'
  };
  function tipAttr(label) {
    return ' data-tip="' + esc(label) + '"';
  }

  // one floating tooltip for the whole app, shown above the hovered element
  (function () {
    let tip = null, timer = null, cur = null;
    function hide() { clearTimeout(timer); cur = null; if (tip) tip.classList.remove('show'); }
    function show(el) {
      const label = el.getAttribute('data-tip');
      if (!label) return;
      if (!tip) { tip = document.createElement('div'); tip.className = 'mb-tip'; document.body.appendChild(tip); }
      const text = TIPS[label];
      tip.innerHTML = text ? '<b>' + esc(label) + '</b>' + esc(text) : esc(label);
      tip.classList.remove('top', 'bottom', 'show');
      const r = el.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
      const left = Math.max(8, Math.min(window.innerWidth - tw - 8, r.left + r.width / 2 - tw / 2));
      let top = r.top - th - 10, side = 'top';
      if (top < 8) { top = r.bottom + 10; side = 'bottom'; }
      tip.style.left = left + 'px'; tip.style.top = top + 'px';
      tip.style.setProperty('--ax', Math.max(14, Math.min(tw - 14, r.left + r.width / 2 - left)) + 'px');
      tip.classList.add(side);
      requestAnimationFrame(() => tip.classList.add('show'));
    }
    document.addEventListener('mouseover', e => {
      const el = e.target.closest && e.target.closest('[data-tip]');
      if (el === cur) return;
      hide();
      if (!el) return;
      cur = el;
      timer = setTimeout(() => { if (cur === el) show(el); }, 250);
    });
    document.addEventListener('scroll', hide, true);
    window.addEventListener('blur', hide);
  })();

  function n(v) { return Number(v || 0).toLocaleString('en-IN'); }
  function pct(v) { return (Math.round(Number(v || 0) * 100) / 100) + '%'; }
  function dt(iso) {
    if (!iso) return '-';
    const d = new Date(iso); if (isNaN(d)) return esc(iso);
    return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function dshort(iso) {
    if (!iso) return '-';
    const d = new Date(iso); if (isNaN(d)) return esc(iso);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  function ago(iso) {
    if (!iso) return '';
    const d = new Date(iso), s = (Date.now() - d) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (d >= today) return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    if (d >= new Date(today - 86400000)) return 'Yesterday';
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  }
  function initials(s) {
    const p = String(s || '?').replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
    return ((p[0] || '?')[0] + (p[1] ? p[1][0] : (p[0] || '')[1] || '')).toUpperCase();
  }
  const AV_COLORS = [['#dcfce7', '#15803d'], ['#ede9fe', '#6d28d9'], ['#ffedd5', '#c2410c'], ['#dbeafe', '#1d4ed8'], ['#fce7f3', '#be185d']];
  function avatar(s, cls) {
    let h = 0; String(s).split('').forEach(c => { h = (h * 31 + c.charCodeAt(0)) >>> 0; });
    const c = AV_COLORS[h % AV_COLORS.length];
    return '<div class="avatar ' + (cls || 'sm') + '" style="background:' + c[0] + ';color:' + c[1] + '">' + esc(initials(s)) + '</div>';
  }

  const STATUS_BADGE = {
    'Draft': 'b-gray', 'Pending Approval': 'b-amber', 'Approved': 'b-blue', 'In Progress': 'b-green', 'Paused': 'b-amber',
    'Completed': 'b-green', 'Rejected': 'b-red', 'Archived': 'b-gray',
    'Pending': 'b-amber', 'Sending': 'b-purple', 'Sent': 'b-blue', 'Replied': 'b-green', 'Bounced': 'b-red', 'Failed': 'b-red',
    'Unsubscribed': 'b-gray', 'Hard': 'b-red', 'Soft': 'b-amber', 'Active': 'b-green', 'Disabled': 'b-gray',
    'Admin': 'b-purple', 'Campaign Manager': 'b-blue', 'Viewer': 'b-gray'
  };
  function badge(s, label) { return '<span class="badge ' + (STATUS_BADGE[s] || 'b-gray') + '">' + esc(label || (s === 'Sending' ? 'Unconfirmed' : s)) + '</span>'; }

  function toast(msg, type) {
    let box = document.getElementById('toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast ' + (type || '');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => t.remove(), type === 'err' ? 7000 : 4000);
  }

  /** modal({title, body(html), wide, actions:[{label, cls, onClick(close, root) -> false to keep open}]}) */
  function modal(o) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = '<div class="modal ' + (o.wide ? 'wide' : '') + '"><div class="modal-h"><h2>' + esc(o.title || '') +
      '</h2><button class="x" aria-label="Close">&times;</button></div><div class="modal-b">' + (o.body || '') + '</div>' +
      ((o.actions || []).length ? '<div class="modal-f"></div>' : '') + '</div>';
    document.body.appendChild(bg);
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); if (o.onClose) o.onClose(); };
    const onKey = e => { if (e.key === 'Escape' && !o.locked) close(); };
    document.addEventListener('keydown', onKey);
    bg.querySelector('.x').onclick = close;
    bg.addEventListener('mousedown', e => { if (e.target === bg && !o.locked) close(); });
    const f = bg.querySelector('.modal-f');
    (o.actions || []).forEach(a => {
      const b = document.createElement('button');
      b.className = 'btn ' + (a.cls || '');
      b.innerHTML = a.label;
      b.onclick = async () => {
        if (!a.onClick) return close();
        b.disabled = true;
        const prev = b.innerHTML;
        b.innerHTML = '<span class="spinner white"></span> ' + prev;
        try { const r = await a.onClick(close, bg); if (r !== false) close(); }
        catch (e) { toast(e.message, 'err'); }
        finally { if (document.body.contains(b)) { b.disabled = false; b.innerHTML = prev; } }
      };
      f.appendChild(b);
    });
    const first = bg.querySelector('input,select,textarea');
    if (first) setTimeout(() => first.focus(), 50);
    return { root: bg, close };
  }

  function confirmBox(title, html, okLabel, cls) {
    return new Promise(resolve => {
      let done = false;
      modal({ title, body: html, onClose: () => { if (!done) resolve(false); },
        actions: [{ label: 'Cancel' }, { label: okLabel || 'Confirm', cls: cls || 'btn-primary', onClick: () => { done = true; resolve(true); } }] });
    });
  }

  function overlay(html) {
    const o = document.createElement('div');
    o.className = 'overlay';
    o.innerHTML = '<div class="spinner"></div>' + html;
    document.body.appendChild(o);
    return () => o.remove();
  }

  function loading(msg) { return '<div class="loading"><span class="spinner"></span> ' + esc(msg || 'Loading…') + '</div>'; }
  function emptyState(msg, ic) { return '<div class="empty">' + icon(ic || 'inbox') + esc(msg) + '</div>'; }
  function errorBox(msg) { return '<div class="alert alert-error">' + esc(msg) + '</div>'; }

  function pager(p, onGo) {
    const wrap = document.createElement('div');
    wrap.className = 'pager';
    const from = p.total ? (p.page - 1) * p.pageSize + 1 : 0, to = Math.min(p.total, p.page * p.pageSize);
    wrap.innerHTML = '<span>Showing ' + n(from) + '–' + n(to) + ' of ' + n(p.total) + '</span><div class="flex">' +
      '<button class="btn btn-sm" data-g="prev"' + (p.page <= 1 ? ' disabled' : '') + '>‹ Prev</button>' +
      '<span>Page ' + p.page + ' / ' + p.pages + '</span>' +
      '<button class="btn btn-sm" data-g="next"' + (p.page >= p.pages ? ' disabled' : '') + '>Next ›</button></div>';
    wrap.querySelector('[data-g=prev]').onclick = () => onGo(p.page - 1);
    wrap.querySelector('[data-g=next]').onclick = () => onGo(p.page + 1);
    return wrap;
  }

  function debounce(fn, ms) { let t; return function () { const a = arguments; clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms || 300); }; }

  /* ---------- Charts (SVG, real data only) ---------- */
  function lineChart(series, opts) {
    opts = opts || {};
    const W = 640, H = 230, L = 46, R = 26, T = 12, B = 30;
    const vals = series.map(s => s.value);
    let max = Math.max.apply(null, vals.concat([0]));
    if (max <= 0) max = 10;
    const step = niceStep(max / 4);
    max = Math.ceil(max / step) * step;
    const x = i => L + (series.length <= 1 ? 0 : i * (W - L - R) / (series.length - 1));
    const y = v => T + (H - T - B) * (1 - v / max);
    let grid = '', labels = '';
    for (let v = 0; v <= max + 0.0001; v += step) {
      grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#eef2ef"/>';
      labels += '<text x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end" font-size="11" fill="#6b7280">' + n(v) + '</text>';
    }
    const every = Math.max(1, Math.ceil(series.length / 8));
    series.forEach((s, i) => {
      if ((series.length - 1 - i) % every === 0)
        labels += '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#6b7280">' + esc(s.label) + '</text>';
    });
    const pts = series.map((s, i) => x(i) + ',' + y(s.value)).join(' ');
    const area = 'M' + x(0) + ',' + y(0) + ' L' + pts.split(' ').join(' L') + ' L' + x(series.length - 1) + ',' + y(0) + ' Z';
    const dots = series.map((s, i) => (s.value > 0 || i === series.length - 1) ? '<circle cx="' + x(i) + '" cy="' + y(s.value) + '" r="' + (i === series.length - 1 ? 5 : 3.5) + '" fill="#16a34a" stroke="#fff" stroke-width="2"><title>' + esc(s.label) + ': ' + n(s.value) + '</title></circle>' : '').join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '"><defs><linearGradient id="lg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#22c55e" stop-opacity=".35"/><stop offset="1" stop-color="#22c55e" stop-opacity="0"/></linearGradient></defs>' +
      grid + '<path d="' + area + '" fill="url(#lg)"/><polyline points="' + pts + '" fill="none" stroke="#16a34a" stroke-width="2.5" stroke-linejoin="round"/>' + dots + labels + '</svg>';
  }
  function niceStep(raw) {
    const p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    const f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }

  function donut(parts, centerBig, centerSmall) {
    const total = parts.reduce((a, p) => a + p.value, 0);
    const r = 70, C = 2 * Math.PI * r;
    let off = 0, segs = '';
    if (total > 0) {
      parts.forEach(p => {
        if (!p.value) return;
        const len = p.value / total * C;
        segs += '<circle cx="90" cy="90" r="' + r + '" fill="none" stroke="' + p.color + '" stroke-width="20" stroke-dasharray="' + len + ' ' + (C - len) +
          '" stroke-dashoffset="' + (-off) + '" transform="rotate(-90 90 90)"><title>' + esc(p.label) + ': ' + n(p.value) + '</title></circle>';
        off += len;
      });
    } else segs = '<circle cx="90" cy="90" r="' + r + '" fill="none" stroke="#eef2ef" stroke-width="20"/>';
    return '<svg viewBox="0 0 180 180">' + segs + '<text x="90" y="88" text-anchor="middle" font-size="26" font-weight="800" fill="#0f1f17">' + esc(centerBig) +
      '</text><text x="90" y="110" text-anchor="middle" font-size="12" fill="#4b5563">' + esc(centerSmall || '') + '</text></svg>';
  }

  function barChart(items) {
    const max = Math.max.apply(null, items.map(i => i.value).concat([1]));
    return items.map(i => '<div style="margin-bottom:10px"><div class="flex between" style="font-size:13px"><span>' + esc(i.label) +
      '</span><b>' + esc(i.display || n(i.value)) + '</b></div><div class="progress"><div style="width:' + (i.value / max * 100) + '%;background:' + (i.color || '#16a34a') + '"></div></div></div>').join('');
  }

  /* ---------- CSV ---------- */
  function parseCSV(text) {
    text = text.replace(/^\uFEFF/, '');
    const delim = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    const rows = []; let row = [], field = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"') q = true;
      else if (c === delim) { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = '';
        if (row.some(v => v.trim() !== '')) rows.push(row);
        row = [];
      } else field += c;
    }
    row.push(field);
    if (row.some(v => v.trim() !== '')) rows.push(row);
    return rows;
  }

  function mapContacts(rows) {
    if (rows.length < 2) throw new Error('The CSV needs a header row and at least one contact.');
    const head = rows[0].map(h => h.trim());
    const low = head.map(h => h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
    const find = re => low.findIndex(h => re.test(h));
    const iEmail = find(/^(e_?mail|email_address|email_id|mail)$/) >= 0 ? find(/^(e_?mail|email_address|email_id|mail)$/) : find(/mail/);
    if (iEmail < 0) throw new Error('No "email" column found. Add a header named "email".');
    const iName = find(/^(name|full_name|contact_name|first_name)$/);
    const iCompany = find(/^(company|company_name|organisation|organization|business)$/);
    const iPhone = find(/^(phone|mobile|phone_number|contact_number|whatsapp)$/);
    const used = [iEmail, iName, iCompany, iPhone];
    const out = [];
    for (let r = 1; r < rows.length; r++) {
      const v = rows[r];
      const custom = {};
      low.forEach((h, j) => { if (used.indexOf(j) < 0 && h && (v[j] || '').trim()) custom[h] = v[j].trim(); });
      out.push({ email: (v[iEmail] || '').trim(), name: iName >= 0 ? (v[iName] || '').trim() : '',
        company: iCompany >= 0 ? (v[iCompany] || '').trim() : '', phone: iPhone >= 0 ? (v[iPhone] || '').trim() : '', custom });
    }
    return { contacts: out, headers: head, mapping: { email: head[iEmail], name: head[iName] || '-', company: head[iCompany] || '-', phone: head[iPhone] || '-' },
      customFields: low.filter((h, j) => used.indexOf(j) < 0 && h) };
  }

  function validEmail(e) { return /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}$/i.test(String(e || '')); }

  function analyse(m, label) {
    if (m.contacts.length > 50000) throw new Error('Max 50,000 contacts per upload. Split the file.');
    const seen = {}; let dup = 0, invalid = 0; const unique = [];
    m.contacts.forEach(c => {
      const e = c.email.toLowerCase();
      if (!validEmail(e)) { invalid++; return; }
      if (seen[e]) { dup++; return; }
      seen[e] = 1; unique.push(c);
    });
    m.unique = unique; m.localDuplicates = dup; m.localInvalid = invalid; m.fileName = label;
    return m;
  }

  function loadSheetJS() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'assets/js/vendor/xlsx.full.min.js';
      s.onload = () => res(window.XLSX);
      s.onerror = () => rej(new Error('Could not load the Excel reader (assets/js/vendor/xlsx.full.min.js missing). Save the sheet as CSV instead.'));
      document.head.appendChild(s);
    });
  }

  /** Reads + validates a CSV or Excel file and returns mapped contacts with local duplicate/invalid analysis. */
  function readContactsFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('Choose a CSV or Excel file.'));
      const isXls = /\.(xlsx|xls)$/i.test(file.name);
      if (!isXls && !/\.csv$/i.test(file.name)) return reject(new Error('Only .csv, .xlsx or .xls files are allowed.'));
      if (file.size > 15 * 1024 * 1024) return reject(new Error('File is larger than 15 MB. Split it into smaller files.'));
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('Could not read the file.'));
      fr.onload = async () => {
        try {
          let text;
          if (isXls) {
            const X = await loadSheetJS();
            const wb = X.read(new Uint8Array(fr.result), { type: 'array' });
            text = X.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]]);
          } else {
            text = String(fr.result);
            if (/\u0000/.test(text.slice(0, 2000))) throw new Error('This does not look like a text CSV file.');
          }
          resolve(analyse(mapContacts(parseCSV(text)), file.name));
        } catch (e) { reject(e); }
      };
      isXls ? fr.readAsArrayBuffer(file) : fr.readAsText(file);
    });
  }

  /** Manual entry: one contact per line - "email" or "email, name, company, phone". Max 100. */
  function parseManual(text) {
    const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (!lines.length) throw new Error('Type at least one email address.');
    if (lines.length > 100) throw new Error('Manual entry allows up to 100 lines at a time (' + lines.length + ' entered). Use a CSV/Excel file for more.');
    const contacts = lines.map(l => {
      const parts = l.split(/[,;\t]/).map(x => x.trim());
      return { email: parts[0] || '', name: parts[1] || '', company: parts[2] || '', phone: parts[3] || '', custom: {} };
    });
    return analyse({ contacts, headers: [], mapping: { email: 'line 1st value', name: '2nd', company: '3rd', phone: '4th' }, customFields: [] }, 'Manual entry');
  }

  /** Upload in chunks; onProgress(done,total). Returns summed server result. */
  async function uploadContacts(campaignId, contacts, onProgress) {
    const size = 2000;
    const sum = { added: 0, duplicates: 0, invalid: 0, unsubscribed: 0, hardBounced: 0 };
    for (let i = 0; i < contacts.length; i += size) {
      const r = await api('importContacts', { campaignId, rows: contacts.slice(i, i + size) });
      Object.keys(sum).forEach(k => sum[k] += r[k] || 0);
      if (onProgress) onProgress(Math.min(contacts.length, i + size), contacts.length);
    }
    return sum;
  }

  function sampleContact() { return { Email: 'ravi.sharma@example.com', Name: 'Ravi Sharma', Company: 'ABC Logistics', Phone: '+91 98765 43210' }; }
  function renderPreview(html, c) {
    c = c || sampleContact();
    if (window.EmailBuilder) html = window.EmailBuilder.previewFix(html);
    const v = { email: c.Email || c.email, name: c.Name || c.name, first_name: String(c.Name || c.name || '').split(/\s+/)[0],
      company: c.Company || c.company, phone: c.Phone || c.phone, unsubscribe_url: '#unsubscribe' };
    if (c.custom) Object.keys(c.custom).forEach(k => { v[k.toLowerCase()] = c.custom[k]; });
    return String(html || '').replace(/\{\{\s*([\w.-]+)\s*(?:\|([^}]*))?\}\}/g, (m, k, fb) => {
      const x = v[k.toLowerCase()];
      return esc(x === undefined || x === null || String(x).trim() === '' ? (fb || '').trim() : x);
    });
  }

  function downloadCSV(name, rows) {
    const csv = rows.map(r => r.map(v => '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv' }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  window.UI = { tipAttr, TIPS, icon, LOGO, esc, n, pct, dt, dshort, ago, initials, avatar, badge, toast, modal, confirmBox, overlay, loading,
    emptyState, errorBox, pager, debounce, lineChart, donut, barChart, parseCSV, readContactsFile, parseManual, uploadContacts,
    renderPreview, sampleContact, validEmail, downloadCSV };
})();
