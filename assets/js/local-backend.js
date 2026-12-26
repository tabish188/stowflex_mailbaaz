// Local mode backend, built from backend/*.gs. Data stays in this browser and no emails are sent.
(function () {
// Browser stand-ins for the Apps Script services used by the backend
var __DBKEY = 'mailbaaz_local_db_v1';
var __store = (function () {
  try { return JSON.parse(localStorage.getItem(__DBKEY) || 'null') || {}; } catch (e) { return {}; }
})();
__store.sheets = __store.sheets || {};
__store.props = __store.props || {};
__store.cache = __store.cache || {};
__store.usage = __store.usage || { date: '', used: 0 };
__store.outbox = __store.outbox || [];
function __save() {
  try { localStorage.setItem(__DBKEY, JSON.stringify(__store)); }
  catch (e) { console.error('Local storage full', e); throw new Error('Browser storage is full. Clear local data from Settings or use fewer contacts.'); }
}

// sync SHA-256 / HMAC (WebCrypto is async)
var __K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
function __sha256(bytes) {
  var l = bytes.length, bitLen = l * 8;
  var withPad = ((l + 9 + 63) >> 6) << 6;
  var m = new Uint8Array(withPad); m.set(bytes); m[l] = 0x80;
  var dv = new DataView(m.buffer);
  dv.setUint32(withPad - 4, bitLen >>> 0); dv.setUint32(withPad - 8, Math.floor(bitLen / 4294967296));
  var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  var w = new Array(64);
  for (var off = 0; off < withPad; off += 64) {
    for (var i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (i = 16; i < 64; i++) {
      var a = w[i - 15], b = w[i - 2];
      var s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      var s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    var A = h[0], B = h[1], C = h[2], D = h[3], E = h[4], F = h[5], G = h[6], H = h[7];
    for (i = 0; i < 64; i++) {
      var S1 = ((E >>> 6) | (E << 26)) ^ ((E >>> 11) | (E << 21)) ^ ((E >>> 25) | (E << 7));
      var ch = (E & F) ^ (~E & G);
      var t1 = (H + S1 + ch + __K[i] + w[i]) | 0;
      var S0 = ((A >>> 2) | (A << 30)) ^ ((A >>> 13) | (A << 19)) ^ ((A >>> 22) | (A << 10));
      var maj = (A & B) ^ (A & C) ^ (B & C);
      var t2 = (S0 + maj) | 0;
      H = G; G = F; F = E; E = (D + t1) | 0; D = C; C = B; B = A; A = (t1 + t2) | 0;
    }
    h[0] = (h[0] + A) | 0; h[1] = (h[1] + B) | 0; h[2] = (h[2] + C) | 0; h[3] = (h[3] + D) | 0;
    h[4] = (h[4] + E) | 0; h[5] = (h[5] + F) | 0; h[6] = (h[6] + G) | 0; h[7] = (h[7] + H) | 0;
  }
  var out = new Uint8Array(32), odv = new DataView(out.buffer);
  for (i = 0; i < 8; i++) odv.setUint32(i * 4, h[i] >>> 0);
  return out;
}
var __enc = new TextEncoder(), __dec = new TextDecoder();
function __utf8(s) { return __enc.encode(String(s)); }
function __concat(a, b) { var r = new Uint8Array(a.length + b.length); r.set(a); r.set(b, a.length); return r; }
function __hmac(msg, key) {
  var k = __utf8(key); if (k.length > 64) k = __sha256(k);
  var kp = new Uint8Array(64); kp.set(k);
  var ip = new Uint8Array(64), op = new Uint8Array(64);
  for (var i = 0; i < 64; i++) { ip[i] = kp[i] ^ 0x36; op[i] = kp[i] ^ 0x5c; }
  return __sha256(__concat(op, __sha256(__concat(ip, __utf8(msg)))));
}
function __signed(u8) { return Array.prototype.map.call(u8, function (b) { return b > 127 ? b - 256 : b; }); }
function __unsigned(arr) { return Uint8Array.from(arr, function (b) { return b < 0 ? b + 256 : b; }); }
function __b64(u8) { var s = ''; for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); }
function __uuid() {
  if (crypto.randomUUID) try { return crypto.randomUUID(); } catch (e) { }
  var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  var h = Array.from(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
}

/* --- Sheets --- */
function __Range(sheet, r, c, nr, nc) { this.s = sheet; this.r = r; this.c = c; this.nr = nr || 1; this.nc = nc || 1; }
__Range.prototype.getValues = function () { var o = []; for (var i = 0; i < this.nr; i++) { var row = []; for (var j = 0; j < this.nc; j++) row.push(this.s.get(this.r + i, this.c + j)); o.push(row); } return o; };
__Range.prototype.setValues = function (v) { var self = this; v.forEach(function (row, i) { row.forEach(function (x, j) { self.s.set(self.r + i, self.c + j, x); }); }); return this; };
__Range.prototype.setValue = function (x) { for (var i = 0; i < this.nr; i++) for (var j = 0; j < this.nc; j++) this.s.set(this.r + i, this.c + j, x); return this; };
__Range.prototype.clearContent = function () { return this.setValue(''); };
['setNumberFormat', 'setFontWeight', 'setBackground', 'setFontColor'].forEach(function (k) { __Range.prototype[k] = function () { return this; }; });
function __Sheet(name) { this.name = name; if (!__store.sheets[name]) __store.sheets[name] = []; }
__Sheet.prototype = {
  get data() { return __store.sheets[this.name]; },
  get: function (r, c) { var row = this.data[r - 1]; return !row || row[c - 1] === undefined || row[c - 1] === null ? '' : row[c - 1]; },
  set: function (r, c, v) { var d = this.data; while (d.length < r) d.push([]); var s = String(v === null || v === undefined ? '' : v); if (s.charAt(0) === "'") s = s.slice(1); d[r - 1][c - 1] = s; },
  getLastRow: function () { var d = this.data; for (var i = d.length; i > 0; i--) if ((d[i - 1] || []).some(function (x) { return x !== '' && x !== undefined && x !== null; })) return i; return 0; },
  getRange: function (r, c, nr, nc) { return new __Range(this, r, c, nr, nc); },
  getMaxRows: function () { return Math.max(1000, this.data.length); }, getMaxColumns: function () { return 30; },
  insertColumnsAfter: function () { }, setFrozenRows: function () { }
};
var __book = {
  getId: function () { return 'LOCAL'; },
  getSheetByName: function (n) { return __store.sheets[n] ? new __Sheet(n) : null; },
  insertSheet: function (n) { return new __Sheet(n); },
  getSheets: function () { return Object.keys(__store.sheets).map(function (n) { return new __Sheet(n); }); },
  deleteSheet: function (s) { delete __store.sheets[s.name]; }
};
function __todayKey() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
function __quotaLeft() { if (__store.usage.date !== __todayKey()) __store.usage = { date: __todayKey(), used: 0 }; return Math.max(0, 1500 - __store.usage.used); }

var SpreadsheetApp = { openById: function () { return __book; }, getActiveSpreadsheet: function () { return __book; }, getActive: function () { return __book; }, flush: function () { },
  getUi: function () { return { alert: function () { }, createMenu: function () { return { addItem: function () { return this; }, addSeparator: function () { return this; }, addToUi: function () { } }; } }; } };
var PropertiesService = { getScriptProperties: function () { return { getProperty: function (k) { return __store.props[k] || null; }, setProperty: function (k, v) { __store.props[k] = String(v); }, deleteProperty: function (k) { delete __store.props[k]; } }; } };
var CacheService = { getScriptCache: function () { return { get: function (k) { var e = __store.cache[k]; return e && e.exp > Date.now() ? e.v : null; }, put: function (k, v, s) { __store.cache[k] = { v: String(v), exp: Date.now() + (s || 600) * 1000 }; }, remove: function (k) { delete __store.cache[k]; } }; } };
var LockService = { getScriptLock: function () { return { tryLock: function () { return true; }, waitLock: function () { }, releaseLock: function () { } }; } };
var Utilities = {
  getUuid: __uuid, DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
  computeDigest: function (a, s) { return __signed(__sha256(__utf8(s))); },
  computeHmacSha256Signature: function (t, k) { return __signed(__hmac(t, k)); },
  base64Encode: function (b) { return typeof b === 'string' ? __b64(__utf8(b)) : __b64(__unsigned(b)); },
  base64EncodeWebSafe: function (b) { return Utilities.base64Encode(b).replace(/\+/g, '-').replace(/\//g, '_'); },
  base64DecodeWebSafe: function (s) { var bin = atob(s.replace(/-/g, '+').replace(/_/g, '/')); var u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return __signed(u); },
  newBlob: function (b) { return { getDataAsString: function () { return __dec.decode(__unsigned(b)); } }; },
  formatDate: function (d, tz) { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); }
};
var Session = { getScriptTimeZone: function () { return 'Asia/Kolkata'; }, getEffectiveUser: function () { return { getEmail: function () { return 'local-demo (emails are not sent)'; } }; } };
var MailApp = { getRemainingDailyQuota: function () { return __quotaLeft(); } };
var GmailApp = {
  sendEmail: function (to, subj, body, opts) {
    if (__quotaLeft() <= 0) throw new Error('Service invoked too many times for one day: email.');
    __store.usage.used++;
    __store.outbox.push({ to: to, subject: subj, at: new Date().toISOString() });
    if (__store.outbox.length > 300) __store.outbox.shift();
  },
  getAliases: function () { return []; },
  search: function () { return []; },
  getThreadById: function () { return null; }
};
var ContentService = { MimeType: { JSON: 'json' }, createTextOutput: function (s) { return { content: s, setMimeType: function () { return this; } }; } };
var HtmlService = { XFrameOptionsMode: { DEFAULT: 1 }, createHtmlOutput: function (h) { return { content: h, setTitle: function () { return this; }, setXFrameOptionsMode: function () { return this; } }; } };
var ScriptApp = { getService: function () { return { getUrl: function () { return ''; } }; }, getProjectTriggers: function () { return []; }, deleteTrigger: function () { },
  newTrigger: function () { return { timeBased: function () { return this; }, everyMinutes: function () { return this; }, create: function () { } }; } };


/* ---------- Db.gs ---------- */
// Sheets data layer: tabs, read/write helpers, settings, activity log

const SHEETS = {
  Users: ['UserID', 'Username', 'Name', 'Email', 'Role', 'PasswordHash', 'Salt', 'Status',
    'TokenVersion', 'CreatedAt', 'LastLogin', 'CreatedBy'],
  Campaigns: ['CampaignID', 'Name', 'Description', 'Subject', 'SenderName', 'ReplyTo', 'HtmlContent',
    'DailyTarget', 'Status', 'CreatedBy', 'AssignedTo', 'CreatedAt', 'UpdatedAt', 'ApprovedBy',
    'ApprovedAt', 'TemplateID', 'LastSentAt', 'Notes'],
  // Status..UpdatedAt are contiguous on purpose (fast single-range writes while sending)
  Contacts: ['ContactID', 'CampaignID', 'Email', 'Name', 'Company', 'Phone', 'Custom',
    'Status', 'SentAt', 'BatchID', 'Error', 'UpdatedAt', 'CreatedAt', 'BounceType'],
  EmailLogs: ['LogID', 'BatchID', 'CampaignID', 'ContactID', 'Email', 'Status', 'Error', 'Timestamp', 'SentBy'],
  Replies: ['ReplyID', 'MessageID', 'ThreadID', 'CampaignID', 'ContactID', 'FromEmail', 'ToEmail',
    'Subject', 'Body', 'ReceivedAt', 'SyncedAt', 'Read'],
  Bounces: ['BounceID', 'MessageID', 'Email', 'CampaignID', 'ContactID', 'Type', 'Reason', 'BouncedAt', 'SyncedAt'],
  Settings: ['Key', 'Value', 'UpdatedAt'],
  DailyUsage: ['Date', 'Sent', 'Failed', 'Batches', 'UpdatedAt'],
  ActivityLogs: ['LogID', 'Timestamp', 'UserID', 'Username', 'Action', 'Details'],
  Templates: ['TemplateID', 'Name', 'Subject', 'HtmlContent', 'CreatedBy', 'CreatedAt', 'UpdatedAt'],
  Unsubscribes: ['Email', 'ContactID', 'CampaignID', 'Source', 'Reason', 'UnsubscribedAt'],
  Batches: ['BatchID', 'CampaignID', 'StartedAt', 'EndedAt', 'Requested', 'Sent', 'Failed', 'Skipped',
    'StopReason', 'SentBy', 'QuotaBefore', 'QuotaAfter']
};

const CONTACT_COL = {};
SHEETS.Contacts.forEach(function (h, i) { CONTACT_COL[h] = i + 1; });

var _ss = null;
var _tableCache = {};

function appErr_(message, code) {
  const e = new Error(message);
  e.isApp = true;
  e.code = code || 400;
  return e;
}

function ss_() {
  if (_ss) return _ss;
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw appErr_('Database not initialised. Open the Google Sheet and run MailBaaz → Setup / Repair Database.', 500);
  _ss = SpreadsheetApp.openById(id);
  return _ss;
}

function sh_(name) {
  const s = ss_().getSheetByName(name);
  if (!s) throw appErr_('Database tab "' + name + '" is missing. Run MailBaaz → Setup / Repair Database.', 500);
  return s;
}

/** Reads a whole tab as objects. Each object carries _row (sheet row number). */
function readTable_(name, fresh) {
  if (!fresh && _tableCache[name]) return _tableCache[name];
  const s = sh_(name);
  const headers = SHEETS[name];
  const last = s.getLastRow();
  let out = [];
  if (last >= 2) {
    const vals = s.getRange(2, 1, last - 1, headers.length).getValues();
    out = vals.map(function (r, i) {
      const o = { _row: i + 2 };
      for (let j = 0; j < headers.length; j++) {
        let v = r[j];
        if (v instanceof Date) v = v.toISOString();
        o[headers[j]] = v === null || v === undefined ? '' : String(v);
      }
      return o;
    }).filter(function (o) { return o[headers[0]] !== ''; });
  }
  _tableCache[name] = out;
  return out;
}

function invalidate_(name) { delete _tableCache[name]; }

function cell_(v) {
  if (v === null || v === undefined) return '';
  let s = typeof v === 'string' ? v : (typeof v === 'object' ? JSON.stringify(v) : String(v));
  if (s.length > 49000) s = s.slice(0, 49000);
  if (/^[=]/.test(s)) s = "'" + s;   // block formula injection
  return s;
}

function toRow_(name, obj) {
  return SHEETS[name].map(function (h) { return cell_(obj[h]); });
}

function appendRows_(name, objs) {
  if (!objs || !objs.length) return;
  const s = sh_(name);
  const rows = objs.map(function (o) { return toRow_(name, o); });
  const start = s.getLastRow() + 1;
  s.getRange(start, 1, rows.length, SHEETS[name].length).setValues(rows);
  invalidate_(name);
}

function appendRow_(name, obj) { appendRows_(name, [obj]); }

/** Updates only the given fields of one row. */
function updateFields_(name, rowNum, fields) {
  const s = sh_(name);
  const headers = SHEETS[name];
  Object.keys(fields).forEach(function (k) {
    const idx = headers.indexOf(k);
    if (idx < 0) throw new Error('Unknown column ' + k + ' in ' + name);
    s.getRange(rowNum, idx + 1).setValue(cell_(fields[k]));
  });
  invalidate_(name);
}

/** Rewrites a tab keeping only rows for which keep(row) is true. */
function deleteRowsWhere_(name, removeFn) {
  const s = sh_(name);
  const rows = readTable_(name, true);
  const keep = rows.filter(function (r) { return !removeFn(r); });
  const removed = rows.length - keep.length;
  if (!removed) return 0;
  const width = SHEETS[name].length;
  const last = s.getLastRow();
  if (last >= 2) s.getRange(2, 1, last - 1, width).clearContent();
  if (keep.length) s.getRange(2, 1, keep.length, width).setValues(keep.map(function (o) { return toRow_(name, o); }));
  invalidate_(name);
  return removed;
}

function findBy_(name, key, value) {
  const rows = readTable_(name);
  for (let i = 0; i < rows.length; i++) if (rows[i][key] === value) return rows[i];
  return null;
}

function newId_(prefix) {
  return prefix + '-' + Date.now().toString(36).toUpperCase() + '-' +
    Utilities.getUuid().replace(/-/g, '').slice(0, 6).toUpperCase();
}

function nowIso_() { return new Date().toISOString(); }

function tz_() { return Session.getScriptTimeZone() || 'Asia/Kolkata'; }

function dateStr_(d) {
  if (!d) return '';
  const dt = d instanceof Date ? d : new Date(d);
  if (isNaN(dt.getTime())) return '';
  return Utilities.formatDate(dt, tz_(), 'yyyy-MM-dd');
}

function todayStr_() { return dateStr_(new Date()); }

function num_(v, dflt) {
  const n = Number(v);
  return isNaN(n) || v === '' || v === null ? (dflt === undefined ? 0 : dflt) : n;
}

function normEmail_(e) { return String(e || '').trim().toLowerCase(); }

function isEmail_(e) {
  return /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}$/i.test(String(e || ''));
}

/** Runs fn while holding the global script lock (short writes only). */
function withWriteLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw appErr_('The server is busy with another update. Please try again in a few seconds.', 409);
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ---------------- Settings ---------------- */

const DEFAULT_SETTINGS = {
  appName: 'StowFlex MailBaaz',
  gmailDailyQuota: '1500',
  appDailyCap: '1200',
  defaultBatchSize: '1200',
  defaultSenderName: 'StowFlex',
  defaultReplyTo: '',
  fromAlias: '',
  sessionHours: '8',
  syncDays: '7',
  autoUnsubscribeFooter: 'true',
  companyAddress: 'StowFlex, India',
  maxSendSeconds: '270',
  webAppUrl: '',
  lastSyncAt: ''
};

function getSettings_() {
  const out = {};
  Object.keys(DEFAULT_SETTINGS).forEach(function (k) { out[k] = DEFAULT_SETTINGS[k]; });
  readTable_('Settings').forEach(function (r) { out[r.Key] = r.Value; });
  out.gmailDailyQuota = num_(out.gmailDailyQuota, 1500);
  out.appDailyCap = num_(out.appDailyCap, 1200);
  out.defaultBatchSize = num_(out.defaultBatchSize, 1200);
  out.sessionHours = num_(out.sessionHours, 8);
  out.syncDays = num_(out.syncDays, 7);
  out.maxSendSeconds = Math.min(320, num_(out.maxSendSeconds, 270));
  out.autoUnsubscribeFooter = String(out.autoUnsubscribeFooter) !== 'false';
  return out;
}

function setSetting_(key, value) {
  const row = findBy_('Settings', 'Key', key);
  if (row) updateFields_('Settings', row._row, { Value: value, UpdatedAt: nowIso_() });
  else appendRow_('Settings', { Key: key, Value: value, UpdatedAt: nowIso_() });
}

/* ---------------- Activity log ---------------- */

function logActivity_(user, action, details) {
  try {
    appendRow_('ActivityLogs', {
      LogID: newId_('ACT'), Timestamp: nowIso_(),
      UserID: user ? user.UserID : 'system', Username: user ? user.Username : 'system',
      Action: action, Details: typeof details === 'string' ? details : JSON.stringify(details || {})
    });
  } catch (e) { console.error('logActivity failed: ' + e); }
}

/* ---------- Auth.gs ---------- */
// Login, sessions and user management

const ROLES = { ADMIN: 'Admin', MANAGER: 'Campaign Manager', VIEWER: 'Viewer' };
const ALL_ROLES = [ROLES.ADMIN, ROLES.MANAGER, ROLES.VIEWER];

var _secrets = {};   // per run, so sending does not re-read them for every email

function secret_(key) {
  if (_secrets[key]) return _secrets[key];
  const v = PropertiesService.getScriptProperties().getProperty(key);
  if (!v) throw appErr_('Server secrets missing. Run MailBaaz → Setup / Repair Database.', 500);
  _secrets[key] = v;
  return v;
}

function hashPassword_(password, salt) {
  const pepper = secret_('PEPPER');
  let h = String(password) + '|' + salt + '|' + pepper;
  for (let i = 0; i < 1000; i++) {
    h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + salt, Utilities.Charset.UTF_8));
  }
  return h;
}

function safeEqual_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function sign_(text) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(text, secret_('TOKEN_SECRET'))).replace(/=+$/, '');
}

