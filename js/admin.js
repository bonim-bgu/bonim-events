// admin.js: מסך הצוות. כניסה עם Google, רשימת אירועים, ולכל אירוע: נרשמים, משוב ועריכה.
const page = $('#page');
const S = { token: '', data: null, id: '', tab: 'reg', draft: null };   // האסימון נשמר בזיכרון בלבד ונמחק בסגירת הדף
const team = (action, body) => api('team.' + action, { token: S.token, ...body });
const ev = () => S.data.events.find(e => e.id === S.id);

// מטפל בשגיאות: כניסה שפגה מחזירה למסך הכניסה, והשאר מוצג כהודעה
function oops(e) { if (e.code === 'login' || e.code === 'denied') login(e.message); else toast(e.message, true); }

/* ---------- כניסה ---------- */
function login(msg) {
  S.token = '';
  page.innerHTML = `<h1>כניסת צוות</h1>${msg ? `<p class="alert" role="alert" style="margin-bottom:16px">${esc(msg)}</p>` : ''}<div id="g" style="min-height:44px"></div>`;
  if (window.DEMO) { $('#g').innerHTML = '<button class="btn main">כניסה לדוגמה</button>'; $('#g button').onclick = () => enter('demo'); return; }
  if (!BONIM.CLIENT_ID) { $('#g').innerHTML = '<div class="box"><p>הכניסה עוד לא מחוברת. חסר CLIENT_ID בקובץ js/config.js.</p></div>'; return; }
  const start = () => {
    google.accounts.id.initialize({ client_id: BONIM.CLIENT_ID, callback: r => enter(r.credential) });
    google.accounts.id.renderButton($('#g'), { theme: 'outline', size: 'large', text: 'signin_with', locale: 'he' });
  };
  if (window.google) return start();
  const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = start;
  s.onerror = () => { s.remove(); $('#g').innerHTML = '<div class="box"><p>הכניסה של Google לא נטענה. כדאי לרענן את הדף.</p></div>'; };
  document.head.append(s);
}
async function enter(token) {
  S.token = token; page.innerHTML = '<div class="sk" role="status" aria-label="טוען"></div>';
  if (!await refresh()) return;
  if (S.draft) { S.id = S.draft.id; S.tab = 'edit'; return S.id ? eventView() : editView(null, page); }   // ממשיכים טופס שנקטע כשהכניסה פגה
  S.id && ev() ? eventView() : listView();
}
async function refresh() {
  try { S.data = await team('events'); return true; }
  catch (e) { if (e.code) login(e.message); else loadError(page, e, () => enter(S.token)); return false; }
}

/* ---------- רשימת אירועים ---------- */
const itemHtml = e => `<button class="item" data-id="${e.id}"><span><b>${esc(e.name)}</b><span class="sub">${esc(dateText(e.date))}</span>
  ${!e.past && !e.registrationOpen ? '<br><span class="tag">ההרשמה סגורה</span>' : ''}</span><span>${e.count === 1 ? 'נרשם אחד' : e.count + ' נרשמו'}</span></button>`;
function listView() {
  S.id = ''; const up = S.data.events.filter(e => !e.past).sort((a, b) => a.date.localeCompare(b.date)), past = S.data.events.filter(e => e.past).sort((a, b) => b.date.localeCompare(a.date));
  page.innerHTML = `<h1>האירועים הקרובים</h1>
    <div class="list">${up.map(itemHtml).join('') || '<div class="box"><p>אין אירועים קרובים. מתחילים ביצירת אירוע.</p></div>'}</div>
    <button class="btn main" id="new">יצירת אירוע</button>
    ${past.length ? `<details style="margin-top:20px"><summary>אירועים שעברו (${past.length})</summary><div class="list">${past.map(itemHtml).join('')}</div></details>` : ''}`;
  $$('.item').forEach(b => b.onclick = () => { S.id = b.dataset.id; S.tab = ev().past ? 'fb' : 'reg'; eventView(); });
  $('#new').onclick = () => editView(null, page);
  scrollTo(0, 0);
}

