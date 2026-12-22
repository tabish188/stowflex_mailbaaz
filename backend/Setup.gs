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
