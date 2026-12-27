// api.js: תקשורת עם השרת ועזרים משותפים לכל העמודים.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

// בקשה לשרת. קריאה ציבורית ב GET, כל השאר ב POST כטקסט (Apps Script לא תומך ב preflight)
async function api(action, body, isGet) {
  let j;
  if (window.DEMO) j = await window.DEMO(action, body, isGet);
  else {
    if (!BONIM.API_URL) throw new Error('האתר עוד לא מחובר לשרת.');
    let r;
    try {
      r = isGet ? await fetch(BONIM.API_URL + '?' + new URLSearchParams({ action, ...body }))
        : await fetch(BONIM.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, ...body }) });
      j = await r.json();
    } catch (e) { throw new Error('לא הצלחנו להתחבר. כדאי לבדוק את האינטרנט ולנסות שוב.'); }
  }
  if (!j.ok) throw Object.assign(new Error(j.error), { code: j.code });
  return j.data;
}

// מזהה האירוע מהקישור: event.html?id=...
const eventId = () => new URLSearchParams(location.search).get('id') || location.hash.slice(1);
const pageUrl = (page, id) => new URL(page + (window.DEMO ? '#' : '?id=') + encodeURIComponent(id), location.href).href;

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
function dateText(d) { const [y, m, n] = d.split('-').map(Number); return 'יום ' + DAYS[new Date(y, m - 1, n).getDay()] + ', ' + n + '.' + m + '.' + y; }
function timeText(e) { return e.endTime ? e.startTime + ' עד ' + e.endTime : e.startTime; }
const infoHtml = e => `<p class="info">${esc(dateText(e.date))}<br>${esc(timeText(e))}<br>${esc(e.location)}</p>`;

function toast(msg, bad) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg; t.className = bad ? 'bad' : ''; t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, bad ? 6000 : 3000);
}
// נועל כפתור בזמן פעולה ומחזיר אותו אחריה
async function busy(btn, text, fn) {
  const old = btn.textContent; btn.disabled = true; btn.textContent = text;
  try { return await fn(); } finally { btn.disabled = false; btn.textContent = old; }
}
// מציג שגיאת טעינה עם כפתור לניסיון נוסף
function loadError(el, err, retry) {
  el.innerHTML = `<div class="box" role="alert"><p>${esc(err.message)}</p>${err.code === 'notfound' ? '<a class="btn" href="index.html">לכל האירועים</a>' : '<button class="btn">לנסות שוב</button>'}</div>`;
  const b = $('button', el); if (b) b.onclick = retry;
}
// שגיאה ליד השדה
function fieldError(wrap, msg) {
  const old = $('.e', wrap), box = $('input,select,textarea', wrap);
  if (old) old.remove();
  $$('input,select,textarea', wrap).forEach(x => { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); });
  if (!msg) return;
  const p = document.createElement('p'); p.className = 'e'; p.id = 'e_' + (box.id || box.name); p.textContent = msg; wrap.append(p);
  $$('input,select,textarea', wrap).forEach(x => { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', p.id); });
}
// ברגע שמתקנים שדה, הודעת השגיאה שלו נעלמת
document.addEventListener('input', e => { const w = e.target.closest('.f'); if (w && $('.e', w)) fieldError(w, ''); });
