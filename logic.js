// All money rules live here, with no screen code, so they can be tested alone.
// Amounts are whole numbers in 1/1000 of a unit (₹1 = 1000) to avoid rounding errors.

export const UNIT = 1000;
const MAX_AMOUNT = 1e9 * UNIT; // one entry can be at most 1,000,000,000

// cash: effect on my balance. owed: effect on what the person owes me.
export const TYPES = {
  expense:  { label: 'Expense',   cash: -1, owed: 0 },
  income:   { label: 'Income',    cash: +1, owed: 0 },
  saving:   { label: 'Savings',   cash: -1, owed: 0 }, // chitty, SIP: leaves my balance but is not spending
  unsaved:  { label: 'From savings', cash: +1, owed: 0 }, // money taken back out: not income
  lent:     { label: 'Lent',      cash: -1, owed: +1 },
  borrowed: { label: 'Borrowed',  cash: +1, owed: -1 },
  gotback:  { label: 'Got back',  cash: +1, owed: -1 },
  repaid:   { label: 'Paid back', cash: -1, owed: +1 },
};
export const needsPerson = (type) => TYPES[type].owed !== 0;

export const SAVINGS = ['Chitty', 'SIP', 'Fixed deposit', 'Gold', 'Other savings'];
export const isSaving = (category) => SAVINGS.includes(category);
export const saves = (r) => !r.income && (r.saving === true || isSaving(r.category)); // a monthly payment into savings
// Older versions kept chitty and SIP as expenses, and chitty payouts as income.
function moveToSavings(e) {
  if (e?.type === 'expense' && (e.category === 'Chitty' || e.category === 'SIP')) return { ...e, type: 'saving' };
  if (e?.type === 'income' && e.category === 'Chitty payout') return { ...e, type: 'unsaved', category: 'Chitty' };
  return e;
}

export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'QAR', 'KWD', 'OMR', 'BHD'];

export const newState = () => ({
  version: 2, currency: 'INR', opening: 0, openingSet: false,
  limit: null, // monthly spending limit
  cats: { expense: [], income: [], saving: [] }, // my own categories
  savings: [], // what entries cannot tell: { name, before, value, valueOn, valueAt, goal }   name: a savings category
  people: [], // { id, name, phone, note, due }   due: agreed return date or null
  rules: [],  // monthly money: { id, name, category, amount, day, next, left, ask, paused, income }
  entries: [], lastBackup: null, snoozeUntil: null,
});

