// feedback.js: טופס משוב אנונימי.
const page = $('#page');
async function loadForm() {
  page.innerHTML = '<div class="sk" role="status" aria-label="טוען"></div>';
  let ev;
  try { ev = await api('feedbackForm', { id: eventId() }, true); } catch (e) { return loadError(page, e, loadForm); }
  document.title = 'משוב: ' + ev.name;
  const head = `<h1 class="ev">${esc(ev.name)}</h1>`;
  if (!ev.open) { page.innerHTML = head + '<div class="box"><p>המשוב לאירוע הזה עדיין לא נפתח.</p></div>'; return; }
  page.innerHTML = head + `<p>המשוב אנונימי.</p><form id="fb" novalidate>${Questions.render(ev.questions)}
    <label class="trap" aria-hidden="true">website<input name="website" tabindex="-1" autocomplete="off"></label>
    <div id="err" role="alert"></div><button class="btn main">שליחת המשוב</button></form>`;
  $('#fb').onsubmit = async x => {
    x.preventDefault();
    const form = x.target, q = Questions.read(form, ev.questions); $('#err').innerHTML = '';
    if (q.bad) { $('input,textarea', q.bad).focus(); return; }
    if (!Object.keys(q.answers).length) { $('#err').innerHTML = '<p class="alert">צריך לענות לפחות על שאלה אחת</p>'; return; }
    await busy($('.main', form), 'שולחים…', async () => {
      try {
        await api('sendFeedback', { id: ev.id, website: form.elements.website.value, answers: q.answers });
        page.innerHTML = head + '<div class="box"><p tabindex="-1" id="ty"><b>תודה, המשוב נשלח.</b></p></div>'; scrollTo(0, 0); $('#ty').focus();
      } catch (e) { $('#err').innerHTML = `<p class="alert">${esc(e.message)}</p>`; }
    });
  };
}
loadForm();
