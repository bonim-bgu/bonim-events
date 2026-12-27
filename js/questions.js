// questions.js: סוגי השאלות, במקום אחד. כדי להוסיף סוג חדש מוסיפים כאן אובייקט, ואת השם שלו לרשימת TYPES בשרת.
const radios = (q, opts, col) => `<div class="pick${col ? ' col' : ''}">${opts.map(o => `<label><input type="radio" name="${q.id}" value="${esc(o)}">${esc(o)}</label>`).join('')}</div>`;
const picked = (r, q) => { const x = $(`[name="${q.id}"]:checked`, r); return x ? x.value : ''; };
const typed = (r, q) => $(`[name="${q.id}"]`, r).value.trim();

const QUESTION_TYPES = {
  rating: { name: 'דירוג 1 עד 5', group: true, getValue: picked,
    render: q => radios(q, ['1', '2', '3', '4', '5']) + '<div class="ends"><span>1 נמוך</span><span>5 גבוה</span></div>' },
  yesno: { name: 'כן או לא', group: true, getValue: picked, render: q => radios(q, ['כן', 'לא']) },
  choice: { name: 'בחירה מרשימה', group: true, getValue: picked, render: q => radios(q, q.options, true),
    renderEditor: q => `<div class="f"><label for="o_${q.id}">אפשרויות, כל אחת בשורה</label><textarea id="o_${q.id}" data-k="options">${esc((q.options || []).join('\n'))}</textarea></div>` },
  text: { name: 'תשובה קצרה', getValue: typed, render: q => `<input id="${q.id}" name="${q.id}" maxlength="300">` },
  textarea: { name: 'תשובה ארוכה', getValue: typed, render: q => `<textarea id="${q.id}" name="${q.id}" maxlength="2000"></textarea>` }
};

const Questions = {
  render: list => list.map(q => {
    const t = QUESTION_TYPES[q.type]; if (!t) return '';
    const label = esc(q.label) + (q.required ? '' : ' <span class="opt">(לא חובה)</span>');
    return t.group ? `<fieldset class="f" data-q="${q.id}"><legend>${label}</legend>${t.render(q)}</fieldset>`
      : `<div class="f" data-q="${q.id}"><label for="${q.id}">${label}</label>${t.render(q)}</div>`;
  }).join(''),
  // מחזיר { answers, bad }: התשובות, והשדה הראשון שחסר
  read(form, list) {
    const answers = {}; let bad = null;
    list.forEach(q => {
      const t = QUESTION_TYPES[q.type]; if (!t) return;
      const w = $(`[data-q="${q.id}"]`, form), v = t.getValue(form, q), err = q.required && !v ? 'צריך לענות על השאלה הזאת' : '';
      fieldError(w, err); if (err && !bad) bad = w;
      if (v) answers[q.id] = v;
    });
    return { answers, bad };
  }
};
