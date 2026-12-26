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
