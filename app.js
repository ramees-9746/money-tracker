import * as L from './logic.js';
import { columnChart, showTip, hideTip, bucketName } from './charts.js';

const KEY = 'my-money';
const EXPENSE = { Food: '🍽️', Groceries: '🛒', Travel: '🚌', Fuel: '⛽', Bills: '🧾', Rent: '🏠', Shopping: '🛍️', Health: '💊',
  Education: '📚', Family: '👪', Fun: '🎬', EMI: '🏦', Insurance: '🛡️', Other: '📦' };
const INCOME = { Salary: '💼', Business: '🏪', Freelance: '💻', Gift: '🎁', Interest: '🏦', 'Other income': '💰' };
const SAVING = { Chitty: '🤝', SIP: '📈', 'Fixed deposit': '🔒', Gold: '🪙', 'Other savings': '🐷' }; // same names as SAVINGS in logic.js
const CATEGORIES = { expense: EXPENSE, income: INCOME, saving: SAVING, unsaved: SAVING };
const EMOJI = { ...EXPENSE, ...INCOME, ...SAVING };
const emojiFor = (c) => EMOJI[c] ?? '🏷️';
const LOAN = { lent: '↗', gotback: '↙', borrowed: '↙', repaid: '↗' };
const LOAN_TEXT = { lent: 'Lent to', gotback: 'Got back from', borrowed: 'Borrowed from', repaid: 'Paid back to' };

// ---------- saving ----------
let damaged = false;
let state = load();
function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (!raw) return L.newState();
    return { ...L.readBackup(raw), snoozeUntil: JSON.parse(raw).snoozeUntil ?? null };
  } catch {
    damaged = true;
    if (raw) try { localStorage.setItem(KEY + '-damaged', raw); } catch {} // never throw the old data away
    return L.newState();
  }
}
function save(next) {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {
    toast('Could not save. The phone storage may be full or blocked.');
    return false;
  }
  state = next;
  render();
  return true;
}
addEventListener('storage', (e) => { if (e.key === KEY) { state = load(); render(); } });

// ---------- small helpers ----------
const today = () => L.toISO(new Date());
const cash = (v, opts) => L.money(v, state.currency, opts);
// User text always goes in as text nodes, never as HTML.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
}
const ICONS = {
  home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 2.9-6 6.500-6s6.500 2.400 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.200M18 14.500c2.100.8 3.500 2.800 3.500 5.500',
  history: 'M5 6h14M5 12h14M5 18h9', reports: 'M5 20v-7M12 20V5M19 20v-10', add: 'M12 5v14M5 12h14',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400zM9 19.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400z',
  edit: 'M4 20h4L19.500 8.500l-4-4L4 16zM13 7l4 4', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18',
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(svg.namespaceURI, 'path');
  p.setAttribute('d', ICONS[name]); svg.append(p);
  return svg;
}
const iconBtn = (name, label, onclick, extra = {}) => h('button', { class: 'icon', type: 'button', 'aria-label': label, onclick, ...extra }, icon(name));
const btn = (label, onclick, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick }, label);
const plain = (v) => cash(v).replace(L.currencySymbol(state.currency), '').trim(); // for narrow tables
const go = (hash) => { location.hash = hash; };

let toastTimer;
function toast(text, action, fn) {
  const el = document.getElementById('toast');
  el.replaceChildren(text, ...(action ? [h('button', { type: 'button', onclick: () => { el.hidden = true; fn(); } }, action)] : []));
  el.hidden = false;
  if (el.showPopover) { // the top layer, so an open form cannot cover it
    el.popover = 'manual';
    if (el.matches(':popover-open')) el.hidePopover();
    el.showPopover();
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, action ? 7000 : 3500);
}
function openDialog(form, label) {
  const d = h('dialog', { 'aria-label': label }, form);
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
function confirmBox(title, text, okLabel) {
  return new Promise((done) => {
    let ok = false;
    const d = openDialog(h('form', { onsubmit: (e) => e.preventDefault() }, h('h2', {}, title), h('p', {}, text),
      h('div', { class: 'row' }, btn('Cancel', () => d.close()), btn(okLabel, () => { ok = true; d.close(); }, 'bad'))), title);
    d.addEventListener('close', () => done(ok));
  });
}
const dueText = (p) => (p.due < today() ? 'Late since ' : p.due === today() ? 'Due today, ' : 'Due ') + L.fmtDate(p.due);
const owesText = (name, owes) => owes > 0 ? `${name} owes you ${cash(owes)}` : owes < 0 ? `You owe ${name} ${cash(-owes)}` : `You and ${name} are settled`;

// ---------- category buttons, with "+ New" for my own ----------
function categoryChips(list, chosen, type, choose) {
  const own = state.cats[type] ?? [];
  const all = [...new Set([...list, ...own, ...(chosen ? [chosen] : [])])];
  const box = all.map((c) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(c === chosen), onclick: () => choose(c) }, `${emojiFor(c)} ${c}`));
  if (!state.cats[type]) return box;
  return [...box, h('button', { type: 'button', class: 'chip', onclick: (ev) => {
    const input = h('input', { maxlength: 24, autocomplete: 'off', autocapitalize: 'words', 'aria-label': 'New category name', placeholder: 'New category' });
    const add = () => {
      const name = L.cleanName(input.value);
      if (!name) return input.focus();
      const same = [...Object.keys(EMOJI), ...state.cats.expense, ...state.cats.income].find((c) => L.personKey(c) === L.personKey(name));
      if (same) return all.includes(same) ? choose(same) : toast(`“${same}” is already used for another type.`);
      if (save({ ...state, cats: { ...state.cats, [type]: [...state.cats[type], name] } })) choose(name);
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    ev.currentTarget.replaceWith(h('span', { class: 'newcat field' }, input, btn('Add', add)));
    input.focus();
  } }, '+ New')];
}

