// Intraday engine for the 0DTE Mission: HBR (cash-settled, European) minute by minute from noon to
// the 4:00 p.m. settlement, with an optional volatility spike. Pure functions; the page drives the
// clock. See docs/trading-floor.md (Mission 12) and Core Module 13.
import * as bs from './bs.js';
import { HBR, RATE, smileIV } from './market.js';
import { normals, rng } from './sim.js';
import { hash01, PER_CONTRACT_FEE, MULT } from './floor.js';

export const OPEN_MIN = 12 * 60;      // the Mission starts at 12:00
export const CLOSE_MIN = 16 * 60;     // settlement at 4:00 p.m.
const YEAR_MIN = 252 * 390;           // trading minutes in a year (variance accrues in trading time)

export const clock = (m) => { const h = Math.floor(m / 60), mm = m % 60; return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h >= 12 ? 'p.m.' : 'a.m.'}`; };

/**
 * Minute path. cfg: { seed, spot0, iv0 (implied level), realized, spikeProb }.
 * A spike (if drawn) jumps the index by spikeMin–spikeMax (0.4–0.9%) at a random minute between 1:00 and 3:20,
 * lifts implied vol by 8 points (decaying with a 30-minute half-life) and raises realized vol for 30 minutes.
 */
export function generateMinutes(cfg) {
  const c = { spot0: HBR.spot, iv0: 0.17, realized: 0.12, spikeProb: 0.35, spikeMin: 0.004, spikeMax: 0.009, ...cfg };
  const z = normals(c.seed ?? 1);
  const u = rng((c.seed ?? 1) * 104729 + 7);
  const spike = u() < c.spikeProb ? { minute: OPEN_MIN + 60 + Math.floor(u() * 140), size: (u() < 0.5 ? -1 : 1) * (c.spikeMin + (c.spikeMax - c.spikeMin) * u()) } : null;
  const out = [];
  let S = c.spot0, iv = c.iv0;
  for (let m = OPEN_MIN; m <= CLOSE_MIN; m++) {
    if (m > OPEN_MIN) {
      const since = spike ? m - spike.minute : -1;
      const rv = since >= 0 && since < 30 ? 0.25 : c.realized;
      S *= Math.exp(-rv * rv / (2 * YEAR_MIN) + rv * Math.sqrt(1 / YEAR_MIN) * z());
      if (spike && m === spike.minute) S *= 1 + spike.size;
      const target = c.iv0 + (since >= 0 ? 0.08 * Math.pow(0.5, since / 30) : 0);
      iv = Math.max(0.06, iv + 0.2 * (target - iv) + 0.002 * z());
    }
    out.push({ m, S, iv });
  }
  return { cfg: c, spike, minutes: out };
}

export const stateAtMinute = (path, i) => ({ ...path.minutes[i], cfg: path.cfg, i });

function tick(p) { return p < 3 ? 0.05 : 0.1; }
/** Index option quote: half-spread $0.05 + 1.5% of value, $0.05 ticks under $3, $0.10 above. */
export function quote(state, K, type) {
  const left = CLOSE_MIN - state.m;
  const intrinsic = Math.max(type === 'call' ? state.S - K : K - state.S, 0);
  if (left <= 0) return { theo: intrinsic, bid: intrinsic, ask: intrinsic, mid: intrinsic, delta: 0, gamma: 0, theta: 0, iv: NaN };
  const T = left / YEAR_MIN;
  const u = { ...HBR, spot: state.S, iv: state.iv };
  const sigma = state.iv * smileIV(u, K, 1 / 365) / smileIV(u, state.S, 1 / 365);
  const g = bs.greeks({ S: state.S, K, T, r: RATE, q: HBR.q, sigma, type });
  const theo = Math.max(g.price, 0);
  const half = 0.05 + 0.015 * theo, t = tick(theo);
  const bid = Math.max(0, Math.floor((theo - half) / t) * t), ask = Math.max(t, Math.ceil((theo + half) / t) * t);
  return { theo, bid: +bid.toFixed(2), ask: +ask.toFixed(2), mid: (bid + ask) / 2, delta: g.delta, gamma: g.gamma, theta: g.theta, iv: sigma };
}

/** Strikes listed around the index: every 5 points, ±60. */
export function strikesAt(state, width = 12) {
  const c = Math.round(state.S / 5) * 5;
  return Array.from({ length: width * 2 + 1 }, (_, k) => c + (k - width) * 5);
}

// ---------- account ----------
const key = (ins) => `${ins.type}:${ins.K}`;
export const newAccount = (cash = 25000) => ({ cash, positions: {}, fills: [], orders: [], events: [] });

function fill(acct, state, ins, qty, price, why) {
  const fee = Math.abs(qty) * PER_CONTRACT_FEE;
  acct.cash -= qty * MULT * price + fee;
  const p = acct.positions[key(ins)] || (acct.positions[key(ins)] = { ins, qty: 0 });
  p.qty += qty;
  if (!p.qty) delete acct.positions[key(ins)];
  const q = quote(state, ins.K, ins.type);
  acct.fills.push({ m: state.m, ins, qty, price, fee, why, mid: q.mid, bid: q.bid, ask: q.ask });
}

const settleValue = (positions, X) => Object.values(positions).reduce((a, p) => a + p.qty * MULT * Math.max(p.ins.type === 'call' ? X - p.ins.K : p.ins.K - X, 0), 0);
export const marketValue = (acct, state) => Object.values(acct.positions).reduce((a, p) => a + p.qty * MULT * quote(state, p.ins.K, p.ins.type).mid, 0);
export const equity = (acct, state) => acct.cash + marketValue(acct, state);

/** Worst loss from here to settlement (Infinity with net short calls). */
export function worstCase(acct, state) {
  const pos = Object.values(acct.positions);
  if (!pos.length) return 0;
  const slope = pos.reduce((a, p) => a + (p.ins.type === 'call' ? p.qty : 0), 0);
  if (slope < 0) return Infinity;
  const v0 = marketValue(acct, state);
  const grid = [0, ...pos.map((p) => p.ins.K), state.S * 2];
  return Math.max(0, ...grid.map((X) => v0 - settleValue(acct.positions, X)));
}

/** Net delta in index units ×100 (the dollar change per 1-point move), gamma and theta per minute. */
export function greeks(acct, state) {
  const g = { delta: 0, gamma: 0, thetaMin: 0 };
  for (const p of Object.values(acct.positions)) {
    const q = quote(state, p.ins.K, p.ins.type);
    g.delta += p.qty * MULT * q.delta; g.gamma += p.qty * MULT * q.gamma; g.thetaMin += p.qty * MULT * q.theta / (252 * 390 / 365);
  }
  return g;
}

const refusal = 'This account cannot sell index calls without a call above them: the loss would have no ceiling. Buy a call at a higher strike in the same order.';

/**
 * Orders. { legs: [{ ins: { type, K }, qty }], limit? } — one leg or a spread, net price per spread
 * (positive = debit). Same fill rules as the daily engine: natural price without a limit; with a limit,
 * at the mid half the time (one draw per order per minute), surely at or past halfway; else it rests.
 */
export function placeOrder(acct, state, order) {
  const qs = order.legs.map((l) => quote(state, l.ins.K, l.ins.type));
  const mid = order.legs.reduce((a, l, k) => a + l.qty * qs[k].mid, 0);
  const nat = order.legs.reduce((a, l, k) => a + l.qty * (l.qty > 0 ? qs[k].ask : qs[k].bid), 0);
  const half = Math.max(nat - mid, 0.01);
  let frac = 1;
  if (order.limit !== undefined) {
    const a = (order.limit - mid) / half;
    if (a < 1) {
      const p = a >= 0.5 ? 1 : a >= 0 ? (order.legs.length > 1 ? 0.5 : 0.35) + a : 0;
      const draw = hash01(`${state.cfg.seed}|${state.m}|${order.legs.map((l) => `${key(l.ins)}:${l.qty}`).join(',')}`);
      if (draw >= p) { acct.orders.push({ ...order, placed: state.m }); return { ok: true, filled: false }; }
      frac = Math.max(a, -1);
    }
  }
  const prices = order.legs.map((l, k) => {
    const q = qs[k], toward = l.qty > 0 ? q.ask - q.mid : q.mid - q.bid;
    return Math.max(0, Math.round((q.mid + Math.sign(l.qty) * frac * toward) * 100) / 100);
  });
  const trial = structuredClone(acct);
  order.legs.forEach((l, k) => fill(trial, state, l.ins, l.qty, prices[k], 'trade'));
  const w = worstCase(trial, state);
  if (!Number.isFinite(w)) return { ok: false, filled: false, reason: refusal };
  if (w > equity(trial, state) && w > worstCase(acct, state)) return { ok: false, filled: false, reason: 'Not enough equity to cover this position\'s worst case.' };
  order.legs.forEach((l, k) => fill(acct, state, l.ins, l.qty, prices[k], order.limit === undefined ? 'market' : 'limit'));
  return { ok: true, filled: true, price: order.legs.reduce((a, l, k) => a + l.qty * prices[k], 0), prices };
}

/** Advance one minute: resting orders may fill; at 4:00 p.m. everything settles to cash. */
export function advanceMinute(acct, prev, next) {
  const resting = acct.orders; acct.orders = [];
  for (const o of resting) {
    const qs = o.legs.map((l) => quote(next, l.ins.K, l.ins.type));
    const mid = o.legs.reduce((a, l, k) => a + l.qty * qs[k].mid, 0);
    const nat = o.legs.reduce((a, l, k) => a + l.qty * (l.qty > 0 ? qs[k].ask : qs[k].bid), 0);
    if (o.limit >= mid + 0.3 * (nat - mid)) {
      const r = placeOrder(acct, next, { legs: o.legs, limit: Math.max(o.limit, mid + 0.5 * (nat - mid)) });
      if (!r.filled) acct.orders.push(o);
    } else acct.orders.push(o);
  }
  if (next.m >= CLOSE_MIN) {
    for (const p of Object.values(acct.positions)) {
      const v = Math.max(p.ins.type === 'call' ? next.S - p.ins.K : p.ins.K - next.S, 0);
      acct.cash += p.qty * MULT * v;
      acct.events.push({ m: next.m, type: 'settlement', ins: p.ins, n: p.qty, value: v, cash: p.qty * MULT * v });
    }
    acct.positions = {};
    acct.orders = [];
  }
}

/** Replay a log of { i: minute index, order } on another path; P&L of the decisions. */
export function replay(pathCfg, cash, log, seed) {
  const path = generateMinutes({ ...pathCfg, seed });
  const acct = newAccount(cash);
  const byI = new Map();
  for (const d of log) { if (!byI.has(d.i)) byI.set(d.i, []); byI.get(d.i).push(d); }
  for (let i = 0; i < path.minutes.length; i++) {
    const st = stateAtMinute(path, i);
    if (i > 0) advanceMinute(acct, stateAtMinute(path, i - 1), st);
    for (const d of byI.get(i) || []) { if (d.cancel) acct.orders = []; else placeOrder(acct, st, d.order); }
  }
  return acct.cash - cash;
}