function makeToken_(user, hours) {
  const exp = Date.now() + hours * 3600 * 1000;
  const payload = [user.UserID, num_(user.TokenVersion, 1), exp].join('|');
  return Utilities.base64EncodeWebSafe(payload).replace(/=+$/, '') + '.' + sign_(payload);
}

function verifyToken_(token) {
  if (!token || String(token).indexOf('.') < 0) throw appErr_('Please log in to continue.', 401);
  const parts = String(token).split('.');
  let payload;
  try {
    let p = parts[0];
    while (p.length % 4) p += '=';
    payload = Utilities.newBlob(Utilities.base64DecodeWebSafe(p)).getDataAsString();
  } catch (e) { throw appErr_('Invalid session. Please log in again.', 401); }
  if (!safeEqual_(sign_(payload), parts[1])) throw appErr_('Invalid session. Please log in again.', 401);
  const bits = payload.split('|');
  if (Number(bits[2]) < Date.now()) throw appErr_('Your session has expired. Please log in again.', 401);
  const user = findBy_('Users', 'UserID', bits[0]);
  if (!user || user.Status !== 'Active') throw appErr_('Your account is not active. Contact the admin.', 401);
  if (String(num_(user.TokenVersion, 1)) !== bits[1]) throw appErr_('You have been logged out. Please log in again.', 401);
  return user;
}

function publicUser_(u) {
  return { userId: u.UserID, username: u.Username, name: u.Name, email: u.Email, role: u.Role,
    status: u.Status, createdAt: u.CreatedAt, lastLogin: u.LastLogin };
}

/* ---------------- API handlers ---------------- */

function apiLogin(p) {
  const username = String(p.username || '').trim().toLowerCase();
  const password = String(p.password || '');
  if (!username || !password) throw appErr_('Enter your username and password.');
  const cache = CacheService.getScriptCache();
  const failKey = 'loginfail_' + username;
  const fails = num_(cache.get(failKey), 0);
  if (fails >= 5) throw appErr_('Too many failed attempts. Try again in 15 minutes.', 429);

  const user = readTable_('Users').filter(function (u) { return u.Username.toLowerCase() === username; })[0];
  if (!user || !safeEqual_(hashPassword_(password, user.Salt), user.PasswordHash)) {
    cache.put(failKey, String(fails + 1), 900);
    throw appErr_('Incorrect username or password.', 401);
  }
  if (user.Status !== 'Active') throw appErr_('Your account is disabled. Contact the admin.', 403);
  cache.remove(failKey);
  const st = getSettings_();
  withWriteLock_(function () { updateFields_('Users', user._row, { LastLogin: nowIso_() }); });
  logActivity_(user, 'LOGIN', 'Logged in');
  return { token: makeToken_(user, st.sessionHours), expiresAt: Date.now() + st.sessionHours * 3600 * 1000,
    user: publicUser_(user), appName: st.appName };
}

function apiMe(p, user) { return { user: publicUser_(user) }; }

function apiLogout(p, user) {
  withWriteLock_(function () {
    updateFields_('Users', user._row, { TokenVersion: num_(user.TokenVersion, 1) + 1 });
  });
  logActivity_(user, 'LOGOUT', 'Logged out (all sessions ended)');
  return { ok: true };
}

function validatePassword_(pw) {
  if (String(pw || '').length < 8) throw appErr_('Password must be at least 8 characters.');
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) throw appErr_('Password must contain letters and numbers.');
}

function apiChangePassword(p, user) {
  if (!safeEqual_(hashPassword_(p.oldPassword || '', user.Salt), user.PasswordHash)) throw appErr_('Current password is incorrect.');
  validatePassword_(p.newPassword);
  const salt = Utilities.getUuid();
  withWriteLock_(function () {
    updateFields_('Users', user._row, { PasswordHash: hashPassword_(p.newPassword, salt), Salt: salt,
      TokenVersion: num_(user.TokenVersion, 1) + 1 });
  });
  logActivity_(user, 'PASSWORD_CHANGED', 'Changed own password');
  return { ok: true, message: 'Password changed. Please log in again.' };
}

function apiListUsers() {
  return readTable_('Users').map(publicUser_);
}

