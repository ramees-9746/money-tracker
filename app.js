import * as L from './logic.js';
import { columnChart, lineChart, showTip, hideTip, bucketName } from './charts.js';

const KEY = 'my-money';
const phone = window.Phone ?? null; // set only inside the Android app (android/.../Phone.java): files, widget, reminder, lock
const EXPENSE = { Food: '🍽️', Groceries: '🛒', Travel: '🚌', Fuel: '⛽', Bills: '🧾', Rent: '🏠', Shopping: '🛍️', Health: '💊',
  Education: '📚', Family: '👪', Fun: '🎬', EMI: '🏦', Insurance: '🛡️', Other: '📦' };
const INCOME = { Salary: '💼', Business: '🏪', Freelance: '💻', Gift: '🎁', Interest: '🏦', 'Other income': '💰' };
const SAVING = { Chitty: '🤝', SIP: '📈', 'Fixed deposit': '🔒', Gold: '🪙', 'Other savings': '🐷' }; // same names as SAVINGS in logic.js
const CATEGORIES = { expense: EXPENSE, income: INCOME, saving: SAVING, unsaved: SAVING };
const EMOJI = { ...EXPENSE, ...INCOME, ...SAVING };
const emojiFor = (c) => EMOJI[c] ?? (state.cats.saving.includes(c) ? '🐷' : '🏷️');
const LOAN = { lent: '↗', gotback: '↙', borrowed: '↙', repaid: '↗' };
const LOAN_TEXT = { lent: 'Lent to', gotback: 'Got back from', borrowed: 'Borrowed from', repaid: 'Paid back to' };

// ---------- saving ----------
let damaged = false;
let state = load();
function load() {
  let raw = null;
  try {
    raw = phone ? phone.load() : localStorage.getItem(KEY);
    if (!raw) return L.newState();
    return { ...L.readBackup(raw), snoozeUntil: JSON.parse(raw).snoozeUntil ?? null };
  } catch {
    damaged = true;
    if (raw) try { localStorage.setItem(KEY + '-damaged', raw); } catch {} // never throw the old data away
    return L.newState();
  }
}
function save(next) {
  try { if (!phone) localStorage.setItem(KEY, JSON.stringify(next)); else if (!phone.save(JSON.stringify(next))) throw new Error('not saved'); } catch {
    toast('Could not save. The phone storage may be full or blocked.');
    return false;
  }
  state = next;
  render();
  backupSoon();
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
function confirmBox(title, text, okLabel, look = 'bad') {
  return new Promise((done) => {
    let ok = false;
    const d = openDialog(h('form', { onsubmit: (e) => e.preventDefault() }, h('h2', {}, title), h('p', {}, text),
      h('div', { class: 'row' }, btn('Cancel', () => d.close()), btn(okLabel, () => { ok = true; d.close(); }, look))), title);
    d.addEventListener('close', () => done(ok));
  });
}
const dueText = (p) => (p.due < today() ? 'Late since ' : p.due === today() ? 'Due today, ' : 'Due ') + L.fmtDate(p.due);
const owesText = (name, owes) => owes > 0 ? `${name} owes you ${cash(owes)}` : owes < 0 ? `You owe ${name} ${cash(-owes)}` : `You and ${name} are settled`;

// ---------- category buttons, with "+ New" for my own ----------
function categoryChips(list, chosen, type, choose) {
  if (type === 'unsaved') type = 'saving';
  const own = state.cats[type] ?? [];
  const all = [...new Set([...list, ...own, ...(chosen ? [chosen] : [])])];
  const box = all.map((c) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(c === chosen), onclick: () => choose(c) }, `${emojiFor(c)} ${c}`));
  if (!state.cats[type]) return box;
  return [...box, h('button', { type: 'button', class: 'chip', onclick: (ev) => {
    const input = h('input', { maxlength: 24, autocomplete: 'off', autocapitalize: 'words', 'aria-label': 'New category name', placeholder: 'New category' });
    const add = () => {
      const name = L.cleanName(input.value);
      if (!name) return input.focus();
      const same = [...Object.keys(EMOJI), ...Object.values(state.cats).flat()].find((c) => L.personKey(c) === L.personKey(name));
      if (same) return all.includes(same) ? choose(same) : toast(`“${same}” is already used for another type.`);
      if (save({ ...state, cats: { ...state.cats, [type]: [...state.cats[type], name] } })) choose(name);
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    ev.currentTarget.replaceWith(h('span', { class: 'newcat field' }, input, btn('Add', add)));
    input.focus();
  } }, '+ New')];
}

const quickCat = (name, onclick, emoji = emojiFor(name)) => h('button', { type: 'button', class: 'quick-cat', onclick },
  h('i', { 'aria-hidden': 'true' }, emoji), h('span', {}, name));