// ---------- dates (always local 'YYYY-MM-DD' text) ----------
const pad = (n) => String(n).padStart(2, '0');
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toISO(fromISO(s)) === s;
export const addDays = (s, n) => { const d = fromISO(s); d.setDate(d.getDate() + n); return toISO(d); };
export const monthStart = (s) => s.slice(0, 7) + '-01';
export const monthEnd = (s) => { const d = fromISO(s); return toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
export function addMonths(s, n) {
  const d = fromISO(s);
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0);
  return toISO(new Date(last.getFullYear(), last.getMonth(), Math.min(d.getDate(), last.getDate())));
}
export const daysBetween = (a, b) => Math.round((fromISO(b) - fromISO(a)) / 864e5) + 1; // both ends counted
export const fmtDate = (s, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  fromISO(s).toLocaleDateString('en-GB', opts);

// ---------- money text ----------
export const digitsFor = (cur) =>
  new Intl.NumberFormat('en', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits;
const localeFor = (cur) => (cur === 'INR' ? 'en-IN' : 'en');

export function parseAmount(text, digits = 2) {
  let t = String(text).trim().replace(/\s/g, '');
  if (/^\d+,\d{1,2}$/.test(t)) t = t.replace(',', '.');            // 12,50 typed on a comma keyboard
  else if (t.includes(',')) {
    if (!/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d*)?$/.test(t)) return null; // 1,250 or 1,00,000
    t = t.replace(/,/g, '');
  }
  if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const [whole, frac = ''] = t.split('.');
  if (frac.length > digits) return null;
  const v = Number(whole || 0) * UNIT + Number(frac.padEnd(3, '0'));
  return v <= MAX_AMOUNT ? v : null;
}
export const amountText = (v) => String(v / UNIT);

export function money(v, cur, { sign = false } = {}) {
  const abs = Math.abs(v);
  const digits = abs % UNIT ? digitsFor(cur) : 0;
  const s = new Intl.NumberFormat(localeFor(cur), {
    style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  }).format(abs / UNIT);
  return (v < 0 ? '−' : sign && v > 0 ? '+' : '') + s;
}
export const currencySymbol = (cur) =>
  new Intl.NumberFormat(localeFor(cur), { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' })
    .formatToParts(0).find((p) => p.type === 'currency').value;

export function axisFormat(maxUnits, cur) {
  const steps = cur === 'INR' ? [[1e7, 'Cr'], [1e5, 'L'], [1e3, 'K']] : [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  const step = maxUnits >= 1e4 ? steps.find(([n]) => maxUnits >= n) : null;
  return (u) => (step && u ? +(u / step[0]).toFixed(2) + step[1] : u.toLocaleString(localeFor(cur)));
}

// ---------- totals ----------
// An old loan (old: true) happened before the starting amount was counted, so it never changes my balance.
export const canBeOld = (type) => type === 'lent' || type === 'borrowed';
export const cashEffect = (e) => (e.old ? 0 : TYPES[e.type].cash * e.amount);
export const inRange = (e, from, to) => e.date >= from && e.date <= to;

export const balance = (state, upTo = '9999-12-31') =>
  state.entries.reduce((sum, e) => (e.date <= upTo ? sum + cashEffect(e) : sum), state.opening);

export function totals(entries, from, to) {
  const t = Object.fromEntries(Object.keys(TYPES).map((k) => [k, 0]));
  for (const e of entries) if (inRange(e, from, to) && !e.old) t[e.type] += e.amount;
  return t;
}

export const cleanName = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');
export const personKey = (s) => cleanName(s).toLowerCase();

// Everyone on the people list, with totals. owes > 0: they owe me. owes < 0: I owe them.
export function people(state, upTo = '9999-12-31') {
  const map = new Map(state.people.map((p) => [p.id, { ...p, owes: 0, last: null, used: 0, count: 0 }]));
  for (const e of state.entries) {
    const p = needsPerson(e.type) && e.date <= upTo && map.get(e.personId);
    if (!p) continue;
    p.owes += TYPES[e.type].owed * e.amount;
    p.count++;
    if (!p.last || e.date > p.last) p.last = e.date;
    p.used = Math.max(p.used, e.created);
  }
  return [...map.values()].sort((a, b) => Math.abs(b.owes) - Math.abs(a.owes) || a.name.localeCompare(b.name));
}
export const personName = (state, id) => state.people.find((p) => p.id === id)?.name ?? 'Unknown';
export const findPerson = (state, name) => state.people.find((p) => personKey(p.name) === personKey(name));
export function owedTotals(list) {
  let toMe = 0, byMe = 0;
  for (const p of list) if (p.owes > 0) toMe += p.owes; else byMe -= p.owes;
  return { toMe, byMe };
}

export const newestFirst = (entries) =>
  [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);

export function byCategory(entries, from, to, type = 'expense') {
  const map = new Map();
  let total = 0;
  for (const e of entries) {
    if (e.type !== type || !inRange(e, from, to)) continue;
    const row = map.get(e.category) ?? { category: e.category, amount: 0, count: 0 };
    row.amount += e.amount; row.count++; total += e.amount;
    map.set(e.category, row);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount)
    .map((r) => ({ ...r, share: r.amount / total }));
}

// People with money still open whose return date is near or past.
export const dueSoon = (state, today) => people(state).filter((p) => p.owes && p.due && p.due <= addDays(today, 3))
  .sort((a, b) => a.due.localeCompare(b.due));

export function limitStatus(spent, limit, today) {
  const left = limit - spent, daysLeft = daysBetween(today, monthEnd(today));
  return { left, daysLeft, share: spent / limit, level: left < 0 ? 'over' : spent >= limit * 0.8 ? 'near' : 'ok',
    perDay: left > 0 ? Math.floor(left / daysLeft / UNIT) * UNIT : 0 };
}

// ---------- monthly payments ----------
export function nextMonth(date, day) { // day 31 becomes 28 in February, then 31 again in March
  const first = addMonths(monthStart(date), 1);
  return first.slice(0, 8) + pad(Math.min(day, Number(monthEnd(first).slice(8))));
}
export const isActive = (r) => !r.paused && r.left !== 0;
export const isDue = (r, today) => isActive(r) && r.next <= today;
export const afterPaid = (r) => ({ ...r, next: nextMonth(r.next, r.day), left: r.left === null ? null : r.left - 1 });
export const afterSkip = (r) => ({ ...r, next: nextMonth(r.next, r.day) });
export function resume(r, today) { // months missed while paused are not added
  let next = r.next;
  while (next < today) next = nextMonth(next, r.day);
  return { ...r, paused: false, next };
}
// How far an EMI or chitty is: 3 of 20. before: payments made before this app.
export function progress(state, r) {
  if (r.left === null) return null;
  const here = state.entries.filter((e) => e.rule === r.id), paid = (r.before ?? 0) + here.length, total = paid + r.left;
  let ends = r.left ? r.next : null;
  for (let i = 1; i < r.left; i++) ends = nextMonth(ends, r.day);
  return { paid, total, share: total ? paid / total : 0, ends, paidAmount: here.reduce((s, e) => s + e.amount, 0) + (r.before ?? 0) * r.amount, leftAmount: r.left * r.amount };
}
// The id holds the due date, so the same payment can never be added twice.
export const ruleEntry = (r) => ({ id: `${r.id}@${r.next}`, type: r.income ? 'income' : saves(r) ? 'saving' : 'expense', category: r.category, amount: r.amount,
  date: r.next, note: r.name, rule: r.id, created: Date.now() });
export function runRules(state, today) {
  const ids = new Set(state.entries.map((e) => e.id)), added = [];
  const rules = state.rules.map((r) => {
    while (!r.ask && isDue(r, today)) {
      const e = ruleEntry(r);
      if (!ids.has(e.id)) added.push(e);
      r = afterPaid(r);
    }
    return r;
  });
  return { state: { ...state, rules, entries: [...state.entries, ...added] }, added };
}
// ---------- entries saved on the home screen widget ----------
// Text from the widget's link: its key, then one line per entry: id|type|amount|date|created|category
export function readWidget(text, today) {
  const [key, ...lines] = text.split('\n');
  if (!/^w[0-9a-f]{16}$/.test(key) || lines.length > 500) return null;
  const entries = lines.map((line) => {
    const [id, type, amount, date, created, category, extra] = line.split('|');
    const ok = extra === undefined && /^w[0-9a-f]{16}$/.test(id) && (type === 'expense' || type === 'income') && /^[1-9]\d*$/.test(amount) && Number(amount) <= MAX_AMOUNT
      && isDate(date) && date >= '2000-01-01' && /^\d{1,15}$/.test(created) && category && category.length <= 24 && cleanName(category) === category;
    return ok && { id, created: Number(created), type, category, amount: Number(amount), date: date > today ? today : date, note: '' };
  }).filter(Boolean);
  return { key, entries };
}
// The widget sends its last weeks each time. seen: ids taken before, also ones I deleted later.
export function newFromWidget(state, entries, seen) {
  const known = new Set([...seen, ...state.entries.map((e) => e.id)]);
  return entries.filter((e) => !known.has(e.id) && known.add(e.id));
}

export function countDue(r, today) {
  let n = 0;
  while (isDue(r, today)) { r = afterPaid(r); n++; }
  return n;
}

// ---------- savings: one line for each chitty, SIP, gold... ----------
// before: saved before this app, so it does not touch my balance. value: what I said it is worth on valueOn (SIP and gold go up and down).
export function savings(state, upTo = '9999-12-31') {
  const all = new Map();
  const get = (name) => all.get(name) ?? all.set(name, { name, before: 0, value: null, valueOn: null, valueAt: 0, goal: null, in: 0, out: 0, since: 0, count: 0, last: null, rules: [] }).get(name);
  for (const s of state.savings) Object.assign(get(s.name), s);
  state.cats.saving.forEach(get);
  for (const r of state.rules) if (saves(r) && isActive(r)) get(r.category).rules.push(r);
  for (const e of state.entries) {
    if ((e.type !== 'saving' && e.type !== 'unsaved') || e.date > upTo) continue;
    const p = get(e.category), put = e.type === 'saving';
    p[put ? 'in' : 'out'] += e.amount;
    p.count++;
    if (!p.last || e.date > p.last) p.last = e.date;
    if (p.valueOn && (e.date > p.valueOn || (e.date === p.valueOn && e.created > p.valueAt))) p.since += put ? e.amount : -e.amount;
  }
  return [...all.values()].map((p) => {
    const net = p.before + p.in - p.out, valued = p.value !== null && p.valueOn <= upTo;
    const worth = Math.max(0, valued ? p.value + p.since : net);
    // Without a value, profit is known only at the end: I took out more than I put in, and nothing more is due.
    return { ...p, valued, worth, gain: valued ? worth - net : net < 0 && !p.rules.length ? -net : null };
  }).sort((a, b) => b.worth - a.worth || a.name.localeCompare(b.name));
}

// ---------- quick entry ----------
const USUAL = ['Food', 'Groceries', 'Travel', 'Fuel', 'Shopping', 'Bills', 'Health', 'Fun', 'Family', 'Other'];
export function topCategories(state, today, count) { // what I used most in the last 60 days, then the usual ones
  const used = new Map(), from = addDays(today, -60);
  for (const e of state.entries) if (e.type === 'expense' && !e.rule && e.date >= from) used.set(e.category, (used.get(e.category) ?? 0) + 1);
  return [...new Set([...[...used].sort((a, b) => b[1] - a[1]).map(([c]) => c), ...USUAL])].slice(0, count);
}

// ---------- forecast ----------
const ONCE_A_MONTH = ['Rent', 'Bills', 'EMI', 'Insurance', 'Education'];
const NOT_REGULAR = ['Gift', 'Other income'];
const whole = (v) => Math.round(v / UNIT) * UNIT;

// My habits from up to 90 days. Everyday spending is an amount per day. Rent, salary and similar
// come once a month, so they are an amount per month. Monthly payments are left out: their dates are known.
export function habits(state, today) {
  const own = state.entries.filter((e) => ['expense', 'income', 'saving'].includes(e.type) && !e.rule);
  const none = { expense: 0, income: 0, saving: 0 };
  if (!own.length) return { days: 0, ready: false, early: true, perDay: 0, monthly: none, thisMonth: none };
  const first = own.reduce((m, e) => (e.date < m ? e.date : m), today), limit = addDays(today, -89);
  const from = first > limit ? first : limit, days = daysBetween(from, today);
  const ruled = new Set(state.rules.filter(isActive).map((r) => r.category));
  const everyday = (e) => e.type === 'expense' && !ONCE_A_MONTH.includes(e.category);
  const lumps = own.filter((e) => !everyday(e) && !ruled.has(e.category) && !NOT_REGULAR.includes(e.category));
  const sum = (list, a, b) => list.reduce((s, e) => (inRange(e, a, b) ? s + e.amount : s), 0);

  const full = [1, 2, 3].map((n) => addMonths(monthStart(today), -n)).filter((m) => first <= addDays(m, 6));
  const monthly = {}, thisMonth = {}, ready = days >= 7;
  for (const type of Object.keys(none)) {
    const list = lumps.filter((e) => e.type === type);
    thisMonth[type] = sum(list, monthStart(today), today);
    monthly[type] = !ready ? 0 : whole(full.length ? full.reduce((s, m) => s + sum(list, m, monthEnd(m)), 0) / full.length
      : sum(list, from, today) / Math.max(1, days / 30));
  }
  return { days, ready, early: days < 30, perDay: ready ? whole(sum(own.filter(everyday), from, today) / days) : 0, monthly, thisMonth };
}

// Month-end balances from now on. Money people owe me is not counted, because it may come late.
export function forecast(state, today, months = 6) {
  const habit = habits(state, today), folk = people(state);
  let rules = state.rules.filter(isActive), have = balance(state), monthSpend = 0, prev = today;
  const points = [];
  for (let i = 0; i < months; i++) {
    const end = monthEnd(addMonths(monthStart(today), i)), p = { date: end, planned: 0, plannedIn: 0, daily: 0, usual: 0, usualIn: 0, give: 0 };
    let plannedSpend = 0;
    rules = rules.map((r) => {
      while (isDue(r, end)) {
        if (r.income) p.plannedIn += r.amount; else p.planned += r.amount;
        if (!r.income && !saves(r)) plannedSpend += r.amount;
        r = afterPaid(r);
      }
      return r;
    });
    const rest = (type) => (i ? habit.monthly[type] : Math.max(0, habit.monthly[type] - habit.thisMonth[type]));
    p.daily = habit.perDay * (i ? Number(end.slice(8)) : daysBetween(today, end) - 1);
    p.usual = rest('expense') + rest('saving');
    p.usualIn = rest('income');
    for (const q of folk) if (q.owes < 0 && q.due && q.due <= end && (i === 0 || q.due > prev)) p.give -= q.owes;
    p.in = p.plannedIn + p.usualIn;
    p.out = p.planned + p.daily + p.usual + p.give;
    have += p.in - p.out;
    p.balance = have;
    points.push(p);
    if (i === 0) monthSpend = totals(state.entries, monthStart(today), today).expense + plannedSpend + p.daily + rest('expense');
    prev = end;
  }
  return { habit, points, monthSpend, low: points.find((p) => p.balance < 0) ?? null,
    known: habit.ready || state.rules.some(isActive), hasIncome: points.some((p) => p.in > 0) };
}

// ---------- report periods ----------
export const PERIODS = {
  month: 'This month', last: 'Last month', m3: 'Last 3 months', m6: 'Last 6 months',
  year: 'This year', all: 'All time', custom: 'Choose dates',
};

export function periodRange(id, today, entries = [], custom = {}) {
  const start = monthStart(today);
  const back = (n) => {
    const from = addMonths(start, -(n - 1));
    return { from, to: today, chartTo: monthEnd(today), prev: { from: addMonths(from, -n), to: addMonths(today, -n) } };
  };
  if (id === 'month') return back(1);
  if (id === 'm3') return back(3);
  if (id === 'm6') return back(6);
  if (id === 'last') {
    const from = addMonths(start, -1), to = monthEnd(from), pf = addMonths(from, -1);
    return { from, to, chartTo: to, prev: { from: pf, to: monthEnd(pf) } };
  }
  if (id === 'year') {
    const from = today.slice(0, 4) + '-01-01';
    return { from, to: today, chartTo: monthEnd(today), prev: { from: addMonths(from, -12), to: addMonths(today, -12) } };
  }
  if (id === 'custom' && isDate(custom.from) && isDate(custom.to)) {
    const [from, to] = [custom.from, custom.to].sort();
    return { from, to, chartTo: to, prev: null };
  }
  const from = entries.reduce((min, e) => (e.date < min ? e.date : min), today);
  return { from, to: today, chartTo: today, prev: null };
}

export function buckets(entries, from, to, kind) {
  kind ??= pickBucket(from, to);
  const out = [];
  for (let start = from; start <= to;) {
    let end;
    if (kind === 'day') end = start;
    else if (kind === 'week') end = addDays(start, 6 - ((fromISO(start).getDay() + 6) % 7)); // Monday to Sunday
    else if (kind === 'month') end = monthEnd(start);
    else end = start.slice(0, 4) + '-12-31';
    if (end > to) end = to;
    const t = totals(entries, start, end);
    out.push({ start, end, kind, expense: t.expense, income: t.income, saving: t.saving });
    start = addDays(end, 1);
  }
  return out;
}
export function pickBucket(from, to) {
  const days = daysBetween(from, to);
  return days <= 31 ? 'day' : days <= 100 ? 'week' : days <= 731 ? 'month' : 'year';
}

// ---------- backup ----------
export function readBackup(text) {
  let d;
  try { d = JSON.parse(text); } catch { throw new Error('This is not a My Money backup file.'); }
  if (!d || ![1, 2].includes(d.version) || !Array.isArray(d.entries)) throw new Error('This is not a My Money backup file.');
  if (!CURRENCIES.includes(d.currency) || !Number.isSafeInteger(d.opening)) throw new Error('The backup file is damaged.');
  const damaged = (what, i) => new Error(`The backup file is damaged (${what} ${i + 1}).`);
  const amountOk = (v) => Number.isSafeInteger(v) && v > 0;
  const names = (v) => (Array.isArray(v) ? [...new Set(v.map((c) => cleanName(str(c))).filter(Boolean))] : []);
  const str = (v) => (typeof v === 'string' ? v : '');

  let list = d.entries, folk = d.people ?? [], rules = d.rules ?? [];
  if (!Array.isArray(folk) || !Array.isArray(rules)) throw new Error('The backup file is damaged.');
  if (d.version === 1) { // the first version kept only a typed name on each loan
    const byKey = new Map();
    for (const e of list) {
      if (!e || !Object.hasOwn(TYPES, e.type) || !needsPerson(e.type) || !cleanName(e.person)) continue;
      const key = personKey(e.person), old = byKey.get(key);
      if (!old || e.created > old.created) byKey.set(key, { name: cleanName(e.person), created: e.created });
    }
    folk = [...byKey].map(([key, p]) => ({ id: 'p-' + key, name: p.name }));
    list = list.map((e) => (e && e.person ? { ...e, personId: 'p-' + personKey(e.person) } : e));
  }
  const personIds = new Set();
  const people = folk.map((p, i) => {
    if (!p || !str(p.id) || personIds.has(p.id) || !cleanName(str(p.name))) throw damaged('person', i);
    personIds.add(p.id);
    return { id: p.id, name: cleanName(p.name), phone: str(p.phone), note: str(p.note), due: isDate(p.due) ? p.due : null };
  });
  const ruleIds = new Set();
  rules = rules.map((r, i) => {
    const ok = r && str(r.id) && !ruleIds.has(r.id) && str(r.name) && str(r.category) && amountOk(r.amount)
      && isDate(r.next) && r.next >= '2000-01-01' && Number.isInteger(r.day) && r.day >= 1 && r.day <= 31
      && (r.left === null || (Number.isInteger(r.left) && r.left >= 0));
    if (!ok) throw damaged('monthly payment', i);
    ruleIds.add(r.id);
    return { id: r.id, name: r.name, category: r.category, amount: r.amount, day: r.day, next: r.next, left: r.left,
      ask: r.ask === true, paused: r.paused === true, income: r.income === true, ...(r.saving === true && { saving: true }), ...(Number.isInteger(r.before) && r.before > 0 && r.before <= 999 && { before: r.before }) };
  });
  const ids = new Set();
  const entries = list.map(moveToSavings).map((e, i) => {
    const ok = e && Object.hasOwn(TYPES, e.type) && amountOk(e.amount) && isDate(e.date)
      && (needsPerson(e.type) ? personIds.has(e.personId) : str(e.category));
    if (!ok) throw damaged('entry', i);
    const id = str(e.id) && !ids.has(e.id) ? e.id : `r${i}-${Date.now()}`;
    ids.add(id);
    return {
      id, type: e.type, amount: e.amount, date: e.date, created: Number(e.created) || i, note: str(e.note),
      ...(needsPerson(e.type) ? { personId: e.personId, ...(e.old === true && canBeOld(e.type) && { old: true }) } : { category: e.category, ...(str(e.rule) && { rule: e.rule }) }),
    };
  });
  const potNames = new Set(), savings = (Array.isArray(d.savings) ? d.savings : []).map((s) => ({
    name: cleanName(str(s?.name)), before: amountOk(s?.before) ? s.before : 0, goal: amountOk(s?.goal) ? s.goal : null,
    ...(Number.isSafeInteger(s?.value) && s.value >= 0 && isDate(s.valueOn) ? { value: s.value, valueOn: s.valueOn, valueAt: Number(s.valueAt) || 0 } : { value: null, valueOn: null, valueAt: 0 }),
  })).filter((s) => s.name && !potNames.has(s.name) && potNames.add(s.name));
  return { ...newState(), currency: d.currency, opening: d.opening, openingSet: d.openingSet !== false, people, rules, entries,
    limit: amountOk(d.limit) ? d.limit : null, cats: { expense: names(d.cats?.expense), income: names(d.cats?.income), saving: names(d.cats?.saving) }, savings,
    lastBackup: isDate(d.lastBackup) ? d.lastBackup : null };
}

export function toCSV(state, from = '0000-01-01', to = '9999-12-31') {
  const cell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop Excel treating a note as a formula
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = newestFirst(state.entries).filter((e) => inRange(e, from, to)).reverse()
    .map((e) => [e.date, TYPES[e.type].label + (e.old ? ' (old loan)' : ''), e.category, needsPerson(e.type) ? personName(state, e.personId) : '', e.note].map(cell)
      .concat(String(TYPES[e.type].cash * e.amount / UNIT)).join(','));
  return '\ufeff' + ['Date,Type,Category,Person,Note,Amount (' + state.currency + ')', ...rows].join('\r\n');
}

// ---------- a text for ChatGPT or another AI ----------
export const AI_ENTRIES = 400; // more would be too long for one message
export function aiText(state, { from, to, question, names = true, notes = false }) {
  const num = (v) => String(v / UNIT), one = (s) => cleanName(s).replaceAll('|', '/');
  const list = newestFirst(state.entries).filter((e) => inRange(e, from, to)), t = totals(state.entries, from, to), folk = people(state), owed = owedTotals(folk), pots = savings(state);
  const who = new Map(folk.map((p, i) => [p.id, names ? one(p.name) : `Person ${i + 1}`]));
  const months = new Map();
  for (const e of list) if (e.type === 'expense') { const k = e.date.slice(0, 7) + ' | ' + one(e.category); months.set(k, (months.get(k) ?? 0) + e.amount); }
  const part = (title, head, rows) => (rows.length ? ['', title, head, ...rows] : []);
  const shown = list.slice(0, AI_ENTRIES);
  return [question, '', 'Answer in simple English and show your calculations. Use only the numbers below, and say so if something is missing.', '',
    `My money data from ${from} to ${to}. Currency: ${state.currency}. Savings, lent and borrowed money are not spending or income.`,
    ...part('TOTALS IN THIS PERIOD', 'Type | Amount', Object.keys(TYPES).filter((k) => t[k]).map((k) => `${TYPES[k].label} | ${num(t[k])}`)),
    ...part('NOW', 'What | Amount', [['Money I have', balance(state)], ['Savings', pots.reduce((s, p) => s + p.worth, 0)], ['Others owe me', owed.toMe], ['I owe others', owed.byMe], ...(state.limit ? [['My monthly spending limit', state.limit]] : [])].map(([n, v]) => `${n} | ${num(v)}`)),
    ...part('SPENDING BY MONTH', 'Month | Category | Amount', [...months].sort(([a, x], [b, y]) => a.slice(0, 7).localeCompare(b.slice(0, 7)) || y - x).map(([k, v]) => `${k} | ${num(v)}`)),
    ...part('SAVINGS', 'Name | Put in | Taken out | Worth now | Goal', pots.filter((p) => p.count || p.before || p.valued).map((p) => [one(p.name), num(p.before + p.in), num(p.out), num(p.worth), p.goal ? num(p.goal) : '-'].join(' | '))),
    ...part('EVERY MONTH', 'Name | Kind | Category | Amount | Payments left', state.rules.filter(isActive).map((r) => [one(r.name), r.income ? 'Income' : saves(r) ? 'Savings' : 'Payment', one(r.category), num(r.amount), r.left ?? 'no end'].join(' | '))),
    ...part('PEOPLE', 'Who | Amount', folk.filter((p) => p.owes).map((p) => `${who.get(p.id)} | ${p.owes > 0 ? 'owes me' : 'I owe'} ${num(Math.abs(p.owes))}`)),
    ...part(shown.length < list.length ? `ENTRIES (only the newest ${shown.length} of ${list.length}; the totals above count all)` : 'ENTRIES', `Date | Type | Category or person${notes ? ' | Note' : ''} | Amount`,
      shown.map((e) => [e.date, TYPES[e.type].label + (e.old ? ' (old loan)' : ''), needsPerson(e.type) ? who.get(e.personId) ?? 'Unknown' : one(e.category), ...(notes ? [one(e.note) || '-'] : []), num(e.amount)].join(' | '))),
  ].join('\n');
}
