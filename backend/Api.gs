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
