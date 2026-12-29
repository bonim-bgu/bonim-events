// Code.gs: השרת של אתר ההרשמה לאירועי בונים. כותב לגיליון, מאמת את הצוות ושולח מיילים.
// אחרי כל שינוי כאן: Deploy ← Manage deployments ← Edit ← New version (כך הכתובת נשארת אותה כתובת).

/* ===== הגדרות: שני הערכים היחידים שממלאים ===== */
var CONFIG = {
  CLIENT_ID: '579844147643-mb444hhnpa1c9602qa2heldmp3v45mbe.apps.googleusercontent.com',   // Client ID של Google, מסתיים ב .apps.googleusercontent.com (אותו ערך כמו ב js/config.js)
  SITE_URL: 'https://bonim-bgu.github.io/bonim-events/'
};

var TZ = 'Asia/Jerusalem';
var EVENTS = 'אירועים', TEAM = 'צוות';
var EVENT_COLS = ['id', 'name', 'date', 'startTime', 'endTime', 'location', 'description', 'reminderAt', 'reminderSent',
  'registrationOpen', 'feedbackOpen', 'registrationQuestions', 'feedbackQuestions', 'createdAt', 'createdBy', 'regSheetId', 'fbSheetId'];
// עמודות קבועות בלשונית ההרשמות. המפתח נשמר כהערה על תא הכותרת, ולכן מותר לשנות סדר או כותרת בגיליון
var REG_COLS = [['time', 'זמן הרשמה'], ['name', 'שם מלא'], ['phone', 'פלאפון'], ['email', 'מייל'], ['year', 'שנתון'],
  ['attended', 'נוכחות'], ['reminded', 'תזכורת נשלחה']];
var YEARS = ['שנה א\'', 'שנה ב\'', 'שנה ג\'', 'שנה ד\'', 'אחר'];
var TYPES = ['rating', 'text', 'textarea', 'choice', 'yesno'];
var MAX_PER_HOUR = 300;   // הגנה מהצפה: מספר הטפסים המרבי בשעה, לכל האתר

/* ===== הקמה: מריצים פעם אחת ===== */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone(TZ);
  if (!ss.getSheetByName(EVENTS)) makeSheet_(EVENTS, EVENT_COLS.map(function (c) { return [c, c]; }));
  if (!ss.getSheetByName(TEAM)) {
    var t = makeSheet_(TEAM, [['email', 'email'], ['name', 'name']]);
    var me = Session.getEffectiveUser().getEmail();
    if (me) t.getRange(2, 1, 1, 2).setValues([[me, 'קהילת בונים']]);
  }
}

// מתקין את התזכורות: בדיקה פעם בשעה. אפשר להריץ שוב בלי ליצור כפילות
function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'sendReminders') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sendReminders').timeBased().everyHours(1).create();
}

/* ===== כניסה לשרת ===== */
function doGet(e) {
  var p = (e && e.parameter) || {};
  return reply_(function () {
    if (p.action === 'events') return publicEvents_();
    if (p.action === 'event') return publicEvent_(p.id);
    if (p.action === 'feedbackForm') return feedbackForm_(p.id);
    throw fail_('פעולה לא מוכרת');
  });
}

function doPost(e) {
  return reply_(function () {
    var b;
    try { b = JSON.parse(e.postData.contents); } catch (x) { throw fail_('הבקשה לא תקינה'); }
    if (b.action === 'register') return register_(b);
    if (b.action === 'sendFeedback') return sendFeedback_(b);
    // מכאן והלאה: רק לצוות. האימות נעשה כאן בכל בקשה
    var user = requireTeam_(b.token);
    if (b.action === 'team.events') return teamEvents_(user);
    if (b.action === 'team.save') return saveEvent_(b.event, user);
    if (b.action === 'team.open') return setOpen_(b);
    if (b.action === 'team.registrations') return registrations_(b.id);
    if (b.action === 'team.attendance') return attendance_(b);
    if (b.action === 'team.feedback') return feedback_(b.id);
    throw fail_('פעולה לא מוכרת');
  });
}