// ---------- add / edit ----------
// rule: confirms one due monthly payment
function entryForm({ entry, type = 'expense', personId = null, rule } = {}) {
  const d = entry ? { ...entry } : rule ? L.ruleEntry(rule) : { type, personId, date: today(), note: '' };
  const settle = d.type === 'gotback' || d.type === 'repaid';
  const known = L.people({ ...state, entries: state.entries.filter((e) => e.id !== entry?.id) })
    .sort((a, b) => b.used - a.used || a.name.localeCompare(b.name)); // last used first
  const sym = L.currencySymbol(state.currency);

  const amount = h('input', { inputmode: 'decimal', autocomplete: 'off', 'aria-label': `Amount in ${state.currency}`, placeholder: '0',
    value: d.amount ? L.amountText(d.amount) : '', oninput: () => update() });
  const who = h('input', { autocomplete: 'off', autocapitalize: 'words', maxlength: 60, placeholder: known.length ? 'Search or type a new name' : 'Type a name', oninput: () => update() });
  const date = h('input', { type: 'date', value: d.date, max: today() });
  const note = h('input', { value: d.note, maxlength: 200, autocomplete: 'off', placeholder: 'Optional' });
  const due = h('input', { type: 'date', oninput: () => { d.dueTouched = true; } });
  const old = h('input', { type: 'checkbox', role: 'switch', checked: d.old === true });
  const oldBox = h('label', { class: 'switch' }, h('span', {}, 'Old loan', h('small', {}, 'From before this app. Balance stays the same.')), old);
  const dueBox = h('label', { class: 'field' }, 'Return by (optional)', due);
  const cats = h('div', { class: 'chips', role: 'group', 'aria-label': 'Category' });
  const names = h('div', { class: 'chips', role: 'group', 'aria-label': 'People' });
  const result = h('p', { class: 'muted', 'aria-live': 'polite' });
  const full = h('button', { type: 'button', class: 'chip' });
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const personBox = h('div', { class: 'field' }, h('span', {}, 'Person'), names, !settle && h('label', {}, who));
  who.setAttribute('aria-label', 'Search or add a person');
  const pick = (id, newName = null) => { d.personId = id; d.newName = newName; who.value = ''; update(); };
  const catBox = h('div', { class: 'field' }, h('span', {}, 'Category'), cats);
  const seg = h('div', { class: 'seg three', role: 'group', 'aria-label': 'Type' }, ['expense', 'income', 'saving', 'lent', 'borrowed', 'unsaved'].map((t) =>
    h('button', { type: 'button', 'data-t': t, onclick: () => { d.type = t; d.category = null; update(); } }, L.TYPES[t].label)));

  function update() {
    error.hidden = true;
    const loan = L.needsPerson(d.type);
    for (const b of seg.children) b.setAttribute('aria-pressed', b.dataset.t === d.type);
    catBox.hidden = loan; personBox.hidden = !loan;
    if (!loan) {
      const key = d.type + '|' + d.category; // redraw only on change, so a half-typed new name is not lost
      if (cats.dataset.key !== key) {
        cats.dataset.key = key;
        cats.replaceChildren(...categoryChips(Object.keys(CATEGORIES[d.type]), d.category, d.type, (c) => { d.category = c; update(); }));
      }
    }
    const q = L.personKey(who.value), typed = L.cleanName(who.value);
    const chosen = known.find((p) => p.id === d.personId);
    const found = settle ? [] : known.filter((p) => p !== chosen && L.personKey(p.name).includes(q)).slice(0, 8);
    const chip = (label, on, fn) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), onclick: fn }, label);
    names.replaceChildren(...[
      chosen && chip(chosen.name, true, () => !settle && pick(null)),
      d.newName && chip('New: ' + d.newName, true, () => pick(null)),
      ...found.map((p) => chip(p.name, false, () => pick(p.id))),
      q && !L.findPerson(state, typed) && chip(`+ Add “${typed}”`, false, () => pick(null, typed)),
    ].filter(Boolean));
    const name = chosen?.name ?? d.newName, before = chosen?.owes ?? 0;
    const v = L.parseAmount(amount.value, L.digitsFor(state.currency));
    result.hidden = !(loan && name && v);
    if (!result.hidden) result.textContent = 'After this: ' + owesText(name, before + L.TYPES[d.type].owed * v) + '.';
    dueBox.hidden = !loan || settle;
    oldBox.hidden = !L.canBeOld(d.type);
    if (!d.dueTouched) due.value = (before || entry ? chosen?.due : null) ?? '';
    const rest = settle ? before * -L.TYPES[d.type].owed : 0;
    full.hidden = !(rest > 0) || v === rest;
    full.textContent = `Full amount ${cash(rest)}`;
    full.onclick = () => { amount.value = L.amountText(rest); update(); };
  }
  const fail = (text, el) => { error.textContent = text; error.hidden = false; el?.focus(); };
  function submit(ev) {
    ev.preventDefault();
    const v = L.parseAmount(amount.value, L.digitsFor(state.currency));
    if (!v) return fail('Enter an amount, like 250 or 99.50.', amount);
    const loan = L.needsPerson(d.type);
    const typed = L.cleanName(who.value);
    if (loan && typed && !settle) { // typed but not tapped
      const same = L.findPerson(state, typed), similar = known.find((p) => L.personKey(p.name).includes(L.personKey(typed)));
      if (!same && similar) return fail(`Tap ${similar.name} in the list, or tap + Add “${typed}”.`, who);
      pick(same?.id ?? null, same ? null : typed);
    }
    if (loan && !d.personId && !d.newName) return fail('Choose a person, or type a new name.', who);
    if (!loan && !d.category) return fail('Choose a category.', cats.firstChild);
    if (!L.isDate(date.value) || date.value > today()) return fail('Choose today or an earlier date.', date);
    let folk = state.people, loanTo = d.personId;
    if (loan && !loanTo) {
      loanTo = L.findPerson(state, d.newName)?.id ?? crypto.randomUUID();
      if (!folk.some((p) => p.id === loanTo)) folk = [...folk, { id: loanTo, name: d.newName, phone: '', note: '', due: null }];
    }
    if (loan && !settle) folk = folk.map((p) => (p.id === loanTo ? { ...p, due: L.isDate(due.value) ? due.value : null } : p));
    const saved = {
      id: entry?.id ?? (rule ? d.id : crypto.randomUUID()), created: entry?.created ?? Date.now(), type: d.type, amount: v, date: date.value,
      note: note.value.trim(), ...(loan ? { personId: loanTo, ...(L.canBeOld(d.type) && old.checked && { old: true }) } : { category: d.category, ...(d.rule && { rule: d.rule }) }),
    };
    // Read the latest list, in case another open tab changed it.
    const list = entry ? state.entries.map((e) => (e.id === entry.id ? saved : e)) : [...state.entries.filter((e) => e.id !== saved.id), saved];
    const rules = rule ? state.rules.map((r) => (r.id === rule.id && r.next === rule.next ? L.afterPaid(r) : r)) : state.rules;
    if (save({ ...state, people: folk, rules, entries: list })) { dlg.close(); toast('Saved'); }
  }
  function remove() {
    if (!save({ ...state, entries: state.entries.filter((e) => e.id !== entry.id) })) return;
    dlg.close();
    toast('Deleted', 'Undo', () => save({ ...state, entries: [...state.entries, entry] }));
  }

  const title = settle ? { gotback: 'Got money back', repaid: 'I paid back' }[d.type] : rule ? 'Confirm payment' : entry ? 'Edit entry' : 'Add entry';
  const dlg = openDialog(h('form', { onsubmit: submit, novalidate: true },
    h('div', { class: 'top' }, h('h1', {}, title), iconBtn('close', 'Close', () => dlg.close())),
    !settle && !rule && seg,
    h('div', { class: 'amount' }, h('span', {}, sym), amount), h('div', { class: 'chips' }, full),
    catBox, personBox, oldBox, dueBox, result,
    h('div', { class: 'row' }, h('label', { class: 'field' }, 'Date', date), h('label', { class: 'field' }, 'Note', note)),
    error,
    h('div', { class: 'row' }, entry && btn('Delete', remove, 'bad'), h('button', { class: 'btn main', type: 'submit' }, 'Save'))), title);
  update();
  amount.focus();
}