function apiCreateUser(p, admin) {
  const username = String(p.username || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw appErr_('Username must be 3–30 characters: letters, numbers, dot, dash or underscore.');
  if (ALL_ROLES.indexOf(p.role) < 0) throw appErr_('Choose a valid role.');
  if (p.email && !isEmail_(p.email)) throw appErr_('Enter a valid email address.');
  if (!String(p.name || '').trim()) throw appErr_('Enter the user\'s full name.');
  validatePassword_(p.password);
  if (readTable_('Users').some(function (u) { return u.Username.toLowerCase() === username; })) throw appErr_('That username already exists.');
  const salt = Utilities.getUuid();
  const u = { UserID: newId_('USR'), Username: username, Name: String(p.name).trim(), Email: normEmail_(p.email),
    Role: p.role, PasswordHash: hashPassword_(p.password, salt), Salt: salt, Status: 'Active', TokenVersion: 1,
    CreatedAt: nowIso_(), LastLogin: '', CreatedBy: admin.UserID };
  appendRow_('Users', u);
  logActivity_(admin, 'USER_CREATED', username + ' (' + p.role + ')');
  return publicUser_(u);
}

function apiUpdateUser(p, admin) {
  const u = findBy_('Users', 'UserID', p.userId);
  if (!u) throw appErr_('User not found.', 404);
  const fields = {};
  if (p.name !== undefined) fields.Name = String(p.name).trim();
  if (p.email !== undefined) {
    if (p.email && !isEmail_(p.email)) throw appErr_('Enter a valid email address.');
    fields.Email = normEmail_(p.email);
  }
  if (p.role !== undefined) {
    if (ALL_ROLES.indexOf(p.role) < 0) throw appErr_('Choose a valid role.');
    if (u.UserID === admin.UserID && p.role !== ROLES.ADMIN) throw appErr_('You cannot remove your own admin role.');
    fields.Role = p.role;
  }
  if (p.status !== undefined) {
    if (['Active', 'Disabled'].indexOf(p.status) < 0) throw appErr_('Invalid status.');
    if (u.UserID === admin.UserID && p.status !== 'Active') throw appErr_('You cannot disable yourself.');
    fields.Status = p.status;
    if (p.status === 'Disabled') fields.TokenVersion = num_(u.TokenVersion, 1) + 1;
  }
  if (fields.Role && fields.Role !== ROLES.ADMIN && u.Role === ROLES.ADMIN) ensureAnotherAdmin_(u.UserID);
  if (fields.Status === 'Disabled' && u.Role === ROLES.ADMIN) ensureAnotherAdmin_(u.UserID);
  updateFields_('Users', u._row, fields);
  logActivity_(admin, 'USER_UPDATED', u.Username + ' ' + JSON.stringify(fields).replace(/"TokenVersion":\d+,?/, ''));
  return publicUser_(findBy_('Users', 'UserID', p.userId));
}

function ensureAnotherAdmin_(exceptId) {
  const others = readTable_('Users').filter(function (x) { return x.Role === ROLES.ADMIN && x.Status === 'Active' && x.UserID !== exceptId; });
  if (!others.length) throw appErr_('At least one active admin must remain.');
}

function apiResetPassword(p, admin) {
  const u = findBy_('Users', 'UserID', p.userId);
  if (!u) throw appErr_('User not found.', 404);
  validatePassword_(p.password);
  const salt = Utilities.getUuid();
  updateFields_('Users', u._row, { PasswordHash: hashPassword_(p.password, salt), Salt: salt, TokenVersion: num_(u.TokenVersion, 1) + 1 });
  logActivity_(admin, 'PASSWORD_RESET', 'Reset password for ' + u.Username);
  return { ok: true };
}

function apiDeleteUser(p, admin) {
  const u = findBy_('Users', 'UserID', p.userId);
  if (!u) throw appErr_('User not found.', 404);
  if (u.UserID === admin.UserID) throw appErr_('You cannot delete your own account.');
  if (u.Role === ROLES.ADMIN) ensureAnotherAdmin_(u.UserID);
  deleteRowsWhere_('Users', function (r) { return r.UserID === u.UserID; });
  logActivity_(admin, 'USER_DELETED', u.Username);
  return { ok: true };
}

function apiActivityLogs(p) {
  let rows = readTable_('ActivityLogs').slice().reverse();
  if (p.userId) rows = rows.filter(function (r) { return r.UserID === p.userId; });
  if (p.q) {
    const q = String(p.q).toLowerCase();
    rows = rows.filter(function (r) { return (r.Username + ' ' + r.Action + ' ' + r.Details).toLowerCase().indexOf(q) >= 0; });
  }
  return paginate_(rows.map(function (r) {
    return { id: r.LogID, at: r.Timestamp, userId: r.UserID, username: r.Username, action: r.Action, details: r.Details };
  }), p.page, p.pageSize || 50);
}

function paginate_(rows, page, size) {
  size = Math.min(200, Math.max(1, num_(size, 25)));
  page = Math.max(1, num_(page, 1));
  return { total: rows.length, page: page, pageSize: size, pages: Math.max(1, Math.ceil(rows.length / size)),
    items: rows.slice((page - 1) * size, page * size) };
}

/* ---------- Api.gs ---------- */
// Web app entry points (doPost/doGet) and API handlers

function getRoutes_() {
  const A = [ROLES.ADMIN], AM = [ROLES.ADMIN, ROLES.MANAGER], ALL = ALL_ROLES;
  return {
    login: { auth: false, fn: apiLogin },
    me: { roles: ALL, fn: apiMe },
    logout: { roles: ALL, fn: apiLogout },
    changePassword: { roles: ALL, fn: apiChangePassword },

    dashboard: { roles: ALL, fn: apiDashboard },
    quota: { roles: ALL, fn: apiQuota },
    reports: { roles: ALL, fn: apiReports },

    listCampaigns: { roles: ALL, fn: apiListCampaigns },
    getCampaign: { roles: ALL, fn: apiGetCampaign },
    createCampaign: { roles: AM, fn: apiCreateCampaign, write: true },
    updateCampaign: { roles: AM, fn: apiUpdateCampaign, write: true },
    submitCampaign: { roles: AM, fn: apiSubmitCampaign, write: true },
    approveCampaign: { roles: A, fn: apiApproveCampaign, write: true },
    rejectCampaign: { roles: A, fn: apiRejectCampaign, write: true },
    pauseCampaign: { roles: A, fn: apiPauseCampaign, write: true },
    deleteCampaign: { roles: A, fn: apiDeleteCampaign, write: true },
    sendBatch: { roles: A, fn: apiSendBatch },
    sendTest: { roles: A, fn: apiSendTest },
    retryFailed: { roles: A, fn: apiRetryFailed, write: true },
    resolveUnconfirmed: { roles: A, fn: apiResolveUnconfirmed, write: true },

    listContacts: { roles: ALL, fn: apiListContacts },
    importContacts: { roles: AM, fn: apiImportContacts, write: true },
    contactHistory: { roles: ALL, fn: apiContactHistory },
    unsubscribeContact: { roles: AM, fn: apiUnsubscribeContact, write: true },
    resubscribeContact: { roles: A, fn: apiResubscribeContact, write: true },
    deleteContact: { roles: A, fn: apiDeleteContact, write: true },

    listTemplates: { roles: ALL, fn: apiListTemplates },
    saveTemplate: { roles: AM, fn: apiSaveTemplate, write: true },
    deleteTemplate: { roles: AM, fn: apiDeleteTemplate, write: true },

    listReplies: { roles: ALL, fn: apiListReplies },
    getReply: { roles: ALL, fn: apiGetReply },
    syncMailbox: { roles: A, fn: apiSyncMailbox },
    listBounces: { roles: ALL, fn: apiListBounces },
    listUnsubscribes: { roles: ALL, fn: apiListUnsubscribes },

    sendingHistory: { roles: ALL, fn: apiSendingHistory },
    batchLogs: { roles: ALL, fn: apiBatchLogs },

    listUsers: { roles: A, fn: apiListUsers },
    listManagers: { roles: AM, fn: apiListManagers },
    createUser: { roles: A, fn: apiCreateUser, write: true },
    updateUser: { roles: A, fn: apiUpdateUser, write: true },
    resetPassword: { roles: A, fn: apiResetPassword, write: true },
    deleteUser: { roles: A, fn: apiDeleteUser, write: true },
    activityLogs: { roles: A, fn: apiActivityLogs },

    getSettings: { roles: A, fn: apiGetSettings },
    saveSettings: { roles: A, fn: apiSaveSettings, write: true },
    installSyncTrigger: { roles: A, fn: apiInstallSyncTrigger },
    removeSyncTrigger: { roles: A, fn: apiRemoveSyncTrigger }
  };
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  let action = '';
  try {
    if (!e || !e.postData || !e.postData.contents) throw appErr_('Empty request.');
    if (e.postData.contents.length > 5 * 1024 * 1024) throw appErr_('Request too large. Upload contacts in smaller chunks.');
    const req = JSON.parse(e.postData.contents);
    action = String(req.action || '');
    const route = getRoutes_()[action];
    if (!route) throw appErr_('Unknown action: ' + action, 404);
    let user = null;
    if (route.auth !== false) {
      user = verifyToken_(req.token);
      if (route.roles.indexOf(user.Role) < 0) throw appErr_('You do not have permission to do this.', 403);
    }
    const payload = req.payload || {};
    const data = route.write ? withWriteLock_(function () { return route.fn(payload, user); }) : route.fn(payload, user);
    return jsonOut_({ ok: true, data: data });
  } catch (err) {
    if (!err.isApp) console.error('[' + action + '] ' + (err.stack || err));
    return jsonOut_({ ok: false, code: err.code || 500,
      error: err.isApp ? err.message : 'Server error: ' + (err.message || String(err)) });
  }
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'unsubscribe') return unsubscribePage_(p.c, p.t);
  return jsonOut_({ ok: true, app: 'StowFlex MailBaaz API', time: nowIso_() });
}

/* ================= Visibility helpers ================= */

function visibleCampaignSet_(user) {
  if (user.Role !== ROLES.MANAGER) return null; // admin + viewer see everything
  const set = {};
  readTable_('Campaigns').forEach(function (c) {
    const assigned = String(c.AssignedTo || '').split(',');
    if (c.CreatedBy === user.UserID || assigned.indexOf(user.UserID) >= 0) set[c.CampaignID] = true;
  });
  return set;
}

function canSee_(set, campaignId) { return set === null || !!set[campaignId]; }

function getCampaignOr404_(id) {
  const c = findBy_('Campaigns', 'CampaignID', id);
  if (!c) throw appErr_('Campaign not found.', 404);
  return c;
}

function assertCanEdit_(user, c) {
  if (user.Role === ROLES.ADMIN) return;
  const assigned = String(c.AssignedTo || '').split(',');
  if (c.CreatedBy !== user.UserID && assigned.indexOf(user.UserID) < 0) throw appErr_('This campaign is not assigned to you.', 403);
}

function userNameMap_() {
  const m = {};
  readTable_('Users').forEach(function (u) { m[u.UserID] = u.Name || u.Username; });
  return m;
}

/* ================= Stats ================= */

function emptyStats_() {
  return { total: 0, pending: 0, sent: 0, replied: 0, bounced: 0, hardBounced: 0, failed: 0,
    unsubscribed: 0, unconfirmed: 0, sentToday: 0 };
}

function addContactToStats_(s, c, today) {
  s.total++;
  if (c.SentAt) s.sent++;
  if (c.SentAt && dateStr_(c.SentAt) === today) s.sentToday++;
  switch (c.Status) {
    case 'Pending': s.pending++; break;
    case 'Sending': s.unconfirmed++; break;
    case 'Replied': s.replied++; break;
    case 'Failed': s.failed++; break;
    case 'Unsubscribed': s.unsubscribed++; break;
  }
  if (c.BounceType) { s.bounced++; if (c.BounceType === 'Hard') s.hardBounced++; }
}

function finishStats_(s) {
  s.deliveryRate = s.sent ? round1_((s.sent - s.bounced) / s.sent * 100) : 0;
  s.replyRate = s.sent ? round2_(s.replied / s.sent * 100) : 0;
  s.completion = s.total ? round1_((s.total - s.pending - s.unconfirmed) / s.total * 100) : 0;
  return s;
}

function round1_(n) { return Math.round(n * 10) / 10; }
function round2_(n) { return Math.round(n * 100) / 100; }

function statsByCampaign_() {
  const today = todayStr_();
  const map = {};
  readTable_('Contacts').forEach(function (c) {
    if (!map[c.CampaignID]) map[c.CampaignID] = emptyStats_();
    addContactToStats_(map[c.CampaignID], c, today);
  });
  Object.keys(map).forEach(function (k) { finishStats_(map[k]); });
  return map;
}

function campaignSummary_(c, stats, names) {
  const s = stats[c.CampaignID] || finishStats_(emptyStats_());
  return { campaignId: c.CampaignID, name: c.Name, description: c.Description, subject: c.Subject,
    status: c.Status, createdBy: c.CreatedBy, createdByName: names[c.CreatedBy] || '', assignedTo: c.AssignedTo,
    createdAt: c.CreatedAt, updatedAt: c.UpdatedAt, lastSentAt: c.LastSentAt, dailyTarget: num_(c.DailyTarget),
    stats: s };
}

/* ================= Quota ================= */

function usageMap_() {
  const m = {};
  readTable_('DailyUsage').forEach(function (r) { m[r.Date] = { sent: num_(r.Sent), failed: num_(r.Failed), batches: num_(r.Batches), _row: r._row }; });
  return m;
}

function getQuota_() {
  const st = getSettings_();
  let remaining = 0, quotaError = '';
  try { remaining = MailApp.getRemainingDailyQuota(); } catch (e) { quotaError = String(e.message || e); }
  const today = usageMap_()[todayStr_()];
  const usedToday = today ? today.sent : 0;
  const appRemaining = Math.max(0, st.appDailyCap - usedToday);
  let account = '';
  try { account = Session.getEffectiveUser().getEmail(); } catch (e) { }
  return { gmailDailyQuota: st.gmailDailyQuota, appDailyCap: st.appDailyCap, usedToday: usedToday,
    gmailRemaining: remaining, appRemaining: appRemaining, remaining: Math.min(remaining, appRemaining),
    defaultBatchSize: st.defaultBatchSize, account: account, quotaError: quotaError, date: todayStr_() };
}

function apiQuota() { return getQuota_(); }

/* ================= Dashboard & reports ================= */