// ---------- add / edit ----------
// rule: confirms one due monthly payment
// amount, category: from the widget or a button on Home
function entryForm({ entry, type = 'expense', personId = null, rule, amount: typedAmount = '', category = null } = {}) {
  const d = entry ? { ...entry } : rule ? L.ruleEntry(rule) : { type, personId, category, date: today(), note: '' };
  const settle = d.type === 'gotback' || d.type === 'repaid';
  const many = !entry && !rule && !settle; // can add several, one after another
  const people = () => L.people({ ...state, entries: state.entries.filter((e) => e.id !== entry?.id) })
    .sort((a, b) => b.used - a.used || a.name.localeCompare(b.name)); // last used first
  let known = people(), count = 0;
  const often = L.topCategories(state, today(), 99).filter((c) => EXPENSE[c] || state.cats.expense.includes(c)); // decided once, so buttons do not move
  const sym = L.currencySymbol(state.currency);

  const amount = h('input', { inputmode: 'decimal', autocomplete: 'off', 'aria-label': `Amount in ${state.currency}`, placeholder: '0',
    value: d.amount ? L.amountText(d.amount) : typedAmount, oninput: () => update() });
  const who = h('input', { autocomplete: 'off', autocapitalize: 'words', maxlength: 60, placeholder: known.length ? 'Search or type a new name' : 'Type a name', oninput: () => update() });
  const date = h('input', { type: 'date', value: d.date, max: today(), 'aria-label': 'Date', oninput: () => update() });
  const days = [['Today', today()], ['Yesterday', L.addDays(today(), -1)]].map(([label, day]) =>
    h('button', { type: 'button', class: 'chip', 'data-day': day, onclick: () => { date.value = day; update(); } }, label));
  const done = h('p', { class: 'done', role: 'status', hidden: true });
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
    for (const b of days) b.setAttribute('aria-pressed', b.dataset.day === date.value);
    catBox.hidden = loan; personBox.hidden = !loan;
    if (!loan) {
      const key = d.type + '|' + d.category; // redraw only on change, so a half-typed new name is not lost
      if (cats.dataset.key !== key) {
        cats.dataset.key = key;
        cats.replaceChildren(...categoryChips(d.type === 'expense' ? [...new Set([...often, ...Object.keys(EXPENSE)])] : Object.keys(CATEGORIES[d.type]), d.category, d.type, (c) => { d.category = c; update(); }));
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
  function submit(ev, more = false) {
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
    if (!save({ ...state, people: folk, rules, entries: list })) return;
    if (!more) { dlg.close(); return toast(count ? `Saved ${count + 1} entries` : 'Saved'); }
    // Ready for the next one: same type and date, the rest empty.
    count++;
    done.hidden = false;
    done.textContent = `✓ ${count} saved. Last: ${cash(v)} ${loan ? L.personName(state, loanTo) : d.category}`;
    Object.assign(d, { category: null, personId: null, newName: null, dueTouched: false });
    amount.value = note.value = who.value = '';
    old.checked = false;
    known = people();
    update();
    dlg.scrollTop = 0;
    amount.focus();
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
    done, h('div', { class: 'amount' }, h('span', {}, sym), amount), h('div', { class: 'chips' }, full),
    h('div', { class: 'dates', role: 'group', 'aria-label': 'Date' }, days, date),
    catBox, personBox, oldBox, dueBox, result, h('label', { class: 'field' }, 'Note', note), error,
    h('div', { class: 'row actions' }, entry && btn('Delete', remove, 'bad'), many && btn('Save + next', (ev) => submit(ev, true)), h('button', { class: 'btn main', type: 'submit' }, 'Save'))), title);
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
  if (phone) {
    const c = await ask(() => phone.pickContact());
    if (!c) return;
    chosen = [{ name: [c.name], tel: [c.tel] }];
  } else try { chosen = await navigator.contacts.select(['name', 'tel'], { multiple: true }); } catch { return toast('Could not open your contacts.'); }
  const people = [...state.people];
  for (const c of chosen) {
    const name = L.cleanName(c.name?.[0]).slice(0, 60);
    if (name && !L.findPerson({ people }, name)) people.push({ id: crypto.randomUUID(), name, phone: c.tel?.[0] ?? '', note: '', due: null });
  }
  const n = people.length - state.people.length;
  if (chosen.length && save({ ...state, people })) toast(n ? `Added ${n} ${n === 1 ? 'person' : 'people'}` : 'They are already on your list.');
}

// ---------- monthly payments ----------
function ruleForm(rule, income = false, category = null) {
  const d = { category: rule?.category ?? category, ask: rule?.ask ?? false, income: rule?.income ?? income };
  const digits = L.digitsFor(state.currency);
  const amount = h('input', { inputmode: 'decimal', autocomplete: 'off', placeholder: '0', 'aria-label': `Amount in ${state.currency}`, value: rule ? L.amountText(rule.amount) : '', oninput: () => update() });
  const name = h('input', { value: rule?.name ?? '', maxlength: 60, autocomplete: 'off', placeholder: d.income ? 'Like “Office salary”' : 'Like “Bike loan”' });
  const next = h('input', { type: 'date', value: rule?.next ?? today(), oninput: () => update() });
  const left = h('input', { inputmode: 'numeric', autocomplete: 'off', placeholder: 'No end', value: rule?.left ?? '', oninput: () => update() });
  const choices = d.income ? Object.keys(INCOME) : ['Chitty', 'SIP', 'EMI', 'Rent', 'Bills', 'Insurance', ...Object.keys(SAVING), ...state.cats.saving, ...Object.keys(EXPENSE)].filter((c, i, all) => all.indexOf(c) === i);
  const cats = h('div', { class: 'chips', role: 'group', 'aria-label': 'Category' });
  const mode = h('div', { class: 'seg', role: 'group', 'aria-label': 'How to add' }, [[false, 'Add by itself'], [true, 'Ask me first']].map(([ask, label]) =>
    h('button', { type: 'button', 'data-ask': String(ask), onclick: () => { d.ask = ask; update(); } }, label)));
  const hint = h('p', { class: 'muted', 'aria-live': 'polite' });
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const fail = (text, el) => { error.textContent = text; error.hidden = false; el?.focus(); };
  const before = h('input', { inputmode: 'numeric', autocomplete: 'off', placeholder: '0', value: rule?.before ?? '' });
  const beforeValue = () => (/^\d{0,3}$/.test(before.value.trim()) ? Number(before.value) : NaN);
  const leftValue = () => (left.value.trim() === '' ? null : /^\d{1,3}$/.test(left.value.trim()) ? Number(left.value) : NaN);
  function read() {
    return { id: rule?.id ?? crypto.randomUUID(), name: L.cleanName(name.value) || d.category, category: d.category, amount: L.parseAmount(amount.value, digits),
      // keep day 31 when February shortened the date and I did not change it
      day: rule && next.value === rule.next ? rule.day : Number(next.value.slice(8)), next: next.value, left: leftValue(), ask: d.ask, paused: rule?.paused ?? false, income: d.income, ...(beforeValue() > 0 && { before: beforeValue() }), ...(!d.income && state.cats.saving.includes(d.category) && { saving: true }) };
  }
  const oldest = L.addMonths(today(), -60);
  const dateOk = () => L.isDate(next.value) && next.value >= oldest;
  function update() {
    error.hidden = true;
    if (cats.dataset.key !== String(d.category)) {
      cats.dataset.key = String(d.category);
      cats.replaceChildren(...categoryChips(choices, d.category, d.income ? 'income' : 'expense', (c) => { d.category = c; update(); }));
    }
    for (const b of mode.children) b.setAttribute('aria-pressed', b.dataset.ask === String(d.ask));
    const past = dateOk() && !Number.isNaN(leftValue()) ? L.countDue(read(), today()) : 0;
    hint.textContent = d.ask ? 'You check the amount each month before it is added. Good when the amount changes.'
      : 'It is added on its date. Good for a fixed amount.' + (past ? ` ${past} ${past === 1 ? 'payment' : 'payments'} up to today will be added when you save.` : '');
  }
  function submit(ev) {
    ev.preventDefault();
    const r = read();
    if (!r.amount) return fail('Enter an amount, like 5000.', amount);
    if (!r.category) return fail('Choose a category.', cats.firstChild);
    if (!dateOk()) return fail('Choose a payment date within the last 5 years or later.', next);
    if (Number.isNaN(beforeValue())) return fail('Already paid must be a whole number, or empty.', before);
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
  const done = rule && !rule.income && L.progress(state, rule), split2 = (...rows) => h('div', { class: 'lines' }, rows.map(([n, v]) => h('div', {}, h('span', {}, n), h('b', {}, v))));
  const title = `${rule ? 'Edit' : 'Add'} monthly ${d.income ? 'income' : 'payment'}`;
  const dlg = openDialog(h('form', { onsubmit: submit, novalidate: true },
    h('div', { class: 'top' }, h('h1', {}, title), iconBtn('close', 'Close', () => dlg.close())),
    done && [h('p', { class: 'done' }, progressText(done)), progressBar(done), split2(['Paid', cash(done.paidAmount)], ['Left to pay', cash(done.leftAmount)])],
    rule && h('p', { class: 'muted' }, `${d.income ? 'Received' : 'Paid'} ${paid.length} ${paid.length === 1 ? 'time' : 'times'} in this app, ${cash(paid.reduce((s, e) => s + e.amount, 0))} in total. Changes here apply to future payments only.`),
    h('div', { class: 'amount' }, h('span', {}, L.currencySymbol(state.currency)), amount),
    h('div', { class: 'field' }, h('span', {}, 'Category'), cats), h('label', { class: 'field' }, 'Name', name),
    h('div', { class: 'row' }, h('label', { class: 'field' }, 'Next payment date', next), h('label', { class: 'field' }, 'Payments left', left)),
    !d.income && h('label', { class: 'field' }, 'Paid before this app (how many)', before),
    mode, hint, error,
    h('div', { class: 'row actions' }, rule && btn('Delete', remove, 'bad'),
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
// Entries saved on the home screen widget come inside the link that opens the app: #in=...
const WIDGET = KEY + '-widget'; // { key, seen } which widget I accepted, and the entries already taken
async function takeWidget() {
  const code = /^#in=([\w-]+)$/.exec(location.hash)?.[1];
  if (!code) return;
  history.replaceState(null, '', location.pathname + location.search);
  render();
  if (damaged) return; // the widget sends them again later
  let got = null, mem = { key: null, seen: [] };
  try { got = L.readWidget(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))), today()); } catch {}
  if (!got) return toast('The widget entries could not be read.');
  const memory = () => { try { const m = JSON.parse(localStorage.getItem(WIDGET)); if (Array.isArray(m?.seen)) mem = m; } catch {} };
  memory();
  let fresh = L.newFromWidget(state, got.entries, mem.seen);
  if (!fresh.length) return;
  const sum = (list) => `${list.length === 1 ? '1 entry' : list.length + ' entries'}, ${cash(list.reduce((n, e) => n + e.amount, 0))}`;
  if (mem.key !== got.key) {
    if (!await confirmBox('Add from the widget?', `${sum(fresh)}. Tap Add only if you saved this on your own home screen widget. I ask this once.`, 'Add', 'main')) return;
    memory();
    fresh = L.newFromWidget(state, got.entries, mem.seen); // something may have changed while the question was open
  }
  if (!fresh.length || !save({ ...state, entries: [...state.entries, ...fresh] })) return;
  try { localStorage.setItem(WIDGET, JSON.stringify({ key: got.key, seen: [...mem.seen, ...fresh.map((e) => e.id)].slice(-3000) })); } catch {}
  const ids = new Set(fresh.map((e) => e.id));
  toast(`Added from the widget: ${fresh.length === 1 ? `${cash(fresh[0].amount)} ${fresh[0].category}` : sum(fresh)}`, 'Undo', () => save({ ...state, entries: state.entries.filter((e) => !ids.has(e.id)) }));
}
// Inside the Android app the entries wait in the phone itself, no link needed.
// Not before the app is set up: bringing in the old data would replace them.
function takeWaiting() {
  if (!phone || damaged || !state.openingSet) return;
  const got = L.readWidget('w0000000000000000\n' + phone.waiting(), today());
  if (!got?.entries.length) return;
  const fresh = L.newFromWidget(state, got.entries, []);
  if (fresh.length && !save({ ...state, entries: [...state.entries, ...fresh] })) return;
  phone.taken(got.entries.map((e) => e.id).join('\n'));
}
function ruleItem(r) {
  const p = L.progress(state, r), sub = r.left === 0 ? 'Finished' : r.paused ? 'Paused' : L.fmtDate(r.next);
  return h('button', { class: 'item', type: 'button', onclick: () => ruleForm(r) },
    h('span', { class: 'emoji', 'aria-hidden': 'true' }, emojiFor(r.category)),
    h('span', { class: 'mid' }, h('span', {}, r.name), h('span', { class: 'muted' }, sub), p && [h('span', { class: 'muted' }, progressText(p)), progressBar(p, 'span')]),
    h('span', { class: 'amt' + (r.income ? ' in' : '') }, cash(r.income ? r.amount : -r.amount, { sign: true }), L.isActive(r) && h('small', {}, r.ask ? 'asks first' : 'automatic')));
}
const progressText = (p) => `${p.paid} of ${p.total} paid${p.ends ? ' · till ' + L.fmtDate(p.ends, { month: 'short', year: 'numeric' }) : ''}`;
function progressBar(p, tag = 'div') {
  const bar = h(tag, { class: 'fill' });
  bar.style.width = p.share * 100 + '%';
  return h(tag, { class: 'meter thin', 'aria-hidden': 'true' }, bar);
}
const byNext = (a, b) => a.next.localeCompare(b.next);
function dueCards() {
  return state.rules.filter((r) => r.ask && L.isDue(r, today())).sort(byNext).map((r) => h('div', { class: 'card' },
    h('h2', {}, `${r.name} is due`), h('p', { class: 'muted' }, `${L.fmtDate(r.next)} · about ${cash(r.amount)}`),
    h('div', { class: 'row' },
      btn('Skip', () => { if (save({ ...state, rules: state.rules.map((x) => (x.id === r.id ? L.afterSkip(x) : x)) })) toast('Skipped', 'Undo', () => save({ ...state, rules: state.rules.map((x) => (x.id === r.id ? r : x)) })); }),
      btn(r.income ? 'I got it' : 'I paid', () => entryForm({ rule: r }), 'main'))));
}
function payments() {
  const on = state.rules.filter(L.isActive).sort(byNext), off = state.rules.filter((r) => !L.isActive(r));
  const goes = on.filter((r) => !r.income), comes = on.filter((r) => r.income);
  const sum = (list) => list.reduce((s, r) => s + r.amount, 0), kept = sum(goes.filter((r) => L.saves(r)));
  const ending = goes.filter((r) => r.left), owe = (list) => list.reduce((s, r) => s + r.left * r.amount, 0);
  const still = [['Loans and bills', owe(ending.filter((r) => !L.saves(r)))], ['Chitty and savings', owe(ending.filter(L.saves))]].filter(([, v]) => v);
  const last = ending.map((r) => L.progress(state, r).ends).sort().at(-1);
  return [
    h('div', { class: 'top' }, iconBtn('back', 'Back to home', () => go('home')), h('h1', {}, 'Monthly payments'), h('span', { class: 'icon' })),
    h('div', { class: 'card hero' }, h('span', { class: 'muted' }, 'Going out every month'), h('b', {}, cash(sum(goes))), kept > 0 && h('span', { class: 'muted' }, `${cash(kept)} of this is savings`),
      comes.length > 0 && split(['Coming in', cash(sum(comes))], ['Left after these', cash(sum(comes) - sum(goes))])),
    dueCards(),
    h('div', { class: 'row' }, btn('Add monthly payment', () => ruleForm(), 'main'), btn('Add monthly income', () => ruleForm(null, true))),
    on.length ? null : h('div', { class: 'card empty' }, 'Add your salary, chitty, SIP, EMI or rent once. The app then keeps track of it every month.'),
    comes.length > 0 && h('section', {}, h('div', { class: 'head' }, h('h2', {}, 'Coming in')), listCard(comes.map(ruleItem))),
    goes.length > 0 && h('section', {}, h('div', { class: 'head' }, h('h2', {}, 'Going out')), listCard(goes.map(ruleItem))),
    still.length > 0 && section('Still to pay', null, null, h('div', { class: 'card' }, h('div', { class: 'lines' }, still.map(([n, v]) => h('div', {}, h('span', {}, n), h('b', {}, cash(v))))),
      h('p', { class: 'muted' }, `The last one ends in ${L.fmtDate(last, { month: 'long', year: 'numeric' })}.`))),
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
const split = (...cells) => h('div', { class: 'split' }, cells.map(([label, value]) => h('div', {}, h('span', {}, label), h('strong', {}, value))));
const section = (title, link, onclick, ...body) => h('section', {}, h('div', { class: 'head' }, h('h2', {}, title), link && h('button', { type: 'button', onclick }, link)), ...body);
// Where the income went: one bar, with a line for each part.
function flowCard(t, small) {
  const left = t.income - t.expense - t.saving, all = Math.max(t.income, t.expense + t.saving);
  const parts = [['Spent', t.expense, 'c-spent'], t.saving > 0 && ['Savings', t.saving, 'c-saving'], t.income > 0 && left >= 0 && ['Left over', left, 'c-left']].filter(Boolean);
  const [title, big] = !t.income ? ['Spent', t.expense] : left < 0 ? ['Short by', -left] : ['Left over', left];
  const share = (v) => Math.round((v / all) * 100) + '%';
  return h('div', { class: 'card' }, h('div', {}, h('span', { class: 'muted' }, title), h('div', { class: 'big' }, cash(big)), small && h('span', { class: 'muted' }, small)),
    all > 0 && h('div', { class: 'flow', role: 'img', 'aria-label': parts.map(([n, v]) => `${n} ${cash(v)}, ${share(v)}`).join('. ') },
      parts.filter(([, v]) => v > 0).map(([, v, cls]) => { const b = h('div', { class: cls }, v / all >= 0.14 ? share(v) : ''); b.style.flexGrow = v / all; return b; })),
    h('div', { class: 'lines' }, h('div', {}, h('i', { class: 'none' }), h('span', {}, 'Income'), h('b', {}, cash(t.income))),
      parts.map(([n, v, cls]) => h('div', {}, h('i', { class: cls }), h('span', {}, n), h('b', {}, cash(v))))));
}
const tile = (label, value, small, onclick) =>
  h(onclick ? 'button' : 'div', { class: 'tile', type: onclick && 'button', onclick }, h('span', { class: 'muted' }, label), h('b', {}, value), small && h('small', {}, small));
function change(now, before, versus) {
  if (!before) return null;
  const p = Math.round((now / before - 1) * 100);
  return p === 0 ? `No change vs ${versus}` : `${p > 0 ? '▲' : '▼'} ${Math.abs(p)}% vs ${versus}`;
}

// Compares with the time before only if I already used the app then.
function fairPeriod(id, now) {
  const r = L.periodRange(id, now, state.entries, rep), first = state.entries.reduce((m, e) => (e.date < m ? e.date : m), now);
  return r.prev && first > L.addDays(r.prev.from, 6) ? { ...r, prev: null } : r;
}

// ---------- screens ----------
function home() {
  const now = today(), r = fairPeriod('month', now);
  const t = L.totals(state.entries, r.from, r.to), p = r.prev && L.totals(state.entries, r.prev.from, r.prev.to);
  const owed = L.owedTotals(L.people(state)), have = L.balance(state), net = owed.toMe - owed.byMe;
  const settleSoon = L.dueSoon(state, now), f = L.forecast(state, now);
  const coming = state.rules.filter(L.isActive).sort(byNext);
  const recent = L.newestFirst(state.entries).slice(0, 5);
  const needsBackup = state.entries.length >= 10 && (!state.snoozeUntil || now >= state.snoozeUntil)
    && (!state.lastBackup || L.daysBetween(state.lastBackup, now) > (auto.at ? 31 : 8)) && !movedOn();
  return [
    h('div', { class: 'top' }, h('div', {}, h('h1', {}, 'My Money'), h('span', { class: 'muted' }, L.fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long' }))), iconBtn('gear', 'Settings', () => go('settings'))),
    h('div', { class: 'card hero' }, h('span', { class: 'muted' }, 'Money I have now'), h('b', {}, cash(have)),
      state.openingSet && h('button', { type: 'button', class: 'check', onclick: checkBalance }, 'Does this match?'),
      (owed.toMe > 0 || owed.byMe > 0) && [split(['To get', cash(owed.toMe)], ['To give', cash(owed.byMe)], ['Difference', cash(net, { sign: true })]),
        h('p', { class: 'muted' }, `${cash(have + net)} when everyone has settled`)]),
    damaged && h('div', { class: 'card' }, h('h2', {}, 'Your saved data could not be read'),
      h('p', { class: 'muted' }, 'A copy of it is kept on this device. To continue, restore your latest backup file.'), btn('Open Settings', () => go('settings'), 'main')),
    auto.problem && h('div', { class: 'card' }, h('h2', {}, 'Auto backup stopped'), h('p', { class: 'muted' }, auto.problem), backupFix()),
    updateReady && h('div', { class: 'card' }, h('h2', {}, 'A new version is ready'), btn('Update now', updateReady, 'main')),
    phone && !state.openingSet && h('div', { class: 'card' }, h('h2', {}, 'Used My Money before?'),
      h('p', { class: 'muted' }, 'In the old app: Settings > Android app > Move my data, then choose My Money. Or choose a backup file here.'), btn('Choose a backup file', chooseBackup)),
    movedOn() && h('div', { class: 'card' }, h('h2', {}, 'You moved to the Android app'), h('p', { class: 'muted' }, 'Add new entries there. What you add here stays here. When all is well there, remove this old app.'),
      btn('I still use this one', () => { localStorage.removeItem(MOVED); render(); })),
    !state.openingSet && openingCard(),
    monthCard(now),
    section('Add expense', null, null, h('div', { class: 'card quick-cats' }, L.topCategories(state, now, 7).map((c) => quickCat(c, () => entryForm({ category: c }))), quickCat('Other type', () => entryForm(), '⋯'))),
    dueCards(),
    settleSoon.length > 0 && section('Time to settle', null, null, listCard(settleSoon.map(personItem))),
    needsBackup && h('div', { class: 'card' }, h('h2', {}, 'Time to back up'),
      h('p', { class: 'muted' }, auto.at ? 'The automatic copies are on this phone. Once a month, save one to Google Drive too.' : 'Your data is only on this phone. Save a copy somewhere else.'),
      h('div', { class: 'row' }, btn('Later', () => save({ ...state, snoozeUntil: L.addDays(now, 3) })), btn('Back up now', backup, 'main'))),
    section('This month', 'Reports', () => go('reports'), flowCard(t, p?.expense ? 'Spending: ' + change(t.expense, p.expense, 'same days last month') : null)),
    state.limit && limitCard(t.expense, f),
    savingsSection(),
    section('Forecast', f.known && 'See more', () => go('forecast'), forecastCard(f)),
    section('Monthly payments', state.rules.length ? 'See all' : 'Add', () => go('payments'), coming.length ? listCard(coming.slice(0, 3).map(ruleItem))
      : h('div', { class: 'card muted' }, 'Add your salary, chitty, SIP or EMI once, and it is tracked every month.')),
    section('Recent', recent.length > 0 && 'See all', () => go('history'), recent.length ? listCard(recent.map((e) => entryItem(e)))
      : h('div', { class: 'card empty' }, h('p', {}, 'Nothing here yet. Tap + to add your first expense, income or loan.'))),
  ];
}

// ---------- savings ----------
function potItem(p) {
  const sub = p.goal ? `${Math.floor((p.worth / p.goal) * 100)}% of ${cash(p.goal)}` : p.valued ? `Value on ${shortDate(p.valueOn)}` : p.last ? 'Last: ' + L.fmtDate(p.last) : 'Nothing put in yet';
  return h('button', { class: 'item', type: 'button', onclick: () => go('pot/' + encodeURIComponent(p.name)) },
    h('span', { class: 'emoji', 'aria-hidden': 'true' }, emojiFor(p.name)), h('span', { class: 'mid' }, h('span', {}, p.name), h('span', { class: 'muted' }, sub)),
    h('span', { class: 'amt' }, cash(p.worth), p.gain ? h('small', { class: p.gain > 0 ? 'in' : '' }, cash(p.gain, { sign: true })) : null));
}
const potSums = (pots) => pots.reduce((t, p) => ({ worth: t.worth + p.worth, paid: t.paid + p.before + p.in, out: t.out + p.out, gain: t.gain + (p.gain ?? 0) }), { worth: 0, paid: 0, out: 0, gain: 0 });
function savingsSection() {
  const pots = L.savings(state).filter((p) => p.count || p.before || p.valued);
  return section('Savings', pots.length ? 'See all' : 'Add', () => go('savings'), pots.length
    ? h('div', { class: 'card list' }, h('div', { class: 'list-total' }, h('span', { class: 'muted' }, 'Saved in total'), h('b', {}, cash(potSums(pots).worth))), pots.slice(0, 3).map(potItem))
    : h('div', { class: 'card muted' }, 'See the total of your chitty, SIP, gold or deposit, also what you saved before this app.'));
}
function savingsScreen() {
  const pots = L.savings(state), t = potSums(pots), owed = L.owedTotals(L.people(state)), have = L.balance(state);
  const sums = [['Money I have', have], ['Savings', t.worth], ['To get from people', owed.toMe], ['To give to people', -owed.byMe]];
  return [
    h('div', { class: 'top' }, iconBtn('back', 'Back to home', () => go('home')), h('h1', {}, 'Savings'), h('span', { class: 'icon' })),
    h('div', { class: 'card hero' }, h('span', { class: 'muted' }, 'My savings now'), h('b', {}, cash(t.worth)),
      split(...[['Put in', cash(t.paid)], ['Taken out', cash(t.out)], t.gain !== 0 && [t.gain > 0 ? 'Profit' : 'Loss', cash(Math.abs(t.gain))]].filter(Boolean))),
    h('div', { class: 'row' }, btn('Put in', () => entryForm({ type: 'saving' }), 'main'), btn('Take out', () => entryForm({ type: 'unsaved' }))),
    pots.length > 0 && section('Each one', null, null, listCard(pots.map(potItem))),
    section('Already saving in', null, null, h('div', { class: 'card' }, h('p', { class: 'muted' }, 'Tap one to add what you saved before this app.'),
      h('div', { class: 'chips' }, Object.keys(SAVING).filter((c) => !pots.some((p) => p.name === c)).map((c) => h('button', { type: 'button', class: 'chip', onclick: () => potForm(null, c) }, `${emojiFor(c)} ${c}`)),
        h('button', { type: 'button', class: 'chip', onclick: () => potForm() }, '+ New savings')))),
    section('All my money', null, null, h('div', { class: 'card' }, h('div', { class: 'lines sum' }, [...sums, ['Together', sums.reduce((s, [, v]) => s + v, 0)]].map(([n, v]) => h('div', {}, h('span', {}, n), h('b', {}, cash(v))))))),
  ];
}
function potScreen(name) {
  const p = L.savings(state).find((x) => x.name === name);
  if (!p) return [h('div', { class: 'top' }, iconBtn('back', 'Back to savings', () => go('savings'))), h('div', { class: 'card empty' }, 'This is not on your savings list.')];
  const rows = [p.before > 0 && ['Before this app', p.before], ['Put in', p.in], p.out > 0 && ['Taken out', -p.out], p.gain !== null && [p.gain < 0 ? 'Loss' : 'Profit', p.gain], ['Now', p.worth]].filter(Boolean);
  let goal = null;
  if (p.goal) {
    const share = Math.min(100, Math.floor((p.worth / p.goal) * 100)), bar = h('div', { class: 'fill' });
    bar.style.width = share + '%';
    goal = h('div', { class: 'card limit' }, h('h2', {}, p.worth >= p.goal ? '🎉 Goal reached' : `${cash(p.goal - p.worth)} to go`),
      h('div', { class: 'meter', role: 'meter', 'aria-label': 'Part of the goal saved', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': share }, bar), h('p', { class: 'muted' }, `${share}% of ${cash(p.goal)}`));
  }
  const list = L.newestFirst(state.entries).filter((e) => (e.type === 'saving' || e.type === 'unsaved') && e.category === name);
  return [
    h('div', { class: 'top' }, iconBtn('back', 'Back to savings', () => go('savings')), h('h1', {}, name), iconBtn('edit', 'Edit savings', () => potForm(p))),
    h('div', { class: 'card hero' }, h('span', { class: 'muted' }, 'Worth now'), h('b', {}, cash(p.worth)), h('span', { class: 'muted' }, p.valued ? `From the value you typed on ${L.fmtDate(p.valueOn)}` : 'What you put in, less what you took out'),
      h('button', { type: 'button', class: 'check', onclick: () => potForm(p) }, 'Update value or goal')),
    h('div', { class: 'row' }, btn('Put in', () => entryForm({ type: 'saving', category: name }), 'main'), btn('Take out', () => entryForm({ type: 'unsaved', category: name }))),
    goal, h('div', { class: 'card' }, h('div', { class: 'lines sum' }, rows.map(([n, v]) => h('div', {}, h('span', {}, n), h('b', {}, cash(v)))))),
    section('Monthly', p.rules.length === 0 && 'Add', () => ruleForm(null, false, name), p.rules.length ? listCard(p.rules.map(ruleItem)) : h('div', { class: 'card muted' }, 'Pay the same every month? Add it once and it is counted by itself.')),
    list.length > 0 && section('Entries', null, null, listCard(list.map((e) => entryItem(e)))),
  ];
}
// p: one that is in the list. first: Chitty, SIP... not used yet
function potForm(p, first) {
  const digits = L.digitsFor(state.currency), money = (v) => ({ inputmode: 'decimal', autocomplete: 'off', placeholder: '0', value: v ? L.amountText(v) : '' });
  const name = h('input', { maxlength: 24, autocomplete: 'off', autocapitalize: 'words', placeholder: 'Like “Axis SIP”' });
  const before = h('input', money(p?.before)), goal = h('input', money(p?.goal)), value = h('input', { ...money(0), placeholder: 'Not set', value: p?.valued ? L.amountText(p.worth) : '' });
  const wasValue = value.value;
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const fail = (text, el) => { error.textContent = text; error.hidden = false; el.focus(); };
  function submit(ev) {
    ev.preventDefault();
    let n = p?.name ?? first ?? L.cleanName(name.value);
    if (!p) n = Object.keys(SAVING).find((c) => L.personKey(c) === L.personKey(n) && !L.savings(state).some((x) => x.name === c)) ?? n; // "sip" typed by hand
    if (!n) return fail('Type a name.', name);
    if (!p && !(SAVING[n] && !L.savings(state).some((x) => x.name === n)) && [...Object.keys(EMOJI), ...Object.values(state.cats).flat()].some((c) => L.personKey(c) === L.personKey(n))) return fail(`“${n}” is already used. Open it in the list, or choose another name.`, name);
    const read = (el) => (el.value.trim() ? L.parseAmount(el.value, digits) : 0);
    for (const el of [before, value, goal]) if (read(el) === null) return fail('Enter a number, like 5000.', el);
    const kept = value.value === wasValue && p?.valued; // not touched: keep its date
    const info = { name: n, before: read(before), goal: read(goal) || null, ...(kept ? { value: p.value, valueOn: p.valueOn, valueAt: p.valueAt }
      : value.value.trim() ? { value: read(value), valueOn: today(), valueAt: Date.now() } : { value: null, valueOn: null, valueAt: 0 }) };
    const own = !p && !SAVING[n] ? { ...state.cats, saving: [...state.cats.saving, n] } : state.cats;
    if (!save({ ...state, cats: own, savings: [...state.savings.filter((x) => x.name !== n), info] })) return;
    dlg.close();
    toast('Saved');
    if (!p) go('pot/' + encodeURIComponent(n));
  }
  function remove() {
    const old = state;
    if (!save({ ...state, cats: { ...state.cats, saving: state.cats.saving.filter((c) => c !== p.name) }, savings: state.savings.filter((x) => x.name !== p.name) })) return;
    dlg.close();
    go('savings');
    toast('Deleted', 'Undo', () => save(old));
  }
  const title = p?.name ?? first ?? 'New savings', unused = p && !p.count && !p.rules.length;
  const dlg = openDialog(h('form', { onsubmit: submit, novalidate: true },
    h('div', { class: 'top' }, h('h1', {}, title), iconBtn('close', 'Close', () => dlg.close())),
    !p && !first && h('label', { class: 'field' }, 'Name', name),
    h('label', { class: 'field' }, 'Saved before this app', before), h('p', { class: 'muted' }, 'Your balance stays the same.'),
    h('label', { class: 'field' }, 'Worth today (optional)', value), h('p', { class: 'muted' }, 'For SIP or gold: type the value your bank or fund app shows, to see profit or loss. Leave it empty for a chitty.'),
    h('label', { class: 'field' }, 'Goal (optional)', goal), error,
    h('div', { class: 'row actions' }, unused && btn('Delete', remove, 'bad'), h('button', { class: 'btn main', type: 'submit' }, 'Save'))), title);
  if (!p) (first ? before : name).focus();
}

// ---------- forecast ----------
const shortDate = (s) => L.fmtDate(s, { day: 'numeric', month: 'short' });
function forecastSums(points) { // adds up several months
  const sum = (k) => points.reduce((s, p) => s + p[k], 0);
  return [['Income to come', sum('in')], ['Monthly payments', -sum('planned')], ['Everyday spending', -sum('daily')], ['Rent, bills and savings', -sum('usual')], ['Money I must give back', -sum('give')]].filter(([, v]) => v);
}
const lines = (rows) => h('div', { class: 'lines' }, rows.map(([n, v]) => h('div', {}, h('span', {}, n), h('b', { class: v > 0 ? 'in' : '' }, cash(v, { sign: true })))));
function forecastCard(f) {
  if (!f.known) return h('div', { class: 'card' }, h('p', { class: 'muted' }, 'Add your salary and monthly payments, and the app shows what will be left at the end of the month. After 7 days it also counts your everyday spending.'),
    btn('Add monthly income', () => ruleForm(null, true)));
  const n = L.daysBetween(today(), f.points[0].date) < 8 ? 2 : 1, p = f.points[n - 1]; // near the month end, the next month is more useful
  return h('div', { class: 'card' }, h('div', {}, h('span', { class: 'muted' }, `On ${L.fmtDate(p.date)} I may have about`), h('div', { class: 'big' }, cash(p.balance))),
    lines(forecastSums(f.points.slice(0, n))), lowWarning(f),
    !f.hasIncome && h('p', { class: 'muted' }, 'No income is counted yet.'), !f.hasIncome && btn('Add monthly income', () => ruleForm(null, true)));
}
const lowWarning = (f) => f.low && h('p', { class: 'warn' }, `⚠ My money may run out in ${L.fmtDate(f.low.date, { month: 'long', year: 'numeric' })}.`);
function forecastScreen() {
  const now = today(), f = L.forecast(state, now), last = f.points.at(-1), g = f.habit, owed = L.owedTotals(L.people(state));
  const top = h('div', { class: 'top' }, iconBtn('back', 'Back to home', () => go('home')), h('h1', {}, 'Forecast'), h('span', { class: 'icon' }));
  if (!f.known) return [top, forecastCard(f)];
  const firstDay = state.entries.reduce((m, e) => (e.date < m ? e.date : m), now);
  const past = [3, 2, 1].map((n) => L.monthEnd(L.addMonths(L.monthStart(now), -n))).filter((d) => d >= firstDay);
  const name = (d) => L.fmtDate(d, { month: 'short' });
  const data = [...past.map((d) => ({ name: name(d), long: L.fmtDate(d), value: L.balance(state, d) })), { name: 'Now', long: 'Today', value: L.balance(state) },
    ...f.points.filter((p) => p.date > now).map((p) => ({ name: name(p.date), long: L.fmtDate(p.date), value: p.balance, guess: true }))];
  const host = h('div', { class: 'chart' });
  lineChart(host, data, state.currency, cash, 'My money, month by month');
  const usual = g.monthly.expense + g.monthly.saving;
  const how = [
    g.ready ? `Everyday spending: about ${cash(g.perDay)} a day, from your last ${g.days} days.` : `Everyday spending: not counted yet. The app needs 7 days of entries and has ${g.days}.`,
    usual > 0 && `Rent, bills and savings you enter yourself: about ${cash(usual)} a month.`,
    `Monthly payments and income: ${state.rules.filter(L.isActive).length} on your list, each on its date.`,
    g.monthly.income > 0 && `Other regular income: about ${cash(g.monthly.income)} a month.`,
    owed.toMe > 0 && `Not counted: ${cash(owed.toMe)} people owe you, because it may come late.`,
    owed.byMe > 0 && 'Money you owe is counted only if it has a Return by date.',
  ].filter(Boolean);
  return [top,
    h('div', { class: 'card hero' }, h('span', { class: 'muted' }, `On ${L.fmtDate(last.date)} I may have about`), h('b', {}, cash(last.balance)),
      h('p', { class: 'muted' }, `${cash(last.balance - L.balance(state), { sign: true })} compared with today`)),
    lowWarning(f) && h('div', { class: 'card' }, lowWarning(f)),
    h('div', { class: 'card' }, h('h2', {}, 'My money, month by month'), h('p', { class: 'muted' }, 'Solid line: real. Dashed line: forecast.'), host,
      h('div', {}, table([`Month (${L.currencySymbol(state.currency)})`, 'In', 'Out', 'At end'], f.points.map((p) => [L.fmtDate(p.date, { month: 'short', year: '2-digit' }), plain(p.in), plain(p.out), plain(p.balance)])))),
    h('div', { class: 'card' }, h('h2', {}, 'How this is worked out'), h('ul', {}, how.map((x) => h('li', {}, x))),
      h('p', { class: 'muted' }, g.ready && g.early ? 'This is an early guess. It gets better after 30 days of entries.' : 'This is a guess, not a promise. Big one-time costs are not known.')),
    h('div', { class: 'row' }, btn('Add monthly income', () => ruleForm(null, true)), btn('Add monthly payment', () => ruleForm())),
  ];
}
function limitCard(spent, f) {
  const s = L.limitStatus(spent, state.limit, today());
  const bar = h('div', { class: 'fill ' + s.level });
  bar.style.width = Math.min(100, s.share * 100) + '%';
  const text = { ok: `${cash(s.left)} left to spend`, near: `⚠ Only ${cash(s.left)} left to spend`, over: `⛔ Over your limit by ${cash(-s.left)}` }[s.level];
  return h('div', { class: 'card limit' }, h('h2', {}, text),
    h('div', { class: 'meter', role: 'meter', 'aria-label': 'Spending limit used', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.min(100, Math.round(s.share * 100)) }, bar),
    h('p', { class: 'muted' }, `${cash(spent)} of ${cash(state.limit)} spent this month${s.perDay ? `. About ${cash(s.perDay)} a day is left.` : '.'}`),
    f.habit.ready && h('p', { class: f.monthSpend > state.limit ? 'warn' : 'muted' }, `${f.monthSpend > state.limit ? '⚠ ' : ''}At this pace: about ${cash(f.monthSpend)} by ${shortDate(L.monthEnd(today()))}.`));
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
    h('div', { class: 'card hero' }, h('span', { class: 'muted' }, owed.toMe >= owed.byMe ? 'In total, I will get' : 'In total, I must give'), h('b', {}, cash(Math.abs(owed.toMe - owed.byMe))),
      split(['To get', cash(owed.toMe)], ['To give', cash(owed.byMe)])),
    h('div', { class: 'row' }, btn('I lent', () => entryForm({ type: 'lent' }), 'main'), btn('I borrowed', () => entryForm({ type: 'borrowed' }))),
    h('div', { class: 'row' }, btn('Add person', () => personForm()), (phone || 'contacts' in navigator) && btn('From contacts', importContacts)),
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
  shareText(text, 'Reminder copied. Paste it in a message.');
}
async function shareText(text, copied) {
  if (phone) return phone.shareText(text);
  if (navigator.share) try { return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast(copied); } catch { toast('Could not share it.'); }
}

// ---------- share for AI ----------
const QUESTIONS = {
  'Spend less': 'Where do I spend the most, and what is going up? Tell me 3 things I can reduce, and by how much.',
  'Make a budget': 'Suggest a simple monthly budget for me, with an amount for each category.',
  'Savings and loans': 'Look at my savings, monthly payments and loans. What should I do first, and why?',
  'Find mistakes': 'Check my entries. Is there anything strange, like the same entry twice, a very high amount, or something I may have forgotten?',
};
function aiForm() {
  const d = { period: 'm3', topic: 'Spend less' };
  const box = h('textarea', { rows: 4, maxlength: 1000, 'aria-label': 'Question', oninput: () => { d.topic = null; update(); } });
  const periods = h('div', { class: 'chips', role: 'group', 'aria-label': 'Period' }), topics = h('div', { class: 'chips', role: 'group', 'aria-label': 'Question ideas' });
  const names = h('input', { type: 'checkbox', role: 'switch', checked: true }), notes = h('input', { type: 'checkbox', role: 'switch' });
  const info = h('p', { class: 'muted', 'aria-live': 'polite' }), error = h('p', { class: 'error', role: 'alert', hidden: true }, 'Type a question.');
  const range = () => L.periodRange(d.period, today(), state.entries);
  const chip = (label, on, fn) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), onclick: fn }, label);
  function update() {
    error.hidden = true;
    periods.replaceChildren(...['month', 'last', 'm3', 'm6', 'year', 'all'].map((k) => chip(SHORT_PERIODS[k], k === d.period, () => { d.period = k; update(); })));
    topics.replaceChildren(...Object.keys(QUESTIONS).map((k) => chip(k, k === d.topic, () => { d.topic = k; box.value = QUESTIONS[k]; update(); })));
    const { from, to } = range(), n = state.entries.filter((e) => L.inRange(e, from, to)).length;
    info.textContent = `${L.fmtDate(from)} – ${L.fmtDate(to)}: ${n > L.AI_ENTRIES ? `the newest ${L.AI_ENTRIES} of ${n}` : n} entries, with totals, savings, monthly payments and loans.`;
  }
  const dlg = openDialog(h('form', { novalidate: true, onsubmit: (ev) => {
    ev.preventDefault();
    const question = box.value.trim();
    if (!question) { error.hidden = false; return box.focus(); }
    const { from, to } = range();
    dlg.close();
    shareText(L.aiText(state, { from, to, question, names: names.checked, notes: notes.checked }), 'Copied. Paste it in ChatGPT.');
  } }, h('div', { class: 'top' }, h('h1', {}, 'Share for AI'), iconBtn('close', 'Close', () => dlg.close())),
  h('div', { class: 'field' }, h('span', {}, 'What do you want to know?'), topics, box),
  h('div', { class: 'field' }, h('span', {}, 'Period'), periods), info,
  h('label', { class: 'switch' }, h('span', {}, 'Names of people'), names), h('label', { class: 'switch' }, h('span', {}, 'Notes', h('small', {}, 'What you typed in the entries')), notes),
  h('p', { class: 'muted' }, 'The app you choose gets this data. Choose ChatGPT in the list, or Copy and paste it there. AI can make mistakes, so check its numbers in Reports.'), error,
  h('div', { class: 'row actions' }, h('button', { class: 'btn main', type: 'submit' }, 'Share'))), 'Share for AI');
  box.value = QUESTIONS[d.topic];
  update();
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
const SHORT_PERIODS = { month: 'This month', last: 'Last month', m3: '3 months', m6: '6 months', year: 'This year', all: 'All', custom: 'Dates' };
function factLines(r) {
  const inside = state.entries.filter((e) => e.type === 'expense' && L.inRange(e, r.from, r.to));
  if (!inside.length) return [];
  const now = L.byCategory(state.entries, r.from, r.to), big = inside.reduce((m, e) => (e.amount > m.amount ? e : m));
  const facts = [['🥇', `Most went to ${now[0].category}: ${cash(now[0].amount)}, ${Math.round(now[0].share * 100)}% of spending.`],
    ['💸', `Biggest expense: ${cash(big.amount)} for ${big.note || big.category} on ${shortDate(big.date)}.`]];
  const before = r.prev ? L.byCategory(state.entries, r.prev.from, r.prev.to) : [];
  if (before.length) {
    const diff = [...new Set([...now, ...before].map((c) => c.category))].map((c) => [c, (now.find((x) => x.category === c)?.amount ?? 0) - (before.find((x) => x.category === c)?.amount ?? 0)]).sort((a, b) => b[1] - a[1]);
    const [up, down] = [diff[0], diff.at(-1)];
    if (up[1] > 0) facts.push(['📈', `Went up most: ${up[0]}, ${cash(up[1])} more than before.`]);
    if (down[1] < 0) facts.push(['📉', `Went down most: ${down[0]}, ${cash(-down[1])} less than before.`]);
  }
  const first = state.entries.reduce((m, e) => (e.date < m ? e.date : m), r.to), from = first > r.from ? first : r.from;
  const free = L.daysBetween(from, r.to) - new Set(inside.filter((e) => e.date >= from).map((e) => e.date)).size;
  if (free > 0) facts.push(['🌿', `${free} ${free === 1 ? 'day' : 'days'} without any spending.`]);
  return facts;
}
const factList = (facts) => h('div', { class: 'facts' }, facts.map(([icon, text]) => h('div', {}, h('i', { 'aria-hidden': 'true' }, icon), h('span', {}, text))));
function quickFacts(r) {
  const facts = factLines(r);
  return facts.length ? h('div', { class: 'card' }, h('h2', {}, 'Quick facts'), factList(facts)) : null;
}
// The month that just ended, on Home for the first 10 days or until "Got it".
const SEEN = KEY + '-summary';
function monthCard(now) {
  const r = fairPeriod('last', now), id = r.from.slice(0, 7);
  if (now.slice(8) > '10' || localStorage.getItem(SEEN) === id) return null;
  const t = L.totals(state.entries, r.from, r.to), p = r.prev && L.totals(state.entries, r.prev.from, r.prev.to);
  if (!t.expense && !t.income && !t.saving) return null;
  const left = t.income - t.expense - t.saving, versus = p && change(t.expense, p.expense, 'the month before');
  return section(`${L.fmtDate(r.from, { month: 'long' })} summary`, null, null, h('div', { class: 'card' },
    h('div', { class: 'tiles in-card' }, tile('Spent', cash(t.expense), versus), tile('Income', cash(t.income)), tile('Saved', cash(t.saving)), tile(left < 0 ? 'Short by' : 'Left over', cash(Math.abs(left)))),
    factList(factLines(r).slice(0, 4)),
    h('div', { class: 'row' }, btn('Got it', () => { localStorage.setItem(SEEN, id); render(); }), btn('Full report', () => { rep.id = 'last'; go('reports'); }, 'main'))));
}
function categoryDialog(category, type, r) {
  const list = L.newestFirst(state.entries).filter((e) => e.type === type && e.category === category && L.inRange(e, r.from, r.to));
  const d = openDialog(h('form', { onsubmit: (e) => e.preventDefault() }, h('div', { class: 'top' }, h('h1', {}, `${emojiFor(category)} ${category}`), iconBtn('close', 'Close', () => d.close())),
    h('p', { class: 'muted' }, `${cash(list.reduce((s, e) => s + e.amount, 0))} in ${list.length} ${list.length === 1 ? 'entry' : 'entries'}`),
    h('div', { class: 'list flush', onclick: () => d.close() }, list.map((e) => entryItem(e)))), category);
}
function table(head, rows, totalRow) {
  return h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, head.map((c) => h('th', { scope: 'col' }, c)))),
    h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, c)))), totalRow && h('tr', { class: 'total' }, totalRow.map((c) => h('td', {}, c))))));
}
const asTable = (...args) => h('details', {}, h('summary', {}, 'Show as table'), table(...args));