/* ---------- אירוע ---------- */
async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch (e) { toast('ההעתקה נחסמה. הקישור: ' + text, true); }
}
function eventView() {
  const e = ev(); if (!e) return listView();
  page.innerHTML = `<button class="link" id="back">→ לכל האירועים</button><h1 class="ev">${esc(e.name)}</h1><p class="sub">${esc(dateText(e.date))}, ${esc(timeText(e))}, ${esc(e.location)}</p>
    <div class="tabs" role="tablist">${[['reg', 'נרשמים'], ['fb', 'משוב'], ['edit', 'עריכה']].map(t => `<button role="tab" id="t_${t[0]}" aria-controls="tab" aria-selected="${S.tab === t[0]}" data-t="${t[0]}">${t[1]}</button>`).join('')}</div>
    <div id="tab" role="tabpanel" aria-labelledby="t_${S.tab}"></div>`;
  $('#back').onclick = async () => { if (await refresh()) listView(); };
  $$('.tabs button').forEach(b => b.onclick = () => { S.tab = b.dataset.t; eventView(); });
  ({ reg: regTab, fb: fbTab, edit: () => editView(e, $('#tab')) })[S.tab](e);
  scrollTo(0, 0);
}
// טוען תוכן ללשונית. אם עברו בינתיים למסך אחר, מתעלמים מהתשובה
async function loadTab(action, draw) {
  const el = $('#tab'), id = S.id; el.innerHTML = '<div class="sk" role="status" aria-label="טוען"></div>';
  try { const d = await team(action, { id }); if (el.isConnected) draw(el, d); }
  catch (e) { if (!el.isConnected) return; if (e.code === 'login' || e.code === 'denied') login(e.message); else loadError(el, e, () => loadTab(action, draw)); }
}