// ---------- people list ----------
function personForm(person) {
  const name = h('input', { value: person?.name ?? '', maxlength: 60, autocomplete: 'off', autocapitalize: 'words' });
  const phone = h('input', { type: 'tel', value: person?.phone ?? '', maxlength: 25, autocomplete: 'off', placeholder: 'Optional' });
  const note = h('input', { value: person?.note ?? '', maxlength: 200, autocomplete: 'off', placeholder: 'Optional, like “office friend”' });
  const open = person && L.people(state).find((p) => p.id === person.id)?.owes; // a return date only matters while money is open
  const due = h('input', { type: 'date', value: person?.due ?? '' });
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const fail = (text) => { error.textContent = text; error.hidden = false; name.focus(); };
  const used = person && state.entries.some((e) => e.personId === person.id);
  function submit(ev) {
    ev.preventDefault();
    const clean = L.cleanName(name.value), same = L.findPerson(state, clean);
    if (!clean) return fail('Enter a name.');
    if (same && same.id !== person?.id) return fail(`${same.name} is already on your list. Add something to tell them apart, like “${clean} office”.`);
    const saved = { id: person?.id ?? crypto.randomUUID(), name: clean, phone: phone.value.trim(), note: note.value.trim(),
      due: open && L.isDate(due.value) ? due.value : null };
    const people = person ? state.people.map((p) => (p.id === person.id ? saved : p)) : [...state.people, saved];
    if (save({ ...state, people })) { dlg.close(); toast('Saved'); }
  }
  function remove() {
    if (!save({ ...state, people: state.people.filter((p) => p.id !== person.id) })) return;
    dlg.close(); go('people');
    toast('Deleted', 'Undo', () => save({ ...state, people: [...state.people, person] }));
  }
  const title = person ? 'Edit person' : 'Add person';
  const dlg = openDialog(h('form', { onsubmit: submit, novalidate: true },
    h('div', { class: 'top' }, h('h1', {}, title), iconBtn('close', 'Close', () => dlg.close())),
    h('label', { class: 'field' }, 'Name', name), h('label', { class: 'field' }, 'Phone', phone), h('label', { class: 'field' }, 'Note', note),
    open && h('label', { class: 'field' }, 'Return by (optional)', due), error,
    used && h('p', { class: 'muted' }, 'This person has entries, so they cannot be deleted.'),
    h('div', { class: 'row' }, person && !used && btn('Delete', remove, 'bad'), h('button', { class: 'btn main', type: 'submit' }, 'Save'))), title);
  name.focus();
}
// Chrome on Android can hand over only the contacts I choose.
async function importContacts() {
  let chosen;
  try { chosen = await navigator.contacts.select(['name', 'tel'], { multiple: true }); } catch { return toast('Could not open your contacts.'); }
  const people = [...state.people];
  for (const c of chosen) {
    const name = L.cleanName(c.name?.[0]).slice(0, 60);
    if (name && !L.findPerson({ people }, name)) people.push({ id: crypto.randomUUID(), name, phone: c.tel?.[0] ?? '', note: '', due: null });
  }
  const n = people.length - state.people.length;
  if (chosen.length && save({ ...state, people })) toast(n ? `Added ${n} ${n === 1 ? 'person' : 'people'}` : 'They are already on your list.');
}

