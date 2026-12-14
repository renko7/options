// Figures: static SVG diagrams rendered at build time from the same library as the text.
// Seven kinds: payoff, ladder, stack, timeline, line, flow, compare.
// Colors come from CSS tokens through classes, so Figures follow the page theme.

import * as lib from '../src/lib/index.js';

const { payoff, usd, num, pct, int, signedUsd } = lib;

export const FIGURE_KINDS = ['payoff', 'ladder', 'stack', 'timeline', 'line', 'flow', 'compare', 'exchange', 'payoffs'];

const W = 640;
let uid = 0;
/** Readability warnings collected while rendering; the build prints them. */
export const figureWarnings = [];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r2 = (x) => Math.round(x * 100) / 100;

const TONES = ['call', 'put', 'accent', 'gain', 'loss', 'ink', 'muted', 's3', 's4', 'warn'];
const SERIES_ORDER = ['call', 'put', 's3', 's4'];
const tone = (t, i = 0) => (TONES.includes(t) ? t : SERIES_ORDER[i % SERIES_ORDER.length]);

const FMT = {
  usd: (v) => usd(v),
  usd0: (v) => usd(v, 0),
  usd3: (v) => usd(v, 3),
  signed: (v) => signedUsd(v, 0),
  strike: (v) => '$' + num(v, v % 1 ? 2 : 0),
  pct: (v) => pct(v, 0),
  pct1: (v) => pct(v, 1),
  num: (v) => num(v, 2),
  num0: (v) => num(v, 0),
  int: (v) => int(v),
  days: (v) => `${num(v, 0)} d`,
  index: (v) => int(v),
};
const fmtOf = (name, fallback = 'num') => FMT[name] || FMT[fallback];

function niceTicks(min, max, count = 5) {
  if (!(max > min)) max = min + 1;
  const step0 = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const e = step0 / mag;
  const step = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag;
  const out = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-9; v += step) out.push(Number(v.toFixed(10)));
  return out;
}

const text = (x, y, s, cls = '', anchor = 'start', extra = '') =>
  `<text x="${r2(x)}" y="${r2(y)}" class="${cls}" text-anchor="${anchor}"${extra}>${esc(s)}</text>`;