function apiDashboard(p, user) {
  const vis = visibleCampaignSet_(user);
  const camps = readTable_('Campaigns').filter(function (c) { return canSee_(vis, c.CampaignID); });
  const today = todayStr_();
  const s = emptyStats_();
  const emails = {};
  readTable_('Contacts').forEach(function (c) {
    if (!canSee_(vis, c.CampaignID)) return;
    addContactToStats_(s, c, today);
    emails[normEmail_(c.Email)] = true;
  });
  finishStats_(s);
  const replies = readTable_('Replies').filter(function (r) { return canSee_(vis, r.CampaignID); });
  const bounces = uniqueBounces_(readTable_('Bounces').filter(function (r) { return canSee_(vis, r.CampaignID); }));
  const unsubs = readTable_('Unsubscribes').filter(function (r) { return vis === null || canSee_(vis, r.CampaignID); });

  const usage = usageMap_();
  const month = today.slice(0, 7);
  let monthly = 0;
  Object.keys(usage).forEach(function (d) { if (d.slice(0, 7) === month) monthly += usage[d].sent; });

  const stats = statsByCampaign_();
  const names = userNameMap_();
  const recent = camps.slice().sort(function (a, b) { return (b.CreatedAt > a.CreatedAt) ? 1 : -1; }).slice(0, 5)
    .map(function (c) { return campaignSummary_(c, stats, names); });
  const recentReplies = replies.slice().sort(function (a, b) { return (b.ReceivedAt > a.ReceivedAt) ? 1 : -1; }).slice(0, 5)
    .map(replyLite_);

  return {
    totals: { contacts: Object.keys(emails).length, contactRows: s.total, campaigns: camps.length, sent: s.sent,
      pending: s.pending, replies: replies.length, repliedContacts: s.replied, bounced: bounces.length,
      failed: s.failed, unsubscribed: unsubs.length, unconfirmed: s.unconfirmed,
      deliveryRate: s.deliveryRate, replyRate: s.replyRate, monthlyUsage: monthly,
      unreadReplies: replies.filter(function (r) { return r.Read !== 'true'; }).length },
    breakdown: { delivered: Math.max(0, s.sent - s.bounced), replied: s.replied, bounced: s.bounced, pending: s.pending },
    quota: getQuota_(),
    chart: dailySeries_(usage, 30),
    recentCampaigns: recent,
    recentReplies: recentReplies
  };
}

function dailySeries_(usage, days) {
  const out = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = dateStr_(new Date(now.getTime() - i * 86400000));
    const u = usage[d];
    out.push({ date: d, sent: u ? u.sent : 0, failed: u ? u.failed : 0 });
  }
  return out;
}

function apiReports(p, user) {
  const vis = visibleCampaignSet_(user);
  const stats = statsByCampaign_();
  const names = userNameMap_();
  const camps = readTable_('Campaigns').filter(function (c) { return canSee_(vis, c.CampaignID); })
    .map(function (c) { return campaignSummary_(c, stats, names); });
  const t = emptyStats_();
  camps.forEach(function (c) {
    ['total', 'pending', 'sent', 'replied', 'bounced', 'hardBounced', 'failed', 'unsubscribed', 'unconfirmed', 'sentToday']
      .forEach(function (k) { t[k] += c.stats[k]; });
  });
  finishStats_(t);
  const days = Math.min(365, Math.max(7, num_(p.days, 30)));
  const bounceTypes = { Hard: 0, Soft: 0 };
  uniqueBounces_(readTable_('Bounces').filter(function (b) { return canSee_(vis, b.CampaignID); }))
    .forEach(function (b) { bounceTypes[b.Type] = (bounceTypes[b.Type] || 0) + 1; });
  return { campaigns: camps, totals: t, series: dailySeries_(usageMap_(), days), bounceTypes: bounceTypes };
}

/* ================= Campaigns ================= */

function apiListCampaigns(p, user) {
  const vis = visibleCampaignSet_(user);
  const stats = statsByCampaign_();
  const names = userNameMap_();
  let rows = readTable_('Campaigns').filter(function (c) { return canSee_(vis, c.CampaignID); });
  if (p.status) rows = rows.filter(function (c) { return c.Status === p.status; });
  if (p.q) {
    const q = String(p.q).toLowerCase();
    rows = rows.filter(function (c) { return (c.Name + ' ' + c.Subject + ' ' + c.Description).toLowerCase().indexOf(q) >= 0; });
  }
  rows.sort(function (a, b) { return (b.CreatedAt > a.CreatedAt) ? 1 : -1; });
  return rows.map(function (c) { return campaignSummary_(c, stats, names); });
}

function apiGetCampaign(p, user) {
  const c = getCampaignOr404_(p.campaignId);
  if (!canSee_(visibleCampaignSet_(user), c.CampaignID)) throw appErr_('You do not have access to this campaign.', 403);
  const stats = statsByCampaign_();
  const names = userNameMap_();
  const out = campaignSummary_(c, stats, names);
  out.senderName = c.SenderName; out.replyTo = c.ReplyTo; out.htmlContent = c.HtmlContent;
  out.approvedBy = names[c.ApprovedBy] || ''; out.approvedAt = c.ApprovedAt; out.notes = c.Notes;
  out.templateId = c.TemplateID;
  out.batches = readTable_('Batches').filter(function (b) { return b.CampaignID === c.CampaignID; })
    .reverse().slice(0, 20).map(function (b) { return batchLite_(b, names); });
  out.quota = getQuota_();
  const isOwner = c.CreatedBy === user.UserID || String(c.AssignedTo).split(',').indexOf(user.UserID) >= 0;
  out.permissions = {
    edit: user.Role === ROLES.ADMIN ? c.Status !== 'Completed' : (isOwner && ['Draft', 'Rejected'].indexOf(c.Status) >= 0),
    upload: user.Role === ROLES.ADMIN || (user.Role === ROLES.MANAGER && isOwner && c.Status !== 'Completed'),
    submit: (user.Role === ROLES.ADMIN || isOwner) && user.Role !== ROLES.VIEWER && ['Draft', 'Rejected'].indexOf(c.Status) >= 0,
    approve: user.Role === ROLES.ADMIN && ['Pending Approval', 'Draft', 'Rejected'].indexOf(c.Status) >= 0,
    send: user.Role === ROLES.ADMIN && ['Approved', 'In Progress', 'Paused'].indexOf(c.Status) >= 0,
    admin: user.Role === ROLES.ADMIN
  };
  return out;
}

function validateCampaign_(p, st) {
  const name = String(p.name || '').trim();
  if (!name) throw appErr_('Campaign name is required.');
  if (!String(p.subject || '').trim()) throw appErr_('Email subject is required.');
  if (!String(p.senderName || '').trim()) throw appErr_('Sender name is required.');
  if (p.replyTo && !isEmail_(p.replyTo)) throw appErr_('Reply-To must be a valid email address.');
  const html = String(p.htmlContent || '');
  if (!html.trim()) throw appErr_('Email HTML content is required.');
  if (html.length > 45000) throw appErr_('Email HTML is too long (max 45,000 characters). Host large images externally.');
  const target = num_(p.dailyTarget, st.appDailyCap);
  if (target < 1) throw appErr_('Daily sending target must be at least 1.');
  if (target > st.appDailyCap) throw appErr_('Daily sending target cannot exceed the application limit of ' + st.appDailyCap + '.');
  return { name: name, target: target, html: html };
}

function apiCreateCampaign(p, user) {
  const st = getSettings_();
  const v = validateCampaign_(p, st);
  let assigned = user.UserID;
  if (user.Role === ROLES.ADMIN && p.assignedTo) assigned = String(p.assignedTo);
  const c = { CampaignID: newId_('CMP'), Name: v.name, Description: String(p.description || '').trim(),
    Subject: String(p.subject).trim(), SenderName: String(p.senderName).trim(), ReplyTo: normEmail_(p.replyTo),
    HtmlContent: v.html, DailyTarget: v.target, Status: 'Draft', CreatedBy: user.UserID, AssignedTo: assigned,
    CreatedAt: nowIso_(), UpdatedAt: nowIso_(), ApprovedBy: '', ApprovedAt: '', TemplateID: p.templateId || '',
    LastSentAt: '', Notes: '' };
  appendRow_('Campaigns', c);
  logActivity_(user, 'CAMPAIGN_CREATED', c.Name + ' (' + c.CampaignID + ')');
  return { campaignId: c.CampaignID };
}

function apiUpdateCampaign(p, user) {
  const c = getCampaignOr404_(p.campaignId);
  assertCanEdit_(user, c);
  if (user.Role !== ROLES.ADMIN && ['Draft', 'Rejected'].indexOf(c.Status) < 0)
    throw appErr_('This campaign is "' + c.Status + '" and can only be edited by an admin.');
  if (c.Status === 'Completed') throw appErr_('Completed campaigns cannot be edited.');
  const st = getSettings_();
  const v = validateCampaign_(p, st);
  const fields = { Name: v.name, Description: String(p.description || '').trim(), Subject: String(p.subject).trim(),
    SenderName: String(p.senderName).trim(), ReplyTo: normEmail_(p.replyTo), HtmlContent: v.html,
    DailyTarget: v.target, UpdatedAt: nowIso_(), TemplateID: p.templateId || c.TemplateID };
  if (user.Role === ROLES.ADMIN && p.assignedTo !== undefined) fields.AssignedTo = String(p.assignedTo || c.CreatedBy);
  updateFields_('Campaigns', c._row, fields);
  logActivity_(user, 'CAMPAIGN_UPDATED', c.Name + ' (' + c.CampaignID + ')');
  return { campaignId: c.CampaignID };
}

function pendingCount_(cid) {
  return readTable_('Contacts').filter(function (x) { return x.CampaignID === cid && x.Status === 'Pending'; }).length;
}

function apiSubmitCampaign(p, user) {
  const c = getCampaignOr404_(p.campaignId);
  assertCanEdit_(user, c);
  if (['Draft', 'Rejected'].indexOf(c.Status) < 0) throw appErr_('Only draft or rejected campaigns can be submitted.');
  if (!pendingCount_(c.CampaignID)) throw appErr_('Upload at least one contact before submitting for approval.');
  updateFields_('Campaigns', c._row, { Status: 'Pending Approval', UpdatedAt: nowIso_(), Notes: '' });
  logActivity_(user, 'CAMPAIGN_SUBMITTED', c.Name);
  return { status: 'Pending Approval' };
}

function apiApproveCampaign(p, user) {
  const c = getCampaignOr404_(p.campaignId);
  if (['Pending Approval', 'Draft', 'Rejected'].indexOf(c.Status) < 0) throw appErr_('Campaign is already ' + c.Status + '.');
  if (!pendingCount_(c.CampaignID)) throw appErr_('This campaign has no pending contacts.');
  updateFields_('Campaigns', c._row, { Status: 'Approved', ApprovedBy: user.UserID, ApprovedAt: nowIso_(), UpdatedAt: nowIso_(), Notes: '' });
  logActivity_(user, 'CAMPAIGN_APPROVED', c.Name);
  return { status: 'Approved' };
}

function apiRejectCampaign(p, user) {
  const c = getCampaignOr404_(p.campaignId);
  if (c.Status !== 'Pending Approval') throw appErr_('Only campaigns pending approval can be rejected.');
  updateFields_('Campaigns', c._row, { Status: 'Rejected', UpdatedAt: nowIso_(), Notes: String(p.reason || '').slice(0, 1000) });
  logActivity_(user, 'CAMPAIGN_REJECTED', c.Name + ': ' + (p.reason || ''));
  return { status: 'Rejected' };
}

function apiPauseCampaign(p, user) {
  const c = getCampaignOr404_(p.campaignId);
  const resume = !!p.resume;
  if (resume && c.Status !== 'Paused') throw appErr_('Campaign is not paused.');
  if (!resume && ['Approved', 'In Progress'].indexOf(c.Status) < 0) throw appErr_('Only active campaigns can be paused.');
  const status = resume ? (c.LastSentAt ? 'In Progress' : 'Approved') : 'Paused';
  updateFields_('Campaigns', c._row, { Status: status, UpdatedAt: nowIso_() });
  logActivity_(user, resume ? 'CAMPAIGN_RESUMED' : 'CAMPAIGN_PAUSED', c.Name);
  return { status: status };
}

function apiDeleteCampaign(p, user) {
  const c = getCampaignOr404_(p.campaignId);
  assertNotSending_();
  const sent = readTable_('Contacts').some(function (x) { return x.CampaignID === c.CampaignID && x.SentAt; });
  if (sent) {
    updateFields_('Campaigns', c._row, { Status: 'Archived', UpdatedAt: nowIso_() });
    logActivity_(user, 'CAMPAIGN_ARCHIVED', c.Name + ' (has sending history, archived instead of deleted)');
    return { archived: true };
  }
  deleteRowsWhere_('Contacts', function (x) { return x.CampaignID === c.CampaignID; });
  deleteRowsWhere_('Campaigns', function (x) { return x.CampaignID === c.CampaignID; });
  logActivity_(user, 'CAMPAIGN_DELETED', c.Name);
  return { deleted: true };
}

function apiRetryFailed(p, user) {
  const c = getCampaignOr404_(p.campaignId);
  assertNotSending_();
  let n = 0;
  readTable_('Contacts', true).forEach(function (x) {
    if (x.CampaignID !== c.CampaignID || x.Status !== 'Failed') return;
    if (/^(Invalid email|Duplicate|Excluded)/.test(x.Error)) return;
    sh_('Contacts').getRange(x._row, CONTACT_COL.Status, 1, 5).setValues([['Pending', '', '', '', nowIso_()]]);
    n++;
  });
  invalidate_('Contacts');
  if (n && c.Status === 'Completed') updateFields_('Campaigns', c._row, { Status: 'In Progress', UpdatedAt: nowIso_() });
  logActivity_(user, 'RETRY_FAILED', c.Name + ': ' + n + ' contacts moved back to Pending');
  return { requeued: n };
}