// ---------- monthly payments ----------
function ruleForm(rule) {
  const d = { category: rule?.category ?? null, ask: rule?.ask ?? false };
  const digits = L.digitsFor(state.currency);
  const amount = h('input', { inputmode: 'decimal', autocomplete: 'off', placeholder: '0', 'aria-label': `Amount in ${state.currency}`, value: rule ? L.amountText(rule.amount) : '', oninput: () => update() });
  const name = h('input', { value: rule?.name ?? '', maxlength: 60, autocomplete: 'off', placeholder: 'Like “Bike loan”' });
  const next = h('input', { type: 'date', value: rule?.next ?? today(), oninput: () => update() });
  const left = h('input', { inputmode: 'numeric', autocomplete: 'off', placeholder: 'No end', value: rule?.left ?? '', oninput: () => update() });
  const first = ['Chitty', 'SIP', 'EMI', 'Rent', 'Bills', 'Insurance'];
  const cats = h('div', { class: 'chips', role: 'group', 'aria-label': 'Category' });
  const mode = h('div', { class: 'seg', role: 'group', 'aria-label': 'How to add' }, [[false, 'Add by itself'], [true, 'Ask me first']].map(([ask, label]) =>
    h('button', { type: 'button', 'data-ask': String(ask), onclick: () => { d.ask = ask; update(); } }, label)));
  const hint = h('p', { class: 'muted', 'aria-live': 'polite' });
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const fail = (text, el) => { error.textContent = text; error.hidden = false; el?.focus(); };
  const leftValue = () => (left.value.trim() === '' ? null : /^\d{1,3}$/.test(left.value.trim()) ? Number(left.value) : NaN);
  function read() {
    return { id: rule?.id ?? crypto.randomUUID(), name: L.cleanName(name.value) || d.category, category: d.category, amount: L.parseAmount(amount.value, digits),
      // keep day 31 when February shortened the date and I did not change it
      day: rule && next.value === rule.next ? rule.day : Number(next.value.slice(8)), next: next.value, left: leftValue(), ask: d.ask, paused: rule?.paused ?? false };
  }
  const oldest = L.addMonths(today(), -60);
  const dateOk = () => L.isDate(next.value) && next.value >= oldest;
  function update() {
    error.hidden = true;
    if (cats.dataset.key !== String(d.category)) {
      cats.dataset.key = String(d.category);
      cats.replaceChildren(...categoryChips([...first, ...Object.keys({ ...SAVING, ...EXPENSE })], d.category, 'expense', (c) => { d.category = c; update(); }));
    }
    for (const b of mode.children) b.setAttribute('aria-pressed', b.dataset.ask === String(d.ask));
    const past = dateOk() && !Number.isNaN(leftValue()) ? L.countDue(read(), today()) : 0;
    hint.textContent = d.ask ? 'Good when the amount changes, like a chitty. You check the amount each month before it is added.'
      : 'Good for a fixed amount, like an SIP or EMI. It is added on its date.' + (past ? ` ${past} ${past === 1 ? 'payment' : 'payments'} up to today will be added when you save.` : '');
  }
  function submit(ev) {
    ev.preventDefault();
    const r = read();
    if (!r.amount) return fail('Enter an amount, like 5000.', amount);
    if (!r.category) return fail('Choose a category.', cats.firstChild);
    if (!dateOk()) return fail('Choose a payment date within the last 5 years or later.', next);
    if (Number.isNaN(r.left)) return fail('Payments left must be a whole number, or empty.', left);
    const rules = rule ? state.rules.map((x) => (x.id === rule.id ? r : x)) : [...state.rules, r];
    if (!save({ ...state, rules })) return;
    dlg.close();
    if (!catchUp()) toast('Saved');
  }
  const change = (fn, text) => () => { if (save({ ...state, rules: state.rules.map((x) => (x.id === rule.id ? fn(x) : x)) })) { dlg.close(); toast(text); } };
  function remove() {
    if (!save({ ...state, rules: state.rules.filter((x) => x.id !== rule.id) })) return;
    dlg.close();
    toast('Deleted. Payments already added are kept.', 'Undo', () => save({ ...state, rules: [...state.rules, rule] }));
  }
  const paid = rule ? state.entries.filter((e) => e.rule === rule.id) : [];
  const title = rule ? 'Edit monthly payment' : 'Add monthly payment';
  const dlg = openDialog(h('form', { onsubmit: submit, novalidate: true },
    h('div', { class: 'top' }, h('h1', {}, title), iconBtn('close', 'Close', () => dlg.close())),
    rule && h('p', { class: 'muted' }, `Paid ${paid.length} ${paid.length === 1 ? 'time' : 'times'} in this app, ${cash(paid.reduce((s, e) => s + e.amount, 0))} in total. Changes here apply to future payments only.`),
    h('div', { class: 'amount' }, h('span', {}, L.currencySymbol(state.currency)), amount),
    h('div', { class: 'field' }, h('span', {}, 'Category'), cats), h('label', { class: 'field' }, 'Name', name),
    h('div', { class: 'row' }, h('label', { class: 'field' }, 'Next payment date', next), h('label', { class: 'field' }, 'Payments left', left)),
    mode, hint, error,
    h('div', { class: 'row' }, rule && btn('Delete', remove, 'bad'),
      rule && rule.left !== 0 && (rule.paused ? btn('Resume', change((x) => L.resume(x, today()), 'Resumed')) : btn('Pause', change((x) => ({ ...x, paused: true }), 'Paused'))),
      h('button', { class: 'btn main', type: 'submit' }, 'Save'))), title);
  update();
  if (!rule) amount.focus();
}
// A phone web app cannot run while closed, so payments that came due are added when it opens.
function catchUp() {
  const r = L.runRules(state, today());
  if (!r.added.length || !save(r.state)) return false;
  toast(r.added.length === 1 ? `Added ${r.added[0].note}: ${cash(r.added[0].amount)}` : `Added ${r.added.length} monthly payments`);
  return true;
}
function ruleItem(r) {
  const sub = r.left === 0 ? 'Finished' : r.paused ? 'Paused' : `${L.fmtDate(r.next)}${r.left === null ? '' : ` · ${r.left} left`}`;
  return h('button', { class: 'item', type: 'button', onclick: () => ruleForm(r) },
    h('span', { class: 'emoji', 'aria-hidden': 'true' }, emojiFor(r.category)),
    h('span', { class: 'mid' }, h('span', {}, r.name), h('span', { class: 'muted' }, sub)),
    h('span', { class: 'amt' }, cash(r.amount), L.isActive(r) && h('small', {}, r.ask ? 'asks first' : 'automatic')));
}
const byNext = (a, b) => a.next.localeCompare(b.next);
function dueCards() {
  return state.rules.filter((r) => r.ask && L.isDue(r, today())).sort(byNext).map((r) => h('div', { class: 'card' },
    h('h2', {}, `${r.name} is due`), h('p', { class: 'muted' }, `${L.fmtDate(r.next)} · about ${cash(r.amount)}`),
    h('div', { class: 'row' },
      btn('Skip', () => { if (save({ ...state, rules: state.rules.map((x) => (x.id === r.id ? L.afterSkip(x) : x)) })) toast('Skipped', 'Undo', () => save({ ...state, rules: state.rules.map((x) => (x.id === r.id ? r : x)) })); }),
      btn('I paid', () => entryForm({ rule: r }), 'main'))));
}
function payments() {
  const on = state.rules.filter(L.isActive).sort(byNext), off = state.rules.filter((r) => !L.isActive(r));
  const sum = (list) => list.reduce((s, r) => s + r.amount, 0), kept = sum(on.filter((r) => L.isSaving(r.category)));
  return [
    h('div', { class: 'top' }, iconBtn('back', 'Back to home', () => go('home')), h('h1', {}, 'Monthly payments'), h('span', { class: 'icon' })),
    h('div', { class: 'card hero' }, h('span', { class: 'muted' }, 'Going out every month'), h('b', {}, cash(sum(on))), kept > 0 && h('span', { class: 'muted' }, `${cash(kept)} of this is savings`)),
    dueCards(),
    btn('Add monthly payment', () => ruleForm(), 'main'),
    on.length ? listCard(on.map(ruleItem)) : h('div', { class: 'card empty' }, 'Add your chitty, SIP, EMI or rent once. The app then keeps track of it every month.'),
    off.length > 0 && h('section', {}, h('div', { class: 'head' }, h('h2', {}, 'Paused or finished')), listCard(off.map(ruleItem))),
  ];
}

// ---------- shared pieces ----------
function entryItem(e, { showDate = true, inPerson = false } = {}) {
  const loan = L.needsPerson(e.type), v = L.cashEffect(e);
  const title = loan ? (inPerson ? L.TYPES[e.type].label : `${LOAN_TEXT[e.type]} ${L.personName(state, e.personId)}`) : e.type === 'unsaved' ? `From ${e.category}` : e.category;
  const sub = [showDate && L.fmtDate(e.date), e.old && 'Old loan', e.note].filter(Boolean).join(' · ');
  return h('button', { class: 'item', type: 'button', onclick: () => entryForm({ entry: e }) },
    h('span', { class: 'emoji', 'aria-hidden': 'true' }, loan ? LOAN[e.type] : emojiFor(e.category)),
    h('span', { class: 'mid' }, h('span', {}, title), sub && h('span', { class: 'muted' }, sub)),
    h('span', { class: 'amt' + (v > 0 ? ' in' : '') }, e.old ? cash(e.amount) : cash(v, { sign: true })));
}
const listCard = (items) => h('div', { class: 'card list' }, items);
const tile = (label, value, small, onclick) =>
  h(onclick ? 'button' : 'div', { class: 'tile', type: onclick && 'button', onclick }, h('span', { class: 'muted' }, label), h('b', {}, value), small && h('small', {}, small));
function change(now, before, versus) {
  if (!before) return null;
  const p = Math.round((now / before - 1) * 100);
  return p === 0 ? `No change vs ${versus}` : `${p > 0 ? '▲' : '▼'} ${Math.abs(p)}% vs ${versus}`;
}

