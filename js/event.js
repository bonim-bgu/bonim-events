// event.js: פרטי אירוע, טופס הרשמה וכפתור הוספה ליומן.
const YEARS = ["שנה א'", "שנה ב'", "שנה ג'", "שנה ד'", 'אחר'];
const page = $('#page');
const cleanPhone = v => { let d = v.replace(/\D/g, ''); if (d.startsWith('972')) d = '0' + d.slice(3).replace(/^0/, ''); return /^05\d{8}$/.test(d) ? d : ''; };

// זוכר את הפרטים בטלפון של הסטודנט בלבד, כדי שבאירוע הבא הטופס יהיה מלא. אם הדפדפן חוסם שמירה, פשוט לא זוכרים
const ME = 'bonim.me';
const memory = {
  get() { try { return JSON.parse(localStorage.getItem(ME)) || {}; } catch (e) { return {}; } },
  set(o) { try { localStorage.setItem(ME, JSON.stringify(o)); } catch (e) {} },
  clear() { try { localStorage.removeItem(ME); } catch (e) {} }
};

async function loadEvent() {
  page.innerHTML = '<div class="sk" role="status" aria-label="טוען"></div>';
  let ev;
  try { ev = await api('event', { id: eventId() }, true); } catch (e) { return loadError(page, e, loadEvent); }
  document.title = ev.name + ' · קהילת בונים';
  const head = `<h1 class="ev">${esc(ev.name)}</h1>${infoHtml(ev)}${ev.description ? `<p class="pre">${esc(ev.description)}</p>` : ''}`;
  if (!ev.open) {
    page.innerHTML = head + '<div class="box"><p><b>ההרשמה לאירוע הזה סגורה.</b></p><a class="btn" href="index.html">לאירועים הפתוחים</a></div>';
    return;
  }
  const me = memory.get();
  page.innerHTML = head + `<h2>הרשמה</h2><form id="reg" novalidate>
    ${me.name ? '<p class="known" id="known">מילאנו את הפרטים מההרשמה הקודמת. <button type="button" class="link" id="forget">זה לא אני, לנקות</button></p>' : ''}
    <div class="f" id="w_name"><label for="name">שם מלא</label><input id="name" name="name" autocomplete="name" maxlength="80" value="${esc(me.name)}"></div>
    <div class="f" id="w_phone"><label for="phone">פלאפון</label><input id="phone" name="phone" type="tel" autocomplete="tel" dir="ltr" style="text-align:right" maxlength="20" value="${esc(me.phone)}"></div>
    <fieldset class="f" id="w_year"><legend>שנתון</legend><div class="pick">${YEARS.map(y => `<label><input type="radio" name="year" value="${esc(y)}" ${me.year === y ? 'checked' : ''}>${esc(y.replace('שנה ', ''))}</label>`).join('')}</div></fieldset>
    ${Questions.render(ev.questions)}
    <details id="mail" ${me.email ? 'open' : ''}><summary>רוצה תזכורת במייל?</summary><div class="f" id="w_email"><label for="email">מייל <span class="opt">(לא חובה)</span></label><input id="email" name="email" type="email" autocomplete="email" dir="ltr" style="text-align:right" maxlength="120" value="${esc(me.email)}"></div></details>
    <label class="trap" aria-hidden="true">website<input name="website" tabindex="-1" autocomplete="off"></label>
    <div id="err" role="alert"></div>
    <button class="btn main">הרשמה לאירוע</button>
    <details><summary>מה עושים עם הפרטים שלי?</summary><p>הפרטים נשמרים בגיליון של צוות בונים, ומשמשים לניהול האירוע. אם השארת מייל, נשלח אליו אישור ותזכורת. הפרטים נשמרים גם בטלפון שלך, כדי למלא את הטופס בפעם הבאה. משתתפים אחרים לא רואים אותם. לתיקון או למחיקה: <a class="ltr" href="mailto:bonim.community.bgu@gmail.com">bonim.community.bgu@gmail.com</a></p><a href="privacy.html" target="_blank" rel="noopener">מדיניות הפרטיות המלאה</a></details>
  </form>`;
  if ($('#forget')) $('#forget').onclick = () => {
    memory.clear();
    ['name', 'phone', 'email'].forEach(k => { $('#' + k).value = ''; });
    $$('[name=year]').forEach(r => { r.checked = false; });
    $('#mail').open = false; $('#known').remove(); $('#name').focus();
  };
  $('#reg').onsubmit = x => { x.preventDefault(); submit(ev, x.target); };
}