function reports() {
  const now = today(), r = fairPeriod(rep.id, now);
  const t = L.totals(state.entries, r.from, r.to), p = r.prev && L.totals(state.entries, r.prev.from, r.prev.to);
  const span = `${L.fmtDate(r.from)} – ${L.fmtDate(r.to)}`;
  const period = h('div', { class: 'scroll-chips no-print', role: 'group', 'aria-label': 'Period' }, Object.entries(SHORT_PERIODS).map(([k, v]) =>
    h('button', { type: 'button', class: 'chip', 'data-period': k, 'aria-pressed': String(k === rep.id), onclick: () => {
      rep.id = k;
      if (k === 'custom') { rep.from ||= r.from; rep.to ||= r.to; }
      render();
    } }, v)));
  requestAnimationFrame(() => period.querySelector('[aria-pressed=true]').scrollIntoView({ inline: 'center', block: 'nearest' }));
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
    return h('div', { class: 'card' }, h('div', {}, h('h2', {}, title), h('p', { class: 'muted no-print' }, 'Tap one to see its entries.')), h('div', { class: 'cats' }, list.map((c) => {
      const bar = h('div', { class: 'bar ' + cls });
      bar.style.width = (c.amount / list[0].amount) * 100 + '%';
      const tipOn = (ev) => { const b = ev.currentTarget.getBoundingClientRect();
        showTip(b.left + b.width / 2, b.top, c.category, [[cash(c.amount), `${Math.round(c.share * 100)}% · ${c.count} ${c.count === 1 ? 'entry' : 'entries'}`, cls]]); };
      return h('button', { type: 'button', class: 'cat', onpointerenter: (e) => e.pointerType === 'mouse' && tipOn(e), onfocus: (e) => e.currentTarget.matches(':focus-visible') && tipOn(e), onclick: () => { hideTip(); categoryDialog(c.category, type, r); }, onpointerleave: (e) => e.pointerType === 'mouse' && hideTip(), onblur: hideTip },
        h('span', { class: 'line' }, h('span', {}, `${emojiFor(c.category)} ${c.category}`, h('small', {}, ` ${Math.round(c.share * 100)}%`)), h('b', {}, cash(c.amount))), bar);
    })), asTable(['Category', 'Entries', 'Share', 'Amount'], list.map((c) => [c.category, c.count, Math.round(c.share * 100) + '%', cash(c.amount)]),
      ['Total', list.reduce((s, c) => s + c.count, 0), '100%', cash(list.reduce((s, c) => s + c.amount, 0))]));
  };

  const opening = L.balance(state, L.addDays(r.from, -1)), closing = L.balance(state, r.to);
  const due = L.owedTotals(L.people(state, r.to)), saved = potSums(L.savings(state, r.to)).worth;
  const ends = L.buckets([], r.from, r.to).map((b) => ({ name: b.kind === 'day' ? shortDate(b.end) : b.kind === 'year' ? bucketName(b) : L.fmtDate(b.end, b.kind === 'week' ? { day: 'numeric', month: 'short' } : { month: 'short' }), long: L.fmtDate(b.end), value: L.balance(state, b.end) }));
  let worth = null;
  if (ends.length > 1 && state.entries.length) {
    const host = h('div', { class: 'chart' });
    lineChart(host, ends, state.currency, cash, 'Money I had');
    worth = h('div', { class: 'card' }, h('h2', {}, 'Money I had'), host, asTable(['Date', 'Money'], ends.map((d) => [d.long, cash(d.value)])));
  }
  const kept = t.income ? Math.round((1 - t.expense / t.income) * 100) : null;
  const line = (label, k) => [label, cash(L.TYPES[k].cash * t[k], { sign: true })];
  const folk = L.people(state, r.to).filter((q) => q.owes);
  const any = state.entries.some((e) => L.inRange(e, r.from, r.to));
  return [
    h('div', { class: 'top' }, h('h1', {}, 'Reports')),
    period, rep.id === 'custom' && h('div', { class: 'row no-print' }, day('from', 'From'), day('to', 'To')),
    h('p', { class: 'muted' }, span),
    flowCard(t),
    h('div', { class: 'tiles' },
      tile('Spent', cash(t.expense), p && change(t.expense, p.expense, versus)), tile('Income', cash(t.income), p && change(t.income, p.income, versus)),
      tile('Spent per day', cash(Math.round(t.expense / L.daysBetween(r.from, r.to) / L.UNIT) * L.UNIT), 'Average'),
      kept != null && tile('Income not spent', kept + '%', kept < 0 ? 'Spent more than income' : 'Savings and left over')),
    !any && h('div', { class: 'card empty' }, 'No entries in this period, so there are no charts to show.'),
    quickFacts(r),
    catCard('Where my money went', 'expense', 'c-spent'), charts, worth, catCard('Where my savings went', 'saving', 'c-saving'), catCard('Where my income came from', 'income', 'c-income'),
    h('div', { class: 'card' }, h('h2', {}, `My money on ${L.fmtDate(r.to)}`), h('div', { class: 'lines sum' },
      [['Money I had', cash(closing)], ['To get from people', cash(due.toMe, { sign: true })], ['To give to people', cash(-due.byMe, { sign: true })], saved > 0 && ['Savings', cash(saved, { sign: true })], [saved > 0 ? 'All together' : 'If all is settled', cash(closing + due.toMe - due.byMe + saved)]].filter(Boolean)
        .map(([n, v]) => h('div', {}, h('span', {}, n), h('b', {}, v)))),
      h('p', { class: 'muted' }, `Lent and borrowed difference: ${cash(due.toMe - due.byMe, { sign: true })}`)),
    state.entries.length > 0 && h('div', { class: 'card no-print' }, h('h2', {}, 'Ask ChatGPT about my money'), h('p', { class: 'muted' }, 'Makes a text with your question and your numbers.'), btn('Share for AI', aiForm, 'main')),
    h('div', { class: 'card' }, h('h2', {}, 'Full report'),
      table(['Item', 'Amount'], [['Balance at start', cash(opening)], line('Income', 'income'), line('Spent', 'expense'), line('Put in savings', 'saving'),
        line('Taken from savings', 'unsaved'), line('Lent', 'lent'),
        line('Got back', 'gotback'), line('Borrowed', 'borrowed'), line('Paid back', 'repaid')], ['Balance at end', cash(closing)]),
      folk.length > 0 && [h('h2', {}, `Still to settle on ${L.fmtDate(r.to)}`),
        table(['Person', 'Owes me', 'I owe'], folk.map((q) => [q.name, q.owes > 0 ? cash(q.owes) : '–', q.owes < 0 ? cash(-q.owes) : '–']))],
      h('div', { class: 'row no-print' }, btn('Print or save PDF', () => { if (!phone) return print(); openDetails(true); phone.print(); }),
        btn('Excel file (CSV)', () => giveFile(`my-money-${r.from}-to-${r.to}.csv`, 'text/csv', L.toCSV(state, r.from, r.to))))),
  ];
}
const openDetails = (open) => document.querySelectorAll('main details').forEach((d) => { d.open = open; });
addEventListener('beforeprint', () => openDetails(true));
addEventListener('afterprint', () => openDetails(false));