// ---------- screens ----------
function home() {
  const now = today(), r = L.periodRange('month', now);
  const t = L.totals(state.entries, r.from, r.to), p = L.totals(state.entries, r.prev.from, r.prev.to);
  const owed = L.owedTotals(L.people(state));
  const settleSoon = L.dueSoon(state, now);
  const everSaved = L.totals(state.entries, '0000-01-01', now).saving;
  const coming = state.rules.filter(L.isActive).sort(byNext);
  const recent = L.newestFirst(state.entries).slice(0, 6);
  const needsBackup = state.entries.length >= 10 && (!state.snoozeUntil || now >= state.snoozeUntil)
    && (!state.lastBackup || L.daysBetween(state.lastBackup, now) > 8);
  return [
    h('div', { class: 'top' }, h('h1', {}, 'My Money'), iconBtn('gear', 'Settings', () => go('settings'))),
    h('div', { class: 'card hero' }, h('span', { class: 'muted' }, 'Money I have now'), h('b', {}, cash(L.balance(state))),
      state.openingSet && h('button', { type: 'button', class: 'check', onclick: checkBalance }, 'Does this match?')),
    damaged && h('div', { class: 'card' }, h('h2', {}, 'Your saved data could not be read'),
      h('p', { class: 'muted' }, 'A copy of it is kept on this device. To continue, restore your latest backup file.'), btn('Open Settings', () => go('settings'), 'main')),
    updateReady && h('div', { class: 'card' }, h('h2', {}, 'A new version is ready'), btn('Update now', updateReady, 'main')),
    !state.openingSet && openingCard(),
    dueCards(),
    settleSoon.length > 0 && h('section', {}, h('div', { class: 'head' }, h('h2', {}, 'Time to settle')), listCard(settleSoon.map(personItem))),
    state.limit && limitCard(t.expense),
    needsBackup && h('div', { class: 'card' }, h('h2', {}, 'Time to back up'),
      h('p', { class: 'muted' }, 'Your data is only on this phone. Save a copy somewhere else.'),
      h('div', { class: 'row' }, btn('Later', () => save({ ...state, snoozeUntil: L.addDays(now, 3) })), btn('Back up now', backup, 'main'))),
    h('div', { class: 'tiles' },
      tile('Spent this month', cash(t.expense), change(t.expense, p.expense, 'same days last month'), () => go('reports')),
      tile('Income this month', cash(t.income), null, () => go('reports')),
      tile('People owe me', cash(owed.toMe), null, () => go('people')),
      tile('I owe', cash(owed.byMe), null, () => go('people')),
      everSaved > 0 && tile('Savings this month', cash(t.saving), `${cash(everSaved)} put in so far`, () => go('reports'))),
    h('section', {}, h('div', { class: 'head' }, h('h2', {}, 'Monthly payments'),
      h('button', { type: 'button', onclick: () => go('payments') }, state.rules.length ? 'See all' : 'Add')),
      coming.length ? listCard(coming.slice(0, 3).map(ruleItem))
        : h('div', { class: 'card muted' }, 'Add your chitty, SIP or EMI once, and it is tracked every month.')),
    h('section', {}, h('div', { class: 'head' }, h('h2', {}, 'Recent'),
      recent.length > 0 && h('button', { type: 'button', onclick: () => go('history') }, 'See all')),
      recent.length ? listCard(recent.map((e) => entryItem(e)))
        : h('div', { class: 'card empty' }, h('p', {}, 'Nothing here yet. Tap + to add your first expense, income or loan.'))),
  ];
}
function limitCard(spent) {
  const s = L.limitStatus(spent, state.limit, today());
  const bar = h('div', { class: 'fill ' + s.level });
  bar.style.width = Math.min(100, s.share * 100) + '%';
  const text = { ok: `${cash(s.left)} left to spend`, near: `⚠ Only ${cash(s.left)} left to spend`, over: `⛔ Over your limit by ${cash(-s.left)}` }[s.level];
  return h('div', { class: 'card limit' }, h('h2', {}, text),
    h('div', { class: 'meter', role: 'meter', 'aria-label': 'Spending limit used', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.min(100, Math.round(s.share * 100)) }, bar),
    h('p', { class: 'muted' }, `${cash(spent)} of ${cash(state.limit)} spent this month${s.perDay ? `. About ${cash(s.perDay)} a day is left.` : '.'}`));
}
// Compares the app with real money and records what I forgot to enter.
function checkBalance() {
  const have = L.balance(state), digits = L.digitsFor(state.currency);
  const input = h('input', { inputmode: 'decimal', autocomplete: 'off', placeholder: '0', 'aria-label': `Real amount in ${state.currency}`, oninput: () => update() });
  const result = h('p', { 'aria-live': 'polite' });
  const ok = h('button', { class: 'btn main', type: 'submit' }, 'Save');
  const diff = () => { const v = L.parseAmount(input.value, digits); return v == null ? null : v - have; };
  function update() {
    const x = diff();
    ok.disabled = !x;
    result.textContent = x == null ? 'Count your cash and bank money together and enter it above.' : x === 0 ? 'It matches. Nothing to fix.'
      : x < 0 ? `You have ${cash(-x)} less than the app shows. Save adds it as spending under “Other”.` : `You have ${cash(x)} more than the app shows. Save adds it as “Other income”.`;
  }
  const dlg = openDialog(h('form', { novalidate: true, onsubmit: (ev) => {
    ev.preventDefault();
    const x = diff();
    if (!x) return;
    const e = { id: crypto.randomUUID(), created: Date.now(), type: x < 0 ? 'expense' : 'income', category: x < 0 ? 'Other' : 'Other income', amount: Math.abs(x), date: today(), note: 'Balance correction' };
    if (save({ ...state, entries: [...state.entries, e] })) { dlg.close(); toast('Balance corrected', 'Undo', () => save({ ...state, entries: state.entries.filter((y) => y.id !== e.id) })); }
  } }, h('div', { class: 'top' }, h('h1', {}, 'Check my balance'), iconBtn('close', 'Close', () => dlg.close())),
  h('p', { class: 'muted' }, `The app shows ${cash(have)}. How much do you really have?`),
  h('div', { class: 'amount' }, h('span', {}, L.currencySymbol(state.currency)), input), result, ok), 'Check my balance');
  update();
  input.focus();
}
function openingCard() {
  const input = h('input', { inputmode: 'decimal', autocomplete: 'off', placeholder: '0' });
  const err = h('p', { class: 'error', role: 'alert', hidden: true }, 'Enter a number, like 5000.');
  return h('div', { class: 'card' }, h('h2', {}, 'How much money do you have now?'),
    h('p', { class: 'muted' }, 'Count cash and bank together. The app starts from this amount.'),
    h('div', { class: 'row' }, h('label', { class: 'field' }, `Amount (${L.currencySymbol(state.currency)})`, input)), err,
    btn('Set starting amount', () => {
      const v = L.parseAmount(input.value, L.digitsFor(state.currency));
      if (v == null) { err.hidden = false; return input.focus(); }
      // Entries already added happened before this count, so work back to the starting point.
      save({ ...state, opening: v - (L.balance(state) - state.opening), openingSet: true });
    }, 'main'));
}

const personItem = (p) => h('button', { class: 'item', type: 'button', onclick: () => go('person/' + encodeURIComponent(p.id)) },
  h('span', { class: 'emoji', 'aria-hidden': 'true' }, [...p.name][0].toUpperCase()),
  h('span', { class: 'mid' }, h('span', {}, p.name), h('span', { class: 'muted' }, p.owes && p.due ? dueText(p) : p.last ? 'Last: ' + L.fmtDate(p.last) : p.note || 'No entries yet')),
  p.count > 0 && h('span', { class: 'amt' }, p.owes ? cash(Math.abs(p.owes)) : 'Settled'));
