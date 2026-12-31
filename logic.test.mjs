// Run with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from './logic.js';

let n = 0;
const e = (type, units, date, extra = {}) => ({
  id: 'x' + ++n, created: n, type, amount: units * 1000, date, note: '',
  ...(L.needsPerson(type) ? { personId: 'arun' } : { category: 'Food' }), ...extra,
});
const st = (entries, opening = 0) => ({ ...L.newState(), opening: opening * 1000, people: [{ id: 'arun', name: 'Arun', phone: '', note: '', due: null }], entries });

test('lent money lowers the balance but is not spending', () => {
  const s = st([e('lent', 1000, '2026-12-01'), e('gotback', 400, '2026-12-05')], 5000);
  assert.equal(L.balance(s), 4400_000);
  assert.equal(L.totals(s.entries, '2026-12-01', '2026-12-31').expense, 0);
  assert.equal(L.people(s)[0].owes, 600_000);
});
test('borrowed money, part paid back', () => {
  const s = st([e('borrowed', 500, '2026-12-01'), e('repaid', 200, '2026-12-05')]);
  assert.equal(L.balance(s), 300_000);
  assert.deepEqual(L.owedTotals(L.people(s)), { toMe: 0, byMe: 300_000 });
});
test('data from the first version gets a people list', () => {
  const old = (type, units, created, person) => ({ id: 'o' + created, created, type, amount: units * 1000, date: '2026-01-01', note: '', person });
  const s = L.readBackup(JSON.stringify({ version: 1, currency: 'INR', opening: 0, entries: [old('lent', 10, 1, 'arun '), old('lent', 5, 2, 'Arun'), old('borrowed', 7, 3, 'Meera')] }));
  assert.equal(s.version, 2);
  assert.deepEqual(L.people(s).map((p) => [p.name, p.owes]), [['Arun', 15_000], ['Meera', -7_000]]);
  assert.deepEqual(L.readBackup(JSON.stringify(s)), s);
});
const rule = (x) => ({ id: 'r1', name: 'Bike loan', category: 'EMI', amount: 2_000_000, day: 5, next: '2026-10-05', left: null, ask: false, paused: false, income: false, ...x });
const withRules = (...rules) => ({ ...st([]), rules });
test('monthly payments catch up once, even after months closed', () => {
  const a = L.runRules(withRules(rule()), '2026-12-25');
  assert.deepEqual(a.added.map((e) => e.date), ['2026-10-05', '2026-11-05', '2026-12-05']);
  assert.equal(a.state.rules[0].next, '2027-01-05');
  assert.equal(L.runRules(a.state, '2026-12-25').added.length, 0);
  const stale = { ...a.state, rules: [rule()] }; // another tab with an old rule
  assert.equal(L.runRules(stale, '2026-12-25').added.length, 0);
});
test('a payment on day 31 follows short months', () => {
  const a = L.runRules(withRules(rule({ day: 31, next: '2027-01-31' })), '2027-04-30');
  assert.deepEqual(a.added.map((e) => e.date), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
});
test('payments left, paused, ask first and not due yet', () => {
  const a = L.runRules(withRules(rule({ left: 2 })), '2026-12-25');
  assert.equal(a.added.length, 2); assert.equal(a.state.rules[0].left, 0);
  for (const x of [{ paused: true }, { ask: true }, { left: 0 }, { next: '2026-12-26' }]) assert.equal(L.runRules(withRules(rule(x)), '2026-12-25').added.length, 0);
  assert.equal(L.afterSkip(rule({ left: 3 })).left, 3);
  assert.equal(L.resume(rule({ paused: true }), '2026-12-25').next, '2027-01-05');
  assert.equal(L.countDue(rule(), '2026-12-25'), 3);
});
test('rules survive a backup, damaged ones are refused', () => {
  const s = { ...L.runRules(withRules(rule({ left: 9 })), '2026-12-25').state, openingSet: true };
  assert.deepEqual(L.readBackup(JSON.stringify(s)), s);
  for (const x of [{ amount: 0 }, { next: 'x' }, { day: 40 }, { left: -1 }]) assert.throws(() => L.readBackup(JSON.stringify(withRules(rule(x)))));
  assert.throws(() => L.readBackup(JSON.stringify({ ...st([e('lent', 5, '2026-01-01')]), people: [] })));
});
test('parse amounts', () => {
  const ok = { '1250': 1250000, '1,250.50': 1250500, '1,00,000': 100000000, '12,50': 12500, '.5': 500, '0.1': 100, '5.': 5000 };
  for (const [t, v] of Object.entries(ok)) assert.equal(L.parseAmount(t), v, t);
  for (const t of ['', '.', 'abc', '-5', '1.234', '1,2,3', '1e5', '99999999999999']) assert.equal(L.parseAmount(t), null, t);
  assert.equal(L.parseAmount('1.234', 3), 1234);
});
test('small amounts add without rounding errors', () => {
  assert.equal(L.balance(st([e('income', .1, '2026-01-01'), e('income', .2, '2026-01-01')])), 300);
});
test('money text', () => {
  assert.equal(L.money(123456_000, 'INR'), '₹1,23,456');
  assert.equal(L.money(-12500, 'INR'), '−₹12.50');
  assert.equal(L.axisFormat(200000, 'INR')(50000), '0.5L');
  assert.equal(L.axisFormat(5000, 'INR')(5000), '5,000');
});
test('month arithmetic at month ends', () => {
  assert.equal(L.addMonths('2026-03-31', -1), '2026-02-28');
  assert.equal(L.addMonths('2026-01-15', -1), '2025-12-15');
  assert.equal(L.monthEnd('2028-02-10'), '2028-02-29');
  assert.equal(L.isDate('2026-02-30'), false);
});
test('periods', () => {
  const m = L.periodRange('month', '2026-03-31');
  assert.deepEqual([m.from, m.to, m.prev.from, m.prev.to], ['2026-03-01', '2026-03-31', '2026-02-01', '2026-02-28']);
  const l = L.periodRange('last', '2026-01-10');
  assert.deepEqual([l.from, l.to, l.prev.to], ['2025-12-01', '2025-12-31', '2025-11-30']);
  assert.equal(L.periodRange('m3', '2026-12-25').from, '2026-10-01');
  assert.equal(L.periodRange('custom', '2026-12-25', [], { from: '2026-05-02', to: '2026-05-01' }).from, '2026-05-01');
});
test('chart buckets cover every entry once', () => {
  const list = [];
  for (let i = 0; i < 800; i++) list.push(e(i % 3 ? 'expense' : 'income', i + 1, L.addDays('2024-11-07', i)));
  for (const [f, t] of [['2026-12-01', '2026-12-31'], ['2026-10-01', '2026-12-31'], ['2025-03-05', '2026-11-20'], ['2024-11-07', '2026-12-31']]) {
    const b = L.buckets(list, f, t), tot = L.totals(list, f, t);
    assert.equal(b.reduce((s, x) => s + x.expense, 0), tot.expense);
    assert.equal(b.reduce((s, x) => s + x.income, 0), tot.income);
    assert.equal(b[0].start, f); assert.equal(b.at(-1).end, t);
  }
});
test('opening plus movements equals closing', () => {
  const s = st([e('income', 900, '2026-11-03'), e('expense', 50, '2026-12-02'), e('lent', 100, '2026-12-03'), e('gotback', 30, '2026-12-09')], 10);
  const t = L.totals(s.entries, '2026-12-01', '2026-12-31');
  const moved = Object.entries(t).reduce((a, [k, v]) => a + L.TYPES[k].cash * v, 0);
  assert.equal(L.balance(s, '2026-11-30') + moved, L.balance(s, '2026-12-31'));
});
test('backup round trip and bad files', () => {
  const s = { ...st([e('lent', 5, '2026-01-01'), e('expense', 6, '2026-01-02', { note: 'tea' })], 7), openingSet: true };
  assert.deepEqual(L.readBackup(JSON.stringify(s)), s);
  for (const bad of ['', 'null', '{}', '{"version":1,"entries":[{}],"currency":"INR","opening":0}',
    JSON.stringify({ ...s, entries: [{ ...s.entries[0], amount: -1 }] }),
    JSON.stringify({ ...s, entries: [{ ...s.entries[0], type: 'constructor' }] })]) assert.throws(() => L.readBackup(bad));
});
test('savings lower the balance but are neither spending nor income', () => {
  const s = st([e('income', 1000, '2026-12-01'), e('saving', 300, '2026-12-02', { category: 'SIP' }), e('unsaved', 100, '2026-12-03', { category: 'SIP' })]);
  const t = L.totals(s.entries, '2026-12-01', '2026-12-31');
  assert.deepEqual([L.balance(s), t.expense, t.income, t.saving], [800_000, 0, 1_000_000, 300_000]);
});
test('older chitty and SIP entries move to savings, balance unchanged', () => {
  const s = st([e('expense', 50, '2026-12-01', { category: 'Chitty', rule: 'r1' }), e('expense', 20, '2026-12-01', { category: 'SIP' }), e('expense', 9, '2026-12-01'),
    e('income', 70, '2026-12-01', { category: 'Chitty payout' })]);
  const n = L.readBackup(JSON.stringify(s));
  assert.deepEqual(n.entries.map((x) => [x.type, x.category]), [['saving', 'Chitty'], ['saving', 'SIP'], ['expense', 'Food'], ['unsaved', 'Chitty']]);
  assert.equal(L.balance(n), L.balance(s)); assert.equal(n.entries[0].rule, 'r1');
  assert.deepEqual(L.readBackup(JSON.stringify(n)), n);
});
test('monthly chitty is added as savings, EMI as an expense', () => {
  const a = L.runRules(withRules(rule({ category: 'Chitty', next: '2026-12-05' }), rule({ id: 'r2', next: '2026-12-05' })), '2026-12-25');
  assert.deepEqual(a.added.map((x) => x.type), ['saving', 'expense']);
});
test('return dates show only while money is open and near', () => {
  const s = st([e('lent', 100, '2026-12-01')]);
  const on = (due) => L.dueSoon({ ...s, people: [{ ...s.people[0], due }] }, '2026-12-25').length;
  assert.deepEqual([on(null), on('2026-12-20'), on('2026-12-28'), on('2026-12-29')], [0, 1, 1, 0]);
  s.entries.push(e('gotback', 100, '2026-12-02'));
  assert.equal(on('2026-12-20'), 0);
});
test('spending limit', () => {
  assert.deepEqual(L.limitStatus(5000_000, 12000_000, '2026-12-25'), { left: 7000_000, daysLeft: 7, share: 5 / 12, level: 'ok', perDay: 1000_000 });
  assert.equal(L.limitStatus(10_000, 12_000, '2026-12-31').level, 'near');
  assert.deepEqual([L.limitStatus(13_000, 12_000, '2026-12-31').level, L.limitStatus(13_000, 12_000, '2026-12-31').perDay], ['over', 0]);
});
test('limit, own categories and return dates survive a backup, bad ones are ignored', () => {
  const s = { ...st([e('expense', 1, '2026-01-01', { category: 'Pets' })]), openingSet: true, limit: 5000, cats: { expense: ['Pets'], income: ['Tuition'], saving: [] } };
  s.people[0].due = '2027-01-05';
  assert.deepEqual(L.readBackup(JSON.stringify(s)), s);
  const n = L.readBackup(JSON.stringify({ ...s, limit: -4, cats: { expense: 'x', income: [3, ' A ', 'A'] } }));
  assert.equal(n.limit, null); assert.deepEqual(n.cats, { expense: [], income: ['A'], saving: [] });
});
test('an old loan counts for the person but not for my balance', () => {
  const s = { ...st([e('lent', 2000, '2026-11-01', { old: true }), e('borrowed', 300, '2026-11-01', { old: true }), e('gotback', 500, '2026-12-02')], 10000), openingSet: true };
  assert.equal(L.balance(s), 10500_000);
  assert.equal(L.people(s)[0].owes, 1200_000);
  assert.equal(L.totals(s.entries, '2026-11-01', '2026-12-31').lent, 0);
  assert.deepEqual(L.readBackup(JSON.stringify(s)), s);
  assert.match(L.toCSV(s), /Lent \(old loan\),,Arun,,-2000/);
  const bad = L.readBackup(JSON.stringify({ ...s, entries: [e('gotback', 5, '2026-12-02', { old: true })] }));
  assert.equal(bad.entries[0].old, undefined);
});
test('monthly income is added as income', () => {
  const a = L.runRules(withRules(rule({ category: 'Salary', income: true, next: '2026-12-01' })), '2026-12-25');
  assert.equal(a.added[0].type, 'income'); assert.equal(L.balance(a.state), 2000_000);
});
test('quick categories follow what I use', () => {
  const s = st([...Array(3)].map(() => e('expense', 1, '2026-12-20', { category: 'Pets' })).concat(e('expense', 1, '2026-12-20', { category: 'Fun' }), e('expense', 1, '2026-01-20', { category: 'Health' })));
  assert.deepEqual(L.topCategories(s, '2026-12-25', 4), ['Pets', 'Fun', 'Food', 'Groceries']);
});
test('forecast from known monthly money only', () => {
  const s = { ...st([], 10000), rules: [rule({ next: '2026-12-28', left: 2 }), rule({ id: 'r2', category: 'Salary', amount: 5000_000, day: 1, next: '2027-01-01', income: true })] };
  const f = L.forecast(s, '2026-12-25', 3);
  assert.deepEqual(f.points.map((p) => p.balance), [8000_000, 11000_000, 16000_000]);
  assert.equal(f.habit.ready, false); assert.equal(f.known, true); assert.equal(f.monthSpend, 2000_000);
  assert.equal(L.forecast(st([], 5), '2026-12-25').known, false);
});
test('forecast adds everyday spending per day, and rent once a month', () => {
  const list = []; // 10 days of 100 a day, rent already paid this month
  for (let i = 0; i < 10; i++) list.push(e('expense', 100, L.addDays('2026-12-11', i)));
  list.push(e('expense', 6000, '2026-12-12', { category: 'Rent' }));
  const f = L.forecast(st(list, 20000), '2026-12-20', 2);
  assert.equal(f.habit.perDay, 100_000); assert.equal(f.habit.early, true);
  assert.deepEqual([f.points[0].daily, f.points[0].usual], [1100_000, 0]);
  assert.deepEqual([f.points[1].daily, f.points[1].usual], [3100_000, 6000_000]);
  assert.equal(f.points[1].balance, (20000 - 7000 - 1100 - 9100) * 1000);
  assert.equal(f.monthSpend, 8100_000);
});
test('forecast uses full months, never counts a monthly payment twice, and warns', () => {
  const list = [];
  for (const m of ['2026-09', '2026-10', '2026-11', '2026-12']) list.push(e('income', 1000, m + '-01', { category: 'Salary' }), e('expense', 900, m + '-02', { category: 'EMI' }), e('expense', 500, m + '-03', { category: 'Rent' }));
  const s = { ...st(list), rules: [rule({ amount: 900_000, next: '2027-01-02' })] };
  const f = L.forecast(s, '2026-12-25', 3);
  assert.deepEqual(f.habit.monthly, { expense: 500_000, income: 1000_000, saving: 0 });
  assert.deepEqual(f.points.map((p) => p.balance), [-1600_000, -2000_000, -2400_000]);
  assert.equal(f.low.date, '2026-12-31');
});
test('forecast counts what I must give by its date, but not what I will get', () => {
  const s = st([e('borrowed', 300, '2026-12-01')], 1000); s.people[0].due = '2027-01-10';
  assert.deepEqual(L.forecast(s, '2026-12-25', 3).points.map((p) => p.balance), [1300_000, 1000_000, 1000_000]);
  s.people[0].due = '2026-12-10'; assert.equal(L.forecast(s, '2026-12-25', 1).points[0].balance, 1000_000);
  assert.equal(L.forecast({ ...st([e('lent', 300, '2026-12-01')], 1000) }, '2026-12-25', 1).points[0].balance, 700_000);
});
test('csv is safe to open in Excel', () => {
  const csv = L.toCSV(st([e('expense', 5, '2026-01-01', { note: '=1+1, "x"' })]));
  assert.match(csv, /2026-01-01,Expense,Food,,"'=1\+1, ""x""",-5$/);
});

test('entries from the widget are checked, and added only once', () => {
  const id = (n) => 'w' + String(n).padStart(16, '0'), key = id(9);
  const line = (n, type, amount, date, cat) => [id(n), type, amount, date, 1000 + n, cat].join('|');
  const got = L.readWidget([key, line(1, 'expense', 120500, '2026-12-20', 'Food'), line(2, 'income', 5000, '2026-12-28', 'Gift'),
    line(3, 'lent', 5000, '2026-12-20', 'Food'), line(4, 'expense', -5, '2026-12-20', 'Food'), line(5, 'expense', '1e5', '2026-12-20', 'Food'),
    line(6, 'expense', 5000, '2026-13-20', 'Food'), line(7, 'expense', 5000, '2026-12-20', ''), line(8, 'expense', 5000, '2026-12-20', 'Food|x'), ''].join('\n'), '2026-12-27');
  assert.deepEqual(got.entries.map((x) => x.id), [id(1), id(2)]);
  assert.equal(got.entries[1].date, '2026-12-27'); // never in the future
  const s = L.newState();
  assert.equal(L.newFromWidget(s, got.entries, []).length, 2);
  assert.deepEqual(L.newFromWidget(s, got.entries, [id(1)]).map((x) => x.id), [id(2)]); // deleted by me: stays deleted
  assert.equal(L.newFromWidget({ ...s, entries: got.entries }, got.entries, []).length, 0);
  assert.equal(L.newFromWidget(s, [got.entries[0], got.entries[0]], []).length, 1);
  const after = { ...s, entries: got.entries };
  assert.deepEqual(L.readBackup(JSON.stringify(after)).entries.map((x) => x.amount), [120500, 5000]); // backup still reads it
  assert.equal(L.readWidget('hello', '2026-12-27'), null);
});

const pot = (s, name, upTo) => L.savings(s, upTo).find((p) => p.name === name);
const put = (units, date, category, type = 'saving') => e(type, units, date, { category });
test('savings: total of each one, with money saved before the app', () => {
  const s = st([put(5000, '2026-12-01', 'Chitty'), put(5000, '2026-12-20', 'Chitty'), put(1000, '2026-12-21', 'Chitty', 'unsaved'), put(3000, '2026-12-05', 'Axis SIP'), e('expense', 100, '2026-12-05')], 50000);
  const have = L.balance(s);
  s.savings = [{ name: 'Chitty', before: 40000_000, value: null, valueOn: null, valueAt: 0, goal: 100000_000 }];
  assert.equal(L.balance(s), have); // money saved before does not touch the balance
  assert.deepEqual(L.savings(s).map((p) => [p.name, p.worth, p.gain]), [['Chitty', 49000_000, null], ['Axis SIP', 3000_000, null]]);
  assert.equal(pot(s, 'Chitty', '2026-12-10').worth, 45000_000);
});
test('savings: a value I typed, then later payments on top', () => {
  const s = st([put(3000, '2026-11-05', 'SIP'), put(3000, '2026-12-05', 'SIP'), put(3000, '2027-01-05', 'SIP')]);
  s.savings = [{ name: 'SIP', before: 0, value: 6500_000, valueOn: '2026-12-10', valueAt: 1e15, goal: null }];
  assert.deepEqual([pot(s, 'SIP').worth, pot(s, 'SIP').gain], [9500_000, 500_000]);
  s.entries.push({ ...put(1000, '2026-12-08', 'SIP'), created: 2e15 }); // forgotten one, older than the value: already in it
  assert.equal(pot(s, 'SIP').worth, 9500_000);
  s.entries.push({ ...put(200, '2026-12-10', 'SIP'), created: 2e15 }, { ...put(100, '2026-12-10', 'SIP'), created: 5 }); // same day: after, and before
  assert.equal(pot(s, 'SIP').worth, 9700_000);
  assert.equal(pot(s, 'SIP', '2026-12-09').valued, false);
});
test('savings: a finished one shows its profit, a running chitty does not', () => {
  const s = st([put(100000, '2025-12-01', 'Fixed deposit'), put(107000, '2026-12-01', 'Fixed deposit', 'unsaved'), put(20000, '2026-10-01', 'Chitty'), put(90000, '2026-11-01', 'Chitty', 'unsaved')]);
  s.rules = [{ id: 'c', name: 'Office', category: 'Chitty', amount: 5000_000, day: 1, next: '2027-01-01', left: 7, ask: false, paused: false }];
  assert.deepEqual([pot(s, 'Fixed deposit').worth, pot(s, 'Fixed deposit').gain], [0, 7000_000]);
  assert.deepEqual([pot(s, 'Chitty').worth, pot(s, 'Chitty').gain], [0, null]);
});
test('savings: my own names, monthly payments and backup', () => {
  const s = st([]); s.cats = { ...s.cats, saving: ['Axis SIP'] };
  s.rules = [{ id: 'a', name: 'Axis', category: 'Axis SIP', amount: 2000_000, day: 1, next: '2026-12-01', left: null, ask: false, paused: false, income: false, saving: true }];
  const r = L.runRules(s, '2026-12-15');
  assert.equal(r.added[0].type, 'saving'); assert.equal(L.forecast(r.state, '2026-12-15').monthSpend, 0);
  r.state.savings = [{ name: 'Axis SIP', before: 5000, value: 0, valueOn: '2026-12-02', valueAt: 9, goal: null }];
  const back = L.readBackup(JSON.stringify(r.state));
  assert.deepEqual([back.cats.saving, back.savings, back.rules[0].saving], [['Axis SIP'], r.state.savings, true]);
  delete r.state.savings; delete r.state.cats.saving; // data from before this version
  const old = L.readBackup(JSON.stringify(r.state)); assert.deepEqual([old.savings, old.cats.saving], [[], []]); assert.equal(L.savings(old).length, 1);
  assert.deepEqual(L.readBackup(JSON.stringify({ ...r.state, savings: [null, { name: ' ' }, { name: 'Gold', value: -5, before: 'x' }, { name: 'Gold' }] })).savings, [{ name: 'Gold', before: 0, goal: null, value: null, valueOn: null, valueAt: 0 }]);
});

test('progress of an EMI, with payments made before this app', () => {
  const s = st([e('expense', 3500, '2026-12-05', { category: 'EMI', rule: 'b' }), e('expense', 100, '2026-12-05')]);
  const r = { id: 'b', name: 'Bike', category: 'EMI', amount: 3500_000, day: 31, next: '2027-01-31', left: 3, ask: false, paused: false, income: false, before: 2 };
  assert.deepEqual(L.progress(s, r), { paid: 3, total: 6, share: 0.5, ends: '2027-03-31', paidAmount: 10500_000, leftAmount: 10500_000 });
  assert.equal(L.progress(s, { ...r, left: null }), null);
  assert.deepEqual([L.progress(s, { ...r, left: 0 }).ends, L.progress(s, { ...r, left: 0 }).share], [null, 1]);
  assert.equal(L.progress(st([]), { ...r, before: undefined, left: 0 }).share, 0);
  s.rules = [r];
  assert.equal(L.readBackup(JSON.stringify(s)).rules[0].before, 2);
  s.rules = [{ ...r, before: -1 }]; assert.equal('before' in L.readBackup(JSON.stringify(s)).rules[0], false);
});

test('text for AI: right numbers, names and notes only when allowed', () => {
  const s = st([e('expense', 120.5, '2026-12-05', { note: 'secret | note\nline' }), e('expense', 80, '2026-12-06'), e('expense', 50, '2026-11-30', { category: 'Fuel' }), e('expense', 999, '2026-01-01'), e('income', 5000, '2026-12-01', { category: 'Salary' }), e('lent', 300, '2026-12-02')], 1000);
  s.people[0].phone = '98765'; s.savings = [{ name: 'SIP', before: 6000_000, value: null, valueOn: null, valueAt: 0, goal: null }];
  s.rules = [{ id: 'b', name: 'Bike loan', category: 'EMI', amount: 3500_000, day: 7, next: '2027-01-07', left: 9, ask: false, paused: false, income: false }];
  const o = { from: '2026-11-01', to: '2026-12-31', question: 'Why?' }, a = L.aiText(s, o);
  assert.ok(a.startsWith('Why?\n'));
  for (const x of ['Expense | 250.5', 'Income | 5000', 'Money I have | 4450.5', 'Savings | 6000', '2026-11 | Fuel | 50\n2026-12 | Food | 200.5', 'SIP | 6000 | 0 | 6000 | -', 'Bike loan | Payment | EMI | 3500 | 9', 'Arun | owes me 300', '2026-12-02 | Lent | Arun | 300', '2026-12-05 | Expense | Food | 120.5']) assert.ok(a.includes(x), x);
  assert.doesNotMatch(a, /secret|98765|2026-01-01/);
  const b = L.aiText(s, { ...o, names: false, notes: true });
  assert.doesNotMatch(b, /Arun/); assert.match(b, /Lent \| Person 1 \| - \| 300/); assert.match(b, /Food \| secret \/ note line \| 120.5/);
  const many = st(Array.from({ length: 450 }, () => e('expense', 1, '2026-12-05')));
  const c = L.aiText(many, o); assert.match(c, /only the newest 400 of 450/); assert.match(c, /Expense \| 450\n/); assert.equal(c.split('\n').filter((x) => x === '2026-12-05 | Expense | Food | 1').length, 400);
});
