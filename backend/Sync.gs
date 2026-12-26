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