let peopleQuery = '';
function peopleScreen() {
  const list = L.people(state), owed = L.owedTotals(list);
  const out = h('div', { class: 'cards' });
  const group = (title, rows) => rows.length > 0 && h('section', {}, h('div', { class: 'head' }, h('h2', {}, title)), listCard(rows.map(personItem)));
  function fill() {
    const hit = list.filter((p) => L.personKey(p.name).includes(L.personKey(peopleQuery)));
    const groups = [group('To get from', hit.filter((p) => p.owes > 0)), group('To give to', hit.filter((p) => p.owes < 0)),
      group('No balance', hit.filter((p) => !p.owes))].filter(Boolean);
    out.replaceChildren(...(groups.length ? groups : [h('div', { class: 'card empty' }, list.length ? 'No one matches your search.'
      : 'Add the people you lend to or borrow from. Then you only tap a name, and the app shows what is left to give or get.')]));
  }
  if (list.length <= 6) peopleQuery = '';
  fill();
  return [
    h('div', { class: 'top' }, h('h1', {}, 'People')),
    h('div', { class: 'tiles' }, tile('People owe me', cash(owed.toMe)), tile('I owe', cash(owed.byMe))),
    h('div', { class: 'row' }, btn('I lent', () => entryForm({ type: 'lent' }), 'main'), btn('I borrowed', () => entryForm({ type: 'borrowed' }))),
    h('div', { class: 'row' }, btn('Add person', () => personForm()), 'contacts' in navigator && btn('From contacts', importContacts)),
    list.length > 6 && h('label', { class: 'field' }, 'Search', h('input', { type: 'search', value: peopleQuery, oninput: (e) => { peopleQuery = e.target.value; fill(); } })),
    out,
  ];
}
function personScreen(id) {
  const p = L.people(state).find((q) => q.id === id);
  if (!p) return [h('div', { class: 'top' }, iconBtn('back', 'Back to people', () => go('people'))), h('div', { class: 'card empty' }, 'This person is not on your list.')];
  const list = L.newestFirst(state.entries).filter((e) => e.personId === id);
  const add = (type) => () => entryForm({ type, personId: id });
  const tel = p.phone.replace(/[^\d+]/g, '');
  return [
    h('div', { class: 'top' }, iconBtn('back', 'Back to people', () => go('people')), h('h1', {}, p.name), iconBtn('edit', 'Edit person', () => personForm(state.people.find((q) => q.id === id)))),
    h('div', { class: 'card hero' }, h('span', { class: 'muted' }, p.owes > 0 ? 'Owes you' : p.owes < 0 ? 'You owe' : p.count ? 'All settled' : 'No entries yet'), h('b', {}, cash(Math.abs(p.owes))), p.owes !== 0 && p.due && h('span', { class: 'muted' }, dueText(p))),
    (tel || p.note) && h('p', { class: 'muted' }, p.note, p.note && tel ? ' · ' : '', tel && h('a', { class: 'link', href: 'tel:' + tel }, 'Call ' + p.phone)),
    h('div', { class: 'row' },
      p.owes > 0 && btn('Got money back', add('gotback'), 'main'), p.owes < 0 && btn('I paid back', add('repaid'), 'main'),
      btn(p.owes > 0 ? 'Lend more' : 'Lend', add('lent')), btn(p.owes < 0 ? 'Borrow more' : 'Borrow', add('borrowed')),
      p.owes > 0 && btn('Send reminder', () => remind(p))),
    list.length > 0 && listCard(list.map((e) => entryItem(e, { inPerson: true }))),
  ];
}

// Opens the phone's share menu. Nothing is sent until I choose an app and press send there.
async function remind(p) {
  const text = `Hi ${p.name}, a small reminder about the ${cash(p.owes)} you borrowed from me${p.due ? `, due on ${L.fmtDate(p.due)}` : ''}. Thank you!`;
  if (navigator.share) try { return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Reminder copied. Paste it in a message.'); } catch { toast('Could not share the reminder.'); }
}

const hist = { month: null, type: '', q: '' };
function historyScreen() {
  const now = today();
  hist.month ??= L.monthStart(now);
  const out = h('div', { class: 'cards', 'aria-live': 'polite' });
  const label = h('h2', {});
  const prev = iconBtn('back', 'Previous month', () => { hist.month = L.addMonths(hist.month, -1); fill(); });
  const next = iconBtn('next', 'Next month', () => { hist.month = L.addMonths(hist.month, 1); fill(); });
  const months = h('div', { class: 'month' }, prev, label, next);
  function fill() {
    const q = hist.q.trim().toLowerCase();
    label.textContent = L.fmtDate(hist.month, { month: 'long', year: 'numeric' });
    next.disabled = hist.month >= L.monthStart(now);
    months.hidden = !!q; // a search looks through every month
    const list = L.newestFirst(state.entries).filter((e) => (!hist.type || e.type === hist.type)
      && (q ? [e.note, e.category, e.personId && L.personName(state, e.personId)].join(' ').toLowerCase().includes(q) : L.inRange(e, hist.month, L.monthEnd(hist.month))));
    const days = Map.groupBy ? Map.groupBy(list, (e) => e.date) : list.reduce((m, e) => m.set(e.date, [...(m.get(e.date) ?? []), e]), new Map());
    out.replaceChildren(...(list.length ? [...days].map(([day, items]) => h('section', {},
      h('div', { class: 'head' }, h('h2', {}, day === now ? 'Today' : L.fmtDate(day, { weekday: 'short', day: 'numeric', month: 'short', ...(q && { year: 'numeric' }) })),
        h('span', { class: 'muted' }, cash(items.reduce((s, e) => s + L.cashEffect(e), 0), { sign: true }))),
      listCard(items.map((e) => entryItem(e, { showDate: false })))))
      : [h('div', { class: 'card empty' }, q ? 'No entry matches your search.' : 'No entries in this month.')]));
  }
  const type = h('select', { onchange: (e) => { hist.type = e.target.value; fill(); } },
    h('option', { value: '' }, 'All types'), Object.entries(L.TYPES).map(([k, t]) => h('option', { value: k }, t.label)));
  type.value = hist.type;
  const search = h('input', { type: 'search', value: hist.q, placeholder: 'Name, note, category', oninput: (e) => { hist.q = e.target.value; fill(); } });
  fill();
  return [h('div', { class: 'top' }, h('h1', {}, 'History')),
    h('div', { class: 'row' }, h('label', { class: 'field' }, 'Search', search), h('label', { class: 'field' }, 'Type', type)), months, out];
}

// ---------- reports ----------
const rep = { id: 'month', from: '', to: '' };
function table(head, rows, totalRow) {
  return h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, head.map((c) => h('th', { scope: 'col' }, c)))),
    h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, c)))), totalRow && h('tr', { class: 'total' }, totalRow.map((c) => h('td', {}, c))))));
}
const asTable = (...args) => h('details', {}, h('summary', {}, 'Show as table'), table(...args));

