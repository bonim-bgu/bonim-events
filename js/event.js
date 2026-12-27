// event.js: פרטי אירוע וטופס הרשמה.
const YEARS = ["שנה א'", "שנה ב'", "שנה ג'", "שנה ד'", 'אחר'];
const page = $('#page');
const cleanPhone = v => { let d = v.replace(/\D/g, ''); if (d.startsWith('972')) d = '0' + d.slice(3).replace(/^0/, ''); return /^05\d{8}$/.test(d) ? d : ''; };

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
  page.innerHTML = head + `<h2>הרשמה</h2><form id="reg" novalidate>
    <div class="f" id="w_name"><label for="name">שם מלא</label><input id="name" name="name" autocomplete="name" maxlength="80"></div>
    <div class="f" id="w_phone"><label for="phone">פלאפון</label><input id="phone" name="phone" type="tel" autocomplete="tel" dir="ltr" style="text-align:right" maxlength="20"></div>
    <div class="f" id="w_email"><label for="email">מייל</label><input id="email" name="email" type="email" autocomplete="email" dir="ltr" style="text-align:right" maxlength="120"></div>
    <div class="f" id="w_year"><label for="year">שנתון</label><select id="year" name="year"><option value="">בחירת שנתון</option>${YEARS.map(y => `<option>${y}</option>`).join('')}</select></div>
    ${Questions.render(ev.questions)}
    <label class="trap" aria-hidden="true">website<input name="website" tabindex="-1" autocomplete="off"></label>
    <div id="err" role="alert"></div>
    <button class="btn main">הרשמה לאירוע</button>
    <details><summary>מה עושים עם הפרטים שלי?</summary><p>הפרטים נשמרים בגיליון של צוות בונים, ומשמשים לניהול האירוע ולשליחת אישור ותזכורת. משתתפים אחרים לא רואים אותם. לתיקון או למחיקה: <a class="ltr" href="mailto:bonim.community.bgu@gmail.com">bonim.community.bgu@gmail.com</a></p><a href="privacy.html" target="_blank" rel="noopener">מדיניות הפרטיות המלאה</a></details>
  </form>`;
  $('#reg').onsubmit = x => { x.preventDefault(); submit(ev, x.target); };
}

async function submit(ev, form) {
  const v = k => form.elements[k].value.trim(), phone = cleanPhone(v('phone'));
  const checks = [['name', v('name') ? '' : 'צריך למלא שם מלא'],
    ['phone', phone ? '' : 'צריך מספר פלאפון ישראלי, לדוגמה 0501234567'],
    ['email', /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(v('email')) ? '' : 'צריך כתובת מייל תקינה'],
    ['year', v('year') ? '' : 'צריך לבחור שנתון']];
  checks.forEach(([k, m]) => fieldError($('#w_' + k), m));
  const q = Questions.read(form, ev.questions), first = checks.find(c => c[1]), bad = first ? $('#w_' + first[0]) : q.bad;
  $('#err').innerHTML = '';
  if (bad) { $('input,select,textarea', bad).focus(); return; }
  await busy($('.main', form), 'נרשמים…', async () => {
    try {
      const r = await api('register', { id: ev.id, name: v('name'), phone, email: v('email'), year: v('year'), website: v('website'), answers: q.answers });
      done(ev, r.mailed ? v('email') : '');
    } catch (e) { $('#err').innerHTML = `<p class="alert">${esc(e.message)}</p>`; }
  });
}

function done(ev, mail) {
  const share = 'https://wa.me/?text=' + encodeURIComponent(ev.name + '\n' + dateText(ev.date) + ', ' + timeText(ev) + '\n' + ev.location + '\nלהרשמה: ' + pageUrl('event.html', ev.id));
  page.innerHTML = `<h1 tabindex="-1">ההרשמה נקלטה, נתראה!</h1><h2 class="ev" style="font:700 40px/1 Karantina,Assistant,sans-serif">${esc(ev.name)}</h2>${infoHtml(ev)}
    ${mail ? `<p>שלחנו אישור אל <span class="ltr">${esc(mail)}</span>.</p>` : ''}
    <a class="btn main" href="${esc(share)}" target="_blank" rel="noopener">שיתוף האירוע בוואטסאפ</a>`;
  scrollTo(0, 0); $('h1', page).focus();
}
loadEvent();