// ---------- files ----------
// On a phone, open the share menu (Drive, WhatsApp, Files). On a PC, download.
async function giveFile(name, type, text) {
  if (phone) return ask(() => phone.saveFile(name, type, text));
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
// ---------- inside the Android app ----------
// The phone answers later, through phoneApp.done.
let answer = null;
const ask = (start) => new Promise((done) => { answer?.(null); answer = done; start(); });
const chooseBackup = () => { const pick = h('input', { type: 'file', onchange: restore }); pick.click(); };
function phoneCards() {
  const info = JSON.parse(phone.info());
  const onOff = (label, small, checked, change) => { const box = h('input', { type: 'checkbox', role: 'switch', checked }); box.addEventListener('change', () => change(box)); return h('label', { class: 'switch' }, h('span', {}, label, h('small', {}, small)), box); };
  const time = h('input', { type: 'time', value: info.remind || '21:00', 'aria-label': 'Reminder time', onchange: () => info.remind && time.value && setRemind(time.value) });
  const setRemind = async (t) => { if (!await ask(() => phone.setReminder(t))) toast('Allow notifications for My Money in the phone settings first.'); else toast(t ? `I will remind you at ${t}` : 'Reminder is off'); render(); };
  const last = info.lastCopy ? ` Last copy: ${new Date(info.lastCopy).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.` : '';
  return [
    h('div', { class: 'card' }, h('h2', {}, 'Auto backup'),
      onOff('Copies on this phone', 'In Download > My Money: the last 7 days and one for each month.', info.copies, (box) => { phone.setCopies(box.checked); toast(box.checked ? 'Copies are on' : 'Copies are off. Old files stay.'); }),
      info.copies && h('p', { class: info.copyFailed ? 'warn' : 'muted' }, (info.copyFailed ? '⚠ The last copy could not be written. ' : 'On.') + last),
      h('p', { class: 'muted' }, 'Google backup: Android also keeps this app’s data in your Google account, if backup is on in the phone settings.')),
    h('div', { class: 'card' }, h('h2', {}, 'Daily reminder'),
      onOff('Remind me', '“Anything missed today?”', !!info.remind, (box) => setRemind(box.checked ? time.value || '21:00' : '')), info.remind && h('label', { class: 'field' }, 'Time', time)),
    h('div', { class: 'card' }, h('h2', {}, 'App lock'),
      onOff('Lock My Money', 'Opens with your fingerprint or the phone’s PIN. The widget still works.', info.lock, async (box) => { const on = box.checked; if (await ask(() => phone.setLock(on))) toast(on ? 'Lock is on' : 'Lock is off'); render(); })),
    h('div', { class: 'card' }, h('h2', {}, 'Widget and app'),
      onOff('Today’s spending on the widget', 'Anyone who sees your home screen can see it.', info.today, (box) => phone.setToday(box.checked)), btn('Add the widget to the home screen', () => phone.addWidget()), btn('Look for a new version', () => phone.newVersion()), h('p', { class: 'muted' }, `This is version ${info.version}.`)),
  ];
}
const PARENT = { person: 'people', pot: 'savings' };
if (phone) window.phoneApp = { // called by MainActivity.java
  done: (result) => { const a = answer; answer = null; a?.(result); },
  open: (search) => openLink(search),
  back: () => {
    const top = [...document.querySelectorAll('dialog[open]')].at(-1), name = location.hash.slice(1).split('/')[0];
    if (top) top.close(); else if (name && name !== 'home') go(PARENT[name] ?? 'home'); else return false;
    return true;
  },
  wake: () => {
    const text = phone.shared();
    if (text) bringIn(text);
    takeWaiting();
    if (location.hash === '#settings' && !document.querySelector('dialog')) render(); // the time of the last copy
  },
};

// ---------- moving from the web app to the Android app ----------
const MOVED = KEY + '-moved';
const movedOn = () => !phone && localStorage.getItem(MOVED) !== null;
async function moveData() {
  if (!await giveFile(`my-money-backup-${today()}.txt`, 'text/plain', JSON.stringify(state))) return;
  try { localStorage.setItem(MOVED, today()); } catch {}
  go('home');
}
const moveCard = () => h('div', { class: 'card' }, h('h2', {}, 'Android app'),
  h('p', { class: 'muted' }, 'The widget saves straight into it. It also has a daily reminder, a fingerprint lock and automatic copies. It replaces the widget app.'),
  h('a', { class: 'btn', href: 'android/my-money.apk', download: 'my-money.apk' }, '1. Download and install'),
  btn('2. Move my data', moveData), h('p', { class: 'muted' }, 'Choose “My Money” in the list that opens. Your data also stays here.'));

// Auto backup: I choose a folder once, then every change is also written there. Chrome keeps the permission.
// One file for each day of the week and one for each month, so a mistake cannot spoil every copy.
const AUTO = KEY + '-auto', canAuto = 'showDirectoryPicker' in window;
const auto = { dir: null, at: null, problem: null, timer: 0, busy: false, again: false };
const handles = (mode, fn) => new Promise((done, fail) => { // a folder permission can only be kept in IndexedDB
  const open = indexedDB.open('my-money', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('handles');
  open.onerror = () => fail(open.error);
  open.onsuccess = () => {
    const t = open.result.transaction('handles', mode), q = fn(t.objectStore('handles'));
    t.oncomplete = () => { open.result.close(); done(q.result); };
    t.onerror = t.onabort = () => { open.result.close(); fail(t.error); };
  };
});
function backupSoon() { if (auto.dir) { clearTimeout(auto.timer); auto.timer = setTimeout(writeBackup, 1500); } }
async function writeBackup() {
  clearTimeout(auto.timer);
  auto.timer = 0;
  if (!auto.dir || damaged || !state.entries.length) return; // never put an empty list over a good copy
  if (auto.busy) { auto.again = true; return; }
  auto.busy = true;
  const before = auto.problem;
  try {
    if (await auto.dir.queryPermission({ mode: 'readwrite' }) !== 'granted') throw new DOMException('', 'NotAllowedError');
    const now = new Date(), text = JSON.stringify({ ...state, lastBackup: today() }), size = new Blob([text]).size;
    for (const part of [`${now.getDay() || 7}-${now.toLocaleDateString('en-GB', { weekday: 'short' })}`, today().slice(0, 7)]) {
      const file = await auto.dir.getFileHandle(`my-money-auto-${part}.txt`, { create: true });
      const w = await file.createWritable();
      await w.write(text);
      await w.close();
      if ((await file.getFile()).size !== size) throw new Error('not complete');
    }
    auto.at = Date.now();
    auto.problem = null;
    try { localStorage.setItem(AUTO, String(auto.at)); } catch {}
  } catch (e) {
    auto.problem = e.name === 'NotAllowedError' ? 'Chrome needs your permission again.' : e.name === 'NotFoundError' ? 'The backup folder is gone. Choose a folder again.' : 'The copy could not be written. Choose a folder again.';
    auto.lost = e.name !== 'NotAllowedError';
  }
  auto.busy = false;
  if (auto.problem !== before || location.hash === '#settings') render();
  if (auto.again) { auto.again = false; await writeBackup(); }
}
async function chooseFolder() {
  let dir;
  try { dir = await showDirectoryPicker({ id: 'my-money', mode: 'readwrite', startIn: 'documents' }); } catch (e) { return e.name !== 'AbortError' && toast('That folder cannot be used. Make a new folder inside Documents.'); }
  try { await handles('readwrite', (st) => st.put(dir, 'folder')); } catch { return toast('Could not remember the folder.'); }
  auto.dir = dir;
  auto.problem = null;
  await writeBackup();
  render();
  toast(auto.problem ?? (auto.at ? 'Auto backup is on. First copy made.' : 'Auto backup is on. It starts with your first entry.'));
}
async function allowAgain() {
  try { await auto.dir.requestPermission({ mode: 'readwrite' }); } catch {}
  await writeBackup();
  if (!auto.problem) toast('Auto backup works again.');
}
async function stopAuto() {
  try { await handles('readwrite', (st) => st.delete('folder')); localStorage.removeItem(AUTO); } catch { return toast('Could not turn it off.'); }
  Object.assign(auto, { dir: null, at: null, problem: null });
  render();
  toast('Auto backup is off. The files stay in the folder.');
}
const backupFix = () => (auto.lost ? btn('Choose a folder', chooseFolder, 'main') : btn('Allow', allowAgain, 'main'));
async function startAuto() {
  if (phone) { const i = JSON.parse(phone.info()); auto.at = (i.copies && i.lastCopy) || null; return render(); }
  if (!canAuto) return;
  try { auto.dir = await handles('readonly', (st) => st.get('folder')) ?? null; } catch {}
  if (!auto.dir) return;
  auto.at = Number(localStorage.getItem(AUTO)) || null;
  render();
  await writeBackup();
}
document.addEventListener('visibilitychange', () => { if (document.hidden && auto.timer) writeBackup(); });
function autoCard() {
  const on = auto.dir !== null;
  return h('div', { class: 'card' }, h('h2', {}, 'Auto backup'),
    h('p', { class: 'muted' }, !canAuto ? 'This browser cannot do it. Update Chrome, then look here again.' : !on ? 'Choose a folder once. After that, the app saves a copy there by itself after every change.'
      : auto.problem ?? `On, in the folder “${auto.dir.name}”. ${auto.at ? `Last copy: ${new Date(auto.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}. ` : ''}It keeps the last 7 days and one copy a month.`),
    canAuto && !on && btn('Turn on', chooseFolder, 'main'), on && auto.problem && backupFix(),
    on && h('div', { class: 'row' }, btn('Change folder', chooseFolder), btn('Turn off', stopAuto)),
    canAuto && h('p', { class: 'muted' }, 'If the phone is lost, these copies are lost too. Once a month, also use “Back up now” and send it to Google Drive.'));
}
async function restore(ev) {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  await bringIn(await file.text());
}
async function bringIn(text) {
  let next;
  try { next = L.readBackup(text); } catch (e) { return toast(e.message); }
  const yes = state.entries.length ? await confirmBox('Restore this backup?', `It has ${next.entries.length} entries. It will replace the ${state.entries.length} entries on this phone now.`, 'Replace')
    : await confirmBox('Bring in this backup?', `It has ${next.entries.length} entries. Balance: ${L.money(L.balance(next), next.currency)}.`, 'Bring in', 'main');
  const old = state;
  if (yes) damaged = false;
  if (yes && save(next)) { catchUp(); toast('Backup restored', 'Undo', () => save(old)); takeWaiting(); }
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
  const mine = ['expense', 'income', 'saving'].flatMap((type) => state.cats[type].map((c) =>
    h('button', { type: 'button', class: 'chip', 'aria-label': `Remove category ${c}`, onclick: () => removeCat(type, c) }, `${c} ✕`)));
  const pick = h('input', { type: 'file', accept: '.txt,.json,text/plain,application/json', hidden: true, onchange: restore });
  return [
    h('div', { class: 'top' }, iconBtn('back', 'Back to home', () => go('home')), h('h1', {}, 'Settings'), h('span', { class: 'icon' })),
    installPrompt && !phone && h('div', { class: 'card' }, h('h2', {}, 'Install on this device'), btn('Install app', () => installPrompt.prompt(), 'main')),
    h('div', { class: 'card' }, h('h2', {}, 'Backup'),
      h('p', { class: 'muted' }, (state.lastBackup ? `Last backup: ${L.fmtDate(state.lastBackup)}. ` : 'No backup yet. ') + 'The file is not locked, so keep it private.'),
      btn('Back up now', backup), btn('Restore from a file', () => pick.click()), pick,
      btn('All entries as Excel file (CSV)', () => giveFile(`my-money-${today()}.csv`, 'text/csv', L.toCSV(state)))),
    phone ? phoneCards() : [/Android/.test(navigator.userAgent) && moveCard(), autoCard()],
    h('div', { class: 'card' }, h('h2', {}, 'Spending limit'),
      h('label', { class: 'field' }, 'Most I want to spend in a month', limit), h('p', { class: 'muted' }, 'Savings and lent money do not count.'), btn('Save limit', saveLimit)),
    h('div', { class: 'card' }, h('h2', {}, 'My categories'),
      h('p', { class: 'muted' }, mine.length ? 'Tap one to remove it from the list.' : 'When you add an entry, tap “+ New” to make your own.'), mine.length > 0 && h('div', { class: 'chips' }, mine)),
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
const SCREENS = { home, savings: savingsScreen, people: peopleScreen, history: historyScreen, reports, settings, payments, forecast: forecastScreen };
let shown = null, updateReady = null;
function render() {
  hideTip();
  const route = location.hash.slice(1) || 'home', [name, arg] = route.split('/');
  let view;
  if (name === 'person' || name === 'pot') { let key = ''; try { key = decodeURIComponent(arg ?? ''); } catch {} view = (name === 'pot' ? potScreen : personScreen)(key); }
  else view = (SCREENS[name] ?? home)();
  document.getElementById('view').replaceChildren(...view.flat().filter(Boolean));
  const tab = { person: 'people', settings: 'home', payments: 'home', forecast: 'home', savings: 'home', pot: 'home' }[name] ?? (SCREENS[name] ? name : 'home');
  document.getElementById('nav').replaceChildren(h('div', {}, TABS.map(([id, label]) => id === 'add'
    ? h('button', { class: 'add', type: 'button', 'aria-label': 'Add entry', onclick: () => entryForm() }, h('span', {}, icon('add')))
    : h('button', { type: 'button', 'aria-current': id === tab && 'page', onclick: () => go(id) }, h('span', {}, icon(id)), label))));
  if (shown !== route) scrollTo(0, 0);
  shown = route;
}
// A new version is stored completely before it is offered, so old and new files never mix.
async function watchUpdates() {
  const sw = navigator.serviceWorker;
  if (!sw || phone) return;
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
// The widget, the reminder and the icon menu open the app with ?add=expense&cat=Food
function openLink(search = location.search) {
  const q = new URLSearchParams(search), type = q.get('add'), cat = q.get('cat');
  if (!type) return;
  history.replaceState(null, '', location.pathname + location.hash); // so a refresh does not open it again
  if (!['expense', 'income', 'saving', 'lent', 'borrowed'].includes(type)) return;
  const amount = q.get('amount') ?? '', names = CATEGORIES[type] ? [...Object.keys(CATEGORIES[type]), ...state.cats[type]] : [];
  entryForm({ type, amount: L.parseAmount(amount) ? amount : '', category: names.includes(cat) ? cat : null });
}
addEventListener('hashchange', () => { if (location.hash.startsWith('#in=')) takeWidget(); else render(); });
let openedOn = today();
document.addEventListener('visibilitychange', () => { // the app may stay open past midnight
  if (!document.hidden && today() !== openedOn) { openedOn = today(); hist.month = null; if (!catchUp()) render(); }
});
render();
catchUp();
takeWidget().then(() => openLink());
phone && phoneApp.wake();
startAuto();
navigator.storage?.persist?.(); // ask the browser not to clear the data by itself
watchUpdates();