function reports() {
  const now = today(), r = L.periodRange(rep.id, now, state.entries, rep);
  const t = L.totals(state.entries, r.from, r.to), p = r.prev && L.totals(state.entries, r.prev.from, r.prev.to);
  const span = `${L.fmtDate(r.from)} – ${L.fmtDate(r.to)}`;
  const period = h('select', { onchange: (e) => {
    rep.id = e.target.value;
    if (rep.id === 'custom') { rep.from ||= r.from; rep.to ||= r.to; }
    render();
  } }, Object.entries(L.PERIODS).map(([k, v]) => h('option', { value: k }, v)));
  period.value = rep.id;
  const day = (k, label) => h('label', { class: 'field' }, label, h('input', { type: 'date', value: rep[k], max: now,
    onchange: (e) => { if (L.isDate(e.target.value) && e.target.value <= now) { rep[k] = e.target.value; render(); } } }));
  const left = t.income - t.expense - t.saving;
  const versus = { month: 'same days last month', last: 'the month before', year: 'same days last year' }[rep.id] ?? 'the months before';

  const charts = [];
  const spentSeries = { key: 'expense', label: 'Spent', cls: 'c-spent' }, incomeSeries = { key: 'income', label: 'Income', cls: 'c-income' };
  const savingSeries = { key: 'saving', label: 'Savings', cls: 'c-saving' };
  const kind = L.pickBucket(r.from, r.chartTo);
  if (t.expense && (kind === 'day' || kind === 'week')) {
    const data = L.buckets(state.entries, r.from, r.chartTo, kind), title = kind === 'day' ? 'Spending by day' : 'Spending by week';
    const host = h('div', { class: 'chart' });
    columnChart(host, data, [spentSeries], state.currency, cash, title);
    charts.push(h('div', { class: 'card' }, h('h2', {}, title), host,
      asTable([kind === 'day' ? 'Day' : 'Week', 'Spent'], data.filter((d) => d.expense).map((d) => [bucketName(d, true), cash(d.expense)]), ['Total', cash(t.expense)])));
  }
  if ((t.expense || t.income || t.saving) && r.from.slice(0, 7) !== r.to.slice(0, 7)) {
    const k = kind === 'year' ? 'year' : 'month', data = L.buckets(state.entries, r.from, r.chartTo, k), series = t.saving ? [spentSeries, incomeSeries, savingSeries] : [spentSeries, incomeSeries],
      title = `Income${t.saving ? ', spending and savings' : ' and spending'} by ${k}`;
    const host = h('div', { class: 'chart' });
    columnChart(host, data, series, state.currency, cash, title);
    charts.push(h('div', { class: 'card' }, h('h2', {}, title),
      h('div', { class: 'legend' }, series.map((q) => h('span', {}, h('i', { class: q.cls }), q.label))), host,
      asTable([`${k === 'year' ? 'Year' : 'Month'} (${L.currencySymbol(state.currency)})`, 'Income', 'Spent', 'Savings', 'Left over'],
        data.map((d) => [k === 'year' ? bucketName(d) : L.fmtDate(d.start, { month: 'short', year: '2-digit' }), ...[d.income, d.expense, d.saving, d.income - d.expense - d.saving].map(plain)]),
        ['Total', ...[t.income, t.expense, t.saving, left].map(plain)])));
  }
  const catCard = (title, type, cls) => {
    const list = L.byCategory(state.entries, r.from, r.to, type);
    if (!list.length) return null;
    return h('div', { class: 'card' }, h('h2', {}, title), h('div', { class: 'cats' }, list.map((c) => {
      const bar = h('div', { class: 'bar ' + cls });
      bar.style.width = (c.amount / list[0].amount) * 100 + '%';
      const tipOn = (ev) => { const b = ev.currentTarget.getBoundingClientRect();
        showTip(b.left + b.width / 2, b.top, c.category, [[cash(c.amount), `${Math.round(c.share * 100)}% · ${c.count} ${c.count === 1 ? 'entry' : 'entries'}`, cls]]); };
      return h('button', { type: 'button', class: 'cat', onpointerenter: tipOn, onfocus: tipOn, onclick: tipOn, onpointerleave: (e) => e.pointerType === 'mouse' && hideTip(), onblur: hideTip },
        h('span', { class: 'line' }, h('span', {}, `${emojiFor(c.category)} ${c.category}`), h('b', {}, cash(c.amount))), bar);
    })), asTable(['Category', 'Entries', 'Share', 'Amount'], list.map((c) => [c.category, c.count, Math.round(c.share * 100) + '%', cash(c.amount)]),
      ['Total', list.reduce((s, c) => s + c.count, 0), '100%', cash(list.reduce((s, c) => s + c.amount, 0))]));
  };

  const opening = L.balance(state, L.addDays(r.from, -1)), closing = L.balance(state, r.to);
  const line = (label, k) => [label, cash(L.TYPES[k].cash * t[k], { sign: true })];
  const folk = L.people(state, r.to).filter((q) => q.owes);
  const any = state.entries.some((e) => L.inRange(e, r.from, r.to));
  return [
    h('div', { class: 'top' }, h('h1', {}, 'Reports')),
    h('div', { class: 'row no-print' }, h('label', { class: 'field' }, 'Period', period), rep.id === 'custom' && [day('from', 'From'), day('to', 'To')]),
    h('p', { class: 'muted' }, span),
    h('div', { class: 'tiles' },
      tile('Spent', cash(t.expense), p && change(t.expense, p.expense, versus)), tile('Income', cash(t.income), p && change(t.income, p.income, versus)),
      tile('Savings', cash(t.saving), 'Chitty, SIP and other'),
      tile(left < 0 ? 'Short by' : 'Left over', cash(Math.abs(left)), 'Income minus spending and savings'),
      tile('Spent per day', cash(Math.round(t.expense / L.daysBetween(r.from, r.to) / L.UNIT) * L.UNIT), 'Average')),
    !any && h('div', { class: 'card empty' }, 'No entries in this period, so there are no charts to show.'),
    catCard('Where my money went', 'expense', 'c-spent'), charts, catCard('Where my savings went', 'saving', 'c-saving'), catCard('Where my income came from', 'income', 'c-income'),
    h('div', { class: 'card' }, h('h2', {}, 'Full report'),
      table(['Item', 'Amount'], [['Balance at start', cash(opening)], line('Income', 'income'), line('Spent', 'expense'), line('Put in savings', 'saving'),
        line('Taken from savings', 'unsaved'), line('Lent', 'lent'),
        line('Got back', 'gotback'), line('Borrowed', 'borrowed'), line('Paid back', 'repaid')], ['Balance at end', cash(closing)]),
      folk.length > 0 && [h('h2', {}, `Still to settle on ${L.fmtDate(r.to)}`),
        table(['Person', 'Owes me', 'I owe'], folk.map((q) => [q.name, q.owes > 0 ? cash(q.owes) : '–', q.owes < 0 ? cash(-q.owes) : '–']))],
      h('div', { class: 'row no-print' }, btn('Print or save PDF', () => print()),
        btn('Excel file (CSV)', () => giveFile(`my-money-${r.from}-to-${r.to}.csv`, 'text/csv', L.toCSV(state, r.from, r.to))))),
  ];
}
addEventListener('beforeprint', () => document.querySelectorAll('main details').forEach((d) => { d.open = true; }));
addEventListener('afterprint', () => document.querySelectorAll('main details').forEach((d) => { d.open = false; }));