/** "Sending" rows = sending started but the run stopped before confirmation. Admin decides. */
function apiResolveUnconfirmed(p, user) {
  const c = getCampaignOr404_(p.campaignId);
  assertNotSending_();
  const asSent = p.mode === 'sent';
  let n = 0;
  readTable_('Contacts', true).forEach(function (x) {
    if (x.CampaignID !== c.CampaignID || x.Status !== 'Sending') return;
    sh_('Contacts').getRange(x._row, CONTACT_COL.Status, 1, 5).setValues([asSent
      ? ['Sent', nowIso_(), x.BatchID, 'Marked sent by admin (unconfirmed)', nowIso_()]
      : ['Pending', '', '', '', nowIso_()]]);
    n++;
  });
  invalidate_('Contacts');
  logActivity_(user, 'RESOLVE_UNCONFIRMED', c.Name + ': ' + n + ' → ' + (asSent ? 'Sent' : 'Pending'));
  return { resolved: n };
}

/* ================= Contacts ================= */

function exclusionSets_() {
  const unsub = {}, hard = {};
  readTable_('Unsubscribes').forEach(function (u) { unsub[normEmail_(u.Email)] = true; });
  readTable_('Bounces').forEach(function (b) { if (b.Type === 'Hard') hard[normEmail_(b.Email)] = true; });
  return { unsub: unsub, hard: hard };
}

function apiImportContacts(p, user) {
  const c = getCampaignOr404_(p.campaignId);
  assertCanEdit_(user, c);
  if (['Completed', 'Archived'].indexOf(c.Status) >= 0) throw appErr_('Cannot add contacts to a ' + c.Status + ' campaign.');
  const rows = p.rows || [];
  if (!Array.isArray(rows) || !rows.length) throw appErr_('No contacts received.');
  if (rows.length > 2500) throw appErr_('Send at most 2,500 contacts per request.');
  const existing = {};
  readTable_('Contacts').forEach(function (x) { if (x.CampaignID === c.CampaignID) existing[normEmail_(x.Email)] = true; });
  const ex = exclusionSets_();
  const res = { added: 0, duplicates: 0, invalid: 0, unsubscribed: 0, hardBounced: 0, invalidSamples: [] };
  const now = nowIso_();
  const add = [];
  let seq = 0;
  const base = Date.now().toString(36).toUpperCase();
  rows.forEach(function (r) {
    const email = normEmail_(r.email);
    if (!isEmail_(email)) { res.invalid++; if (res.invalidSamples.length < 10) res.invalidSamples.push(String(r.email || '(blank)')); return; }
    if (existing[email]) { res.duplicates++; return; }
    if (ex.unsub[email]) { res.unsubscribed++; return; }
    if (ex.hard[email]) { res.hardBounced++; return; }
    existing[email] = true;
    let custom = '';
    if (r.custom && typeof r.custom === 'object' && Object.keys(r.custom).length) custom = JSON.stringify(r.custom).slice(0, 5000);
    add.push({ ContactID: 'CT-' + base + '-' + (seq++).toString(36).toUpperCase() + Utilities.getUuid().slice(0, 4).toUpperCase(),
      CampaignID: c.CampaignID, Email: email, Name: String(r.name || '').trim().slice(0, 200),
      Company: String(r.company || '').trim().slice(0, 200), Phone: String(r.phone || '').trim().slice(0, 40),
      Custom: custom, Status: 'Pending', SentAt: '', BatchID: '', Error: '', UpdatedAt: now, CreatedAt: now, BounceType: '' });
  });
  appendRows_('Contacts', add);
  res.added = add.length;
  if (add.length && c.Status === 'Completed') updateFields_('Campaigns', c._row, { Status: 'In Progress' });
  logActivity_(user, 'CONTACTS_IMPORTED', c.Name + ': +' + res.added + ', dup ' + res.duplicates + ', invalid ' + res.invalid +
    ', excluded ' + (res.unsubscribed + res.hardBounced));
  return res;
}

function contactLite_(x, campNames) {
  return { contactId: x.ContactID, campaignId: x.CampaignID, campaignName: campNames[x.CampaignID] || '', email: x.Email,
    name: x.Name, company: x.Company, phone: x.Phone, status: x.Status, sentAt: x.SentAt, error: x.Error,
    bounceType: x.BounceType, createdAt: x.CreatedAt };
}

function campaignNames_() {
  const rows = readTable_('Campaigns');
  if (campaignNames_._src === rows) return campaignNames_._map;
  const m = {};
  rows.forEach(function (c) { m[c.CampaignID] = c.Name; });
  campaignNames_._src = rows; campaignNames_._map = m;
  return m;
}

function apiListContacts(p, user) {
  const vis = visibleCampaignSet_(user);
  let rows = readTable_('Contacts').filter(function (x) { return canSee_(vis, x.CampaignID); });
  if (p.campaignId) rows = rows.filter(function (x) { return x.CampaignID === p.campaignId; });
  const counts = { All: rows.length };
  rows.forEach(function (x) { counts[x.Status] = (counts[x.Status] || 0) + 1; });
  if (p.status) rows = rows.filter(function (x) { return p.status === 'Bounced' ? !!x.BounceType : x.Status === p.status; });
  if (p.q) {
    const q = String(p.q).toLowerCase();
    rows = rows.filter(function (x) { return (x.Email + ' ' + x.Name + ' ' + x.Company + ' ' + x.Phone).toLowerCase().indexOf(q) >= 0; });
  }
  rows = rows.slice().reverse();
  const names = campaignNames_();
  const page = paginate_(rows, p.page, p.pageSize || 25);
  page.items = page.items.map(function (x) { return contactLite_(x, names); });
  page.counts = counts;
  return page;
}

function apiContactHistory(p, user) {
  const email = normEmail_(p.email);
  if (!email) throw appErr_('Email required.');
  const vis = visibleCampaignSet_(user);
  const names = campaignNames_();
  const contacts = readTable_('Contacts').filter(function (x) { return normEmail_(x.Email) === email && canSee_(vis, x.CampaignID); });
  if (!contacts.length && vis !== null) throw appErr_('Contact not found in your campaigns.', 404);
  return {
    email: email,
    campaigns: contacts.map(function (x) { return contactLite_(x, names); }),
    logs: readTable_('EmailLogs').filter(function (l) { return normEmail_(l.Email) === email && canSee_(vis, l.CampaignID); })
      .reverse().slice(0, 100).map(function (l) { return { at: l.Timestamp, campaignName: names[l.CampaignID] || l.CampaignID, status: l.Status, error: l.Error, batchId: l.BatchID }; }),
    replies: readTable_('Replies').filter(function (r) { return normEmail_(r.FromEmail) === email && canSee_(vis, r.CampaignID); }).map(replyLite_),
    bounces: readTable_('Bounces').filter(function (b) { return normEmail_(b.Email) === email; }).map(bounceLite_),
    unsubscribed: readTable_('Unsubscribes').some(function (u) { return normEmail_(u.Email) === email; })
  };
}

function markUnsubscribed_(email, contactId, campaignId, source, reason) {
  email = normEmail_(email);
  if (!readTable_('Unsubscribes', true).some(function (u) { return normEmail_(u.Email) === email; })) {
    appendRow_('Unsubscribes', { Email: email, ContactID: contactId || '', CampaignID: campaignId || '', Source: source,
      Reason: reason || '', UnsubscribedAt: nowIso_() });
  }
  const s = sh_('Contacts');
  readTable_('Contacts', true).forEach(function (x) {
    if (normEmail_(x.Email) === email && ['Pending', 'Sent', 'Failed'].indexOf(x.Status) >= 0) {
      s.getRange(x._row, CONTACT_COL.Status).setValue('Unsubscribed');
      s.getRange(x._row, CONTACT_COL.UpdatedAt).setValue(nowIso_());
    }
  });
  invalidate_('Contacts');
}

function apiUnsubscribeContact(p, user) {
  const email = normEmail_(p.email);
  if (!isEmail_(email)) throw appErr_('Enter a valid email.');
  markUnsubscribed_(email, '', p.campaignId || '', 'Manual (' + user.Username + ')', p.reason || '');
  logActivity_(user, 'UNSUBSCRIBED', email);
  return { ok: true };
}

function apiResubscribeContact(p, user) {
  const email = normEmail_(p.email);
  deleteRowsWhere_('Unsubscribes', function (u) { return normEmail_(u.Email) === email; });
  const s = sh_('Contacts');
  readTable_('Contacts', true).forEach(function (x) {
    if (normEmail_(x.Email) === email && x.Status === 'Unsubscribed')
      s.getRange(x._row, CONTACT_COL.Status).setValue(x.SentAt ? 'Sent' : 'Pending');
  });
  invalidate_('Contacts');
  logActivity_(user, 'RESUBSCRIBED', email);
  return { ok: true };
}

function apiDeleteContact(p, user) {
  assertNotSending_();
  const x = findBy_('Contacts', 'ContactID', p.contactId);
  if (!x) throw appErr_('Contact not found.', 404);
  if (x.SentAt || x.Status === 'Sending') throw appErr_('This contact has sending history and cannot be deleted. Unsubscribe it instead.');
  deleteRowsWhere_('Contacts', function (r) { return r.ContactID === x.ContactID; });
  logActivity_(user, 'CONTACT_DELETED', x.Email);
  return { ok: true };
}

/* ================= Templates ================= */

function apiListTemplates() {
  const names = userNameMap_();
  return readTable_('Templates').slice().reverse().map(function (t) {
    return { templateId: t.TemplateID, name: t.Name, subject: t.Subject, htmlContent: t.HtmlContent,
      createdBy: t.CreatedBy, createdByName: names[t.CreatedBy] || '', createdAt: t.CreatedAt, updatedAt: t.UpdatedAt };
  });
}

function apiSaveTemplate(p, user) {
  const name = String(p.name || '').trim();
  const html = String(p.htmlContent || '');
  if (!name) throw appErr_('Template name is required.');
  if (!html.trim()) throw appErr_('Template HTML is required.');
  if (html.length > 45000) throw appErr_('Template HTML is too long (max 45,000 characters).');
  if (p.templateId) {
    const t = findBy_('Templates', 'TemplateID', p.templateId);
    if (!t) throw appErr_('Template not found.', 404);
    if (user.Role !== ROLES.ADMIN && t.CreatedBy !== user.UserID) throw appErr_('You can only edit your own templates.', 403);
    updateFields_('Templates', t._row, { Name: name, Subject: String(p.subject || ''), HtmlContent: html, UpdatedAt: nowIso_() });
    logActivity_(user, 'TEMPLATE_UPDATED', name);
    return { templateId: t.TemplateID };
  }
  const id = newId_('TPL');
  appendRow_('Templates', { TemplateID: id, Name: name, Subject: String(p.subject || ''), HtmlContent: html,
    CreatedBy: user.UserID, CreatedAt: nowIso_(), UpdatedAt: nowIso_() });
  logActivity_(user, 'TEMPLATE_CREATED', name);
  return { templateId: id };
}

function apiDeleteTemplate(p, user) {
  const t = findBy_('Templates', 'TemplateID', p.templateId);
  if (!t) throw appErr_('Template not found.', 404);
  if (user.Role !== ROLES.ADMIN && t.CreatedBy !== user.UserID) throw appErr_('You can only delete your own templates.', 403);
  deleteRowsWhere_('Templates', function (r) { return r.TemplateID === t.TemplateID; });
  logActivity_(user, 'TEMPLATE_DELETED', t.Name);
  return { ok: true };
}

/* ================= Replies / bounces / unsubscribes ================= */

function replyLite_(r) {
  return { replyId: r.ReplyID, threadId: r.ThreadID, campaignId: r.CampaignID, campaignName: campaignNames_()[r.CampaignID] || '',
    from: r.FromEmail, to: r.ToEmail, subject: r.Subject, snippet: String(r.Body || '').replace(/\s+/g, ' ').slice(0, 160),
    receivedAt: r.ReceivedAt, read: r.Read === 'true' };
}

function apiListReplies(p, user) {
  const vis = visibleCampaignSet_(user);
  let rows = readTable_('Replies').filter(function (r) { return canSee_(vis, r.CampaignID); });
  if (p.campaignId) rows = rows.filter(function (r) { return r.CampaignID === p.campaignId; });
  if (p.unread) rows = rows.filter(function (r) { return r.Read !== 'true'; });
  if (p.q) {
    const q = String(p.q).toLowerCase();
    rows = rows.filter(function (r) { return (r.FromEmail + ' ' + r.Subject + ' ' + r.Body).toLowerCase().indexOf(q) >= 0; });
  }
  rows.sort(function (a, b) { return (b.ReceivedAt > a.ReceivedAt) ? 1 : -1; });
  const page = paginate_(rows, p.page, p.pageSize || 25);
  page.items = page.items.map(replyLite_);
  page.lastSyncAt = getSettings_().lastSyncAt;
  return page;
}

function apiGetReply(p, user) {
  const r = findBy_('Replies', 'ReplyID', p.replyId);
  if (!r) throw appErr_('Reply not found.', 404);
  if (!canSee_(visibleCampaignSet_(user), r.CampaignID)) throw appErr_('You do not have access to this reply.', 403);
  if (r.Read !== 'true' && user.Role !== ROLES.VIEWER) {
    withWriteLock_(function () { updateFields_('Replies', r._row, { Read: 'true' }); });
  }
  const out = replyLite_(r);
  out.body = r.Body;
  out.thread = [];
  out.threadError = '';
  try {
    const th = GmailApp.getThreadById(r.ThreadID);
    if (th) {
      const me = Session.getEffectiveUser().getEmail().toLowerCase();
      out.thread = th.getMessages().map(function (m) {
        const from = m.getFrom();
        return { from: from, to: m.getTo(), cc: m.getCc(), date: m.getDate().toISOString(), subject: m.getSubject(),
          body: String(m.getPlainBody() || '').slice(0, 20000), fromMe: from.toLowerCase().indexOf(me) >= 0 };
      });
    }
  } catch (e) { out.threadError = 'Could not load the Gmail thread: ' + e.message; }
  out.gmailUrl = 'https://mail.google.com/mail/#all/' + r.ThreadID;
  return out;
}