// שגיאה שמותר להציג למשתמש. כל שגיאה אחרת נרשמת ביומן ומוצגת בניסוח כללי
function fail_(msg, code) { var x = new Error(msg); x.shown = true; x.code = code || ''; return x; }
function reply_(fn) {
  var out;
  try { out = { ok: true, data: fn() }; }
  catch (x) {
    if (!x.shown) console.error(x && x.stack || x);
    out = { ok: false, error: x.shown ? x.message : 'משהו השתבש אצלנו. נסו שוב בעוד רגע.', code: x.code || '' };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ===== גיליון: עזרים ===== */
function makeSheet_(name, cols) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().insertSheet(name);
  sh.setRightToLeft(true);
  var r = sh.getRange(1, 1, 1, cols.length);
  r.setValues([cols.map(function (c) { return c[1]; })]);
  r.setNotes([cols.map(function (c) { return c[0]; })]);
  r.setFontWeight('bold');
  sh.setFrozenRows(1);
  return sh;
}
// מפתח ← מספר עמודה, לפי ההערות שעל הכותרות
function colMap_(sh) {
  var m = {}, n = sh.getLastColumn();
  if (n) sh.getRange(1, 1, 1, n).getNotes()[0].forEach(function (k, i) { if (k) m[k] = i + 1; });
  return m;
}
function readRows_(sh) {
  var last = sh.getLastRow(), m = colMap_(sh);
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, sh.getLastColumn()).getValues().map(function (v, i) {
    var o = { _row: i + 2 };
    Object.keys(m).forEach(function (k) { o[k] = v[m[k] - 1]; });
    return o;
  });
}
// מונע מטקסט של משתמש להפוך לנוסחה בגיליון
function safe_(v) { v = String(v == null ? '' : v); return /^[=+\-@\t\r]/.test(v) ? "'" + v : v; }
function addRow_(sh, obj) {
  var m = colMap_(sh), n = sh.getLastColumn(), row = [];
  for (var i = 0; i < n; i++) row.push('');
  Object.keys(obj).forEach(function (k) { if (m[k]) row[m[k] - 1] = safe_(obj[k]); });
  var at = sh.getLastRow() + 1;
  if (at > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 200);
  var r = sh.getRange(at, 1, 1, n);
  r.setNumberFormat('@');   // הכול כטקסט, כדי שה 0 בתחילת הפלאפון לא ייעלם
  r.setValues([row]);
  if (m.attended) { var c = sh.getRange(at, m.attended); c.setNumberFormat('General'); c.insertCheckboxes(); }
  return at;
}
function sheetById_(id) {
  var all = SpreadsheetApp.getActiveSpreadsheet().getSheets();
  for (var i = 0; i < all.length; i++) if (String(all[i].getSheetId()) === String(id)) return all[i];
  throw fail_('הלשונית של האירוע לא נמצאה בגיליון. ייתכן שנמחקה.');
}
function locked_(fn) {
  var l = LockService.getScriptLock();
  if (!l.tryLock(20000)) throw fail_('יש עומס כרגע. נסו שוב בעוד רגע.');
  try { var r = fn(); SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); }
}
function throttle_() {
  var c = CacheService.getScriptCache(), k = 'n' + Utilities.formatDate(new Date(), TZ, 'yyyyMMddHH'), n = Number(c.get(k) || 0);
  if (n >= MAX_PER_HOUR) throw fail_('יש עומס כרגע. נסו שוב מאוחר יותר.');
  c.put(k, String(n + 1), 3700);
}