// ---------- files ----------
// On a phone, open the share menu (Drive, WhatsApp, Files). On a PC, download.
async function giveFile(name, type, text) {
  const file = new File([text], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
async function backup() {
  const stamped = { ...state, lastBackup: today(), snoozeUntil: null };
  // .txt because phones do not allow sharing .json files
  if (await giveFile(`my-money-backup-${today()}.txt`, 'text/plain', JSON.stringify(stamped)))
    if (save({ ...state, lastBackup: today(), snoozeUntil: null })) toast('Backup made. Keep the file somewhere safe.');
}
async function restore(ev) {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  let next;
  try { next = L.readBackup(await file.text()); } catch (e) { return toast(e.message); }
  const yes = await confirmBox('Restore this backup?', `It has ${next.entries.length} entries. It will replace the ${state.entries.length} entries on this phone now.`, 'Replace');
  const old = state;
  if (yes) damaged = false;
  if (yes && save(next)) { catchUp(); toast('Backup restored', 'Undo', () => save(old)); }
}

// ---------- settings ----------
let installPrompt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (location.hash === '#settings') render(); });
addEventListener('appinstalled', () => { installPrompt = null; render(); });

function settings() {
  const cur = h('select', { onchange: (e) => save({ ...state, currency: e.target.value }) }, L.CURRENCIES.map((c) => h('option', { value: c }, c)));
  cur.value = state.currency;
  const open = h('input', { inputmode: 'decimal', autocomplete: 'off', value: L.amountText(state.opening) });
  const saveOpening = () => {
    const neg = /^[-−]/.test(open.value.trim());
    const v = L.parseAmount(open.value.trim().replace(/^[-−]/, ''), L.digitsFor(state.currency));
    if (v == null) return toast('Enter a number, like 5000.');
    if (save({ ...state, opening: neg ? -v : v, openingSet: true })) toast('Saved');
  };
  const limit = h('input', { inputmode: 'decimal', autocomplete: 'off', placeholder: 'No limit', value: state.limit ? L.amountText(state.limit) : '' });
  const saveLimit = () => {
    const v = limit.value.trim() ? L.parseAmount(limit.value, L.digitsFor(state.currency)) : 0;
    if (v == null) return toast('Enter a number, like 20000, or leave it empty.');
    if (save({ ...state, limit: v || null })) toast(v ? 'Saved. Home now shows what is left.' : 'Limit removed');
  };
  const removeCat = (type, c) => { if (save({ ...state, cats: { ...state.cats, [type]: state.cats[type].filter((x) => x !== c) } }))
    toast('Removed. Old entries keep it.', 'Undo', () => save({ ...state, cats: { ...state.cats, [type]: [...state.cats[type], c] } })); };
  const mine = ['expense', 'income'].flatMap((type) => state.cats[type].map((c) =>
    h('button', { type: 'button', class: 'chip', 'aria-label': `Remove category ${c}`, onclick: () => removeCat(type, c) }, `${c} ✕`)));
  const pick = h('input', { type: 'file', accept: '.txt,.json,text/plain,application/json', hidden: true, onchange: restore });
  return [
    h('div', { class: 'top' }, iconBtn('back', 'Back to home', () => go('home')), h('h1', {}, 'Settings'), h('span', { class: 'icon' })),
    installPrompt && h('div', { class: 'card' }, h('h2', {}, 'Install on this device'), btn('Install app', () => installPrompt.prompt(), 'main')),
    h('div', { class: 'card' }, h('h2', {}, 'Backup'),
      h('p', { class: 'muted' }, (state.lastBackup ? `Last backup: ${L.fmtDate(state.lastBackup)}. ` : 'No backup yet. ') + 'The file is not locked, so keep it private.'),
      btn('Back up now', backup, 'main'), btn('Restore from a file', () => pick.click()), pick,
      btn('All entries as Excel file (CSV)', () => giveFile(`my-money-${today()}.csv`, 'text/csv', L.toCSV(state)))),
    h('div', { class: 'card' }, h('h2', {}, 'Spending limit'),
      h('label', { class: 'field' }, 'Most I want to spend in a month', limit), h('p', { class: 'muted' }, 'Savings and lent money do not count.'), btn('Save limit', saveLimit)),
    h('div', { class: 'card' }, h('h2', {}, 'My categories'),
      h('p', { class: 'muted' }, mine.length ? 'Tap one to remove it from the list.' : 'When you add an expense or income, tap “+ New” to make your own.'), mine.length > 0 && h('div', { class: 'chips' }, mine)),
    h('div', { class: 'card' }, h('h2', {}, 'Money'),
      h('label', { class: 'field' }, 'Currency', cur), h('p', { class: 'muted' }, 'This changes the symbol only. Amounts are not converted.'),
      h('label', { class: 'field' }, 'Starting amount', open), h('p', { class: 'muted' }, 'What you had before the first entry.'), btn('Save starting amount', saveOpening)),
    h('div', { class: 'card' }, h('h2', {}, 'Delete everything'),
      btn('Delete all data', async () => {
        if (!await confirmBox('Delete all data?', `This removes all ${state.entries.length} entries from this phone. Make a backup first if you may need them.`, 'Delete all')) return;
        const old = state;
        if (save({ ...L.newState(), currency: state.currency })) toast('All data deleted', 'Undo', () => save(old));
      }, 'bad')),
  ];
}

// ---------- navigation ----------
const TABS = [['home', 'Home'], ['people', 'People'], ['add', 'Add'], ['history', 'History'], ['reports', 'Reports']];
const SCREENS = { home, people: peopleScreen, history: historyScreen, reports, settings, payments };
let shown = null, updateReady = null;
function render() {
  hideTip();
  const route = location.hash.slice(1) || 'home', [name, arg] = route.split('/');
  let view;
  if (name === 'person') { let key = ''; try { key = decodeURIComponent(arg ?? ''); } catch {} view = personScreen(key); }
  else view = (SCREENS[name] ?? home)();
  document.getElementById('view').replaceChildren(...view.flat().filter(Boolean));
  const tab = { person: 'people', settings: 'home', payments: 'home' }[name] ?? (SCREENS[name] ? name : 'home');
  document.getElementById('nav').replaceChildren(h('div', {}, TABS.map(([id, label]) => id === 'add'
    ? h('button', { class: 'add', type: 'button', 'aria-label': 'Add entry', onclick: () => entryForm() }, h('span', {}, icon('add')))
    : h('button', { type: 'button', 'aria-current': id === tab && 'page', onclick: () => go(id) }, icon(id), label))));
  if (shown !== route) scrollTo(0, 0);
  shown = route;
}
// A new version is stored completely before it is offered, so old and new files never mix.
async function watchUpdates() {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  let reg;
  try { reg = await sw.register('sw.js', { updateViaCache: 'none' }); } catch { return; }
  const offer = () => {
    if (!reg.waiting || !sw.controller) return;
    updateReady = () => { sw.addEventListener('controllerchange', () => location.reload(), { once: true }); reg.waiting?.postMessage('update'); };
    render();
  };
  offer();
  reg.addEventListener('updatefound', () => { const next = reg.installing; next?.addEventListener('statechange', () => { if (next.state === 'installed') offer(); }); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
}
addEventListener('hashchange', render);
let openedOn = today();
document.addEventListener('visibilitychange', () => { // the app may stay open past midnight
  if (!document.hidden && today() !== openedOn) { openedOn = today(); hist.month = null; if (!catchUp()) render(); }
});
render();
catchUp();
navigator.storage?.persist?.(); // ask the browser not to clear the data by itself
watchUpdates();