function bounceLite_(b) {
  return { bounceId: b.BounceID, email: b.Email, campaignId: b.CampaignID, campaignName: campaignNames_()[b.CampaignID] || '',
    type: b.Type, reason: b.Reason, bouncedAt: b.BouncedAt };
}

/** One row per contact: a delay notice followed by a failure notice is still one bounce. Hard wins, then the latest. */
function uniqueBounces_(rows) {
  const best = {};
  rows.forEach(function (b) {
    const k = b.ContactID || (b.CampaignID + '|' + normEmail_(b.Email));
    const x = best[k];
    if (!x || (b.Type === 'Hard' && x.Type !== 'Hard') || (b.Type === x.Type && b.BouncedAt > x.BouncedAt)) best[k] = b;
  });
  return Object.keys(best).map(function (k) { return best[k]; });
}

function apiListBounces(p, user) {
  const vis = visibleCampaignSet_(user);
  let rows = uniqueBounces_(readTable_('Bounces').filter(function (b) { return canSee_(vis, b.CampaignID); }));
  if (p.type) rows = rows.filter(function (b) { return b.Type === p.type; });
  if (p.q) {
    const q = String(p.q).toLowerCase();
    rows = rows.filter(function (b) { return (b.Email + ' ' + b.Reason).toLowerCase().indexOf(q) >= 0; });
  }
  rows.sort(function (a, b) { return (b.BouncedAt > a.BouncedAt) ? 1 : -1; });
  const counts = { Hard: 0, Soft: 0 };
  rows.forEach(function (b) { counts[b.Type] = (counts[b.Type] || 0) + 1; });
  const page = paginate_(rows, p.page, p.pageSize || 25);
  page.items = page.items.map(bounceLite_);
  page.lastSyncAt = getSettings_().lastSyncAt;
  page.counts = counts;
  return page;
}

function apiListUnsubscribes(p, user) {
  const vis = visibleCampaignSet_(user);
  const names = campaignNames_();
  let rows = readTable_('Unsubscribes').filter(function (u) { return vis === null || canSee_(vis, u.CampaignID); }).slice().reverse();
  if (p.q) rows = rows.filter(function (u) { return u.Email.indexOf(String(p.q).toLowerCase()) >= 0; });
  const page = paginate_(rows, p.page, p.pageSize || 25);
  page.items = page.items.map(function (u) {
    return { email: u.Email, campaignName: names[u.CampaignID] || '', source: u.Source, reason: u.Reason, at: u.UnsubscribedAt };
  });
  return page;
}

/* ================= Sending history ================= */

function batchLite_(b, names) {
  return { batchId: b.BatchID, campaignId: b.CampaignID, startedAt: b.StartedAt, endedAt: b.EndedAt,
    requested: num_(b.Requested), sent: num_(b.Sent), failed: num_(b.Failed), skipped: num_(b.Skipped),
    stopReason: b.StopReason, sentBy: names[b.SentBy] || b.SentBy, quotaBefore: b.QuotaBefore, quotaAfter: b.QuotaAfter };
}

function apiSendingHistory(p, user) {
  const vis = visibleCampaignSet_(user);
  const names = userNameMap_();
  const cn = campaignNames_();
  let rows = readTable_('Batches').filter(function (b) { return canSee_(vis, b.CampaignID); });
  if (p.campaignId) rows = rows.filter(function (b) { return b.CampaignID === p.campaignId; });
  rows = rows.slice().reverse();
  const page = paginate_(rows, p.page, p.pageSize || 25);
  page.items = page.items.map(function (b) { const o = batchLite_(b, names); o.campaignName = cn[b.CampaignID] || ''; return o; });
  return page;
}

function apiBatchLogs(p, user) {
  const b = findBy_('Batches', 'BatchID', p.batchId);
  if (!b) throw appErr_('Batch not found.', 404);
  if (!canSee_(visibleCampaignSet_(user), b.CampaignID)) throw appErr_('No access.', 403);
  let rows = readTable_('EmailLogs').filter(function (l) { return l.BatchID === b.BatchID; });
  if (p.status) rows = rows.filter(function (l) { return l.Status === p.status; });
  const page = paginate_(rows, p.page, p.pageSize || 50);
  page.items = page.items.map(function (l) { return { email: l.Email, status: l.Status, error: l.Error, at: l.Timestamp }; });
  return page;
}

/* ================= Users helper & settings ================= */

function apiListManagers() {
  return readTable_('Users').filter(function (u) { return u.Status === 'Active' && u.Role !== ROLES.VIEWER; })
    .map(function (u) { return { userId: u.UserID, name: u.Name || u.Username, role: u.Role }; });
}

function apiGetSettings() {
  const st = getSettings_();
  let aliases = [], account = '';
  try { aliases = GmailApp.getAliases(); } catch (e) { }
  try { account = Session.getEffectiveUser().getEmail(); } catch (e) { }
  let webAppUrl = st.webAppUrl;
  try { if (!webAppUrl) webAppUrl = ScriptApp.getService().getUrl(); } catch (e) { }
  const trig = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'scheduledSync'; });
  return { settings: st, account: account, aliases: aliases, webAppUrl: webAppUrl, syncTriggerInstalled: trig, quota: getQuota_() };
}

function apiSaveSettings(p, user) {
  const s = p.settings || {};
  const allowed = ['appName', 'gmailDailyQuota', 'appDailyCap', 'defaultBatchSize', 'defaultSenderName', 'defaultReplyTo',
    'fromAlias', 'sessionHours', 'syncDays', 'autoUnsubscribeFooter', 'companyAddress', 'maxSendSeconds', 'webAppUrl'];
  const q = num_(s.gmailDailyQuota, 1500), cap = num_(s.appDailyCap, 1200), batch = num_(s.defaultBatchSize, 1200);
  if (q < 1 || q > 2000) throw appErr_('Gmail daily quota must be between 1 and 2,000.');
  if (cap < 1 || cap > q) throw appErr_('MailBaaz daily cap must be between 1 and the Gmail quota (' + q + ').');
  if (batch < 1 || batch > cap) throw appErr_('Default batch size must be between 1 and the daily cap (' + cap + ').');
  if (s.defaultReplyTo && !isEmail_(s.defaultReplyTo)) throw appErr_('Default Reply-To must be a valid email.');
  const h = num_(s.sessionHours, 8);
  if (h < 1 || h > 72) throw appErr_('Session length must be 1–72 hours.');
  if (s.fromAlias) {
    let aliases = [];
    try { aliases = GmailApp.getAliases(); } catch (e) { }
    if (aliases.indexOf(s.fromAlias) < 0) throw appErr_('That From alias is not configured in the central Gmail account.');
  }
  allowed.forEach(function (k) { if (s[k] !== undefined) setSetting_(k, String(s[k])); });
  logActivity_(user, 'SETTINGS_SAVED', JSON.stringify(s));
  return apiGetSettings();
}

function apiInstallSyncTrigger(p, user) {
  apiRemoveSyncTrigger();
  ScriptApp.newTrigger('scheduledSync').timeBased().everyMinutes(15).create();
  logActivity_(user, 'SYNC_TRIGGER_ON', 'Reply/bounce sync every 15 minutes');
  return { installed: true };
}

function apiRemoveSyncTrigger(p, user) {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'scheduledSync') ScriptApp.deleteTrigger(t); });
  if (user) logActivity_(user, 'SYNC_TRIGGER_OFF', 'Automatic sync disabled');
  return { installed: false };
}

/* ---------- Sending.gs ---------- */
// Manual batch sending, quota checks, unsubscribe

const SEND_MUTEX_KEY = 'SEND_MUTEX';
const SEND_MUTEX_TTL = 7 * 60 * 1000;
// Contacts saved to the sheet together. Bigger = faster, but a crash leaves up to this many contacts "unconfirmed".
const SEND_CHUNK = 10;

function acquireSendMutex_(user, campaignId) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw appErr_('Server is busy. Please try again in a few seconds.', 409);
  try {
    const props = PropertiesService.getScriptProperties();
    const v = props.getProperty(SEND_MUTEX_KEY);
    if (v) {
      const parts = v.split('|');
      if (Date.now() - Number(parts[0]) < SEND_MUTEX_TTL)
        throw appErr_('A batch is already being sent by ' + (parts[1] || 'another admin') + '. Please wait for it to finish.', 409);
    }
    props.setProperty(SEND_MUTEX_KEY, Date.now() + '|' + user.Username + '|' + campaignId);
  } finally { lock.releaseLock(); }
}

function releaseSendMutex_() { PropertiesService.getScriptProperties().deleteProperty(SEND_MUTEX_KEY); }

function assertNotSending_() {
  const v = PropertiesService.getScriptProperties().getProperty(SEND_MUTEX_KEY);
  if (v && Date.now() - Number(v.split('|')[0]) < SEND_MUTEX_TTL)
    throw appErr_('A batch is being sent right now. Try again when it finishes.', 409);
}

const LIMIT_MESSAGES = {
  title: 'Daily Sending Limit Reached',
  line1: "You have completed today's sending quota.",
  line2: 'Your remaining contacts will be available for sending after quota replenishment.'
};

function apiSendBatch(p, user) {
  acquireSendMutex_(user, p.campaignId);
  try { return sendBatchLocked_(p, user); }
  finally { releaseSendMutex_(); }
}

