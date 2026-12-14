// Trading Floor engine: seeded Market Paths, a live option chain priced from them, an account with
// fills, fees, margin, dividends, early assignment and expiration. Pure functions plus plain objects,
// so the same code runs in the page, in Lessons and in tests. See docs/trading-floor.md.

import * as bs from './bs.js';
import { ACME, RATE, smileIV, spreadQuote } from './market.js';
import { normals, rng } from './sim.js';

export const FEES = Object.freeze({ commission: 0.65, regulatory: 0.05 });
export const PER_CONTRACT_FEE = FEES.commission + FEES.regulatory;
export const MULT = 100;

// ---------- calendar ----------
const HOLIDAYS = new Set(['2026-11-26', '2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-04-02', '2027-05-31']);
const toDate = (iso) => new Date(iso + 'T12:00:00Z');
const toISO = (d) => d.toISOString().slice(0, 10);
export function addDays(iso, n) { const d = toDate(iso); d.setUTCDate(d.getUTCDate() + n); return toISO(d); }
export function daysBetween(a, b) { return Math.round((toDate(b) - toDate(a)) / 864e5); }
export function isTradingDay(iso) { const w = toDate(iso).getUTCDay(); return w !== 0 && w !== 6 && !HOLIDAYS.has(iso); }
export function tradingDays(start, end) {
  const out = [];
  for (let d = start; d <= end; d = addDays(d, 1)) if (isTradingDay(d)) out.push(d);
  return out;
}
/** Third-Friday and weekly expirations (Fridays) between two dates, moved to Thursday on holidays. */
export function expirationsBetween(start, end) {
  const out = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (toDate(d).getUTCDay() !== 5) continue;
    out.push(isTradingDay(d) ? d : addDays(d, -1));
  }
  return out;
}

// ---------- Market Path ----------
/**
 * Generate a Market Path.
 * cfg: { seed, start, end, spot0, iv0, realized, drift, ivBase, events: [
 *   { type: 'earnings', date, move }            report after the close on `date`; next open gaps with sd `move`
 *   { type: 'exdiv', date, amount }             stock opens lower by `amount` on `date`
 *   { type: 'gap', date, size }                 a fixed overnight gap (fraction) at the open of `date`
 *   { type: 'regime', date, iv, realized }      from `date`, implied level and realized vol change ]
 *   gapProb, gapSize }                          random overnight gaps
 * Returns { cfg, days: [{ date, open, close, iv, ret, notes: [] }] }.
 */
export function generatePath(cfg) {
  const c = { spot0: ACME.spot, iv0: ACME.iv, realized: ACME.iv, drift: 0, gapProb: 0, gapSize: 0.04, events: [], ...cfg };
  const z = normals(c.seed ?? 1);
  const u = rng((c.seed ?? 1) * 7919 + 13);
  const days = tradingDays(c.start, c.end);
  const ev = (type, date) => c.events.filter((e) => e.type === type && e.date === date);
  let S = c.spot0, iv = c.iv0, base = c.ivBase ?? c.iv0, realized = c.realized;
  const out = [];
  let prevDate = null;
  for (const date of days) {
    const notes = [];
    // overnight: regime, dividend, earnings gap from yesterday's report, scheduled and random gaps
    for (const r of ev('regime', date)) { base = r.iv ?? base; realized = r.realized ?? realized; iv = r.iv ?? iv; notes.push('regime'); }
    let open = S;
    for (const d of ev('exdiv', date)) { open -= d.amount; notes.push('exdiv'); }
    if (prevDate) for (const e of ev('earnings', prevDate)) {
      const jump = e.move * z() - e.move * e.move / 2;
      open *= Math.exp(jump);
      notes.push('earnings-gap');
    }
    for (const g of ev('gap', date)) { open *= 1 + g.size; notes.push('gap'); }
    if (c.gapProb && u() < c.gapProb) { open *= Math.exp(c.gapSize * z()); notes.push('gap'); }
    // the first day is the starting market itself (its close is spot0); sessions move from the next day
    if (!prevDate) { out.push({ date, open: S, close: S, iv, ret: 0, notes }); prevDate = date; continue; }
    // the session
    const dt = 1 / 252;
    const eps = z();
    const close = open * Math.exp((c.drift - realized * realized / 2) * dt + realized * Math.sqrt(dt) * eps);
    const ret = Math.log(close / S);
    // implied vol level: mean-reverts to base, rises when the stock falls, small noise
    iv = Math.max(0.08, iv + 3 * (base - iv) * dt - 0.3 * ret + 0.004 * z());
    out.push({ date, open, close, iv, ret, notes });
    S = close; prevDate = date;
  }
  return { cfg: c, days: out };
}

