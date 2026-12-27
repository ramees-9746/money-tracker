import { axisFormat, fmtDate, UNIT } from './logic.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
};

function ticks(max, min = 0) {
  const raw = (max - min) / 4 || 1, p = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max([1, 2, 2.5, 5, 10].find((m) => m * p >= raw) * p, 1);
  const out = [];
  for (let v = Math.floor(min / step) * step; ; v += step) { out.push(v); if (v >= max) return out; }
}
function mount(host, draw) { // draw now, and again when the width changes
  let width = 0;
  new ResizeObserver(() => { if (host.clientWidth !== width) { width = host.clientWidth; draw(); } }).observe(host);
}

export function bucketName(b, long) {
  if (b.kind === 'day') return fmtDate(b.start, long ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric' });
  if (b.kind === 'week') {
    const a = fmtDate(b.start, { day: 'numeric', month: 'short' });
    return long && b.end !== b.start ? `${a} – ${fmtDate(b.end, { day: 'numeric', month: 'short' })}` : a;
  }
  if (b.kind === 'month') return fmtDate(b.start, long ? { month: 'long', year: 'numeric' } : { month: 'short' });
  return b.start.slice(0, 4);
}

// ---------- tooltip ----------
const tip = document.getElementById('tip');
export function showTip(x, y, title, rows) {
  const head = document.createElement('div');
  head.className = 'tip-title'; head.textContent = title;
  tip.replaceChildren(head, ...rows.map(([value, label, cls]) => {
    const row = document.createElement('div'), key = document.createElement('i');
    const val = document.createElement('b'), name = document.createElement('span');
    if (cls) { key.className = 'key ' + cls; row.append(key); }
    val.textContent = value; name.textContent = label;
    row.append(val, name);
    return row;
  }));
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  tip.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, x - r.width / 2)) + 'px';
  tip.style.top = Math.max(8, y - r.height - 14) + 'px';
}
export const hideTip = () => { tip.hidden = true; };
addEventListener('scroll', hideTip, { passive: true });
addEventListener('pointerdown', (e) => { if (!e.target.closest?.('.plot, .cat')) hideTip(); });

// ---------- columns: one or two series per time bucket ----------
// series: [{ key: 'expense', label: 'Spent', cls: 'c-spent' }]
export function columnChart(host, data, series, cur, money, label) {
  const draw = () => {
    const W = Math.floor(host.clientWidth);
    if (!W) return;
    const H = 200, top = 20, bottom = 24;
    const max = Math.max(...data.flatMap((d) => series.map((q) => d[q.key]))) / UNIT;
    const tk = ticks(max), hi = tk.at(-1), fmt = axisFormat(hi, cur);
    const left = Math.max(...tk.map((t) => fmt(t).length)) * 6.6 + 10;
    const band = (W - left) / data.length;
    const y = (u) => top + (H - top - bottom) * (1 - u / hi);
    const gap = series.length > 1 ? 2 : 0;
    const bar = Math.min(24, Math.max(2, (band * 0.72 - gap) / series.length));
    const svg = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'plot', tabindex: 0, role: 'img',
      'aria-label': `${label}. Use left and right arrow keys to read each value, or open the table below.` });

    for (const t of tk) {
      svg.append(s('line', { x1: left, x2: W, y1: y(t), y2: y(t), class: t ? 'grid' : 'base' }));
      svg.append(s('text', { x: left - 6, y: y(t) + 4, 'text-anchor': 'end', class: 'tick' }, fmt(t)));
    }
    const names = data.map((d) => bucketName(d));
    const every = Math.ceil((Math.max(...names.map((q) => q.length)) * 6.6 + 8) / band);
    const groups = data.map((d, i) => {
      const g = s('g', { class: 'band' });
      const cx = left + band * (i + 0.5), x0 = cx - (bar * series.length + gap * (series.length - 1)) / 2;
      series.forEach((q, j) => {
        const u = d[q.key] / UNIT;
        if (!u) return;
        const x = x0 + j * (bar + gap), h = Math.max(1, y(0) - y(u)), r = Math.min(4, bar / 2, h), yy = y(0) - h;
        g.append(s('path', { class: q.cls,
          d: `M${x},${y(0)}V${yy + r}q0,${-r} ${r},${-r}H${x + bar - r}q${r},0 ${r},${r}V${y(0)}Z` }));
      });
      if (i % every === 0) {
        const half = names[i].length * 3.3;
        svg.append(s('text', { x: Math.min(W - half, cx), y: H - 6, 'text-anchor': 'middle', class: 'tick' }, names[i]));
      }
      svg.append(g);
      return g;
    });
    if (series.length === 1) { // name only the highest column
      const i = data.reduce((m, d, k) => (d[series[0].key] > data[m][series[0].key] ? k : m), 0);
      const text = money(data[i][series[0].key]), half = text.length * 3.6;
      svg.append(s('text', { x: Math.max(left + half, Math.min(W - half, left + band * (i + 0.5))),
        y: y(data[i][series[0].key] / UNIT) - 6, 'text-anchor': 'middle', class: 'cap' }, text));
    }

    let at = -1;
    const point = (i) => {
      at = i;
      groups.forEach((g, k) => g.classList.toggle('dim', i >= 0 && k !== i));
      if (i < 0) return hideTip();
      const box = svg.getBoundingClientRect();
      const tallest = Math.max(...series.map((q) => data[i][q.key])) / UNIT;
      showTip(box.left + left + band * (i + 0.5), box.top + y(tallest), bucketName(data[i], true),
        series.map((q) => [money(data[i][q.key]), q.label, q.cls]));
    };
    const fromEvent = (ev) => {
      const i = Math.floor((ev.clientX - svg.getBoundingClientRect().left - left) / band);
      point(Math.max(0, Math.min(data.length - 1, i)));
    };
    svg.addEventListener('pointermove', fromEvent);
    svg.addEventListener('pointerdown', fromEvent);
    svg.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') point(-1); });
    svg.addEventListener('blur', () => point(-1));
    svg.addEventListener('keydown', (ev) => {
      const move = { ArrowRight: 1, ArrowLeft: -1 }[ev.key];
      if (!move) return;
      ev.preventDefault();
      point(Math.max(0, Math.min(data.length - 1, at + move)));
    });
    host.replaceChildren(svg);
  };
  mount(host, draw);
}