function sendBatchLocked_(p, user) {
  const started = Date.now();
  const st = getSettings_();
  const camp = getCampaignOr404_(p.campaignId);
  if (['Approved', 'In Progress', 'Paused'].indexOf(camp.Status) < 0)
    throw appErr_('This campaign is "' + camp.Status + '". Only approved campaigns can be sent.');

  const quota = getQuota_();
  if (quota.quotaError) throw appErr_('Could not read the Gmail quota: ' + quota.quotaError);
  if (quota.remaining <= 0) return { limitReached: true, messages: LIMIT_MESSAGES, quota: quota, sent: 0 };

  const contacts = readTable_('Contacts', true);
  const mine = contacts.filter(function (c) { return c.CampaignID === camp.CampaignID; });
  const today = todayStr_();
  const sentToday = mine.filter(function (c) { return c.SentAt && dateStr_(c.SentAt) === today; }).length;
  const target = num_(camp.DailyTarget, st.appDailyCap) || st.appDailyCap;
  const targetLeft = Math.max(0, target - sentToday);
  if (targetLeft <= 0) return { targetReached: true, sent: 0, quota: quota,
    message: 'This campaign already reached its daily sending target of ' + target + ' today.' };

  const requested = Math.max(1, Math.min(num_(p.batchSize, st.defaultBatchSize) || st.defaultBatchSize, st.appDailyCap));
  const limit = Math.min(requested, quota.remaining, targetLeft);

  const pending = mine.filter(function (c) { return c.Status === 'Pending'; });
  if (!pending.length) {
    const unconfirmed = mine.some(function (c) { return c.Status === 'Sending'; });
    if (!unconfirmed && camp.Status !== 'Completed') updateFields_('Campaigns', camp._row, { Status: 'Completed', UpdatedAt: nowIso_() });
    return { sent: 0, nothingPending: true, quota: quota, message: 'No pending contacts left in this campaign.' };
  }

  const ex = exclusionSets_();
  const alreadySent = {};
  mine.forEach(function (c) { if (c.SentAt || c.Status === 'Sending') alreadySent[normEmail_(c.Email)] = true; });

  const sheet = sh_('Contacts');
  const batchId = newId_('BAT');
  const unsubBase = unsubscribeBaseUrl_(st);
  const opts0 = { name: camp.SenderName || st.defaultSenderName };
  if (camp.ReplyTo || st.defaultReplyTo) opts0.replyTo = camp.ReplyTo || st.defaultReplyTo;
  if (st.fromAlias) opts0.from = st.fromAlias;
  const maxMs = st.maxSendSeconds * 1000;

  let sent = 0, failed = 0, skipped = 0, processed = 0, stopReason = 'Batch complete';
  let logs = [];
  const startIso = nowIso_();

  let writes = [];
  function write(c, status, sentAt, err) {
    writes.push({ row: c._row, vals: [status, sentAt, batchId, cell_(err), nowIso_()] });
  }
  /** Saves queued contact rows, one sheet call per block of neighbouring rows. */
  function flushWrites() {
    const w = writes.sort(function (a, b) { return a.row - b.row; });
    writes = [];
    for (let a = 0, b; a < w.length; a = b) {
      for (b = a + 1; b < w.length && w[b].row === w[b - 1].row + 1; b++) { }
      sheet.getRange(w[a].row, CONTACT_COL.Status, b - a, 5).setValues(w.slice(a, b).map(function (x) { return x.vals; }));
    }
  }
  function log(c, status, err) {
    logs.push({ LogID: newId_('LOG'), BatchID: batchId, CampaignID: camp.CampaignID, ContactID: c.ContactID,
      Email: c.Email, Status: status, Error: err || '', Timestamp: nowIso_(), SentBy: user.UserID });
  }
  function flushLogs() {
    if (!logs.length) return;
    const chunk = logs; logs = [];
    withWriteLock_(function () { appendRows_('EmailLogs', chunk); });
  }

  const TIME_LIMIT = 'Time limit (click Send Next Batch again to continue)';
  let i = 0, stopped = false, quotaCheckAt = 50;
  while (i < pending.length && !stopped) {
    if (sent >= limit) { stopReason = 'Batch size reached'; break; }
    if (Date.now() - started > maxMs) { stopReason = TIME_LIMIT; break; }
    if (sent >= quotaCheckAt) {
      quotaCheckAt = sent + 50;
      let r = 0;
      try { r = MailApp.getRemainingDailyQuota(); } catch (e) { }
      if (r <= 0) { stopReason = 'Gmail quota exhausted'; break; }
    }

    // 1) pick the next few contacts, leaving out anyone who must not be emailed
    const chunk = [];
    while (i < pending.length && chunk.length < SEND_CHUNK && sent + chunk.length < limit) {
      const c = pending[i++];
      const email = normEmail_(c.Email);
      processed++;
      if (ex.unsub[email]) { write(c, 'Unsubscribed', '', 'Excluded: unsubscribed'); skipped++; continue; }
      if (ex.hard[email]) { write(c, 'Failed', '', 'Excluded: previous hard bounce'); skipped++; continue; }
      if (!isEmail_(email)) { write(c, 'Failed', '', 'Invalid email address'); failed++; log(c, 'Failed', 'Invalid email'); continue; }
      if (alreadySent[email]) { write(c, 'Failed', '', 'Duplicate address in campaign – not sent'); skipped++; continue; }
      alreadySent[email] = true;
      chunk.push(c);
    }

    // 2) mark them in-flight and make sure it's persisted before sending
    chunk.forEach(function (c) { write(c, 'Sending', '', ''); });
    flushWrites();
    SpreadsheetApp.flush();

    // 3) send, then save the results together
    try {
      for (let j = 0; j < chunk.length; j++) {
        const c = chunk[j];
        let stopNow = Date.now() - started > maxMs ? TIME_LIMIT : '';
        if (!stopNow) {
          try {
            const unsubUrl = unsubBase ? unsubBase + '?action=unsubscribe&c=' + encodeURIComponent(c.ContactID) + '&t=' + unsubToken_(c.ContactID) : '';
            const html = renderEmail_(camp.HtmlContent, c, unsubUrl, st, true);
            const opts = {}; Object.keys(opts0).forEach(function (k) { opts[k] = opts0[k]; });
            opts.htmlBody = html;
            GmailApp.sendEmail(c.Email, renderText_(camp.Subject, c, unsubUrl), htmlToText_(html), opts);
            write(c, 'Sent', nowIso_(), '');
            sent++;
            log(c, 'Sent', '');
          } catch (err) {
            const msg = String(err && err.message || err);
            if (/too many times|quota|limit exceeded|rate limit/i.test(msg)) stopNow = 'Gmail quota / rate limit reached';
            else {
              write(c, 'Failed', '', msg.slice(0, 500));
              failed++;
              log(c, 'Failed', msg.slice(0, 500));
            }
          }
        }
        if (stopNow) {   // nothing went out for this one and the rest → safe to send later
          chunk.slice(j).forEach(function (x) { write(x, 'Pending', '', ''); processed--; });
          stopReason = stopNow;
          stopped = true;
          break;
        }
      }
    } finally { flushWrites(); }
    if (logs.length >= 100) flushLogs();
  }
  SpreadsheetApp.flush();
  flushLogs();
  invalidate_('Contacts');

  let quotaAfter = 0;
  try { quotaAfter = MailApp.getRemainingDailyQuota(); } catch (e) { }
  const pendingLeft = pending.length - processed;
  const unconfirmedLeft = readTable_('Contacts', true).filter(function (c) { return c.CampaignID === camp.CampaignID && c.Status === 'Sending'; }).length;

  withWriteLock_(function () {
    // daily usage
    invalidate_('DailyUsage');
    const u = usageMap_()[today];
    if (u) updateFields_('DailyUsage', u._row, { Sent: u.sent + sent, Failed: u.failed + failed, Batches: u.batches + 1, UpdatedAt: nowIso_() });
    else appendRow_('DailyUsage', { Date: today, Sent: sent, Failed: failed, Batches: 1, UpdatedAt: nowIso_() });
    // batch record
    appendRow_('Batches', { BatchID: batchId, CampaignID: camp.CampaignID, StartedAt: startIso, EndedAt: nowIso_(),
      Requested: requested, Sent: sent, Failed: failed, Skipped: skipped, StopReason: stopReason, SentBy: user.UserID,
      QuotaBefore: quota.gmailRemaining, QuotaAfter: quotaAfter });
    // campaign state
    invalidate_('Campaigns');
    const fresh = findBy_('Campaigns', 'CampaignID', camp.CampaignID);
    const status = (pendingLeft <= 0 && unconfirmedLeft === 0) ? 'Completed' : 'In Progress';
    updateFields_('Campaigns', fresh._row, { Status: status, LastSentAt: sent ? nowIso_() : fresh.LastSentAt, UpdatedAt: nowIso_() });
  });
  logActivity_(user, 'BATCH_SENT', camp.Name + ': sent ' + sent + ', failed ' + failed + ', skipped ' + skipped + ' - ' + stopReason);

  const q2 = getQuota_();
  const out = { batchId: batchId, sent: sent, failed: failed, skipped: skipped, stopReason: stopReason,
    pendingLeft: pendingLeft, unconfirmed: unconfirmedLeft, quota: q2, seconds: Math.round((Date.now() - started) / 1000) };
  if (q2.remaining <= 0) { out.limitReached = true; out.messages = LIMIT_MESSAGES; }
  return out;
}

/** Admin-only test email using the first pending contact (or sample data) for merge fields. */
function apiSendTest(p, user) {
  const camp = getCampaignOr404_(p.campaignId);
  const to = normEmail_(p.to);
  if (!isEmail_(to)) throw appErr_('Enter a valid test email address.');
  const q = getQuota_();
  if (q.gmailRemaining <= 0) throw appErr_(LIMIT_MESSAGES.title + '. ' + LIMIT_MESSAGES.line1);
  const st = getSettings_();
  const sample = readTable_('Contacts').filter(function (c) { return c.CampaignID === camp.CampaignID; })[0] ||
    { ContactID: 'TEST', Email: to, Name: 'Test Contact', Company: 'Test Company', Phone: '', Custom: '' };
  const html = renderEmail_(camp.HtmlContent, sample, '#unsubscribe-test', st, true);
  const opts = { name: camp.SenderName || st.defaultSenderName, htmlBody: html };
  if (camp.ReplyTo || st.defaultReplyTo) opts.replyTo = camp.ReplyTo || st.defaultReplyTo;
  if (st.fromAlias) opts.from = st.fromAlias;
  GmailApp.sendEmail(to, '[TEST] ' + renderText_(camp.Subject, sample, ''), htmlToText_(html), opts);
  logActivity_(user, 'TEST_SENT', camp.Name + ' → ' + to);
  return { ok: true, quota: getQuota_() };
}

/* ================= Rendering ================= */

/** {{field}} or {{field|fallback}} - fallback is used when the contact has no value. */
const MERGE_RE = /\{\{\s*([\w.-]+)\s*(?:\|([^}]*))?\}\}/g;

function mergeValues_(c, unsubUrl) {
  const v = { email: c.Email || '', name: c.Name || '', first_name: String(c.Name || '').split(/\s+/)[0] || '',
    company: c.Company || '', phone: c.Phone || '', unsubscribe_url: unsubUrl || '' };
  if (c.Custom) { try { const o = JSON.parse(c.Custom); Object.keys(o).forEach(function (k) { v[String(k).toLowerCase()] = o[k]; }); } catch (e) { } }
  return v;
}

function escHtml_(s) {
  return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderText_(tpl, c, unsubUrl) {
  const v = mergeValues_(c, unsubUrl);
  return String(tpl || '').replace(MERGE_RE, function (m, k, fb) {
    const x = v[k.toLowerCase()];
    return (x === undefined || x === null || String(x).trim() === '') ? (fb || '').trim() : String(x);
  });
}

function renderEmail_(tpl, c, unsubUrl, st, addFooter) {
  const v = mergeValues_(c, unsubUrl);
  let html = String(tpl || '').replace(MERGE_RE, function (m, k, fb) {
    const key = k.toLowerCase();
    let x = v[key];
    if (x === undefined || x === null || String(x).trim() === '') x = (fb || '').trim();
    return key === 'unsubscribe_url' ? String(x) : escHtml_(x);
  });
  if (addFooter && st.autoUnsubscribeFooter && unsubUrl && String(tpl).indexOf('unsubscribe_url') < 0) {
    html += '<div style="margin-top:24px;padding-top:12px;border-top:1px solid #e5e7eb;font:12px Arial,sans-serif;color:#6b7280;text-align:center">' +
      escHtml_(st.companyAddress || '') + '<br>Don\'t want these emails? <a href="' + unsubUrl + '" style="color:#6b7280">Unsubscribe</a></div>';
  }
  return html;
}

function htmlToText_(html) {
  return String(html || '')
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h\d|li|tr)>/gi, '\n')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
    .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/\n{3,}/g, '\n\n').trim();
}

/* ================= Unsubscribe ================= */

function unsubscribeBaseUrl_(st) {
  if (st.webAppUrl) return st.webAppUrl;
  try { return ScriptApp.getService().getUrl(); } catch (e) { return ''; }
}

function unsubToken_(contactId) { return sign_('unsub|' + contactId).slice(0, 24); }

function unsubscribePage_(cid, t) {
  const valid = cid && t && safeEqual_(unsubToken_(cid), t);
  const st = getSettings_();
  const body = valid
    ? '<h2>Unsubscribe</h2><p>Click the button below to stop receiving emails from ' + escHtml_(st.appName.replace('MailBaaz', '').trim() || 'us') + '.</p>' +
      '<button id="b" onclick="go()">Unsubscribe me</button><p id="m"></p>' +
      '<script>function go(){var b=document.getElementById("b");b.disabled=true;b.textContent="Please wait…";' +
      'google.script.run.withSuccessHandler(function(r){document.getElementById("m").textContent=r;b.style.display="none";})' +
      '.withFailureHandler(function(e){document.getElementById("m").textContent="Something went wrong. Please try again.";b.disabled=false;b.textContent="Unsubscribe me";})' +
      '.confirmUnsubscribe(' + JSON.stringify(String(cid)) + ',' + JSON.stringify(String(t)) + ');}</script>'
    : '<h2>Invalid link</h2><p>This unsubscribe link is not valid or has expired.</p>';
  const html = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>' +
    'body{font-family:Arial,sans-serif;background:#f4f7f5;display:flex;justify-content:center;padding:60px 16px;margin:0}' +
    '.c{background:#fff;max-width:420px;width:100%;padding:32px;border-radius:14px;box-shadow:0 6px 24px rgba(0,0,0,.08);text-align:center}' +
    'h2{color:#0b3d2e;margin-top:0}button{background:#16a34a;color:#fff;border:0;padding:12px 22px;border-radius:8px;font-size:15px;cursor:pointer}' +
    'p{color:#4b5563;line-height:1.5}</style></head><body><div class="c">' + body + '</div></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle('Unsubscribe').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/** Called from the unsubscribe page via google.script.run (button click - mail scanners can't trigger it). */
function confirmUnsubscribe(cid, t) {
  if (!cid || !t || !safeEqual_(unsubToken_(String(cid)), String(t))) throw new Error('Invalid link');
  return withWriteLock_(function () {
    const c = findBy_('Contacts', 'ContactID', String(cid));
    if (!c) return 'You have been unsubscribed.';
    markUnsubscribed_(c.Email, c.ContactID, c.CampaignID, 'Unsubscribe link', '');
    logActivity_(null, 'UNSUBSCRIBE_LINK', c.Email);
    return 'You have been unsubscribed. You will not receive further emails from us.';
  });
}

/* ---------- Sync.gs ---------- */
// Reply and bounce sync from the central mailbox

function apiSyncMailbox(p, user) {
  const r = syncMailbox_();
  logActivity_(user, 'MAILBOX_SYNC', 'New replies ' + r.newReplies + ', new bounces ' + r.newBounces);
  return r;
}

function scheduledSync() {
  try { syncMailbox_(); } catch (e) { console.error('scheduledSync: ' + (e.stack || e)); }
}

function parseEmail_(s) {
  const m = String(s || '').match(/<([^>]+)>/);
  return normEmail_(m ? m[1] : s);
}