/* ===== אירועים ===== */
function now_(f) { return Utilities.formatDate(new Date(), TZ, f); }
function dateStr_(v) { return v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd') : String(v || ''); }
function timeStr_(v) { return v instanceof Date ? Utilities.formatDate(v, TZ, 'HH:mm') : String(v || ''); }
function bool_(v) { return v === true || String(v).toLowerCase() === 'true'; }
function json_(v) { try { return JSON.parse(v) || []; } catch (e) { return []; } }

function allEvents_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(EVENTS);
  if (!sh) throw fail_('הגיליון עוד לא הוקם. צריך להריץ את setup.');
  return readRows_(sh).filter(function (r) { return r.id; }).map(function (r) {
    return { _row: r._row, id: String(r.id), name: String(r.name), date: dateStr_(r.date), startTime: timeStr_(r.startTime), endTime: timeStr_(r.endTime),
      location: String(r.location), description: String(r.description),
      reminderAt: r.reminderAt instanceof Date ? Utilities.formatDate(r.reminderAt, TZ, "yyyy-MM-dd'T'HH:mm") : String(r.reminderAt || ''),
      reminderSent: bool_(r.reminderSent), registrationOpen: bool_(r.registrationOpen), feedbackOpen: bool_(r.feedbackOpen),
      registrationQuestions: json_(r.registrationQuestions), feedbackQuestions: json_(r.feedbackQuestions),
      regSheetId: String(r.regSheetId), fbSheetId: String(r.fbSheetId) };
  });
}
function event_(id) {
  var e = allEvents_().filter(function (x) { return x.id === String(id || ''); })[0];
  if (!e) throw fail_('האירוע לא נמצא. כדאי לבדוק את הקישור.', 'notfound');
  return e;
}
function past_(e) { return e.date < now_('yyyy-MM-dd'); }
function details_(e) {
  return { id: e.id, name: e.name, date: e.date, startTime: e.startTime, endTime: e.endTime, location: e.location, description: e.description };
}
function publicEvents_() {
  return allEvents_().filter(function (e) { return e.registrationOpen && !past_(e); })
    .sort(function (a, b) { return (a.date + a.startTime).localeCompare(b.date + b.startTime); }).map(details_);
}
function publicEvent_(id) {
  var e = event_(id), d = details_(e);
  d.open = e.registrationOpen && !past_(e);
  d.questions = d.open ? e.registrationQuestions : [];
  return d;
}
function feedbackForm_(id) {
  var e = event_(id);
  return { id: e.id, name: e.name, date: e.date, open: e.feedbackOpen, questions: e.feedbackOpen ? e.feedbackQuestions : [] };
}

/* ===== טפסים של סטודנטים ===== */
function phone_(v) {
  var d = String(v || '').replace(/\D/g, '');
  if (d.indexOf('972') === 0) d = '0' + d.slice(3).replace(/^0/, '');
  return /^05\d{8}$/.test(d) ? d : '';
}
function text_(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
// בודק תשובות מול השאלות של האירוע. תשובה לשאלה שלא קיימת לא נשמרת
function answers_(qs, given) {
  var out = {}; given = given || {};
  qs.forEach(function (q) {
    var v = text_(given[q.id], q.type === 'textarea' ? 2000 : 300);
    if (!v) { if (q.required) throw fail_('חסרה תשובה: ' + q.label); return; }
    var ok = q.type === 'rating' ? /^[1-5]$/.test(v) : q.type === 'yesno' ? (v === 'כן' || v === 'לא')
      : q.type === 'choice' ? q.options.indexOf(v) >= 0 : true;
    if (!ok) throw fail_('תשובה לא תקינה: ' + q.label);
    out[q.id] = v;
  });
  return out;
}

function register_(b) {
  if (b.website) return { mailed: false };   // שדה נסתר שרק רובוט ממלא
  var p = { name: text_(b.name, 80), phone: phone_(b.phone), email: text_(b.email, 120).toLowerCase(), year: text_(b.year, 20) };
  if (!p.name) throw fail_('חסר שם מלא');
  if (!p.phone) throw fail_('מספר הפלאפון לא תקין');
  if (p.email && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(p.email)) throw fail_('כתובת המייל לא תקינה');
  if (YEARS.indexOf(p.year) < 0) throw fail_('צריך לבחור שנתון');
  var e = locked_(function () {
    var e = event_(b.id);
    if (!e.registrationOpen || past_(e)) throw fail_('ההרשמה לאירוע הזה סגורה.', 'closed');
    throttle_();
    var a = answers_(e.registrationQuestions, b.answers), sh = sheetById_(e.regSheetId);
    if (readRows_(sh).some(function (r) { return phone_(r.phone) === p.phone; })) throw fail_('המספר הזה כבר רשום לאירוע', 'dup');
    a.time = now_('dd.MM.yyyy HH:mm');
    ['name', 'phone', 'email', 'year'].forEach(function (k) { a[k] = p[k]; });
    addRow_(sh, a);
    return e;
  });
  // המייל לא חובה. ההרשמה כבר שמורה, ואם המייל נכשל, זה לא מבטל אותה
  var mailed = false;
  try { if (p.email && MailApp.getRemainingDailyQuota() > 0) { mail_(p.email, 'נרשמת: ' + e.name, 'ההרשמה שלך נקלטה', p.name, e); mailed = true; } }
  catch (x) { console.error(x); }
  return { mailed: mailed };
}

function sendFeedback_(b) {
  if (b.website) return {};
  locked_(function () {
    var e = event_(b.id);
    if (!e.feedbackOpen) throw fail_('המשוב לאירוע הזה עדיין לא נפתח', 'closed');
    throttle_();
    var a = answers_(e.feedbackQuestions, b.answers);
    if (!Object.keys(a).length) throw fail_('צריך לענות לפחות על שאלה אחת');
    a.time = now_('dd.MM.yyyy HH:mm');
    addRow_(sheetById_(e.fbSheetId), a);
  });
  return {};
}

/* ===== צוות ===== */
// מאמת את האסימון של Google ובודק שהמייל מופיע בלשונית "צוות"
function requireTeam_(token) {
  if (!CONFIG.CLIENT_ID) throw fail_('חסר CLIENT_ID בהגדרות השרת.');
  if (!token || String(token).length > 4000) throw fail_('צריך להתחבר מחדש.', 'login');
  var cache = CacheService.getScriptCache();
  var key = 't' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(token)));
  var email = cache.get(key);
  if (!email) {
    var r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token), { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw fail_('צריך להתחבר מחדש.', 'login');
    var t = JSON.parse(r.getContentText()), left = Number(t.exp) - Math.floor(Date.now() / 1000);
    if (t.aud !== CONFIG.CLIENT_ID || String(t.email_verified) !== 'true' || !t.email || !(left > 0)) throw fail_('צריך להתחבר מחדש.', 'login');
    email = String(t.email).toLowerCase();
    cache.put(key, email, Math.max(1, Math.min(300, left)));
  }
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TEAM);
  var ok = sh && readRows_(sh).some(function (r) { return String(r.email).trim().toLowerCase() === email; });
  if (!ok) throw fail_('אין לך הרשאה. פנה לצוות בונים', 'denied');
  return email;
}

