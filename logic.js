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
  cats: { expense: [], income: [] }, // my own categories
  people: [], // { id, name, phone, note, due }   due: agreed return date or null
  rules: [],  // monthly payments: { id, name, category, amount, day, next, left, ask, paused }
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
// The id holds the due date, so the same payment can never be added twice.
export const ruleEntry = (r) => ({ id: `${r.id}@${r.next}`, type: isSaving(r.category) ? 'saving' : 'expense', category: r.category, amount: r.amount,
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
export function countDue(r, today) {
  let n = 0;
  while (isDue(r, today)) { r = afterPaid(r); n++; }
  return n;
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
      ask: r.ask === true, paused: r.paused === true };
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
  return { ...newState(), currency: d.currency, opening: d.opening, openingSet: d.openingSet !== false, people, rules, entries,
    limit: amountOk(d.limit) ? d.limit : null, cats: { expense: names(d.cats?.expense), income: names(d.cats?.income) },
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