function svg(h, body, alt) {
  return `<svg viewBox="0 0 ${W} ${r2(h)}" role="img" aria-label="${esc(alt)}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}

function legend(items, y = 14, x0 = 64) {
  let x = x0, out = '';
  for (const it of items) {
    const w = 16;
    out += it.dash
      ? `<line x1="${x}" x2="${x + w}" y1="${y - 4}" y2="${y - 4}" class="st-${it.tone} dash" />`
      : it.box ? `<rect x="${x}" y="${y - 10}" width="12" height="12" rx="2" class="fi-${it.tone}" />`
        : `<line x1="${x}" x2="${x + w}" y1="${y - 4}" y2="${y - 4}" class="st-${it.tone}" />`;
    out += text(x + w + 6, y, it.label, 'lg');
    x += w + 14 + it.label.length * 7.2;
  }
  return out;
}

// Spread labels along one axis so they do not overlap: returns rows (0, 1, 2…) per label.
function rows(items, widthOf, minGap = 8) {
  return place(items.map((it, i) => ({ x: it.x, w: widthOf(it, i) })), minGap, false).map((p) => p.row);
}

// Place labels centred on x; when two collide, first try pushing them apart sideways
// (left one ends at its x, right one starts at its x), then fall back to another row.
function place(items, gap = 8, slide = true) {
  const out = items.map((it) => ({ row: 0, anchor: it.anchor || 'middle', dx: it.anchor === 'start' ? 8 : it.anchor === 'end' ? -8 : 0, fixed: !!it.anchor }));
  const order = items.map((it, i) => i).sort((a, b) => items[a].x - items[b].x);
  const span = (i) => {
    const { x, w } = items[i], o = out[i];
    return o.anchor === 'middle' ? [x - w / 2, x + w / 2] : o.anchor === 'start' ? [x + o.dx, x + o.dx + w] : [x + o.dx - w, x + o.dx];
  };
  const placed = []; // indices already placed
  const clashes = (i) => placed.some((j) => out[j].row === out[i].row && span(j)[1] + gap > span(i)[0] && span(i)[1] + gap > span(j)[0]);
  for (const i of order) {
    if (clashes(i) && slide) {
      const prev = placed.filter((j) => out[j].row === 0).slice(-1)[0];
      if (prev !== undefined && out[prev].anchor === 'middle' && !out[i].fixed && !out[prev].fixed) {
        const save = { ...out[prev] };
        out[prev].anchor = 'end'; out[prev].dx = -4;
        out[i].anchor = 'start'; out[i].dx = 4;
        const prevOk = !placed.some((j) => j !== prev && out[j].row === 0 && span(j)[1] + gap > span(prev)[0] && span(prev)[1] + gap > span(j)[0]);
        if (!prevOk || clashes(i)) { out[prev] = save; out[i].anchor = 'middle'; out[i].dx = 0; }
      }
    }
    while (clashes(i)) out[i].row++;
    placed.push(i);
  }
  return out;
}
const tw = (s, px = 7) => String(s).length * px;

// ---------- axis plot shared by payoff and line ----------
function plot({ x, y, series, marks = [], dots = [], fill, height = 260, legendItems }) {
  const id = `fg${++uid}`;
  const m = { l: 66, r: 18, t: 0, b: x.label ? 46 : 30 };
  const pw = W - m.l - m.r;
  const xs0 = (v) => m.l + (v - x.min) / (x.max - x.min) * pw;
  const inX = (v) => v >= Math.min(x.min, x.max) && v <= Math.max(x.min, x.max);
  const markLab = marks.map((mk) => ({ x: xs0(mk.x), w: mk.label && inX(mk.x) ? tw(mk.label, 7) : 0 }));
  const markPos = place(markLab, 10);
  const markRowsN = marks.some((mk) => mk.label && inX(mk.x)) ? Math.max(0, ...markPos.map((p) => p.row)) + 1 : 0;
  m.t = (legendItems?.length ? 28 : 8) + markRowsN * 15 + (markRowsN ? 4 : 6);
  const H = height + markRowsN * 15, ph = H - m.t - m.b;
  const allY = series.flatMap((s) => s.points.map((p) => p[1])).concat(dots.map((d) => d.y)).filter(Number.isFinite);
  let ymin = y.min ?? Math.min(...allY), ymax = y.max ?? Math.max(...allY);
  if (y.zero) { ymin = Math.min(ymin, 0); ymax = Math.max(ymax, 0); }
  if (ymax - ymin < 1e-9) { ymax += 1; ymin -= 1; }
  const pad = (ymax - ymin) * 0.1;
  if (y.min === undefined) ymin -= pad;
  if (y.max === undefined) ymax += pad;
  const xs = (v) => m.l + (v - x.min) / (x.max - x.min) * pw;
  const ys = (v) => m.t + (1 - (v - ymin) / (ymax - ymin)) * ph;
  const fx = fmtOf(x.fmt, 'num0'), fy = fmtOf(y.fmt, 'num');
  let out = `<defs><clipPath id="${id}c"><rect x="${m.l}" y="${m.t}" width="${pw}" height="${ph}"/></clipPath></defs>`;
  for (const t of niceTicks(ymin, ymax, Math.max(3, Math.round(ph / 50)))) {
    out += `<line x1="${m.l}" x2="${m.l + pw}" y1="${r2(ys(t))}" y2="${r2(ys(t))}" class="grid" />`;
    out += text(m.l - 8, ys(t) + 4, fy(t), 'tk', 'end');
  }
  for (const t of niceTicks(Math.min(x.min, x.max), Math.max(x.min, x.max), Math.max(3, Math.round(pw / 95)))) out += text(xs(t), m.t + ph + 18, fx(t), 'tk', 'middle');
  out += `<line x1="${m.l}" x2="${m.l + pw}" y1="${m.t + ph}" y2="${m.t + ph}" class="axis" />`;
  if (x.label) out += text(m.l + pw / 2, H - 8, x.label, 'al', 'middle');
  if (y.label) out += text(14, m.t + ph / 2, y.label, 'al', 'middle', ` transform="rotate(-90 14 ${r2(m.t + ph / 2)})"`);
  if (ymin < 0 && ymax > 0) out += `<line x1="${m.l}" x2="${m.l + pw}" y1="${r2(ys(0))}" y2="${r2(ys(0))}" class="zero" />`;
  const path = (pts) => pts.filter((p) => Number.isFinite(p[1])).map((p, i) => `${i ? 'L' : 'M'}${r2(xs(p[0]))},${r2(ys(Math.max(ymin - (ymax - ymin), Math.min(ymax + (ymax - ymin), p[1]))))}`).join('');
  let body = '';
  if (fill !== undefined && series[fill]) {
    const pts = series[fill].points;
    const d = `M${r2(xs(pts[0][0]))},${r2(ys(0))}` + path(pts).replace(/^M/, 'L') + `L${r2(xs(pts[pts.length - 1][0]))},${r2(ys(0))}Z`;
    out += `<defs><clipPath id="${id}g"><rect x="${m.l}" y="${m.t}" width="${pw}" height="${Math.max(0, r2(ys(0) - m.t))}"/></clipPath><clipPath id="${id}l"><rect x="${m.l}" y="${r2(ys(0))}" width="${pw}" height="${Math.max(0, r2(m.t + ph - ys(0)))}"/></clipPath></defs>`;
    body += `<path d="${d}" class="wash-gain" clip-path="url(#${id}g)"/><path d="${d}" class="wash-loss" clip-path="url(#${id}l)"/>`;
  }
  for (const s of series) body += `<path d="${path(s.points)}" class="ln st-${s.tone}${s.dash ? ' dash' : ''}"/>`;
  // A line that spans almost none of the axis reads as flat (often as zero) next to a larger one.
  if (series.length > 1) for (const s of series) {
    if (s.flat) continue;
    const v = s.points.map((p) => p[1]).filter(Number.isFinite);
    const span = Math.max(...v) - Math.min(...v);
    if (span > 0 && span / (ymax - ymin) < 0.06) figureWarnings.push(`series "${s.name}" spans only ${Math.round(span / (ymax - ymin) * 100)}% of the y-axis; narrow the range or chart it separately`);
  }
  out += `<g clip-path="url(#${id}c)">${body}</g>`;
  marks.forEach((mk, i) => {
    if (!inX(mk.x)) return;
    out += `<line x1="${r2(xs(mk.x))}" x2="${r2(xs(mk.x))}" y1="${m.t - 4}" y2="${m.t + ph}" class="mark" />`;
    if (mk.label) {
      const p = markPos[i];
      let anchor = p.anchor, dx = p.dx;
      const xx = xs(mk.x);
      if (anchor === 'middle' && xx - tw(mk.label) / 2 < 0) { anchor = 'start'; dx = -4; }
      if (anchor === 'middle' && xx + tw(mk.label) / 2 > W) { anchor = 'end'; dx = 4; }
      out += text(xx + dx, m.t - 8 - p.row * 15, mk.label, 'ml', anchor);
    }
  });
  // labels above and below their dots cannot collide with each other, so place each side separately
  const isBelow = (d) => d.below ?? (ys(d.y) < m.t + 30);
  const dotPos = new Array(dots.length);
  for (const side of [true, false]) {
    const idx = dots.map((d, i) => i).filter((i) => isBelow(dots[i]) === side);
    const pos = place(idx.map((i) => ({ x: xs(dots[i].x), w: dots[i].label ? tw(dots[i].label, 7.4) : 0, anchor: dots[i].anchor })), 8);
    idx.forEach((i, k) => { dotPos[i] = pos[k]; });
  }
  dots.forEach((d, i) => {
    if (!inX(d.x)) return;
    out += `<circle cx="${r2(xs(d.x))}" cy="${r2(ys(d.y))}" r="5" class="dot fi-${tone(d.tone || 'ink')}"/>`;
    if (d.label) {
      const below = isBelow(d);
      const p = dotPos[i];
      const anchor = p.anchor;
      const dx = anchor === 'middle' ? 0 : anchor === 'start' ? 8 : -8;
      const yy = (below ? ys(d.y) + 20 + p.row * 15 : ys(d.y) - 10 - p.row * 15) + (d.dy || 0);
      out += text(xs(d.x) + dx + (d.dx || 0), yy, d.label, 'dl', anchor);
    }
  });
  if (legendItems?.length) out += legend(legendItems, 16, m.l);
  return { body: out, height: H };
}

// ---------- kinds ----------
const KINDS = {
  payoff(c) {
    const u = c.underlying === 'HBR' ? lib.HBR : lib.ACME;
    const env = { r: c.r ?? lib.RATE, q: c.q ?? u.q };
    const legs = c.legs.map((l) => (l.kind === 'stock' ? l : { dte: 30, ...l, iv: l.iv ?? lib.smileIV(u, l.strike, (l.dte ?? 30) / 365) }));
    const opt = legs.filter((l) => l.kind !== 'stock');
    const md = opt.length ? Math.min(...opt.map((l) => l.dte)) : 0;
    const [lo, hi] = c.range;
    const n = 200;
    const xs = Array.from({ length: n + 1 }, (_, i) => lo + (hi - lo) * i / n);
    const series = [{ name: c.expiryLabel || 'At expiration', tone: 'accent', points: xs.map((s) => [s, payoff.pnlAt(legs, s, md, env)]) }];
    const today = c.today;
    if (today !== undefined && today !== false && opt.length) {
      const d = today === true ? 0 : today;
      series.push({ name: c.todayLabel || (d ? `After ${d} days` : 'Today'), tone: 's4', dash: true, points: xs.map((s) => [s, payoff.pnlAt(legs, s, d, env)]) });
    }
    let bes = [];
    const pts = series[0].points;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      if (y0 * y1 < 0) bes.push(x0 + (x1 - x0) * (-y0) / (y1 - y0));
    }
    if (new Set(opt.map((l) => l.dte)).size <= 1) bes = payoff.breakevens(legs).filter((b) => b > lo && b < hi);
    const fx = fmtOf(c.xfmt || (u === lib.HBR ? 'index' : 'strike'));
    const slopeAt = (b) => payoff.pnlAt(legs, b + 0.01, md, env) - payoff.pnlAt(legs, b - 0.01, md, env);
    const dots = c.breakevens === false ? [] : bes.map((b) => ({ x: b, y: 0, tone: 'ink', label: `${c.beLabel ?? 'Break-even'} ${u === lib.HBR ? num(b, 0) : usd(b)}`, below: true, anchor: slopeAt(b) >= 0 ? 'start' : 'end' }));
    for (const d of c.dots || []) dots.push(d);
    const marks = (c.marks || []).slice();
    if (c.spot !== false) marks.unshift({ x: c.spot ?? u.spot, label: `${u.symbol} ${u === lib.HBR ? int(c.spot ?? u.spot) : usd(c.spot ?? u.spot)}` });
    return plot({
      x: { min: lo, max: hi, fmt: c.xfmt || (u === lib.HBR ? 'index' : 'strike'), label: c.xLabel || `${u.symbol} price${opt.length && new Set(opt.map((l) => l.dte)).size > 1 ? ` on day ${md}` : ' at expiration'}` },
      y: { fmt: 'usd0', zero: true, min: c.ymin, max: c.ymax },
      series, marks, dots, fill: 0, height: c.height || 260,
      legendItems: series.length > 1 ? series.map((s) => ({ label: s.name, tone: s.tone, dash: s.dash })) : null,
    });
  },

  line(c) {
    const series = c.series.map((s, i) => ({ ...s, tone: tone(s.tone, i) }));
    return plot({
      x: c.x, y: { ...c.y, zero: c.y.zero },
      series, marks: c.marks || [], dots: (c.dots || []).map((d) => ({ ...d })), height: c.height || 240,
      legendItems: series.length > 1 ? series.map((s) => ({ label: s.name, tone: s.tone, dash: s.dash })) : null,
    });
  },

  ladder(c) {
    const m = { l: 30, r: 30 }, pw = W - m.l - m.r, axisY = 40;
    const xs = (v) => m.l + (v - c.min) / (c.max - c.min) * pw;
    const fx = fmtOf(c.fmt || 'strike');
    let out = '';
    for (const z of c.zones || []) {
      const a = xs(Math.max(z.from ?? c.min, c.min)), b = xs(Math.min(z.to ?? c.max, c.max));
      out += `<rect x="${r2(a)}" y="${axisY - 9}" width="${r2(Math.max(0, b - a))}" height="18" class="zone-${z.tone || 'neutral'}"/>`;
    }
    out += `<line x1="${m.l}" x2="${m.l + pw}" y1="${axisY}" y2="${axisY}" class="axis-strong"/>`;
    const zl = (c.zones || []).filter((z) => z.label);
    const zr = rows(zl.map((z) => ({ x: (xs(Math.max(z.from ?? c.min, c.min)) + xs(Math.min(z.to ?? c.max, c.max))) / 2 })), (_, i) => tw(zl[i].label, 6.6) + 6);
    zl.forEach((z, i) => {
      const cx = (xs(Math.max(z.from ?? c.min, c.min)) + xs(Math.min(z.to ?? c.max, c.max))) / 2;
      out += text(cx, axisY + 30 + zr[i] * 15, z.label, `zl zt-${z.tone || 'neutral'}`, 'middle');
    });
    const pts = c.points || [];
    const labels = pts.map((p) => `${p.label} ${p.hideValue ? '' : fx(p.x)}`.trim());
    const pp = place(pts.map((p, i) => ({ x: xs(p.x), w: tw(labels[i], 7.2) })), 10);
    const pr = pp.map((q) => q.row);
    pts.forEach((p, i) => {
      const x = xs(p.x);
      const flip = !zl.length && pr[i] % 2 === 1; // no zones: odd rows go below the axis
      const lvl = flip ? (pr[i] - 1) / 2 : Math.ceil(pr[i] / 2) * (zl.length ? 0 : 1) + (zl.length ? pr[i] : 0) - (zl.length ? 0 : 0);
      const y = flip ? axisY + 30 + lvl * 16 : axisY - 22 - (zl.length ? pr[i] : pr[i] / 2) * 16;
      const anchor = pp[i].anchor, ldx = pp[i].dx;
      out += `<line x1="${r2(x)}" x2="${r2(x)}" y1="${axisY - 12}" y2="${axisY + 12}" class="tick-${p.tone || 'ink'}"/>`;
      if (flip) out += `<line x1="${r2(x)}" x2="${r2(x)}" y1="${axisY + 12}" y2="${r2(y - 12)}" class="leader"/>`;
      else if (pr[i] > 0) out += `<line x1="${r2(x)}" x2="${r2(x)}" y1="${r2(y + 4)}" y2="${axisY - 12}" class="leader"/>`;
      out += text(x + ldx, y, labels[i], `pl pt-${p.tone || 'ink'}`, anchor);
    });
    const maxRow = Math.max(0, ...pr);
    const top = (zl.length ? maxRow : Math.floor(maxRow / 2)) * 16;
    const below = !zl.length && maxRow >= 1 ? 30 + Math.floor((maxRow - 1) / 2) * 16 + 8 : 0;
    const bottom = zl.length ? 30 + Math.max(0, ...zr) * 15 + 8 : Math.max(20, below);
    return { body: `<g transform="translate(0 ${top})">${out}</g>`, height: top + axisY + bottom };
  },

  stack(c) {
    const labelW = c.labelWidth ?? 150, m = { l: labelW, r: 90 }, rowH = 40, top = 10;
    const f = fmtOf(c.fmt || 'usd');
    const maxTotal = Math.max(...c.bars.map((b) => b.parts.reduce((a, p) => a + Math.max(0, p.value), 0)), 1e-9);
    const pw = W - m.l - m.r;
    let out = '';
    const legendParts = new Map();
    c.bars.forEach((b, i) => {
      const y = top + i * rowH;
      out += text(labelW - 10, y + 19, b.label, 'bl', 'end');
      let x = m.l, total = 0;
      b.parts.forEach((p, j) => {
        const w = Math.max(0, p.value) / maxTotal * pw;
        const t = tone(p.tone, j);
        out += `<rect x="${r2(x)}" y="${y + 4}" width="${r2(Math.max(0, w - 2))}" height="24" rx="3" class="fi-${t}"/>`;
        const lab = p.label ? `${p.label} ${f(p.value)}` : f(p.value);
        if (w > tw(lab, 6.8) + 14) out += text(x + 7, y + 20, lab, `in in-${t}`);
        else if (p.label) legendParts.set(p.label, t);
        x += w; total += p.value;
      });
      if (c.showTotal !== false && b.total !== '') out += text(x + 6, y + 20, b.total ?? f(total), 'tl');
    });
    let h = top + c.bars.length * rowH + 6;
    if (legendParts.size) { out += legend([...legendParts].map(([label, t]) => ({ label, tone: t, box: true })), h + 12, labelW); h += 24; }
    return { body: out, height: h };
  },

  timeline(c) {
    const day = (d) => Date.parse(d + 'T12:00:00Z') / 864e5;
    const s = day(c.start), e = day(c.end);
    const m = { l: 40, r: 40 }, pw = W - m.l - m.r;
    const xs = (d) => m.l + (day(d) - s) / (e - s) * pw;
    const ev = c.events.map((x) => ({ ...x, px: xs(x.date) }));
    const labels = ev.map((x) => x.label);
    const above = ev.map((_, i) => i % 2 === 0);
    const upIdx = ev.map((x, i) => i).filter((i) => above[i]);
    const dnIdx = ev.map((x, i) => i).filter((i) => !above[i]);
    const upRows = rows(upIdx.map((i) => ({ x: ev[i].px })), (_, k) => tw(labels[upIdx[k]], 6.8) + 8);
    const dnRows = rows(dnIdx.map((i) => ({ x: ev[i].px })), (_, k) => tw(labels[dnIdx[k]], 6.8) + 8);
    const upMax = Math.max(0, ...upRows), dnMax = Math.max(0, ...dnRows);
    const axisY = 56 + upMax * 30 + (c.spans?.length ? 22 : 0);
    let out = '';
    for (const sp of c.spans || []) {
      const a = xs(sp.from), b = xs(sp.to);
      out += `<path d="M${r2(a)},${axisY - 12} L${r2(a)},${axisY - 18} L${r2(b)},${axisY - 18} L${r2(b)},${axisY - 12}" class="span"/>`;
      out += text((a + b) / 2, axisY - 24, sp.label, 'sl', 'middle');
    }
    out += `<line x1="${m.l}" x2="${m.l + pw}" y1="${axisY}" y2="${axisY}" class="axis-strong"/>`;
    const longD = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    const place = (i, r, up) => {
      const x = ev[i];
      const t = tone(x.tone || 'ink');
      out += `<circle cx="${r2(x.px)}" cy="${axisY}" r="5" class="dot fi-${t}"/>`;
      const y1 = up ? axisY - 22 - r * 30 - (c.spans?.length ? 22 : 0) : axisY + 30 + r * 30;
      out += `<line x1="${r2(x.px)}" x2="${r2(x.px)}" y1="${up ? y1 + 16 : axisY + 6}" y2="${up ? axisY - 6 : y1 - 12}" class="leader"/>`;
      const anchor = x.px < m.l + 40 ? 'start' : x.px > m.l + pw - 40 ? 'end' : 'middle';
      out += text(x.px, y1, x.label, `pl pt-${t}`, anchor);
      out += text(x.px, y1 + 13, longD(x.date), 'dt', anchor);
    };
    upIdx.forEach((i, k) => place(i, upRows[k], true));
    dnIdx.forEach((i, k) => place(i, dnRows[k], false));
    return { body: out, height: axisY + 30 + (dnIdx.length ? 30 + dnMax * 30 : 0) };
  },

  flow(c) {
    if (c.branches?.length) return flowWithBranches(c);
    const steps = c.steps.map((s) => (typeof s === 'string' ? { label: s } : s));
    const n = steps.length;
    const gap = c.edges?.some(Boolean) ? Math.max(30, 16 + Math.max(...c.edges.filter(Boolean).map((e) => tw(e, 6.6)))) : 30;
    const perRow = c.perRow ?? Math.min(n, 4);
    const nRows = Math.ceil(n / perRow);
    const bw = (W - 8 - (perRow - 1) * gap) / perRow;
    const wrap = (s, px) => {
      const max = Math.max(6, Math.floor((bw - 18) / px));
      const words = String(s).split(/\s+/); const lines = []; let cur = '';
      for (const w of words) { if ((cur + ' ' + w).trim().length > max) { if (cur) lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
      if (cur) lines.push(cur);
      return lines;
    };
    const content = steps.map((s) => ({ l: wrap(s.label, 7.6), s: s.sub ? wrap(s.sub, 6.6) : [] }));
    const bh = Math.max(...content.map((x) => x.l.length * 17 + x.s.length * 15)) + 22;
    const rowH = bh + 34;
    let out = `<defs><marker id="ah${++uid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="ahead"/></marker></defs>`;
    const mid = `ah${uid}`;
    steps.forEach((s, i) => {
      const r = Math.floor(i / perRow), k = i % perRow;
      const x = 4 + k * (bw + gap), y = 4 + r * rowH;
      const t = s.tone ? tone(s.tone) : 'ink';
      out += `<rect x="${r2(x)}" y="${y}" width="${r2(bw)}" height="${r2(bh)}" rx="6" class="box box-${t}"/>`;
      const c0 = content[i];
      let ty = y + (bh - (c0.l.length * 17 + c0.s.length * 15)) / 2 + 13;
      for (const line of c0.l) { out += text(x + bw / 2, ty, line, 'bx', 'middle'); ty += 17; }
      for (const line of c0.s) { out += text(x + bw / 2, ty, line, 'bs', 'middle'); ty += 15; }
      if (i < n - 1) {
        const nr = Math.floor((i + 1) / perRow);
        const lab = c.edges?.[i];
        if (nr === r) {
          out += `<line x1="${r2(x + bw + 2)}" x2="${r2(x + bw + gap - 3)}" y1="${r2(y + bh / 2)}" y2="${r2(y + bh / 2)}" class="arrow" marker-end="url(#${mid})"/>`;
          if (lab) out += text(x + bw + gap / 2, y + bh / 2 - 9, lab, 'el', 'middle');
        } else {
          const x2 = 4 + bw / 2, yA = y + bh, yB = y + rowH;
          out += `<path d="M${r2(x + bw / 2)},${r2(yA + 2)} L${r2(x + bw / 2)},${r2(yA + 14)} L${r2(x2)},${r2(yA + 14)} L${r2(x2)},${r2(yB - 3)}" class="arrow" marker-end="url(#${mid})"/>`;
          if (lab) out += text(x + bw / 2 + 6, yA + 11, lab, 'el', 'start');
        }
      }
    });
    return { body: out, height: 8 + nRows * rowH - 34 + bh * 0 };
  },

  compare(c) {
    const m = { l: 66, r: 16, t: 34, b: 44 }, H = c.height || 250;
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const f = fmtOf(c.fmt || 'signed');
    const names = c.series.map((s) => s.name);
    const vals = c.groups.flatMap((g) => g.values);
    let ymin = Math.min(0, ...vals), ymax = Math.max(0, ...vals);
    const pad = (ymax - ymin) * 0.14 || 1; ymax += ymax > 0 ? pad : 0; ymin -= ymin < 0 ? pad : 0;
    const ys = (v) => m.t + (1 - (v - ymin) / (ymax - ymin)) * ph;
    let out = '';
    for (const t of niceTicks(ymin, ymax, 4)) {
      out += `<line x1="${m.l}" x2="${m.l + pw}" y1="${r2(ys(t))}" y2="${r2(ys(t))}" class="grid"/>`;
      out += text(m.l - 8, ys(t) + 4, fmtOf(c.axisFmt || 'usd0')(t), 'tk', 'end');
    }
    const band = pw / c.groups.length, k = names.length;
    const slot = (band - 16) / k;
    const bw = Math.min(28, slot - 10);
    c.groups.forEach((g, gi) => {
      const cx = m.l + band * gi + band / 2;
      g.values.forEach((v, si) => {
        const x = cx - (k * slot) / 2 + si * slot + (slot - bw) / 2;
        const t = tone(c.series[si].tone, si);
        const y0 = ys(Math.max(0, v)), y1 = ys(Math.min(0, v));
        out += `<rect x="${r2(x)}" y="${r2(y0)}" width="${r2(bw)}" height="${r2(Math.max(1, y1 - y0))}" rx="3" class="fi-${t}"/>`;
        out += text(x + bw / 2, v >= 0 ? y0 - 6 : y1 + 14, f(v), 'vl', 'middle');
      });
      out += text(cx, H - m.b + 22, g.label, 'gl', 'middle');
    });
    out += `<line x1="${m.l}" x2="${m.l + pw}" y1="${r2(ys(0))}" y2="${r2(ys(0))}" class="zero"/>`;
    if (c.series.length > 1) out += legend(c.series.map((s, i) => ({ label: s.name, tone: tone(s.tone, i), box: true })), 16, m.l);
    if (c.xLabel) out += text(m.l + pw / 2, H - 6, c.xLabel, 'al', 'middle');
    return { body: out, height: H };
  },
};