// ---------- pricing ----------
/**
 * Market state at one point: { date, S, iv, cfg } (cfg from the path, for dividends and earnings).
 * Prices use the escrowed-dividend model: S minus the PV of dividends going ex after `date` and on
 * or before expiry, q = 0, so the ex-date drop and option prices agree.
 */
export function stateAt(path, i) {
  const d = path.days[i];
  return { date: d.date, S: d.close, iv: d.iv, cfg: path.cfg, i };
}

function pvDividends(state, expiry) {
  const r = RATE;
  return (state.cfg.events || [])
    .filter((e) => e.type === 'exdiv' && e.date > state.date && e.date <= expiry)
    .reduce((a, e) => a + e.amount * Math.exp(-r * daysBetween(state.date, e.date) / 365), 0);
}

function eventVariance(state, expiry) {
  return (state.cfg.events || [])
    .filter((e) => e.type === 'earnings' && e.date >= state.date && e.date < expiry)
    .reduce((a, e) => a + e.move * e.move * (e.priced ?? 1), 0);
}

/** Implied vol the market quotes for a strike and expiry in this state. */
export function impliedVol(state, K, expiry) {
  const T = Math.max(daysBetween(state.date, expiry), 0.5) / 365;
  const smile = smileIV({ ...ACME, spot: state.S, iv: state.iv }, K, T);
  return Math.sqrt(smile * smile + eventVariance(state, expiry) / T);
}

/** Theoretical value, Greeks and quote for one option. */
export function quote(state, K, expiry, type) {
  const days = daysBetween(state.date, expiry);
  const intrinsic = Math.max(type === 'call' ? state.S - K : K - state.S, 0);
  if (days <= 0) {
    const { bid, ask } = spreadQuote(intrinsic);
    return { theo: intrinsic, bid: intrinsic > 0 ? bid : 0, ask: intrinsic > 0 ? ask : 0.01, mid: intrinsic, iv: NaN, delta: intrinsic > 0 ? (type === 'call' ? 1 : -1) : 0, gamma: 0, theta: 0, vega: 0 };
  }
  const T = days / 365;
  const sigma = impliedVol(state, K, expiry);
  const Sx = state.S - pvDividends(state, expiry);
  const g = bs.greeks({ S: Sx, K, T, r: RATE, q: 0, sigma, type });
  const theo = Math.max(g.price, intrinsic);
  const { bid, ask } = widen(spreadQuote(theo), theo, state.cfg.spreadMult);
  return { theo, bid, ask, mid: (bid + ask) / 2, iv: sigma, delta: g.delta, gamma: g.gamma, theta: g.theta, vega: g.vega };
}

/** Widen a quote around its theoretical value by `mult` (thin markets), keeping the tick grid. */
function widen(q, theo, mult) {
  if (!mult || mult === 1) return q;
  const t = theo < 3 ? 0.01 : 0.05;
  const bid = Math.max(0, Math.floor((theo - (theo - q.bid) * mult) / t) * t);
  const ask = Math.ceil((theo + (q.ask - theo) * mult) / t) * t;
  return { bid: Number(bid.toFixed(2)), ask: Number(ask.toFixed(2)) };
}