function teamEvents_(user) {
  return { user: user, sheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl(), events: allEvents_().map(function (e) {
    var d = details_(e);
    ['reminderAt', 'reminderSent', 'registrationOpen', 'feedbackOpen', 'registrationQuestions', 'feedbackQuestions'].forEach(function (k) { d[k] = e[k]; });
    d.past = past_(e);
    try { d.count = Math.max(0, sheetById_(e.regSheetId).getLastRow() - 1); } catch (x) { d.count = 0; }
    return d;
  }) };
}

function cleanQuestions_(list) {
  var seen = {};
  return (Array.isArray(list) ? list : []).slice(0, 20).map(function (q) {
    var o = { id: String(q.id || ''), type: String(q.type || ''), label: text_(q.label, 150), required: !!q.required };
    if (!/^q[a-z0-9]{4,20}$/.test(o.id) || seen[o.id] || TYPES.indexOf(o.type) < 0) throw fail_('שאלה לא תקינה');
    if (!o.label) throw fail_('יש שאלה בלי טקסט');
    seen[o.id] = 1;
    if (o.type === 'choice') {
      o.options = (q.options || []).map(function (x) { return text_(x, 80); }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).slice(0, 20);
      if (o.options.length < 2) throw fail_('בשאלה "' + o.label + '" צריך לפחות שתי אפשרויות');
    }
    return o;
  });
}