// Flow ending in a fork: a row of steps, then the last step splits into stacked branch boxes.
function flowWithBranches(c) {
  const steps = c.steps.map((s) => (typeof s === 'string' ? { label: s } : s));
  const br = c.branches.map((s) => (typeof s === 'string' ? { label: s } : s));
  const cols = steps.length + 1, gap = 34;
  const forkGap = Math.max(gap, 46 + Math.max(0, ...br.map((b) => (b.edge ? tw(b.edge, 6.6) : 0))));
  const bw = (W - 8 - (cols - 2) * gap - forkGap) / cols;
  const wrap = (s, px) => {
    const max = Math.max(6, Math.floor((bw - 16) / px));
    const words = String(s).split(/\s+/); const lines = []; let cur = '';
    for (const w of words) { if ((cur + ' ' + w).trim().length > max) { if (cur) lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
    if (cur) lines.push(cur);
    return lines;
  };
  const box = (s) => ({ l: wrap(s.label, 7.6), s: s.sub ? wrap(s.sub, 6.6) : [] });
  const hOf = (b) => b.l.length * 17 + b.s.length * 15 + 20;
  const sc = steps.map(box), bc = br.map(box);
  const bh = Math.max(...sc.map(hOf), ...bc.map(hOf));
  const bgap = 16;
  const H = Math.max(bh, br.length * bh + (br.length - 1) * bgap) + 8;
  const mid = `fb${++uid}`;
  let out = `<defs><marker id="${mid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="ahead"/></marker></defs>`;
  const draw = (b, s, x, y) => {
    const t = s.tone ? tone(s.tone) : 'ink';
    out += `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(bw)}" height="${r2(bh)}" rx="6" class="box box-${t}"/>`;
    let ty = y + (bh - (b.l.length * 17 + b.s.length * 15)) / 2 + 13;
    for (const line of b.l) { out += text(x + bw / 2, ty, line, 'bx', 'middle'); ty += 17; }
    for (const line of b.s) { out += text(x + bw / 2, ty, line, 'bs', 'middle'); ty += 15; }
  };
  const cy = H / 2;
  steps.forEach((s, i) => {
    const x = 4 + i * (bw + gap);
    draw(sc[i], s, x, cy - bh / 2);
    if (i < steps.length - 1) out += `<line x1="${r2(x + bw + 2)}" x2="${r2(x + bw + gap - 3)}" y1="${r2(cy)}" y2="${r2(cy)}" class="arrow" marker-end="url(#${mid})"/>`;
  });
  const lx = 4 + (steps.length - 1) * (bw + gap) + bw, bx = lx + forkGap;
  const total = br.length * bh + (br.length - 1) * bgap;
  br.forEach((s, j) => {
    const y = cy - total / 2 + j * (bh + bgap);
    draw(bc[j], s, bx, y);
    const k = Math.min(16, forkGap / 3);
    out += `<path d="M${r2(lx + 2)},${r2(cy)} C${r2(lx + k)},${r2(cy)} ${r2(lx + k)},${r2(y + bh / 2)} ${r2(lx + 2 * k)},${r2(y + bh / 2)} L${r2(bx - 3)},${r2(y + bh / 2)}" class="arrow" marker-end="url(#${mid})"/>`;
    if (s.edge) out += text((lx + 2 * k + bx) / 2, y + bh / 2 - 7, s.edge, 'el', 'middle');
  });
  return { body: out, height: H };
}

// Exchange: two parties and what passes between them, stage by stage.
// cfg: { left, right, rows: [{ label, tone, stages: [{ title, flows: [{ dir: 'right'|'left', label, kind: 'cash'|'shares'|'option'|'other' }] }] }] }
KINDS.exchange = function exchange(c) {
  const KIND_TONE = { cash: 'accent', shares: 's4', option: 'call', other: 'muted' };
  const rowsCfg = c.rows;
  const nStages = Math.max(...rowsCfg.map((r) => r.stages.length));
  const labelW = rowsCfg.some((r) => r.label) ? 56 : 0;
  const stageW = (W - labelW) / nStages;
  const boxW = c.boxWidth ?? Math.min(c.leftSub || c.rightSub ? 96 : 76, stageW * 0.3), boxPad = 6;
  const mk = `ex${++uid}`;
  let out = '<defs>' + Object.values(KIND_TONE).map((t) => `<marker id="${mk}${t}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="fi-${t}"/></marker>`).join('') + '</defs>';
  let y = 0;
  const usedKinds = new Set();
  const lines = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
  rowsCfg.forEach((r, ri) => {
    const nFlows = Math.max(...r.stages.map((st) => st.flows.length), 1);
    const titleH = r.stages.some((st) => st.title) && (ri === 0 || c.repeatTitles) ? 22 : 4;
    const flowH = 34;
    const maxSub = Math.max(0, ...r.stages.flatMap((st) => [lines(st.leftSub ?? c.leftSub).length, lines(st.rightSub ?? c.rightSub).length]));
    const bodyH = Math.max(46, nFlows * flowH + 14, 30 + maxSub * 14);
    const maxFoot = Math.max(0, ...r.stages.map((st) => lines(st.foot).length));
    const top = y + titleH;
    if (r.label) out += text(4, top + bodyH / 2 + 5, r.label, `rlab pt-${tone(r.tone || 'ink')}`, 'start');
    r.stages.forEach((st, si) => {
      const x0 = labelW + si * stageW + 6, x1 = labelW + (si + 1) * stageW - 6;
      if (st.title && titleH > 4) out += text((x0 + x1) / 2, y + 14, st.title, 'sl', 'middle');
      const lx = x0, rx = x1 - boxW;
      out += `<rect x="${r2(lx)}" y="${r2(top)}" width="${r2(boxW)}" height="${r2(bodyH)}" rx="6" class="box box-ink"/>`;
      out += `<rect x="${r2(rx)}" y="${r2(top)}" width="${r2(boxW)}" height="${r2(bodyH)}" rx="6" class="box box-ink"/>`;
      const party = (x, name, subs) => {
        const n = subs.length;
        let ty = top + bodyH / 2 + 4 - n * 7;
        out += text(x + boxW / 2, ty, name, 'bx', 'middle');
        subs.forEach((sline) => { ty += 14; out += text(x + boxW / 2, ty, sline, 'bs', 'middle'); });
      };
      party(lx, st.left || c.left, lines(st.leftSub ?? c.leftSub));
      party(rx, st.right || c.right, lines(st.rightSub ?? c.rightSub));
      lines(st.foot).forEach((fl, fi) => { out += text((x0 + x1) / 2, top + bodyH + 18 + fi * 15, fl, fi === lines(st.foot).length - 1 && st.footTone ? `fn pt-${st.footTone}` : 'fn', 'middle'); });
      const fy0 = top + (bodyH - (st.flows.length - 1) * flowH) / 2 + 6;
      st.flows.forEach((f, fi) => {
        const t = KIND_TONE[f.kind] || 'muted';
        usedKinds.add(f.kind || 'other');
        const fy = fy0 + fi * flowH;
        const a = lx + boxW + boxPad, b = rx - boxPad;
        const [xa, xb] = f.dir === 'left' ? [b, a] : [a, b];
        out += `<line x1="${r2(xa)}" x2="${r2(xb)}" y1="${r2(fy)}" y2="${r2(fy)}" class="xarrow st-${t}" marker-end="url(#${mk}${t})"/>`;
        out += text((a + b) / 2, fy - 9, f.label, `xl pt-${t}`, 'middle');
      });
      if (!st.flows.length && st.note) out += text((lx + boxW + rx) / 2, top + bodyH / 2 + 4, st.note, 'el', 'middle');
    });
    for (let si = 1; si < r.stages.length; si++) {
      const xd = labelW + si * stageW;
      out += `<line x1="${r2(xd)}" x2="${r2(xd)}" y1="${r2(top - 4)}" y2="${r2(top + bodyH + 4)}" class="mark"/>`;
    }
    y = top + bodyH + 14 + (maxFoot ? maxFoot * 15 + 8 : 0);
  });
  const names = { cash: 'Cash', shares: 'Shares', option: 'The option', other: 'Other' };
  const items = [...usedKinds].map((k) => ({ label: names[k] || k, tone: KIND_TONE[k] || 'muted' }));
  if (items.length > 1) { out += legend(items, y + 10, labelW + 6); y += 24; }
  return { body: out, height: y + 2 };
};

// Payoffs: small multiples of positions, each with its own mini payoff and key facts.
// cfg: { panels: [{ title, tone, legs, range, notes: [lines], underlying }], cols }
KINDS.payoffs = function payoffs(c) {
  const cols = c.cols ?? 2;
  const gap = 18, pw = (W - gap * (cols - 1)) / cols;
  const noteN = Math.max(0, ...c.panels.map((p) => (p.notes || []).length));
  const chartH = 104, headH = 22 + noteN * 15 + 6, ph = headH + chartH + 24;
  let out = '';
  c.panels.forEach((p, i) => {
    const id = `pm${++uid}`;
    const ox = (i % cols) * (pw + gap), oy = Math.floor(i / cols) * (ph + gap);
    const t = tone(p.tone || 'accent');
    out += `<rect x="${r2(ox)}" y="${r2(oy)}" width="${r2(pw)}" height="${r2(ph)}" rx="8" class="panel"/>`;
    out += text(ox + 12, oy + 20, p.title, `ptitle pt-${t}`);
    (p.notes || []).forEach((n, k) => { out += text(ox + 12, oy + 38 + k * 15, n, 'pnote'); });
    const cx0 = ox + 12, cx1 = ox + pw - 12, cy0 = oy + headH, cy1 = oy + headH + chartH;
    const [lo, hi] = p.range;
    const n = 120, xsv = Array.from({ length: n + 1 }, (_, k) => lo + (hi - lo) * k / n);
    const ysv = xsv.map((x) => payoff.pnlAtExpiry(p.legs, x));
    // headroom so the best and worst labels sit clear of the line instead of being pushed onto it
    const ext = Math.max(...ysv.map(Math.abs)) * 1.6 || 1;
    // index levels (HBR) are points, not dollars
    const lv = (v) => `${(p.index ?? c.index ?? hi >= 1000) ? '' : '$'}${num(v, 0)}`;
    const X = (v) => cx0 + (v - lo) / (hi - lo) * (cx1 - cx0);
    const Y = (v) => (cy0 + cy1) / 2 - v / ext * (chartH / 2);
    const d = xsv.map((x, k) => `${k ? 'L' : 'M'}${r2(X(x))},${r2(Y(ysv[k]))}`).join('');
    const area = `M${r2(X(lo))},${r2(Y(0))}` + d.replace(/^M/, 'L') + `L${r2(X(hi))},${r2(Y(0))}Z`;
    out += `<defs><clipPath id="${id}g"><rect x="${r2(cx0)}" y="${r2(cy0)}" width="${r2(cx1 - cx0)}" height="${r2(Y(0) - cy0)}"/></clipPath><clipPath id="${id}l"><rect x="${r2(cx0)}" y="${r2(Y(0))}" width="${r2(cx1 - cx0)}" height="${r2(cy1 - Y(0))}"/></clipPath></defs>`;
    out += `<path d="${area}" class="wash-gain" clip-path="url(#${id}g)"/><path d="${area}" class="wash-loss" clip-path="url(#${id}l)"/>`;
    out += `<line x1="${r2(cx0)}" x2="${r2(cx1)}" y1="${r2(Y(0))}" y2="${r2(Y(0))}" class="zero"/>`;
    for (const k of [...new Set(p.legs.filter((l) => l.kind !== 'stock').map((l) => l.strike))]) {
      out += `<line x1="${r2(X(k))}" x2="${r2(X(k))}" y1="${r2(cy0)}" y2="${r2(cy1)}" class="mark"/>`;
      out += text(X(k), cy1 + 14, lv(k), 'tk', 'middle');
    }
    out += `<path d="${d}" class="ln st-${t}"/>`;
    out += text(cx0, cy1 + 14, lv(lo), 'tk', 'start');
    out += text(cx1, cy1 + 14, lv(hi), 'tk', 'end');
    if (p.yLabels !== false) {
      const label = (k, isMax) => {
        const v = ysv[k], x = X(xsv[k]), y = Y(v);
        const flat = (ysv[k - 1] !== undefined && Math.abs(ysv[k - 1] - v) < 1e-9) || (ysv[k + 1] !== undefined && Math.abs(ysv[k + 1] - v) < 1e-9);
        // label on the outside of the extreme (above a maximum, below a minimum), anchored inward
        const above = isMax;
        const anchor = x < (cx0 + cx1) / 2 ? 'start' : 'end';
        const dx = anchor === 'start' ? 6 : -6;
        const yy = Math.max(cy0 + 11, Math.min(cy1 - 3, above ? y - 7 : y + 15));
        const atEdge = (k === 0 || k === ysv.length - 1) && !flat;
        const where = atEdge ? ` at ${lv(xsv[k])}` : '';
        const extra = where + (isMax ? (p.openTop ? ' and rising' : '') : (p.openBottom ? ' and falling' : ''));
        out += text(x + dx, yy, `${v >= 0 ? '+' : ''}${usd(v, 0)}${extra}`, 'pval', anchor);
      };
      let kMax = 0, kMin = 0;
      ysv.forEach((v, k) => { if (v > ysv[kMax] + 1e-9) kMax = k; if (v < ysv[kMin] - 1e-9) kMin = k; });
      // prefer the right-most point of a rising maximum / falling minimum at the edge
      if (p.openTop) kMax = ysv.length - 1;
      if (p.openBottom) kMin = ysv.length - 1;
      label(kMax, true); label(kMin, false);
    }
  });
  const rowsN = Math.ceil(c.panels.length / cols);
  return { body: out, height: rowsN * ph + (rowsN - 1) * gap + 2 };
};

/** Render one Figure to HTML. Throws with a readable message on a bad config. */
export function renderFigure(kind, cfg, renderCaption) {
  if (!KINDS[kind]) throw new Error(`unknown figure kind "${kind}" (known: ${FIGURE_KINDS.join(', ')})`);
  if (!cfg.caption) throw new Error(`figure ${kind} needs a caption`);
  if (!cfg.alt) throw new Error(`figure ${kind} needs alt text`);
  const { body, height } = KINDS[kind](cfg);
  return `<figure class="fig fig-${kind}"><div class="fig-scroll">${svg(height, body, cfg.alt)}</div><figcaption>${renderCaption(String(cfg.caption))}</figcaption></figure>`;
}