// ---------- one line over time ----------
// data: [{ name, long, value, guess }]. Guessed points are drawn dashed.
export function lineChart(host, data, cur, money, label) {
  mount(host, () => {
    const W = Math.floor(host.clientWidth);
    if (!W) return;
    const H = 200, top = 26, bottom = 24, vals = data.map((d) => d.value / UNIT);
    const tk = ticks(Math.max(0, ...vals), Math.min(0, ...vals)), lo = tk[0], hi = tk.at(-1), fmt = axisFormat(Math.max(hi, -lo), cur);
    const left = Math.max(...tk.map((t) => fmt(t).length)) * 6.6 + 16, right = 12;
    const step = data.length > 1 ? (W - left - right) / (data.length - 1) : 0;
    const x = (i) => left + (data.length > 1 ? step * i : (W - left - right) / 2), y = (u) => top + (H - top - bottom) * (1 - (u - lo) / (hi - lo));
    const svg = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'plot', tabindex: 0, role: 'img',
      'aria-label': `${label}. Use left and right arrow keys to read each value, or open the table below.` });
    for (const t of tk) {
      svg.append(s('line', { x1: left - 6, x2: W, y1: y(t), y2: y(t), class: t ? 'grid' : 'base' }));
      svg.append(s('text', { x: left - 12, y: y(t) + 4, 'text-anchor': 'end', class: 'tick' }, fmt(t).replace('-', '−')));
    }
    const every = Math.max(1, Math.ceil((Math.max(...data.map((d) => d.name.length)) * 6.6 + 10) / (step || W)));
    data.forEach((d, i) => {
      if ((data.length - 1 - i) % every) return; // counted from the end, so the newest always has its name
      const half = d.name.length * 3.3;
      svg.append(s('text', { x: Math.min(W - half, Math.max(half, x(i))), y: H - 6, 'text-anchor': 'middle', class: 'tick' }, d.name));
    });
    const pts = vals.map((v, i) => `${x(i)},${y(v)}`), lastReal = data.findLastIndex((d) => !d.guess);
    svg.append(s('path', { class: 'area', d: `M${x(0)},${y(0)}L${pts.join('L')}L${x(data.length - 1)},${y(0)}Z` }));
    if (lastReal > 0) svg.append(s('path', { class: 'line', d: 'M' + pts.slice(0, lastReal + 1).join('L') }));
    if (lastReal < data.length - 1) svg.append(s('path', { class: 'line guess', d: 'M' + pts.slice(Math.max(0, lastReal)).join('L') }));
    const dot = (i) => s('circle', { cx: x(i), cy: y(vals[i]), r: 5, class: 'dot' });
    const named = [...new Set([lastReal, data.length - 1])].filter((i) => i >= 0);
    for (const i of named) {
      svg.append(dot(i));
      const text = money(data[i].value), half = text.length * 3.8;
      if (i === data.length - 1 || x(data.length - 1) - x(i) > half * 4) svg.append(s('text', { x: Math.min(W - half, Math.max(left + half, x(i))), y: y(vals[i]) - 11, 'text-anchor': 'middle', class: 'cap' }, text));
    }
    const hair = s('line', { y1: top, y2: H - bottom, class: 'hair', visibility: 'hidden' }), mark = s('circle', { r: 5, class: 'dot', visibility: 'hidden' });
    svg.append(hair, mark);
    let at = -1;
    const point = (i) => {
      at = i;
      for (const el of [hair, mark]) el.setAttribute('visibility', i < 0 ? 'hidden' : 'visible');
      if (i < 0) return hideTip();
      hair.setAttribute('x1', x(i)); hair.setAttribute('x2', x(i)); mark.setAttribute('cx', x(i)); mark.setAttribute('cy', y(vals[i]));
      const box = svg.getBoundingClientRect();
      showTip(box.left + x(i), box.top + y(vals[i]), data[i].long, [[money(data[i].value), data[i].guess ? 'Forecast' : 'Balance', 'c-line']]);
    };
    const fromEvent = (ev) => point(Math.max(0, Math.min(data.length - 1, Math.round((ev.clientX - svg.getBoundingClientRect().left - left) / (step || 1)))));
    svg.addEventListener('pointermove', fromEvent);
    svg.addEventListener('pointerdown', fromEvent);
    svg.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') point(-1); });
    svg.addEventListener('blur', () => point(-1));
    svg.addEventListener('keydown', (ev) => {
      const move = { ArrowRight: 1, ArrowLeft: -1 }[ev.key];
      if (!move) return;
      ev.preventDefault();
      point(Math.max(0, Math.min(data.length - 1, at + move)));
    });
    host.replaceChildren(svg);
  });
}