async function submit(ev, form) {
  const v = k => form.elements[k].value.trim(), phone = cleanPhone(v('phone'));
  const checks = [['name', v('name') ? '' : 'צריך למלא שם מלא'],
    ['phone', phone ? '' : 'צריך מספר פלאפון ישראלי, לדוגמה 0501234567'],
    ['email', !v('email') || /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(v('email')) ? '' : 'כתובת המייל לא תקינה. אפשר לתקן או למחוק אותה'],
    ['year', v('year') ? '' : 'צריך לבחור שנתון']];
  checks.forEach(([k, m]) => fieldError($('#w_' + k), m));
  const q = Questions.read(form, ev.questions), first = checks.find(c => c[1]), bad = first ? $('#w_' + first[0]) : q.bad;
  $('#err').innerHTML = '';
  if (bad) { if (bad.id === 'w_email') $('#mail').open = true; $('input,select,textarea', bad).focus(); return; }
  await busy($('.main', form), 'נרשמים…', async () => {
    try {
      const r = await api('register', { id: ev.id, name: v('name'), phone, email: v('email'), year: v('year'), website: v('website'), answers: q.answers });
      memory.set({ name: v('name'), phone, email: v('email'), year: v('year') });
      done(ev, r.mailed ? v('email') : '');
    } catch (e) { $('#err').innerHTML = `<p class="alert">${esc(e.message)}</p>`; }
  });
}

// שעות האירוע בפורמט של יומנים. בלי שעת סיום מניחים שעתיים, ואירוע שנגמר אחרי חצות מסתיים ביום הבא
function calTimes(ev) {
  const [y, m, d] = ev.date.split('-').map(Number), [h, n] = ev.startTime.split(':').map(Number), p = x => String(x).padStart(2, '0');
  const f = t => t.getUTCFullYear() + p(t.getUTCMonth() + 1) + p(t.getUTCDate()) + 'T' + p(t.getUTCHours()) + p(t.getUTCMinutes()) + '00';
  const start = new Date(Date.UTC(y, m - 1, d, h, n)); let end = new Date(+start + 2 * 36e5);
  if (ev.endTime) { const [a, b] = ev.endTime.split(':').map(Number); end = new Date(Date.UTC(y, m - 1, d, a, b)); if (end <= start) end = new Date(+end + 24 * 36e5); }
  return [f(start), f(end)];
}
// אייפון ומק: קובץ יומן עם תזכורת יום לפני ושעתיים לפני. שאר המכשירים: יומן Google
const isApple = /iPhone|iPad|Macintosh/.test(navigator.userAgent);
function googleUrl(ev) {
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: ev.name, dates: calTimes(ev).join('/'), ctz: 'Asia/Jerusalem', location: ev.location, details: pageUrl('event.html', ev.id) });
}
function icsUrl(ev) {
  const t = s => String(s).replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), [a, b] = calTimes(ev);
  const alarm = x => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + t(ev.name), 'TRIGGER:' + x, 'END:VALARM'];
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bonim//Events//HE', 'BEGIN:VEVENT', 'UID:' + ev.id + '@bonim-events',
    'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), 'DTSTART:' + a, 'DTEND:' + b, 'SUMMARY:' + t(ev.name), 'LOCATION:' + t(ev.location),
    'URL:' + pageUrl('event.html', ev.id), ...alarm('-P1D'), ...alarm('-PT2H'), 'END:VEVENT', 'END:VCALENDAR'];
  return URL.createObjectURL(new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }));
}

function done(ev, mail) {
  const share = 'https://wa.me/?text=' + encodeURIComponent(ev.name + '\n' + dateText(ev.date) + ', ' + timeText(ev) + '\n' + ev.location + '\nלהרשמה: ' + pageUrl('event.html', ev.id));
  page.innerHTML = `<h1 tabindex="-1">ההרשמה נקלטה, נתראה!</h1><h2 class="ev" style="font:700 40px/1 Karantina,Assistant,sans-serif">${esc(ev.name)}</h2>${infoHtml(ev)}
    ${mail ? `<p>שלחנו אישור אל <span class="ltr">${esc(mail)}</span>.</p>` : ''}
    <div class="stack">${isApple ? `<a class="btn main" href="${icsUrl(ev)}" download="bonim.ics">הוספה ליומן</a>` : `<a class="btn main" href="${esc(googleUrl(ev))}" target="_blank" rel="noopener">הוספה ליומן</a>`}
    <a class="btn" href="${esc(share)}" target="_blank" rel="noopener">שיתוף האירוע בוואטסאפ</a></div>`;
  scrollTo(0, 0); $('h1', page).focus();
}
loadEvent();
