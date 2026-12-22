// API client & session
(function () {
  const KEY = 'mailbaaz_session';
  function apiKey() { return ((window.MAILBAAZ_CONFIG || {}).API_URL) || 'LOCAL'; }

  const Session = {
    get() {
      try {
        const s = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (!s || !s.token || !s.expiresAt || s.expiresAt < Date.now()) return null;
        if (s.api !== apiKey()) { localStorage.removeItem(KEY); return null; }  // backend changed (e.g. local → Apps Script)
        return s;
      } catch (e) { return null; }
    },
    set(s) { s.api = apiKey(); localStorage.setItem(KEY, JSON.stringify(s)); },
    clear() { localStorage.removeItem(KEY); },
    user() { const s = this.get(); return s ? s.user : null; }
  };

  class ApiError extends Error {
    constructor(message, code) { super(message); this.code = code; }
  }

  async function api(action, payload, opts) {
    opts = opts || {};
    const url = window.MAILBAAZ_CONFIG.API_URL;
    const s = Session.get();
    const body = JSON.stringify({ action, token: s ? s.token : '', payload: payload || {} });
    let data;
    if (!isLocal() && !/^https?:\/\//i.test(url || '')) {
      throw new ApiError('Backend URL is not configured. Paste your Apps Script Web App URL into assets/js/config.js.', 0);
    }
    if (isLocal()) {
      // LOCAL MODE: the backend code runs inside this browser (no Google, no real emails)
      if (!window.LocalBackend) throw new ApiError('Local backend file (assets/js/local-backend.js) is missing.', 0);
      await new Promise(r => setTimeout(r, 0));
      try { data = JSON.parse(window.LocalBackend.call(body)); }
      catch (e) { throw new ApiError(e.message || 'Local backend error', 500); }
    } else {
      let res;
      try {
        // text/plain avoids a CORS preflight, which Apps Script cannot answer
        res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, redirect: 'follow' });
      } catch (e) {
        throw new ApiError('Could not reach the MailBaaz server. Check your internet connection and the API URL.', 0);
      }
      const text = await res.text();
      try { data = JSON.parse(text); } catch (e) {
        throw new ApiError('Unexpected server response. Make sure the Web App is deployed with access "Anyone".', res.status);
      }
    }
    if (!data.ok) {
      if (data.code === 401 && !opts.noRedirect) {
        Session.clear();
        if (location.pathname.indexOf('app.html') >= 0) {
          sessionStorage.setItem('mailbaaz_msg', data.error);
          location.href = 'index.html';
        }
      }
      throw new ApiError(data.error || 'Request failed', data.code);
    }
    return data.data;
  }

  // Local mode only runs on your own computer (file:// or localhost) and only when no API URL is set.
  function isLocal() {
    const url = (window.MAILBAAZ_CONFIG || {}).API_URL || '';
    if (/^https?:\/\//i.test(url)) return false;
    return location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  }

  window.isLocalMode = isLocal;
  window.Session = Session;
  window.api = api;
  window.ApiError = ApiError;
})();