/** Deterministic number in [0,1) from a string (decides fills inside the spread, so Replays repeat). */
export function hash01(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** The listed chain for this state: expirations within `horizon` days, strikes around spot. */
export function chainAt(state, { horizon = 100, width = 6, step = 5 } = {}) {
  const exps = expirationsBetween(state.date, addDays(state.date, horizon)).filter((e) => {
    const third = toDate(e).getUTCDate() >= 15 && toDate(e).getUTCDate() <= 21;
    return daysBetween(state.date, e) <= 21 || third; // weeklies for three weeks, then monthlies
  });
  const centre = Math.round(state.S / step) * step;
  const strikes = Array.from({ length: width * 2 + 1 }, (_, i) => centre + (i - width) * step).filter((k) => k > 0);
  return exps.map((expiry) => ({ expiry, dte: daysBetween(state.date, expiry), rows: strikes.map((K) => ({ K, call: quote(state, K, expiry, 'call'), put: quote(state, K, expiry, 'put') })) }));
}

// ---------- account ----------
const key = (ins) => (ins.type === 'stock' ? 'stock' : `${ins.type}:${ins.K}:${ins.expiry}`);

export function newAccount({ cash = 10000, stock = 0, stockCost = ACME.spot, positions = [] } = {}) {
  const acct = { cash, positions: {}, fills: [], events: [], orders: [] };
  if (stock) acct.positions.stock = { ins: { type: 'stock' }, qty: stock, cost: stock * stockCost };
  for (const p of positions) acct.positions[key(p.ins)] = { ins: p.ins, qty: p.qty, cost: p.qty * MULT * p.price };
  return acct;
}

function priceOf(state, ins) {
  if (ins.type === 'stock') { const { bid, ask } = { bid: state.S - 0.01, ask: state.S + 0.01 }; return { bid, ask, mid: state.S, theo: state.S }; }
  return quote(state, ins.K, ins.expiry, ins.type);
}

/** Mark-to-mid value of all positions. */
export function marketValue(acct, state) {
  let v = 0;
  for (const p of Object.values(acct.positions)) {
    const q = priceOf(state, p.ins);
    v += p.qty * (p.ins.type === 'stock' ? 1 : MULT) * q.mid;
  }
  return v;
}
export const equity = (acct, state) => acct.cash + marketValue(acct, state);

/**
 * Margin requirement (Reg T / FINRA minimums, simplified): long options paid in full; short calls
 * covered by stock or by long calls, short puts by long puts (requirement = strike gap); otherwise
 * the uncovered-option formula; short stock 50% of its value on top of the proceeds. Uncovered
 * short calls and puts together count only the greater side (the straddle rule).
 */
export function requirement(acct, state) {
  const pos = Object.values(acct.positions);
  let req = 0;
  const naked = { call: 0, put: 0 };
  let stockFree = Math.max(acct.positions.stock?.qty || 0, 0);
  const longs = { call: [], put: [] };
  for (const p of pos) if (p.ins.type !== 'stock' && p.qty > 0) longs[p.ins.type].push({ K: p.ins.K, expiry: p.ins.expiry, n: p.qty });
  for (const p of pos) {
    // Reg T: stock bought or sold short on margin needs 50% of its value; long options are paid in full
    if (p.ins.type === 'stock') { req += 0.5 * Math.abs(p.qty) * state.S; continue; }
    if (p.qty > 0) { req += p.qty * MULT * quote(state, p.ins.K, p.ins.expiry, p.ins.type).mid; continue; }
    let n = -p.qty;
    const { K, type, expiry } = p.ins;
    const shortMid = quote(state, K, expiry, type).mid;
    if (type === 'call') { const cov = Math.min(n, Math.floor(stockFree / MULT)); stockFree -= cov * MULT; n -= cov; }
    for (const l of longs[type].filter((x) => x.expiry >= expiry).sort((a, b) => (type === 'call' ? a.K - b.K : b.K - a.K))) {
      if (!n) break;
      const use = Math.min(n, l.n);
      if (!use) continue;
      l.n -= use; n -= use;
      // a spread needs only its maximum loss: the strike gap, plus the long leg's value (paid in full
      // above) less the short leg's, whose mark already comes off equity. A debit spread then ties up
      // its debit and a credit spread its width less the credit, as at a broker.
      req += use * MULT * (Math.max(0, type === 'call' ? l.K - K : K - l.K) - shortMid);
    }
    if (n) {
      const otm = Math.max(type === 'call' ? K - state.S : state.S - K, 0);
      const base = Math.max(0.2 * state.S - otm, 0.1 * (type === 'call' ? state.S : K));
      // the sale proceeds already sit in cash and the short is marked against equity, so only the
      // margin on top of the premium is required here (the premium + 20% formula, net of the premium)
      naked[type] += n * MULT * base;
    }
  }
  // uncovered short calls and puts together (a short straddle or strangle) are margined on the
  // greater side only: the stock cannot be far above the calls and far below the puts at once
  return Math.max(0, req + (naked.call && naked.put ? Math.max(naked.call, naked.put) : naked.call + naked.put));
}
/** Equity left after the margin requirement; orders that would push it below zero are refused. */
export const buyingPower = (acct, state) => equity(acct, state) - requirement(acct, state);

function applyFill(acct, ins, qty, price, state, why = 'trade') {
  const mult = ins.type === 'stock' ? 1 : MULT;
  const fee = ins.type === 'stock' ? 0 : Math.abs(qty) * PER_CONTRACT_FEE;
  acct.cash -= qty * mult * price + fee;
  const k = key(ins);
  const p = acct.positions[k] || (acct.positions[k] = { ins, qty: 0, cost: 0 });
  p.qty += qty; p.cost += qty * mult * price;
  if (Math.abs(p.qty) < 1e-9) delete acct.positions[k];
  acct.fills.push({ date: state.date, ins, qty, price, fee, why, mid: priceOf(state, ins).mid, bid: priceOf(state, ins).bid, ask: priceOf(state, ins).ask });
}

/**
 * Place an order now. order: { ins, qty (+ buy / − sell), limit? }.
 * Market orders fill at the ask / bid; beyond the displayed size (cfg.depth contracts) each further
 * block fills half a spread worse. A limit that crosses fills like a market order up to its price.
 * A limit inside the spread may fill at once at its own price: always at or past halfway from the mid
 * to the touch, otherwise with a chance of 35% at the mid rising toward the touch (decided by a hash
 * of the seed, date, option and side, so a Replay repeats it and re-sending cannot re-roll it).
 * Otherwise it rests.
 * Returns { ok, filled, price?, reason? }. Orders that would leave buying power below zero are refused.
 */
export function placeOrder(acct, state, order) {
  const q = priceOf(state, order.ins);
  const buy = order.qty > 0;
  const touch = buy ? q.ask : q.bid;
  const n = Math.abs(order.qty);
  let price;
  const crosses = order.limit === undefined || (buy ? order.limit >= touch : order.limit <= touch);
  if (crosses) {
    price = walkPrice(state, q, buy, n);
    if (order.limit !== undefined && (buy ? price > order.limit : price < order.limit)) price = order.limit;
  } else {
    const half = Math.max((q.ask - q.bid) / 2, 0.005);
    const a = buy ? (order.limit - q.mid) / half : (q.mid - order.limit) / half;
    const p = a >= 0.5 ? 1 : a >= 0 ? 0.35 + 1.3 * a : 0;
    // one draw per option per day: re-sending the same order cannot re-roll it; only a better price helps
    const draw = hash01(`${state.cfg.seed ?? 1}|${state.date}|${key(order.ins)}|${buy ? 'b' : 's'}`);
    if (draw < p) price = order.limit;
    else { acct.orders.push({ ...order, placed: state.date }); return { ok: true, filled: false }; }
  }
  const trial = structuredClone(acct);
  applyFill(trial, order.ins, order.qty, price, state);
  if (buyingPower(trial, state) < 0 && !reduces(acct, order)) return { ok: false, filled: false, reason: 'Not enough buying power for this order.' };
  applyFill(acct, order.ins, order.qty, price, state);
  return { ok: true, filled: true, price };
}

/**
 * The combined quote for a spread order (legs: [{ ins, qty }]), per unit of the spread: the price is
 * net per one spread (positive = you pay). bid/ask are the natural prices (every leg at its touch).
 */
export function comboQuote(state, legs) {
  let mid = 0, buyAt = 0, sellAt = 0;
  for (const l of legs) {
    const q = priceOf(state, l.ins);
    const m = l.ins.type === 'stock' ? 1 : MULT;
    mid += l.qty * q.mid * m / MULT;
    buyAt += l.qty * (l.qty > 0 ? q.ask : q.bid) * m / MULT;
    sellAt += l.qty * (l.qty > 0 ? q.bid : q.ask) * m / MULT;
  }
  return { mid, ask: buyAt, bid: sellAt };
}

/**
 * Place a spread order: every leg fills together or none does. combo: { legs: [{ ins, qty }], limit? }
 * where limit is the net price per spread (positive = debit you pay, negative = credit you receive).
 * Without a limit the legs fill at their touches (the natural price). With a limit, spreads fill near
 * the mid (the Course convention): at the mid half the time, surely at or past halfway to the natural
 * price (one draw per spread per day). Legs fill at their mids shifted by the same share of their
 * half-spreads.
 */
export function placeCombo(acct, state, combo) {
  const q = comboQuote(state, combo.legs);
  const half = Math.max((q.ask - q.mid), 0.005);
  let frac;
  if (combo.limit === undefined) frac = 1;
  else {
    const a = (combo.limit - q.mid) / half;
    if (a >= 1) frac = 1;
    else {
      const p = a >= 0.5 ? 1 : a >= 0 ? 0.5 + a : 0;
      const draw = hash01(`${state.cfg.seed ?? 1}|${state.date}|combo|${combo.legs.map((l) => `${key(l.ins)}:${l.qty}`).join(',')}`);
      if (draw >= p) { acct.orders.push({ ...combo, combo: true, placed: state.date }); return { ok: true, filled: false }; }
      frac = Math.max(a, -1);
    }
  }
  return fillCombo(acct, state, combo.legs, frac, 'spread');
}

/** Fill every leg at its mid shifted by `frac` of its half-spread (1 = natural price). */
function fillCombo(acct, state, legs, frac, why) {
  const prices = legs.map((l) => {
    const lq = priceOf(state, l.ins);
    const toward = l.qty > 0 ? lq.ask - lq.mid : lq.mid - lq.bid;
    return Math.round((lq.mid + Math.sign(l.qty) * frac * toward) * 100) / 100;
  });
  const trial = structuredClone(acct);
  legs.forEach((l, k) => applyFill(trial, l.ins, l.qty, prices[k], state, why));
  if (buyingPower(trial, state) < 0 && buyingPower(trial, state) < buyingPower(acct, state)) return { ok: false, filled: false, reason: 'Not enough buying power for this order.' };
  legs.forEach((l, k) => applyFill(acct, l.ins, l.qty, prices[k], state, why));
  const net = legs.reduce((a, l, k) => a + l.qty * prices[k] * (l.ins.type === 'stock' ? 0.01 : 1), 0);
  return { ok: true, filled: true, price: net, prices };
}

/** Average fill price for n contracts taking liquidity, walking the book past the displayed size. */
function walkPrice(state, q, buy, n) {
  const touch = buy ? q.ask : q.bid;
  const depth = state.cfg.depth;
  if (!depth || n <= depth) return touch;
  const step = Math.max((q.ask - q.bid) / 2, 0.01);
  let total = 0, left = n, level = 0;
  while (left > 0) { const take = Math.min(depth, left); total += take * Math.max(0, touch + (buy ? 1 : -1) * level * step); left -= take; level++; }
  return Math.round((total / n) * 100) / 100;
}
function reduces(acct, order) {
  const p = acct.positions[key(order.ins)];
  return p && Math.sign(p.qty) === -Math.sign(order.qty) && Math.abs(order.qty) <= Math.abs(p.qty);
}

/** Exercise long options now (American style). */
export function exercise(acct, state, ins, n) {
  const p = acct.positions[key(ins)];
  if (!p || p.qty < n) return { ok: false, reason: 'You do not hold that many.' };
  settleExercise(acct, state, ins, n, 'exercise');
  return { ok: true };
}

function settleExercise(acct, state, ins, n, why) {
  // n > 0: long exercised by us; n < 0: short assigned to us
  const k = key(ins);
  const p = acct.positions[k];
  const before = p.qty;
  p.qty -= n;
  p.cost *= before ? p.qty / before : 0;
  if (Math.abs(p.qty) < 1e-9) delete acct.positions[k];
  const shares = (ins.type === 'call' ? 1 : -1) * n * MULT;
  const st = acct.positions.stock || (acct.positions.stock = { ins: { type: 'stock' }, qty: 0, cost: 0 });
  st.qty += shares; st.cost += shares * ins.K;
  if (Math.abs(st.qty) < 1e-9) delete acct.positions.stock;
  acct.cash -= shares * ins.K;
  acct.events.push({ date: state.date, type: why, ins, n, shares, cash: -shares * ins.K });
}

/**
 * Advance the account from state `prev` to the next day's state `next` (consecutive path days).
 * Handles, in order: ex-dividend payments at the open, interest on cash, resting limit orders,
 * expiration at the close, and early assignment of short calls the night before an ex-date.
 */
export function advance(acct, prev, next) {
  const days = daysBetween(prev.date, next.date);
  // interest on cash (and charge on negative cash), calendar days
  acct.cash *= Math.exp(RATE * days / 365);
  // dividends at the open of the ex-date
  for (const e of (next.cfg.events || []).filter((x) => x.type === 'exdiv' && x.date > prev.date && x.date <= next.date)) {
    const st = acct.positions.stock;
    if (st) { acct.cash += st.qty * e.amount; acct.events.push({ date: next.date, type: 'dividend', amount: st.qty * e.amount }); }
  }
  // a margin call left unmet: the broker closes positions at this close, at the bid and ask
  if (acct.marginCall) {
    if (buyingPower(acct, next) < 0) liquidate(acct, next);
    acct.marginCall = null;
  }
  // resting limit orders
  const resting = acct.orders; acct.orders = [];
  for (const o of resting) {
    if (o.combo) {
      const q = comboQuote(next, o.legs);
      const half = Math.max(q.ask - q.mid, 0.005);
      if (o.limit >= q.mid + 0.3 * half) {
        const r = fillCombo(acct, next, o.legs, Math.max(-1, Math.min(1, (o.limit - q.mid) / half)), 'limit');
        if (!r.filled) acct.orders.push(o);
      } else acct.orders.push(o);
      continue;
    }
    const q = priceOf(next, o.ins);
    const fillAt = o.qty > 0 ? q.mid + 0.3 * (q.ask - q.mid) : q.mid - 0.3 * (q.mid - q.bid);
    if (o.qty > 0 ? o.limit >= fillAt : o.limit <= fillAt) applyFill(acct, o.ins, o.qty, o.limit, next, 'limit');
    else acct.orders.push(o);
  }
  // expiration at the close of the expiry date
  for (const p of Object.values({ ...acct.positions })) {
    if (p.ins.type === 'stock' || p.ins.expiry !== next.date) continue;
    const itm = p.ins.type === 'call' ? next.S - p.ins.K : p.ins.K - next.S;
    if (itm >= 0.01) settleExercise(acct, next, p.ins, p.qty, p.qty > 0 ? 'exercise' : 'assignment');
    else { delete acct.positions[key(p.ins)]; acct.events.push({ date: next.date, type: 'expired', ins: p.ins, n: p.qty }); }
  }
  // early assignment the night before an ex-date: short calls whose holders gain by exercising
  const exTomorrow = (next.cfg.events || []).filter((x) => x.type === 'exdiv' && tradingDays(addDays(next.date, 1), x.date).length === 1 && x.date > next.date);
  for (const e of exTomorrow) {
    for (const p of Object.values({ ...acct.positions })) {
      if (p.ins.type !== 'call' || p.qty >= 0 || p.ins.expiry < e.date) continue;
      if (shouldExerciseForDividend(next, p.ins, e)) settleExercise(acct, next, p.ins, p.qty, 'early assignment');
    }
  }
  // margin call when equity no longer covers the requirement
  const bp = buyingPower(acct, next);
  if (bp < -0.005) { acct.marginCall = { date: next.date, amount: -bp }; acct.events.push({ date: next.date, type: 'margin call', amount: -bp }); }
}

/** Forced liquidation: close whole positions, largest margin relief first, until buying power is back. */
function liquidate(acct, state) {
  let guard = 20;
  while (buyingPower(acct, state) < 0 && Object.keys(acct.positions).length && guard--) {
    const req0 = requirement(acct, state);
    let best = null;
    for (const p of Object.values(acct.positions)) {
      const trial = structuredClone(acct);
      const q = priceOf(state, p.ins);
      applyFill(trial, p.ins, -p.qty, p.qty > 0 ? q.bid : q.ask, state);
      const relief = req0 - requirement(trial, state);
      if (!best || relief > best.relief) best = { p, relief, price: p.qty > 0 ? q.bid : q.ask };
    }
    const { p, price } = best;
    const qty = -p.qty;
    applyFill(acct, p.ins, qty, price, state, 'forced');
    acct.events.push({ date: state.date, type: 'forced close', ins: p.ins, n: qty, price });
  }
}

/** A call holder exercises before the ex-date when the dividend exceeds the call's time value after it. */
export function shouldExerciseForDividend(state, ins, ex) {
  const S1 = state.S - ex.amount;
  if (S1 <= ins.K) return false;
  const T = Math.max(daysBetween(ex.date, ins.expiry), 0.5) / 365;
  const sigma = impliedVol(state, ins.K, ins.expiry);
  const put = bs.price({ S: S1, K: ins.K, T, r: RATE, q: 0, sigma, type: 'put' });
  const carry = ins.K * (1 - Math.exp(-RATE * T));
  return ex.amount > put + carry;
}

/** Worst loss at expiration of the option and stock positions, over prices from 0 to 3× spot (Infinity if unbounded). */
export function worstCase(acct, state) {
  const pos = Object.values(acct.positions);
  const value = (S) => pos.reduce((a, p) => a + (p.ins.type === 'stock' ? p.qty * S : p.qty * MULT * Math.max(p.ins.type === 'call' ? S - p.ins.K : p.ins.K - S, 0)), 0);
  const slope = pos.reduce((a, p) => a + (p.ins.type === 'stock' ? p.qty : p.ins.type === 'call' ? p.qty * MULT : 0), 0);
  const v0 = marketValue(acct, state);
  if (slope < -1e-9) return Infinity;
  const grid = [0, ...pos.filter((p) => p.ins.K).map((p) => p.ins.K), state.S * 3];
  return Math.max(0, ...grid.map((S) => v0 - value(S)));
}

/** Position Greeks (dollar delta in shares, gamma per $1, theta $/day, vega $/vol point). */
export function positionGreeks(acct, state) {
  const g = { delta: 0, gamma: 0, theta: 0, vega: 0 };
  for (const p of Object.values(acct.positions)) {
    if (p.ins.type === 'stock') { g.delta += p.qty; continue; }
    const q = quote(state, p.ins.K, p.ins.expiry, p.ins.type);
    g.delta += p.qty * MULT * q.delta; g.gamma += p.qty * MULT * q.gamma; g.theta += p.qty * MULT * q.theta; g.vega += p.qty * MULT * q.vega;
  }
  return g;
}

// ---------- running a Mission's decisions on another path (Replay) ----------
/**
 * Replay a log of decisions ([{ day: index, action: { kind: 'order'|'exercise', ... } }]) on a new path.
 * Market orders fill at that path's quotes; limits rest as before. Returns the final equity change.
 */
export function replayDecisions(pathCfg, startAccount, log, seed) {
  const path = generatePath({ ...pathCfg, seed });
  const acct = structuredClone(startAccount);
  let prev = stateAt(path, 0);
  const start = equity(acct, prev);
  const startDate = prev.date;
  const byDay = new Map();
  for (const d of log) { if (!byDay.has(d.day)) byDay.set(d.day, []); byDay.get(d.day).push(d.action); }
  for (let i = 0; i < path.days.length; i++) {
    const st = stateAt(path, i);
    if (i > 0) advance(acct, prev, st);
    for (const a of byDay.get(i) || []) {
      if (a.kind === 'order') placeOrder(acct, st, a.order);
      if (a.kind === 'combo') placeCombo(acct, st, a.combo);
      if (a.kind === 'cancel') acct.orders = [];
      if (a.kind === 'exercise') exercise(acct, st, a.ins, a.n);
    }
    prev = st;
  }
  // measured against simply holding the starting equity in cash at the risk-free rate
  return equity(acct, prev) - start * Math.exp(RATE * daysBetween(startDate, prev.date) / 365);
}

/** P&L of an account against holding its starting equity in cash. */
export function pnlVsCash(acct, state, startEquity, startDate) {
  return equity(acct, state) - startEquity * Math.exp(RATE * daysBetween(startDate, state.date) / 365);
}