function saveEvent_(x, user) {
  x = x || {};
  var v = { name: text_(x.name, 100), date: text_(x.date, 10), startTime: text_(x.startTime, 5), endTime: text_(x.endTime, 5), location: text_(x.location, 150),
    description: text_(x.description, 2000), reminderAt: text_(x.reminderAt, 16), registrationOpen: !!x.registrationOpen,
    registrationQuestions: cleanQuestions_(x.registrationQuestions), feedbackQuestions: cleanQuestions_(x.feedbackQuestions) };
  if (!v.name) throw fail_('חסר שם אירוע');
  if (!/^\d{4}-\d\d-\d\d$/.test(v.date)) throw fail_('חסר תאריך');
  if (!/^\d\d:\d\d$/.test(v.startTime)) throw fail_('חסרה שעת התחלה');
  if (v.endTime && !/^\d\d:\d\d$/.test(v.endTime)) throw fail_('שעת הסיום לא תקינה');
  if (!v.location) throw fail_('חסר מקום');
  if (v.reminderAt && !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v.reminderAt)) throw fail_('מועד התזכורת לא תקין');
  if (v.reminderAt && v.reminderAt >= v.date + 'T' + v.startTime) throw fail_('התזכורת צריכה לצאת לפני תחילת האירוע');
  return locked_(function () {
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(EVENTS), old = x.id ? event_(x.id) : null, id;
    if (old) {
      id = old.id;
      // מועד תזכורת חדש: מי שכבר קיבל תזכורת לא יקבל אותה שוב
      v.reminderSent = old.reminderSent && old.reminderAt === v.reminderAt;
      addQuestionCols_(sheetById_(old.regSheetId), v.registrationQuestions);
      addQuestionCols_(sheetById_(old.fbSheetId), v.feedbackQuestions);
    } else {
      id = Utilities.getUuid().replace(/-/g, '').slice(0, 10);
      v.id = id; v.reminderSent = false; v.feedbackOpen = false; v.createdAt = now_('dd.MM.yyyy HH:mm'); v.createdBy = user;
      var tab = tabName_(v.name, v.date);
      var reg = makeSheet_(tab + ' – הרשמות', REG_COLS), fb = makeSheet_(tab + ' – משוב', [['time', 'זמן']]);
      addQuestionCols_(reg, v.registrationQuestions); addQuestionCols_(fb, v.feedbackQuestions);
      v.regSheetId = reg.getSheetId(); v.fbSheetId = fb.getSheetId();
    }
    v.registrationQuestions = JSON.stringify(v.registrationQuestions); v.feedbackQuestions = JSON.stringify(v.feedbackQuestions);
    if (old) setFields_(sh, old._row, v); else addRow_(sh, v);
    return { id: id };
  });
}
function setFields_(sh, row, obj) {
  var m = colMap_(sh);
  Object.keys(obj).forEach(function (k) { if (m[k]) { var c = sh.getRange(row, m[k]); c.setNumberFormat('@'); c.setValue(safe_(obj[k])); } });
}
// שאלה חדשה מוסיפה עמודה בסוף. עמודות של שאלות שהוסרו נשארות עם התשובות שלהן
function addQuestionCols_(sh, qs) {
  var m = colMap_(sh);
  qs.forEach(function (q) {
    var at = m[q.id] || sh.getLastColumn() + 1;
    if (at > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), 5);
    var c = sh.getRange(1, at);
    c.setValue(safe_(q.label)); c.setNote(q.id); c.setFontWeight('bold');
  });
}
function tabName_(name, date) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), base = name.replace(/[\[\]*?:\/\\']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 65) || 'אירוע';
  var taken = function (n) { return ss.getSheetByName(n + ' – הרשמות') || ss.getSheetByName(n + ' – משוב'); };
  if (!taken(base)) return base;
  var d = base + ' ' + date.split('-').reverse().join('.'), n = d, i = 2;
  while (taken(n)) n = d + ' ' + i++;
  return n;
}
function setOpen_(b) {
  return locked_(function () {
    var e = event_(b.id), k = b.what === 'feedback' ? 'feedbackOpen' : 'registrationOpen', o = {};
    if (k === 'feedbackOpen' && b.open && !e.feedbackQuestions.length) throw fail_('אין שאלות במשוב. מוסיפים אותן בעריכת האירוע.');
    o[k] = !!b.open;
    setFields_(SpreadsheetApp.getActiveSpreadsheet().getSheetByName(EVENTS), e._row, o);
    return {};
  });
}
function show_(v) { return v instanceof Date ? Utilities.formatDate(v, TZ, 'dd.MM.yyyy HH:mm') : String(v == null ? '' : v); }
function registrations_(id) {
  var e = event_(id);
  return readRows_(sheetById_(e.regSheetId)).filter(function (r) { return r.phone; }).map(function (r) {
    var o = { time: show_(r.time), name: show_(r.name), phone: phone_(r.phone) || show_(r.phone), email: show_(r.email), year: show_(r.year), attended: bool_(r.attended), answers: {} };
    e.registrationQuestions.forEach(function (q) { o.answers[q.id] = show_(r[q.id]); });
    return o;
  });
}
function attendance_(b) {
  return locked_(function () {
    var sh = sheetById_(event_(b.id).regSheetId), p = String(b.phone || '');
    var r = readRows_(sh).filter(function (x) { return (phone_(x.phone) || show_(x.phone)) === p; })[0];
    if (!r) throw fail_('הנרשם לא נמצא. כדאי לרענן את הרשימה.');
    sh.getRange(r._row, colMap_(sh).attended).setValue(!!b.attended);
    return {};
  });
}
function feedback_(id) {
  var e = event_(id);
  return readRows_(sheetById_(e.fbSheetId)).filter(function (r) { return r.time; }).map(function (r) {
    var o = {}; e.feedbackQuestions.forEach(function (q) { o[q.id] = show_(r[q.id]); }); return o;
  });
}

/* ===== מיילים ===== */
// רץ כל שעה. כל נרשם מסומן לפני השליחה, ולכן אף אחד לא מקבל תזכורת פעמיים.
// אם המכסה היומית נגמרה, מי שנשאר מקבל בהרצה הבאה
function sendReminders() {
  var l = LockService.getDocumentLock();
  if (!l.tryLock(1000)) return;
  try {
    var now = now_("yyyy-MM-dd'T'HH:mm"), evSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(EVENTS);
    allEvents_().forEach(function (e) {
      if (!e.reminderAt || e.reminderSent || e.reminderAt > now || e.date + 'T' + e.startTime < now) return;
      var sh = sheetById_(e.regSheetId), col = colMap_(sh).reminded, left = false;
      readRows_(sh).forEach(function (r) {
        if (!r.email || r.reminded) return;
        if (MailApp.getRemainingDailyQuota() < 1) { left = true; return; }
        var c = sh.getRange(r._row, col);
        c.setValue(now_('dd.MM.yyyy HH:mm')); SpreadsheetApp.flush();
        try { mail_(String(r.email), 'תזכורת: ' + e.name, 'מחכים לך באירוע', String(r.name), e); }
        catch (x) { console.error(x); c.setValue('שגיאה בשליחה'); }
      });
      if (!left) setFields_(evSheet, e._row, { reminderSent: true });
    });
  } finally { l.releaseLock(); }
}
function html_(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function when_(e) {
  var p = e.date.split('-'), day = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'][new Date(Date.UTC(+p[0], p[1] - 1, +p[2])).getUTCDay()];
  return 'יום ' + day + ', ' + (+p[2]) + '.' + (+p[1]) + '.' + p[0] + ', ' + (e.endTime ? e.startTime + ' עד ' + e.endTime : 'בשעה ' + e.startTime);
}
function mail_(to, subject, title, name, e) {
  var link = CONFIG.SITE_URL + 'event.html?id=' + encodeURIComponent(e.id);
  var plain = 'היי ' + name + ',\n' + title + '.\n\n' + e.name + '\n' + when_(e) + '\n' + e.location + '\n\n' + link + '\n\nקהילת בונים';
  var h = '<div dir="rtl" style="background:#F7F1E8;padding:24px 12px;font-family:Assistant,Arial,sans-serif;color:#3A2919;text-align:right">' +
    '<div style="max-width:480px;margin:auto;background:#fff;border-top:6px solid #F39421;padding:24px">' +
    '<img src="' + CONFIG.SITE_URL + 'assets/logo/bonim-logo-transparent.png" width="140" alt="קהילת בונים" style="display:block;margin-bottom:20px">' +
    '<p style="font-size:16px;margin:0 0 4px">היי ' + html_(name) + ',</p><p style="font-size:16px;margin:0 0 20px">' + html_(title) + '.</p>' +
    '<p style="font-size:24px;font-weight:bold;margin:0 0 8px">' + html_(e.name) + '</p>' +
    '<p style="font-size:16px;line-height:1.6;margin:0 0 20px">' + html_(when_(e)) + '<br>' + html_(e.location) + '</p>' +
    '<a href="' + html_(link) + '" style="color:#A65400;font-size:16px">לפרטי האירוע</a></div></div>';
  MailApp.sendEmail({ to: to, subject: subject, body: plain, htmlBody: h, name: 'קהילת בונים' });
}