function classifyBounce_(text) {
  const t = String(text || '');
  const code = t.match(/\b([245])\.\d{1,3}\.\d{1,3}\b/);
  if (code) return code[1] === '5' ? 'Hard' : 'Soft';
  if (/\b55[0-4]\b/.test(t)) return 'Hard';
  if (/(does not exist|user unknown|no such user|address not found|unknown user|recipient address rejected|invalid recipient|couldn'?t be found|mailbox unavailable|account (has been )?disabled)/i.test(t)) return 'Hard';
  return 'Soft';
}

function bounceReason_(text) {
  const lines = String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
  const hit = lines.filter(function (l) {
    return /(\b[45]\.\d{1,3}\.\d{1,3}\b|\b5\d\d\b|\b4\d\d\b|response from the remote server|address not found|does not exist|mailbox|user unknown|rejected|quota|temporar)/i.test(l);
  });
  return (hit.slice(0, 3).join(' | ') || lines.slice(0, 3).join(' ')).slice(0, 500);
}

/**
 * True when a message is clearly older than our email. SentAt is saved just after Gmail accepts the email and
 * Gmail dates have no milliseconds, so an instant bounce can look slightly older than the send. Allow 10 minutes.
 */
function beforeSend_(date, sentAt) {
  return date.getTime() < new Date(sentAt).getTime() - 10 * 60 * 1000;
}

/** Addresses we emailed that this failure notice is about: header first, then the text, then the raw message. */
function bouncedAddresses_(m, body, sentMap, mine) {
  const EMAIL = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  function pick(text) {
    const out = {};
    (String(text || '').match(EMAIL) || []).map(normEmail_).forEach(function (e) { if (sentMap[e] && !mine[e]) out[e] = true; });
    return out;
  }
  let hdr = '';
  try { hdr = m.getHeader('X-Failed-Recipients') || ''; } catch (e) { }
  let found = pick(hdr);
  if (!Object.keys(found).length) found = pick(body);
  if (!Object.keys(found).length) {
    let raw = '';
    try { raw = String(m.getRawContent() || '').slice(0, 200000); } catch (e) { }
    found = pick((raw.match(/^(?:Final-Recipient|Original-Recipient|X-Failed-Recipients|To)[ \t]*:.*(?:\r?\n[ \t].*)*/gim) || []).join('\n'));
  }
  return found;
}

function syncMailbox_() {
  const cache = CacheService.getScriptCache();
  if (cache.get('sync_running')) throw appErr_('A mailbox sync is already running. Please wait a minute.', 409);
  cache.put('sync_running', '1', 300);
  try {
    const st = getSettings_();
    const days = Math.max(1, Math.min(60, st.syncDays));
    const me = Session.getEffectiveUser().getEmail().toLowerCase();
    const mine = {}; mine[me] = true;
    try { GmailApp.getAliases().forEach(function (a) { mine[a.toLowerCase()] = true; }); } catch (e) { }

    // address → most recent contact we actually emailed
    const sentMap = {};
    readTable_('Contacts', true).forEach(function (c) {
      if (!c.SentAt) return;
      const e = normEmail_(c.Email);
      if (!sentMap[e] || c.SentAt > sentMap[e].SentAt) sentMap[e] = c;
    });
    if (!Object.keys(sentMap).length) {
      withWriteLock_(function () { setSetting_('lastSyncAt', nowIso_()); });
      return { newReplies: 0, newBounces: 0, scanned: 0, message: 'Nothing has been sent yet.' };
    }

    const seenReply = {}, seenBounce = {}, seenBounceMsg = {};
    readTable_('Replies', true).forEach(function (r) { seenReply[r.MessageID] = true; });
    readTable_('Bounces', true).forEach(function (b) { seenBounce[b.MessageID + '|' + normEmail_(b.Email)] = true; seenBounceMsg[b.MessageID] = true; });

    const newReplies = [], newBounces = [];
    let scanned = 0;
    // stop reading in time to save what was found (Apps Script kills a run at 6 minutes)
    const syncStarted = Date.now();
    function outOfTime() { return Date.now() - syncStarted > 240000; }
    const now = nowIso_();

    // ---- Bounces
    const bq = 'newer_than:' + days + 'd (from:mailer-daemon OR from:postmaster OR subject:"Delivery Status Notification" ' +
      'OR subject:Undeliverable OR subject:"Mail delivery failed" OR subject:"Undelivered Mail")';
    for (let start = 0; start < 1000 && !outOfTime(); start += 100) {
      const threads = GmailApp.search(bq, start, 100);
      const msgs = threads.length ? GmailApp.getMessagesForThreads(threads) : [];
      threads.forEach(function (th, ti) {
        if (outOfTime()) return;
        msgs[ti].forEach(function (m) {
          scanned++;
          if (seenBounceMsg[m.getId()]) return;         // already recorded
          const fromRaw = String(m.getFrom()).toLowerCase();
          const subj = String(m.getSubject() || '');
          const isDsn = /mailer-daemon|postmaster/.test(fromRaw) ||
            /(delivery status notification|undeliverable|mail delivery failed|undelivered mail|returned mail)/i.test(subj);
          if (!isDsn) return;
          const body = String(m.getPlainBody() || '');
          const uniq = bouncedAddresses_(m, body, sentMap, mine);
          const when = m.getDate().toISOString();
          Object.keys(uniq).forEach(function (e) {
            const key = m.getId() + '|' + e;
            if (seenBounce[key]) return;
            const c = sentMap[e];
            if (beforeSend_(m.getDate(), c.SentAt)) return;
            seenBounce[key] = true;
            newBounces.push({ BounceID: newId_('BNC'), MessageID: m.getId(), Email: e, CampaignID: c.CampaignID,
              ContactID: c.ContactID, Type: classifyBounce_(body), Reason: bounceReason_(body), BouncedAt: when, SyncedAt: now });
          });
        });
      });
      if (threads.length < 100) break;
    }

    // ---- Replies
    const rq = 'in:inbox newer_than:' + days + 'd -from:me -from:mailer-daemon -from:postmaster';
    for (let start = 0; start < 300 && !outOfTime(); start += 100) {
      const threads = GmailApp.search(rq, start, 100);
      const msgs = threads.length ? GmailApp.getMessagesForThreads(threads) : [];
      threads.forEach(function (th, ti) {
        if (outOfTime()) return;
        msgs[ti].forEach(function (m) {
          scanned++;
          const id = m.getId();
          if (seenReply[id]) return;
          const from = parseEmail_(m.getFrom());
          if (mine[from]) return;
          const c = sentMap[from];
          if (!c) return;
          const when = m.getDate();
          if (beforeSend_(when, c.SentAt)) return;   // older than our email → not a reply to us
          seenReply[id] = true;
          newReplies.push({ ReplyID: newId_('RPL'), MessageID: id, ThreadID: th.getId(), CampaignID: c.CampaignID,
            ContactID: c.ContactID, FromEmail: from, ToEmail: parseEmail_(m.getTo()) || me, Subject: m.getSubject(),
            Body: String(m.getPlainBody() || '').slice(0, 40000), ReceivedAt: when.toISOString(), SyncedAt: now, Read: 'false' });
        });
      });
      if (threads.length < 100) break;
    }

    // ---- Persist
    withWriteLock_(function () {
      appendRows_('Replies', newReplies);
      appendRows_('Bounces', newBounces);
      if (newReplies.length || newBounces.length) {
        const rowsById = {};
        readTable_('Contacts', true).forEach(function (c) { rowsById[c.ContactID] = c; });
        const s = sh_('Contacts');
        newReplies.forEach(function (r) {
          const c = rowsById[r.ContactID];
          if (c && (c.Status === 'Sent' || c.Status === 'Sending')) {
            s.getRange(c._row, CONTACT_COL.Status).setValue('Replied');
            s.getRange(c._row, CONTACT_COL.UpdatedAt).setValue(now);
            c.Status = 'Replied';
          }
        });
        newBounces.forEach(function (b) {
          const c = rowsById[b.ContactID];
          if (!c) return;
          if (b.Type === 'Hard') {
            if (c.Status !== 'Unsubscribed' && c.Status !== 'Replied') s.getRange(c._row, CONTACT_COL.Status).setValue('Bounced');
            s.getRange(c._row, CONTACT_COL.BounceType).setValue('Hard');
            c.BounceType = 'Hard';
          } else if (c.BounceType !== 'Hard') {
            s.getRange(c._row, CONTACT_COL.BounceType).setValue('Soft');
            c.BounceType = 'Soft';
          }
          s.getRange(c._row, CONTACT_COL.UpdatedAt).setValue(now);
        });
        invalidate_('Contacts');
      }
      setSetting_('lastSyncAt', now);
    });

    return { newReplies: newReplies.length, newBounces: newBounces.length,
      hardBounces: newBounces.filter(function (b) { return b.Type === 'Hard'; }).length, scanned: scanned, syncedAt: now };
  } finally {
    cache.remove('sync_running');
  }
}

/* ---------- Setup.gs ---------- */
// Sheet menu: database setup and admin creation

function onOpen() {
  SpreadsheetApp.getUi().createMenu('MailBaaz')
    .addItem('1. Setup / Repair Database', 'setupDatabase')
    .addItem('2. Create Admin User', 'createAdminPrompt')
    .addSeparator()
    .addItem('Show API status', 'showStatus')
    .addItem('Clear stuck send lock', 'clearSendLock')
    .addToUi();
}

function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getScriptProperties();
  props.setProperty('SPREADSHEET_ID', ss.getId());
  if (!props.getProperty('TOKEN_SECRET')) props.setProperty('TOKEN_SECRET', Utilities.getUuid() + Utilities.getUuid());
  if (!props.getProperty('PEPPER')) props.setProperty('PEPPER', Utilities.getUuid() + Utilities.getUuid());

  Object.keys(SHEETS).forEach(function (name) {
    let s = ss.getSheetByName(name);
    if (!s) s = ss.insertSheet(name);
    const headers = SHEETS[name];
    if (s.getMaxColumns() < headers.length) s.insertColumnsAfter(s.getMaxColumns(), headers.length - s.getMaxColumns());
    s.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold')
      .setBackground('#0b3d2e').setFontColor('#ffffff');
    s.setFrozenRows(1);
    s.getRange(1, 1, s.getMaxRows(), headers.length).setNumberFormat('@');
  });
  const def = ss.getSheetByName('Sheet1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);

  _tableCache = {};
  const existing = {};
  readTable_('Settings', true).forEach(function (r) { existing[r.Key] = true; });
  const add = [];
  Object.keys(DEFAULT_SETTINGS).forEach(function (k) {
    if (!existing[k]) add.push({ Key: k, Value: DEFAULT_SETTINGS[k], UpdatedAt: nowIso_() });
  });
  appendRows_('Settings', add);

  // Touch Gmail so its permission is granted during this authorisation
  let quota = '?';
  try { quota = MailApp.getRemainingDailyQuota(); GmailApp.getAliases(); } catch (e) { }
  logActivity_(null, 'SETUP', 'Database set up / repaired');
  SpreadsheetApp.getUi().alert('MailBaaz database is ready.\n\nTabs: ' + Object.keys(SHEETS).join(', ') +
    '\nRemaining Gmail quota today: ' + quota + '\n\nNext: MailBaaz → 2. Create Admin User');
}

function createAdminPrompt() {
  const ui = SpreadsheetApp.getUi();
  if (!PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID')) { ui.alert('Run "1. Setup / Repair Database" first.'); return; }
  const u = ui.prompt('Create Admin', 'Admin username (letters/numbers, e.g. tabish):', ui.ButtonSet.OK_CANCEL);
  if (u.getSelectedButton() !== ui.Button.OK) return;
  const n = ui.prompt('Create Admin', 'Full name:', ui.ButtonSet.OK_CANCEL);
  if (n.getSelectedButton() !== ui.Button.OK) return;
  const e = ui.prompt('Create Admin', 'Email (optional):', ui.ButtonSet.OK_CANCEL);
  if (e.getSelectedButton() !== ui.Button.OK) return;
  const p = ui.prompt('Create Admin', 'Password (min 8 chars, letters + numbers). It is stored only as a salted hash:', ui.ButtonSet.OK_CANCEL);
  if (p.getSelectedButton() !== ui.Button.OK) return;
  try {
    const user = apiCreateUser({ username: u.getResponseText(), name: n.getResponseText(), email: e.getResponseText(),
      role: ROLES.ADMIN, password: p.getResponseText() }, { UserID: 'setup', Username: 'setup' });
    ui.alert('Admin "' + user.username + '" created. You can now log in to MailBaaz.\n\nTip: clear the password from this dialog history by closing the sheet tab.');
  } catch (err) {
    ui.alert('Could not create admin: ' + err.message);
  }
}

function showStatus() {
  let url = '';
  try { url = ScriptApp.getService().getUrl(); } catch (e) { }
  SpreadsheetApp.getUi().alert('Web App URL: ' + (url || '(not deployed yet - Deploy → New deployment → Web app)') +
    '\nRemaining Gmail quota today: ' + MailApp.getRemainingDailyQuota() +
    '\nSending account: ' + Session.getEffectiveUser().getEmail());
}

function clearSendLock() {
  PropertiesService.getScriptProperties().deleteProperty('SEND_MUTEX');
  SpreadsheetApp.getUi().alert('Send lock cleared. Only do this if no batch is running (a batch lasts at most ~6 minutes).');
}


// local bootstrap
var __ready = false;
function __init() {
  if (__ready) return;
  if (!__store.props.SPREADSHEET_ID) {
    setupDatabase();
    _tableCache = {};
    apiCreateUser({ username: 'admin', name: 'Local Admin', email: '', role: ROLES.ADMIN, password: 'Admin1234' }, { UserID: 'setup', Username: 'setup' });
    __save();
  }
  __ready = true;
}
window.LocalBackend = {
  call: function (body) {
    __init();
    _tableCache = {}; _ss = null;
    var out = doPost({ postData: { contents: body } });
    __save();
    return out.content;
  },
  outbox: function () { return __store.outbox.slice().reverse(); },
  reset: function () { localStorage.removeItem(__DBKEY); location.reload(); }
};

})();