function regTab(e) {
  loadTab('registrations', (el, list) => {
    e.count = list.length;
    const link = e.registrationOpen && !e.past ? '<button class="btn main" id="cp">העתקת קישור ההרשמה</button>' : '';
    if (!list.length) el.innerHTML = '<div class="box" style="margin-bottom:16px"><p>עוד אין נרשמים.</p></div>' + link;
    else el.innerHTML = `${link}<h2 id="sum" role="status"></h2>
      ${list.length > 7 ? '<div class="f"><label for="s">חיפוש לפי שם או פלאפון</label><input id="s" type="search"></div>' : ''}
      <div id="ppl"></div><div class="row" style="margin-top:20px"><button class="btn" id="csv">הורדת הרשימה לאקסל</button><a class="btn" href="${esc(S.data.sheetUrl)}" target="_blank" rel="noopener">פתיחת הגיליון</a></div>`;
    if ($('#cp')) $('#cp').onclick = () => copy(pageUrl('event.html', e.id), 'קישור ההרשמה הועתק');
    if (!list.length) return;
    const sum = () => { const n = list.filter(r => r.attended).length; $('#sum').textContent = (list.length === 1 ? 'נרשם אחד' : list.length + ' נרשמו') + (n ? (n === 1 ? ', אחד הגיע' : ', ' + n + ' הגיעו') : ''); };
    const draw = () => {
      const s = ($('#s') ? $('#s').value : '').trim().toLowerCase(), d = s.replace(/\D/g, '');
      const show = list.filter(r => !s || r.name.toLowerCase().includes(s) || (d && r.phone.includes(d)));
      $('#ppl').innerHTML = show.map(r => `<div class="per"><div class="top"><button class="who" aria-expanded="false" data-p="${esc(r.phone)}"><b>${esc(r.name)}</b><span class="sub">${esc(r.year)}</span></button>
        <label class="chk"><input type="checkbox" data-p="${esc(r.phone)}" ${r.attended ? 'checked' : ''} aria-label="${esc(r.name)} הגיע">הגיע</label></div>
        <div class="in" hidden><p><a class="ltr" href="tel:${esc(r.phone)}">${esc(r.phone)}</a></p>${r.email ? `<p><a class="ltr" href="mailto:${esc(r.email)}">${esc(r.email)}</a></p>` : ''}
        ${e.registrationQuestions.filter(q => r.answers[q.id]).map(q => `<p><b>${esc(q.label)}</b>${esc(r.answers[q.id])}</p>`).join('')}</div></div>`).join('') || '<p style="margin-top:16px">לא נמצאו נרשמים מתאימים.</p>';
      $$('.who').forEach(b => b.onclick = () => { const x = b.closest('.per').querySelector('.in'); x.hidden = !x.hidden; b.setAttribute('aria-expanded', String(!x.hidden)); });
      $$('.chk input').forEach(c => c.onchange = async () => {
        const r = list.find(x => x.phone === c.dataset.p); r.attended = c.checked; c.disabled = true; sum();
        try { await team('attendance', { id: e.id, phone: r.phone, attended: r.attended }); }
        catch (x) { r.attended = !r.attended; c.checked = r.attended; sum(); oops(x); }
        c.disabled = false;
      });
    };
    if ($('#s')) $('#s').oninput = draw;
    $('#csv').onclick = () => csv(e, list);
    sum(); draw();
  });
}
function csv(e, list) {
  const cell = v => { if (v && v.n) return '"=""' + v.n + '"""';   // כך אקסל לא מוחק את ה 0 בתחילת הפלאפון
    v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  const rows = [['זמן הרשמה', 'שם מלא', 'פלאפון', 'מייל', 'שנתון', 'הגיע', ...e.registrationQuestions.map(q => q.label)],
    ...list.map(r => [r.time, r.name, /^\d+$/.test(r.phone) ? { n: r.phone } : r.phone, r.email, r.year, r.attended ? 'כן' : 'לא', ...e.registrationQuestions.map(q => r.answers[q.id])])];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = e.name.replace(/[\\/:*?"<>|]/g, ' ') + ' נרשמים.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function fbTab(e) {
  loadTab('feedback', (el, list) => {
    el.innerHTML = (e.feedbackOpen ? '<div class="row"><button class="btn main" id="cp">העתקת קישור המשוב</button><button class="btn" id="tg">סגירת המשוב</button></div>'
      : '<button class="btn main" id="tg">פתיחת המשוב</button><p class="sub" style="margin-top:8px">אחרי הפתיחה אפשר להעתיק את הקישור ולשלוח אותו.</p>')
      + (list.length ? `<h2>${list.length === 1 ? 'תשובה אחת' : list.length + ' תשובות'}</h2>` + e.feedbackQuestions.map(q => resultHtml(q, list.map(r => r[q.id]).filter(Boolean))).join('')
        : e.feedbackOpen ? '<div class="box" style="margin-top:16px"><p>עוד אין תשובות.</p></div>' : '');
    if ($('#cp')) $('#cp').onclick = () => copy(pageUrl('feedback.html', e.id), 'קישור המשוב הועתק');
    $('#tg').onclick = b => busy(b.target, 'רגע…', async () => {
      try { await team('open', { id: e.id, what: 'feedback', open: !e.feedbackOpen }); e.feedbackOpen = !e.feedbackOpen; toast(e.feedbackOpen ? 'המשוב נפתח' : 'המשוב נסגר'); fbTab(e); }
      catch (x) { oops(x); }
    });
  });
}
function resultHtml(q, vals) {
  const h = `<h2>${esc(q.label)}</h2>`;
  if (!vals.length) return h + '<p class="sub">אין תשובות.</p>';
  if (q.type === 'text' || q.type === 'textarea') return h + `<ul class="ans">${vals.map(v => `<li>${esc(v)}</li>`).join('')}</ul>`;
  const opts = q.type === 'rating' ? ['5', '4', '3', '2', '1'] : q.type === 'yesno' ? ['כן', 'לא'] : q.options, max = Math.max(...opts.map(o => vals.filter(v => v === o).length), 1);
  const avg = q.type === 'rating' ? `<p><b>ממוצע ${(vals.reduce((s, v) => s + Number(v), 0) / vals.length).toFixed(1)} מתוך 5</b></p>` : '';
  return h + avg + `<dl class="bars">${opts.map(o => { const n = vals.filter(v => v === o).length; return `<div><dt>${esc(o)}</dt><dd>${n ? `<i style="width:${n / max * 100}%"></i>` : ''}</dd><dd>${n}</dd></div>`; }).join('')}</dl>`;
}

/* ---------- יצירה ועריכה ---------- */
const newId = () => 'q' + Math.random().toString(36).slice(2, 10).padEnd(8, '0');
// שאלות משוב התחלתיות לאירוע חדש. אפשר לשנות או למחוק אותן בטופס
const FIRST_FEEDBACK = () => [{ id: newId(), type: 'rating', label: 'איך היה האירוע?', required: true }, { id: newId(), type: 'textarea', label: 'מה כדאי לשפר?', required: false }];

function editView(e, el) {
  const isNew = !e, draft = S.draft, v = draft || e || { registrationOpen: true, registrationQuestions: [], feedbackQuestions: FIRST_FEEDBACK() };
  S.draft = null;
  const Q = { registrationQuestions: structuredClone(v.registrationQuestions), feedbackQuestions: structuredClone(v.feedbackQuestions) };
  const f = (k, label, type, extra = '') => `<div class="f" id="w_${k}"><label for="${k}">${label}</label><input id="${k}" name="${k}" type="${type}" value="${esc(v[k])}" ${extra}></div>`;
  el.innerHTML = `${isNew ? '<button class="link" id="cancel">→ לכל האירועים</button><h1>אירוע חדש</h1>' : ''}<form id="ed" novalidate>
    ${f('name', 'שם האירוע', 'text', 'maxlength="100"')}${f('date', 'תאריך', 'date')}
    <div class="two">${f('startTime', 'התחלה', 'time')}${f('endTime', 'סיום <span class="opt">(לא חובה)</span>', 'time')}</div>
    ${f('location', 'מקום', 'text', 'maxlength="150"')}
    <div class="f"><label for="description">תיאור <span class="opt">(לא חובה)</span></label><textarea id="description" name="description" maxlength="2000">${esc(v.description)}</textarea></div>
    ${f('reminderAt', 'מתי לשלוח תזכורת למי שהשאיר מייל? <span class="opt">(לא חובה)</span>', 'datetime-local')}
    <label class="chk"><input type="checkbox" name="registrationOpen" ${v.registrationOpen ? 'checked' : ''}>ההרשמה פתוחה</label>
    ${[['registrationQuestions', 'שאלות נוספות בהרשמה'], ['feedbackQuestions', 'שאלות במשוב']].map(x => `<details data-b="${x[0]}"><summary>${x[1]} (<span class="n"></span>)</summary><div class="list"></div><button type="button" class="btn add">הוספת שאלה</button></details>`).join('')}
    <div id="err" role="alert"></div><button class="btn main">${isNew ? 'יצירת האירוע' : 'שמירת השינויים'}</button></form>`;
  if (isNew) { $('#cancel').onclick = listView; scrollTo(0, 0); }
  const form = $('#ed');
  // מציע תזכורת יום לפני האירוע, ב 10:00, כל עוד לא שינו אותה ידנית
  let touched = !isNew || !!draft; form.elements.reminderAt.oninput = () => { touched = true; };
  form.elements.date.onchange = () => {
    const d = form.elements.date.value; if (touched || !d) return;
    const [y, m, n] = d.split('-').map(Number), x = new Date(y, m - 1, n - 1), p = i => String(i).padStart(2, '0');
    form.elements.reminderAt.value = x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate()) + 'T10:00';
  };
  $$('details[data-b]', form).forEach(box => builder(box, Q[box.dataset.b]));
  form.onsubmit = async x => {
    x.preventDefault();
    const o = { id: e ? e.id : '', registrationOpen: form.elements.registrationOpen.checked, ...Q };
    ['name', 'date', 'startTime', 'endTime', 'location', 'description', 'reminderAt'].forEach(k => { o[k] = form.elements[k].value.trim(); });
    const need = [['name', 'צריך שם לאירוע'], ['date', 'צריך תאריך'], ['startTime', 'צריך שעת התחלה'], ['location', 'צריך מקום']];
    need.forEach(([k, m]) => fieldError($('#w_' + k), o[k] ? '' : m));
    const late = o.reminderAt && o.date && o.startTime && o.reminderAt >= o.date + 'T' + o.startTime;
    fieldError($('#w_reminderAt'), late ? 'התזכורת צריכה לצאת לפני תחילת האירוע' : '');
    const bad = need.find(n => !o[n[0]]) || (late && ['reminderAt']); $('#err').innerHTML = '';
    if (bad) { form.elements[bad[0]].focus(); return; }
    await busy($('.btn.main', form), 'שומרים…', async () => {
      try {
        const r = await team('save', { event: o }); toast(isNew ? 'האירוע נוצר' : 'השינויים נשמרו');
        if (await refresh()) { S.id = r.id; S.tab = 'reg'; eventView(); }
      } catch (y) { if (y.code === 'login') { S.draft = o; return login('הכניסה פגה. אחרי כניסה מחדש אפשר להמשיך את הטופס מאותו מקום.'); } $('#err').innerHTML = `<p class="alert">${esc(y.message)}</p>`; }
    });
  };
}

// בונה השאלות: הוספה, עריכה, הזזה ומחיקה. שום דבר לא נשמר עד הלחיצה על כפתור השמירה
function builder(box, list) {
  const wrap = $('.list', box);
  const draw = focus => {
    $('.n', box).textContent = list.length;
    wrap.innerHTML = list.map((q, i) => `<div class="q" data-i="${i}">
      <div class="f"><label for="l_${q.id}">שאלה ${i + 1}</label><input id="l_${q.id}" data-k="label" maxlength="150" value="${esc(q.label)}"></div>
      <div class="f"><label for="t_${q.id}">סוג התשובה</label><select id="t_${q.id}" data-k="type">${Object.entries(QUESTION_TYPES).map(([k, t]) => `<option value="${k}" ${k === q.type ? 'selected' : ''}>${t.name}</option>`).join('')}</select></div>
      ${QUESTION_TYPES[q.type].renderEditor ? QUESTION_TYPES[q.type].renderEditor(q) : ''}
      <label class="chk"><input type="checkbox" data-k="required" ${q.required ? 'checked' : ''}>חובה לענות</label>
      <div>${i ? '<button type="button" class="link" data-a="up">העברה למעלה</button>' : ''}<button type="button" class="link" data-a="del">מחיקת השאלה</button></div></div>`).join('');
    $$('.q', wrap).forEach(el => {
      const i = Number(el.dataset.i), q = list[i];
      $$('[data-k]', el).forEach(x => x.addEventListener(x.tagName === 'SELECT' || x.type === 'checkbox' ? 'change' : 'input', () => {
        const k = x.dataset.k; q[k] = x.type === 'checkbox' ? x.checked : k === 'options' ? x.value.split('\n').map(s => s.trim()).filter(Boolean) : x.value;
        if (k === 'type') { if (q.type === 'choice' && !q.options) q.options = []; draw('t_' + q.id); }
      }));
      $$('[data-a]', el).forEach(b => b.onclick = () => {
        if (b.dataset.a === 'up') { [list[i - 1], list[i]] = [list[i], list[i - 1]]; draw('l_' + q.id); }
        else { list.splice(i, 1); draw(); $('.add', box).focus(); }
      });
    });
    if (focus) { const x = document.getElementById(focus); if (x) x.focus(); }
  };
  $('.add', box).onclick = () => { const q = { id: newId(), type: 'text', label: '', required: false }; list.push(q); draw('l_' + q.id); };
  draw();
}
login();
