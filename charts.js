import { axisFormat, fmtDate, UNIT } from './logic.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
};

function ticks(max) {
  const raw = max / 4, p = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max([1, 2, 2.5, 5, 10].find((m) => m * p >= raw) * p, 1);
  const out = [];
  for (let v = 0; ; v += step) { out.push(v); if (v >= max) return out; }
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
  let width = 0;
  new ResizeObserver(() => { if (host.clientWidth !== width) { width = host.clientWidth; draw(); } }).observe(host);
}
