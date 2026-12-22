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
