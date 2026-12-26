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
