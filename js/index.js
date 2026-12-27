// index.js: רשימת האירועים הפתוחים להרשמה.
async function loadEvents() {
  const el = $('#list');
  el.innerHTML = '<div class="sk" role="status" aria-label="טוען אירועים"></div>';
  try {
    const list = await api('events', {}, true);
    el.innerHTML = list.length ? '<ul class="cards">' + list.map(e => `<li><a class="card" href="${esc(pageUrl('event.html', e.id))}">
      <span class="t">${esc(e.name)}</span>${esc(dateText(e.date))}<br>${esc(timeText(e))}, ${esc(e.location)}<br><span class="go">להרשמה</span></a></li>`).join('') + '</ul>'
      : '<div class="box"><p>אין כרגע אירועים פתוחים להרשמה.</p><p>אירועים חדשים מתפרסמים באינסטגרם: <a href="https://www.instagram.com/bgu.bonim/" class="ltr">@bgu.bonim</a></p></div>';
  } catch (e) { loadError(el, e, loadEvents); }
}
loadEvents();
