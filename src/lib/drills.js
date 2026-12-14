// Drills: fast, timed questions with one right answer, repeated until the mechanic is automatic.
// Pure and deterministic: the same (type, seed, level) always gives the same Drill. Every answer is
// computed with the Course library. The adaptive picker and the record functions never mutate
// their inputs, and the record stays small because it is saved to the Learner's account.

import { rng, normals } from './sim.js';
import * as bs from './bs.js';
import * as payoff from './payoff.js';
import { ACME, RATE, smileIV } from './market.js';
import { cdf, pdf } from './normal.js';
import { usd, num, int } from './fmt.js';

export const DRILL_TYPES = Object.freeze([
  { id: 'price', title: 'Price an option', module: 'core-04', lesson: 'core-04-black-scholes' },
  { id: 'delta', title: 'Option delta', module: 'core-05', lesson: 'core-05-delta' },
  { id: 'net-delta', title: 'Net delta of a position', module: 'core-05', lesson: 'core-05-position-greeks' },
  { id: 'breakeven', title: 'Break-even at expiration', module: 'core-03', lesson: 'core-03-combining-legs' },
  { id: 'max-pl', title: 'Max profit and max loss', module: 'core-10', lesson: 'core-10-debit-spreads' },
  { id: 'expected-move', title: 'Expected move', module: 'core-06', lesson: 'core-06-iv-rank-and-expected-move' },
  { id: 'theta', title: 'Theta of an at-the-money option', module: 'core-05', lesson: 'core-05-theta' },
  { id: 'parity-side', title: 'Put-call parity: the rich side', module: 'core-04', lesson: 'core-04-conversions-and-reversals' },
  { id: 'parity-profit', title: 'Put-call parity: the profit', module: 'core-04', lesson: 'core-04-put-call-parity' },
  { id: 'chain-arb', title: 'Spot the arbitrage in a chain', module: 'advanced-04', lesson: 'advanced-04-no-arbitrage' },
  { id: 'early-exercise', title: 'Exercise before the dividend', module: 'core-07', lesson: 'core-07-early-exercise' },
  { id: 'margin', title: 'Naked short put margin', module: 'core-08', lesson: 'core-08-option-margin' },
  { id: 'assignment', title: 'After exercise and assignment', module: 'core-07', lesson: 'core-07-assignment' },
]);
const TYPE = Object.fromEntries(DRILL_TYPES.map((t) => [t.id, t]));
export const typeById = (id) => TYPE[id];

// ---------- seeded helpers ----------
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return h >>> 0;
}
function makeR(key) {
  const h = hashStr(key);
  const u = rng(h);
  const z = normals((h ^ 0x9e3779b9) >>> 0);
  return {
    u, z,
    between: (a, b) => a + (b - a) * u(),
    int: (a, b) => a + Math.floor(u() * (b - a + 1)),
    pick: (arr) => arr[Math.floor(u() * arr.length)],
    chance: (p) => u() < p,
  };
}
function shuffle(R, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R.u() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const cents = (p) => Math.round(p * 100) / 100;
const tick05 = (p) => Math.max(0.05, Math.round(p * 20) / 20);
const kStr = (K) => (Number.isInteger(K) ? String(K) : K.toFixed(1));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const word = (n) => WORDS[n] ?? String(n);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const spotLine = (S) => (S === 100 ? 'ACME is at $100.00' : `The stock is at ${usd(S)}`);
const nameOf = (S) => (S === 100 ? 'ACME' : 'the stock');

/** Level 0 uses the Course's ACME facts; higher levels widen the ranges. */
function spotFor(R, L) {
  if (L <= 1) return 100;
  if (L <= 3) return 5 * R.int(16, 26);
  return Math.round(clamp(100 * Math.exp(0.45 * R.z()), 30, 300));
}
function stepFor(S) { return S < 30 ? 1 : S < 60 ? 2.5 : 5; }
function atmStrike(S) { const st = stepFor(S); return Math.round(S / st) * st; }
function ivFor(R, L) {
  if (L === 0) return 0.30;
  if (L === 1) return R.pick([0.25, 0.30, 0.35]);
  if (L <= 3) return R.int(4, 10) * 0.05;
  return R.int(3, 16) * 0.05;
}
function daysFor(R, L) {
  if (L === 0) return 30;
  if (L === 1) return R.pick([9, 30, 58]);
  if (L <= 3) return R.pick([9, 30, 58, 121]);
  return R.int(3, 365);
}
function strikeNear(R, S, maxSteps) {
  const st = stepFor(S);
  for (;;) { const K = atmStrike(S) + R.int(-maxSteps, maxSteps) * st; if (K > 0) return K; }
}
/** Premium as the chain would show it (ACME smile and dividend yield, never below intrinsic). */
function chainPrem(S, K, days, type) {
  const T = days / 365;
  const sigma = smileIV({ ...ACME, spot: S }, K, T);
  return Math.max(bs.price({ S, K, T, r: RATE, q: ACME.q, sigma, type }), bs.intrinsic({ S, K, type }));
}

const tolFactor = (L) => 1 - 0.07 * L;        // level 5 allows 65% of the level-0 error
const timeFor = (base, L) => Math.round(base * (1 - 0.08 * L));

function make(typeId, L, o) {
  const { time, ...rest } = o;
  const t = TYPE[typeId];
  return {
    type: typeId, level: L, kind: 'number', unit: '$', dp: 2, tolerance: {}, working: [],
    module: t.module, lesson: t.lesson, ...rest, timeLimit: timeFor(time, L),
  };
}

/** Black-Scholes working lines (r and q as given). */
function bsLines(o, days) {
  const { S, K, T, r, q = 0, sigma, type } = o;
  const { d1, d2 } = bs.d1d2(o);
  const sq = Math.sqrt(T), disc = Math.exp(-r * T);
  const p = bs.price(o);
  const lines = [
    `T = ${days}/365 = ${num(T, 4)} years; σ√T = ${num(sigma, 2)} × ${num(sq, 4)} = ${num(sigma * sq, 4)}.`,
    `d1 = [ln(S/K) + (r${q ? ' − q' : ''} + σ²/2)·T] ÷ σ√T = [ln(${num(S, 2)}/${kStr(K)}) + (${num(r - q, 2)} + ${num(sigma * sigma / 2, 4)}) × ${num(T, 4)}] ÷ ${num(sigma * sq, 4)} = ${num(d1, 3)}.`,
    `d2 = d1 − σ√T = ${num(d2, 3)}.`,
  ];
  const price = type === 'call'
    ? `Call = S·N(d1) − K·e^(−rT)·N(d2) = ${num(S, 2)} × ${num(cdf(d1), 4)} − ${kStr(K)} × ${num(disc, 4)} × ${num(cdf(d2), 4)} = ${usd(p)}.`
    : `Put = K·e^(−rT)·N(−d2) − S·N(−d1) = ${kStr(K)} × ${num(disc, 4)} × ${num(cdf(-d2), 4)} − ${num(S, 2)} × ${num(cdf(-d1), 4)} = ${usd(p)}.`;
  return { lines, price, d1, d2, p };
}

// ---------- generators ----------
const GEN = {};

GEN.price = (R, L) => {
  let S, K, days, sigma, type, p;
  for (let i = 0; i < 80; i++) {
    S = spotFor(R, L); days = daysFor(R, L); sigma = ivFor(R, L); type = R.chance(0.5) ? 'call' : 'put';
    K = strikeNear(R, S, L === 0 ? 1 : 1 + L);
    p = bs.price({ S, K, T: days / 365, r: RATE, q: 0, sigma, type });
    if (p >= 0.25) break;
  }
  const T = days / 365;
  const o = { S, K, T, r: RATE, q: 0, sigma, type };
  const w = bsLines(o, days);
  const intr = bs.intrinsic(o);
  const working = [...w.lines, w.price];
  if (Math.abs(K - S) / S <= 0.03) working.push(`Shortcut: at the money an option is worth about 0.4 × S × σ × √T = 0.4 × ${num(S, 2)} × ${num(sigma, 2)} × ${num(Math.sqrt(T), 4)} = ${usd(0.4 * S * sigma * Math.sqrt(T))}.`);
  working.push(intr > 0 ? `Intrinsic value ${usd(intr)}; time value ${usd(p - intr)}.` : `Out of the money: all ${usd(p)} is time value.`);
  const other = bs.price({ ...o, type: type === 'call' ? 'put' : 'call' });
  const traps = [{ value: other, name: `That is the ${type === 'call' ? 'put' : 'call'} price at this strike, not the ${type}.` }];
  if (intr > 0) traps.push({ value: intr, name: 'That is the intrinsic value only; the option also has time value.' });
  return make('price', L, {
    prompt: `${spotLine(S)}. Price the ${days}-day ${kStr(K)} ${type}: implied vol ${num(sigma * 100, 0)}%, rate 4%, no dividend (q = 0). Answer per share.`,
    answer: p, tolerance: { rel: 0.10 * tolFactor(L), abs: 0.05 }, working, traps, time: 45,
  });
};

GEN.delta = (R, L) => {
  const S = spotFor(R, L), days = daysFor(R, L), sigma = ivFor(R, L), type = R.chance(0.5) ? 'call' : 'put';
  const K = strikeNear(R, S, 2 + L);
  const T = days / 365;
  const o = { S, K, T, r: RATE, q: 0, sigma, type };
  const g = bs.greeks(o);
  const w = bsLines(o, days);
  const working = [...w.lines, type === 'call'
    ? `Call delta = N(d1) = N(${num(w.d1, 3)}) = ${num(g.delta, 3)}.`
    : `Put delta = N(d1) − 1 = ${num(cdf(w.d1), 3)} − 1 = ${num(g.delta, 3)}.`];
  working.push(type === 'call' ? 'A call\'s delta runs from 0 (far out of the money) to 1 (deep in the money).' : 'A put\'s delta runs from 0 (far out of the money) to −1 (deep in the money).');
  const traps = [
    { value: -g.delta, name: `Wrong sign: a ${type}'s delta is ${type === 'call' ? 'positive' : 'negative'}.` },
    { value: type === 'call' ? g.delta - 1 : g.delta + 1, name: `That is the ${type === 'call' ? 'put' : 'call'}'s delta at this strike.` },
  ];
  return make('delta', L, {
    prompt: `${spotLine(S)}. What is the delta of the ${days}-day ${kStr(K)} ${type}? Implied vol ${num(sigma * 100, 0)}%, rate 4%, no dividend. Answer per share, with its sign.`,
    answer: g.delta, unit: '', dp: 2, tolerance: { abs: 0.05 * tolFactor(L) }, working, traps, time: 30,
  });
};

GEN['net-delta'] = (R, L) => {
  const S = spotFor(R, L);
  const nLegs = L <= 1 ? 2 : L <= 3 ? R.int(2, 3) : R.int(2, 4);
  const legs = [];
  const used = new Set();
  if (R.chance(0.7)) {
    const sh = (L <= 3 ? 100 * R.int(1, 5) : 50 * R.int(1, 12)) * (R.chance(0.7) ? 1 : -1);
    legs.push({ kind: 'stock', qty: sh, delta: 1 });
  }
  let guard = 0;
  while (legs.length < nLegs && guard++ < 200) {
    const type = R.chance(0.5) ? 'call' : 'put';
    const days = daysFor(R, Math.min(L, 3));
    const K = strikeNear(R, S, 2 + Math.floor(L / 2));
    const key = `${type}${K}${days}`;
    if (used.has(key)) continue;
    used.add(key);
    const qty = R.int(1, L <= 1 ? 2 : 2 + L) * (R.chance(0.5) ? 1 : -1);
    const T = days / 365;
    const sigma = smileIV({ ...ACME, spot: S }, K, T);
    const delta = cents(bs.greeks({ S, K, T, r: RATE, q: ACME.q, sigma, type }).delta) || 0;
    legs.push({ kind: type, qty, K, days, delta });
  }
  const contrib = (l) => (l.kind === 'stock' ? l.qty : l.qty * 100 * l.delta);
  const answer = legs.reduce((a, l) => a + contrib(l), 0);
  const stock = legs.find((l) => l.kind === 'stock');
  const opts = legs.filter((l) => l.kind !== 'stock');
  const label = (l) => (l.kind === 'stock' ? 'Stock' : `${l.days}-day ${kStr(l.K)} ${l.kind}`);
  const qtyLabel = (l) => (l.kind === 'stock'
    ? `${l.qty > 0 ? 'Long' : 'Short'} ${int(Math.abs(l.qty))} shares`
    : `${l.qty > 0 ? 'Long' : 'Short'} ${plural(Math.abs(l.qty), 'contract')}`);
  const working = ['Each option contract is 100 × its delta per share; each share is 1 delta.'];
  for (const l of legs) {
    working.push(l.kind === 'stock'
      ? `Stock: ${num(l.qty, 0)} shares.`
      : `${label(l)}: ${num(l.qty, 0)} × 100 × ${num(l.delta, 2)} = ${num(contrib(l), 0)}.`);
  }
  working.push(`Net delta = ${legs.map((l) => num(contrib(l), 0)).join(' + ').replace(/\+ −/g, '− ')} = ${num(answer, 0)} shares.`);
  const traps = [{ value: (stock ? stock.qty : 0) + opts.reduce((a, l) => a + l.qty * l.delta, 0), name: 'Forgot the multiplier: each contract is 100 shares.' }];
  if (stock) traps.push({ value: answer - stock.qty, name: 'Left out the stock leg.' });
  if (opts.some((l) => l.qty < 0)) traps.push({ value: (stock ? stock.qty : 0) + opts.reduce((a, l) => a + Math.abs(l.qty) * 100 * l.delta, 0), name: 'Treated the short options as long: a short leg flips the sign of its delta.' });
  return make('net-delta', L, {
    prompt: `${spotLine(S)}. What is the net delta of this position, in shares?`,
    table: { head: ['Leg', 'Position', 'Delta per share'], rows: legs.map((l) => [label(l), qtyLabel(l), num(l.delta, 2)]) },
    answer, unit: 'shares', dp: 0, tolerance: { rel: 0.10 * tolFactor(L), abs: 5 }, working, traps, time: 45,
  });
};

const BE_STRUCTS = [
  ['long-call', 'long-put'],
  ['short-call', 'short-put'],
  ['bull-call', 'bear-put', 'bull-put', 'bear-call'],
  ['long-straddle', 'short-straddle', 'long-strangle', 'short-strangle'],
];
GEN.breakeven = (R, L) => {
  const pool = BE_STRUCTS.slice(0, L === 0 ? 1 : L === 1 ? 2 : L === 2 ? 3 : 4).flat();
  for (let tries = 0; ; tries++) {
    const st0 = R.pick(pool);
    const S = spotFor(R, L), st = stepFor(S), days = daysFor(R, Math.min(L, 3));
    const atm = atmStrike(S);
    const pr = (K, type) => tick05(chainPrem(S, K, days, type));
    const leg = (kind, qty, strike) => ({ kind, qty, strike, premium: pr(strike, kind) });
    const verb = (q) => (q > 0 ? 'buy' : 'sell');
    let legs, working = [], traps = [], lesson, nBe = 1;
    if (/^(long|short)-(call|put)$/.test(st0)) {
      const [side, type] = st0.split('-');
      const K = strikeNear(R, S, 1 + L);
      legs = [leg(type, side === 'long' ? 1 : -1, K)];
      const p = legs[0].premium;
      const be = type === 'call' ? K + p : K - p;
      working.push(type === 'call' ? `Call break-even = strike + premium = ${kStr(K)} + ${num(p, 2)} = ${usd(be)}.` : `Put break-even = strike − premium = ${kStr(K)} − ${num(p, 2)} = ${usd(be)}.`);
      if (side === 'short') working.push('The seller breaks even at the same price: beyond it the seller\'s loss starts.');
      traps.push({ value: type === 'call' ? K - p : K + p, name: type === 'call' ? 'Subtracted the premium: a call breaks even above its strike.' : 'Added the premium: a put breaks even below its strike.' });
      lesson = side === 'long' ? 'core-03-long-call-and-long-put' : 'core-03-short-call-and-short-put';
    } else if (['bull-call', 'bear-put', 'bull-put', 'bear-call'].includes(st0)) {
      const w = st * (L <= 2 ? R.int(1, 2) : R.int(1, 3));
      const K1 = strikeNear(R, S, 1 + Math.floor(L / 2)), K2 = K1 + w;
      if (st0 === 'bull-call') legs = [leg('call', 1, K1), leg('call', -1, K2)];
      if (st0 === 'bear-call') legs = [leg('call', -1, K1), leg('call', 1, K2)];
      if (st0 === 'bull-put') legs = [leg('put', -1, K2), leg('put', 1, K1)];
      if (st0 === 'bear-put') legs = [leg('put', 1, K2), leg('put', -1, K1)];
      const debit = cents(legs.reduce((a, l) => a + l.qty * l.premium, 0));
      const type = legs[0].kind;
      const long = legs.find((l) => l.qty > 0), short = legs.find((l) => l.qty < 0);
      if (Math.abs(debit) < 0.05 || Math.abs(debit) >= w - 0.05) { if (tries < 100) continue; }
      if (debit > 0) {
        const be = type === 'call' ? long.strike + debit : long.strike - debit;
        working.push(`Net debit = ${num(long.premium, 2)} − ${num(short.premium, 2)} = ${usd(debit)}.`);
        working.push(type === 'call' ? `Break-even = long strike + debit = ${kStr(long.strike)} + ${num(debit, 2)} = ${usd(be)}.` : `Break-even = long strike − debit = ${kStr(long.strike)} − ${num(debit, 2)} = ${usd(be)}.`);
        traps.push({ value: type === 'call' ? long.strike + long.premium : long.strike - long.premium, name: 'Used the long leg\'s premium alone; use the net debit.' });
        lesson = 'core-10-debit-spreads';
      } else {
        const cr = -debit;
        const be = type === 'call' ? short.strike + cr : short.strike - cr;
        working.push(`Net credit = ${num(short.premium, 2)} − ${num(long.premium, 2)} = ${usd(cr)}.`);
        working.push(type === 'call' ? `Break-even = short strike + credit = ${kStr(short.strike)} + ${num(cr, 2)} = ${usd(be)}.` : `Break-even = short strike − credit = ${kStr(short.strike)} − ${num(cr, 2)} = ${usd(be)}.`);
        traps.push({ value: type === 'call' ? short.strike + short.premium : short.strike - short.premium, name: 'Used the short leg\'s premium alone; use the net credit.' });
        lesson = 'core-10-credit-spreads';
      }
    } else {
      const [side, kind] = st0.split('-');
      const q = side === 'long' ? 1 : -1;
      nBe = 2;
      let Kp = atm, Kc = atm;
      if (kind === 'strangle') { Kp = atm - st * R.int(1, 2); Kc = atm + st * R.int(1, 2); }
      legs = [leg('put', q, Kp), leg('call', q, Kc)];
      const tot = cents(legs[0].premium + legs[1].premium);
      working.push(`Total premium = put ${num(legs[0].premium, 2)} + call ${num(legs[1].premium, 2)} = ${usd(tot)}.`);
      working.push(`Lower break-even = ${kind === 'strangle' ? 'put strike' : 'strike'} − total = ${kStr(Kp)} − ${num(tot, 2)} = ${usd(Kp - tot)}.`);
      working.push(`Upper break-even = ${kind === 'strangle' ? 'call strike' : 'strike'} + total = ${kStr(Kc)} + ${num(tot, 2)} = ${usd(Kc + tot)}.`);
      lesson = kind === 'straddle' ? 'core-11-straddle' : 'core-11-strangle';
    }
    const bes = payoff.breakevens(legs).sort((a, b) => a - b);
    if (bes.length !== nBe && tries < 100) continue;
    let ask = '', answer = bes[0];
    if (nBe === 2) {
      ask = R.chance(0.5) ? 'lower' : 'upper';
      answer = ask === 'lower' ? bes[0] : bes[1];
      const [p, c] = legs;
      traps.push({ value: ask === 'lower' ? p.strike - p.premium : c.strike + c.premium, name: 'Used one premium; both legs\' premiums count.' });
      traps.push({ value: ask === 'lower' ? bes[1] : bes[0], name: `That is the ${ask === 'lower' ? 'upper' : 'lower'} break-even.` });
    }
    const desc = legs.map((l) => `${verb(l.qty)} the ${kStr(l.strike)} ${l.kind} for ${usd(l.premium)}`).join(' and ');
    return make('breakeven', L, {
      prompt: `${spotLine(S)}. You ${desc}, all ${days}-day options. Where is the ${ask ? ask + ' ' : ''}break-even at expiration?`,
      table: { head: ['Leg', 'Strike', 'Premium'], rows: legs.map((l) => [`${l.qty > 0 ? 'Buy' : 'Sell'} 1 ${l.kind}`, kStr(l.strike), usd(l.premium)]) },
      answer, tolerance: { abs: 0.25 * tolFactor(L) }, working, traps, lesson, time: 30,
    });
  }
};

GEN['max-pl'] = (R, L) => {
  const pool = L === 0 ? ['bull-call', 'bear-put', 'bull-put', 'bear-call'] : ['bull-call', 'bear-put', 'bull-put', 'bear-call', 'condor', 'condor'];
  for (let tries = 0; ; tries++) {
    const s0 = R.pick(pool);
    const S = spotFor(R, L), st = stepFor(S), days = daysFor(R, Math.min(L, 3)), atm = atmStrike(S);
    const n = L <= 2 ? 1 : L === 3 ? R.int(1, 3) : R.int(1, 5);
    const pr = (K, type) => tick05(chainPrem(S, K, days, type));
    const leg = (kind, qty, strike) => ({ kind, qty: qty * n, strike, premium: pr(strike, kind) });
    let legs, lesson = 'core-10-debit-spreads';
    const working = [];
    let widthMax;
    if (s0 === 'condor') {
      const w1 = st * (L >= 4 ? R.int(1, 3) : R.int(1, 2));
      const w2 = L >= 4 ? st * R.int(1, 3) : w1;
      const Kps = atm - st * R.int(1, 2), Kcs = atm + st * R.int(1, 2);
      legs = [leg('put', 1, Kps - w1), leg('put', -1, Kps), leg('call', -1, Kcs), leg('call', 1, Kcs + w2)];
      const credit = cents(legs[1].premium - legs[0].premium + legs[2].premium - legs[3].premium);
      widthMax = Math.max(w1, w2);
      working.push(`Credit = (${num(legs[1].premium, 2)} − ${num(legs[0].premium, 2)}) + (${num(legs[2].premium, 2)} − ${num(legs[3].premium, 2)}) = ${usd(credit)} per share.`);
      working.push(`Max profit = credit × 100${n > 1 ? ` × ${n}` : ''} = ${usd(credit * 100 * n, 0)} (ACME finishes between the short strikes).`);
      working.push(`Max loss = (${w1 === w2 ? 'wing width' : 'wider wing'} ${num(widthMax, 2)} − credit ${num(credit, 2)}) × 100${n > 1 ? ` × ${n}` : ''} = ${usd((widthMax - credit) * 100 * n, 0)}.`);
      lesson = 'core-11-iron-condor';
      if (credit <= 0.05 && tries < 100) continue;
    } else {
      const w = st * (L <= 1 ? 1 : L <= 3 ? R.int(1, 2) : R.int(1, 4));
      widthMax = w;
      const K1 = strikeNear(R, S, 1 + Math.floor(L / 2)), K2 = K1 + w;
      if (s0 === 'bull-call') legs = [leg('call', 1, K1), leg('call', -1, K2)];
      if (s0 === 'bear-call') legs = [leg('call', -1, K1), leg('call', 1, K2)];
      if (s0 === 'bull-put') legs = [leg('put', -1, K2), leg('put', 1, K1)];
      if (s0 === 'bear-put') legs = [leg('put', 1, K2), leg('put', -1, K1)];
      const long = legs.find((l) => l.qty > 0), short = legs.find((l) => l.qty < 0);
      const debit = cents(long.premium - short.premium);
      if ((Math.abs(debit) < 0.05 || Math.abs(debit) > w - 0.05) && tries < 100) continue;
      const m = `× 100${n > 1 ? ` × ${n}` : ''}`;
      if (debit > 0) {
        working.push(`Net debit = ${num(long.premium, 2)} − ${num(short.premium, 2)} = ${usd(debit)} per share.`);
        working.push(`Max loss = debit ${m} = ${usd(debit * 100 * n, 0)}.`);
        working.push(`Max profit = (width ${num(w, 2)} − debit ${num(debit, 2)}) ${m} = ${usd((w - debit) * 100 * n, 0)}.`);
      } else {
        const cr = -debit;
        working.push(`Net credit = ${num(short.premium, 2)} − ${num(long.premium, 2)} = ${usd(cr)} per share.`);
        working.push(`Max profit = credit ${m} = ${usd(cr * 100 * n, 0)}.`);
        working.push(`Max loss = (width ${num(w, 2)} − credit ${num(cr, 2)}) ${m} = ${usd((w - cr) * 100 * n, 0)}.`);
        lesson = 'core-10-credit-spreads';
      }
    }
    const ex = payoff.extremes(legs);
    if (!(Number.isFinite(ex.maxProfit) && Number.isFinite(ex.maxLoss) && ex.maxProfit > 0 && ex.maxLoss < 0)) { if (tries < 100) continue; }
    const ask = R.chance(0.5) ? 'profit' : 'loss';
    const answer = Math.round((ask === 'profit' ? ex.maxProfit : -ex.maxLoss) * 100) / 100;
    const traps = [{ value: answer / (100 * n), name: 'Gave the per-share figure; multiply by 100 shares per contract.' }];
    if (n > 1) traps.push({ value: answer / n, name: `Counted one contract; the position has ${n}.` });
    traps.push({ value: widthMax * 100 * n, name: 'Used the strike width alone; the premium paid or received changes it.' });
    const name = s0 === 'condor' ? 'iron condor' : { 'bull-call': 'bull call spread', 'bear-put': 'bear put spread', 'bull-put': 'bull put spread', 'bear-call': 'bear call spread' }[s0];
    return make('max-pl', L, {
      prompt: `${spotLine(S)}. You open ${word(n)} ${name}${n > 1 ? 's' : ''} at these prices, all ${days}-day options. What is the maximum ${ask} at expiration for the whole position, in dollars?`,
      table: { head: ['Leg', 'Strike', 'Premium'], rows: legs.map((l) => [`${l.qty > 0 ? 'Buy' : 'Sell'} ${plural(Math.abs(l.qty), l.kind)}`, kStr(l.strike), usd(l.premium)]) },
      answer, dp: 0, signFree: true, tolerance: { abs: 1 }, working, traps, lesson, time: 40,
    });
  }
};

GEN['expected-move'] = (R, L) => {
  const S = spotFor(R, L), sigma = ivFor(R, L);
  const days = L <= 1 ? daysFor(R, L) : R.int(2, 365);
  const T = days / 365, sq = Math.sqrt(T);
  const fromStraddle = L >= 1 && R.chance(0.5);
  if (!fromStraddle) {
    const answer = S * sigma * sq;
    return make('expected-move', L, {
      prompt: `${spotLine(S)} with implied vol ${num(sigma * 100, 0)}%. What is the one-standard-deviation move over the next ${days} days, in dollars?`,
      answer, tolerance: { rel: 0.10 * tolFactor(L) }, time: 30,
      working: [
        `1-sd move = S × σ × √(days/365) = ${num(S, 2)} × ${num(sigma, 2)} × √(${days}/365) = ${num(S, 2)} × ${num(sigma, 2)} × ${num(sq, 4)} = ${usd(answer)}.`,
        `Range: ${usd(S - answer)} to ${usd(S + answer)}, about two chances in three.`,
      ],
      traps: [
        { value: S * sigma * T, name: 'Scaled by days/365 without the square root; moves grow with the square root of time.' },
        { value: S * sigma, name: 'That is the one-year move; scale it by √(days/365).' },
      ],
    });
  }
  const K = atmStrike(S);
  const o = { S, K, T, r: RATE, q: 0, sigma };
  const straddle = cents(bs.price({ ...o, type: 'call' }) + bs.price({ ...o, type: 'put' }));
  const answer = straddle / 0.8;
  return make('expected-move', L, {
    prompt: `${spotLine(S)}. The ${days}-day at-the-money ${kStr(K)} straddle costs ${usd(straddle)}. What one-standard-deviation move by expiration does that price imply, in dollars?`,
    answer, tolerance: { rel: 0.10 * tolFactor(L) }, time: 30,
    working: [
      'An at-the-money straddle pays the distance from the strike, so it prices the average move: about 0.8 of one standard deviation (√(2/π) ≈ 0.80).',
      `1-sd move ≈ straddle ÷ 0.8 = ${num(straddle, 2)} ÷ 0.8 = ${usd(answer)}.`,
      `Check: the implied vol behind this straddle is ${num(sigma * 100, 0)}%, and S × σ × √T = ${usd(S * sigma * sq)}.`,
    ],
    traps: [
      { value: straddle, name: 'That is the straddle price, the average move; one standard deviation is about 1.25 times it.' },
      { value: straddle * 0.8, name: 'Multiplied by 0.8; divide: the straddle is the smaller number.' },
    ],
  });
};

GEN.theta = (R, L) => {
  const S = spotFor(R, L), K = atmStrike(S), sigma = ivFor(R, L), type = R.chance(0.5) ? 'call' : 'put';
  const days = L === 0 ? 30 : L === 1 ? R.pick([9, 30, 58]) : L <= 3 ? R.int(7, 121) : R.int(5, 180);
  const T = days / 365, sq = Math.sqrt(T);
  const o = { S, K, T, r: RATE, q: 0, sigma, type };
  const g = bs.greeks(o);
  const answer = g.theta * 100;
  const v = 0.4 * S * sigma * sq;
  const volPart = -S * pdf(g.d1) * sigma / (2 * sq) / 365;
  const ratePart = g.theta - volPart;
  return make('theta', L, {
    prompt: `${spotLine(S)}. You own one ${days}-day ${kStr(K)} ${type}: implied vol ${num(sigma * 100, 0)}%, rate 4%, no dividend. How many dollars a day does time decay take from it, per contract?`,
    answer, signFree: true, tolerance: { rel: Math.max(0.12, 0.15 * tolFactor(L)) }, time: 45,
    working: [
      `Rule of thumb: value ≈ 0.4 × S × σ × √T = 0.4 × ${num(S, 2)} × ${num(sigma, 2)} × ${num(sq, 4)} = ${usd(v)} per share.`,
      `Time value grows with √T, so it loses about value ÷ (2 × days) a day: ${num(v, 2)} ÷ ${2 * days} = ${usd(v / (2 * days), 3)} per share.`,
      `Black-Scholes: volatility part −S·n(d1)·σ ÷ (2√T) ÷ 365 = ${num(volPart, 4)}; interest part ${type === 'call' ? '−r·K·e^(−rT)·N(d2)' : '+r·K·e^(−rT)·N(−d2)'} ÷ 365 = ${num(ratePart, 4)}.`,
      `Theta = ${num(g.theta, 4)} per share per calendar day; × 100 = ${usd(answer)} per contract per day.`,
    ],
    traps: [{ value: g.theta, name: 'Gave the per-share figure; a contract is 100 shares.' }],
  });
};

function parityCase(R, L, allowNone) {
  const S = spotFor(R, L), sigma = ivFor(R, L);
  const days = L === 0 ? 30 : daysFor(R, Math.min(L, 3));
  const K = strikeNear(R, S, 1 + Math.floor(L / 2));
  const T = days / 365, Kd = K * Math.exp(-RATE * T), rhs = S - Kd;
  const c0 = bs.price({ S, K, T, r: RATE, q: 0, sigma, type: 'call' });
  const p0 = c0 - rhs;
  const [lo, hi] = [[0.40, 1.00], [0.30, 0.80], [0.25, 0.60], [0.15, 0.45], [0.10, 0.35], [0.08, 0.25]][L];
  const side = allowNone && R.chance(0.2) ? 'none' : R.chance(0.5) ? 'call' : 'put';
  let C = cents(c0), P = cents(p0);
  if (side !== 'none') {
    const m = R.between(lo, hi), f = R.between(0, 1), s = side === 'call' ? 1 : -1;
    C = cents(c0 + s * m * f); P = cents(p0 - s * m * (1 - f));
  }
  if (P < 0.05) P = 0.05;
  if (C < 0.05) C = 0.05;
  const lhs = C - P, gap = lhs - rhs;
  const abs = Math.abs(gap);
  const working = [
    'Parity with no dividend: C − P = S − K·e^(−rT).',
    `Right side: ${num(S, 2)} − ${kStr(K)} × e^(−0.04 × ${days}/365) = ${num(S, 2)} − ${num(Kd, 3)} = ${num(rhs, 3)}.`,
    `Left side: ${num(C, 2)} − ${num(P, 2)} = ${num(lhs, 3)}.`,
  ];
  if (abs < 0.015) working.push(`They differ by ${num(abs, 3)}, inside the rounding of the quotes: no arbitrage.`);
  else if (gap > 0) {
    working.push(`C − P is ${num(abs, 3)} above parity: the call is rich against the put.`);
    working.push(`Conversion: buy 100 shares, buy the put, sell the call. It pays exactly ${kStr(K)} at expiration and costs ${num(abs, 3)} less than that is worth today: ${usd(abs, 3)} per share, ${usd(abs * 100)} per contract before costs.`);
  } else {
    working.push(`C − P is ${num(abs, 3)} below parity: the put is rich against the call.`);
    working.push(`Reversal: short 100 shares, sell the put, buy the call. You owe exactly ${kStr(K)} at expiration and collect ${num(abs, 3)} more than that is worth today: ${usd(abs, 3)} per share, ${usd(abs * 100)} per contract before costs.`);
  }
  const promptHead = `${spotLine(S)}. The ${days}-day ${kStr(K)} call is ${usd(C)} and the ${kStr(K)} put is ${usd(P)}. Rate 4%, no dividend before expiration.`;
  return { S, K, days, C, P, gap, abs, rhs, working, promptHead };
}

const PARITY_CHOICES = [
  'The call is rich: sell the call, buy the put and 100 shares (a conversion)',
  'The put is rich: sell the put, buy the call and short 100 shares (a reversal)',
  'Neither: the prices satisfy parity',
];
GEN['parity-side'] = (R, L) => {
  const c = parityCase(R, L, true);
  const answer = c.abs < 0.015 ? PARITY_CHOICES[2] : c.gap > 0 ? PARITY_CHOICES[0] : PARITY_CHOICES[1];
  const cmp = `C − P = ${num(c.C - c.P, 3)} against S − K·e^(−rT) = ${num(c.rhs, 3)}`;
  const why = {};
  for (const ch of PARITY_CHOICES) {
    if (ch === answer) continue;
    if (ch === PARITY_CHOICES[2]) why[ch] = `${cmp}: a gap of ${num(c.abs, 3)} per share is a violation.`;
    else if (answer === PARITY_CHOICES[2]) why[ch] = `${cmp}: the gap is within a cent, so there is nothing to trade.`;
    else why[ch] = `${cmp}: C − P is ${c.gap > 0 ? 'too high, so the call' : 'too low, so the put'} is the expensive side. This trade buys it.`;
  }
  return make('parity-side', L, {
    prompt: `${c.promptHead} Which side is rich, and which trade captures it?`,
    kind: 'choice', choices: PARITY_CHOICES.slice(), answer, unit: '', why, working: c.working, time: 45,
  });
};

GEN['parity-profit'] = (R, L) => {
  const c = parityCase(R, L, false);
  return make('parity-profit', L, {
    prompt: `${c.promptHead} What riskless profit per share does the arbitrage lock in, in today's dollars?`,
    answer: c.abs, dp: 3, tolerance: { abs: Math.max(0.02, 0.05 * tolFactor(L)) }, working: c.working, time: 50,
    traps: [{ value: Math.abs(c.C - c.P - (c.S - c.K)), name: 'Used K instead of K·e^(−rT): the strike is paid at expiration, so discount it.' }],
  });
};

/** No-arbitrage violations in one expiration's call or put prices (American: never below intrinsic). */
export function chainViolations(type, S, ks, ps) {
  const out = [];
  const n = ks.length;
  for (let i = 0; i < n; i++) {
    const intr = bs.intrinsic({ S, K: ks[i], type });
    if (ps[i] < intr - 1e-9) out.push({ rule: 'intrinsic', i });
  }
  for (let i = 0; i < n - 1; i++) {
    const j = i + 1, dK = ks[j] - ks[i];
    const d = type === 'call' ? ps[i] - ps[j] : ps[j] - ps[i];
    if (d < -1e-9) out.push({ rule: 'monotone', i, j });
    if (d > dK + 1e-9) out.push({ rule: 'slope', i, j });
  }
  for (let i = 0; i < n - 2; i++) {
    const s1 = (ps[i + 1] - ps[i]) / (ks[i + 1] - ks[i]);
    const s2 = (ps[i + 2] - ps[i + 1]) / (ks[i + 2] - ks[i + 1]);
    if (s1 > s2 + 1e-9) out.push({ rule: 'convex', i: i + 1 });
  }
  return out;
}

GEN['chain-arb'] = (R, L) => {
  const rules = L === 0 ? ['intrinsic', 'monotone'] : L === 1 ? ['intrinsic', 'monotone', 'monotone'] : ['intrinsic', 'monotone', 'convex', 'convex'];
  for (let tries = 0; ; tries++) {
    const S = spotFor(R, Math.min(L, 3)), st = stepFor(S), days = daysFor(R, Math.min(L, 3));
    const type = L === 0 || R.chance(0.6) ? 'call' : 'put';
    const rule = R.pick(rules);
    const nK = L <= 2 ? 5 : R.int(6, 7);
    const lo = atmStrike(S) - st * Math.floor(nK / 2) + (rule === 'intrinsic' ? (type === 'call' ? -st : st) : 0);
    const ks = Array.from({ length: nK }, (_, i) => lo + i * st).filter((k) => k > 0);
    if (ks.length !== nK) continue;
    const ps = ks.map((K) => Math.max(0.01, cents(chainPrem(S, K, days, type))));
    if (chainViolations(type, S, ks, ps).length && tries < 300) continue;
    const delta = cents(R.between(...[[0.3, 0.6], [0.25, 0.5], [0.2, 0.4], [0.15, 0.3], [0.1, 0.25], [0.05, 0.15]][L]));
    let i;
    const q = ps.slice();
    if (rule === 'intrinsic') {
      const cand = ks.map((K, k) => k).filter((k) => bs.intrinsic({ S, K: ks[k], type }) > delta + 0.5);
      if (!cand.length) continue;
      i = R.pick(cand);
      q[i] = cents(bs.intrinsic({ S, K: ks[i], type }) - delta);
    } else if (rule === 'monotone') {
      i = type === 'call' ? R.int(1, nK - 1) : R.int(0, nK - 2);
      q[i] = cents(ps[type === 'call' ? i - 1 : i + 1] + delta);
    } else {
      i = R.int(1, nK - 2);
      q[i] = cents((ps[i - 1] + ps[i + 1]) / 2 + delta);
    }
    if (q[i] <= 0) continue;
    const v = chainViolations(type, S, ks, q);
    if (!v.length) continue;
    // the broken strike must be the only one whose removal leaves a clean chain
    const fixes = ks.map((_, j) => j).filter((j) => !chainViolations(type, S, ks.filter((_, k) => k !== j), q.filter((_, k) => k !== j)).length);
    if (fixes.length !== 1 || fixes[0] !== i) { if (tries < 300) continue; }
    const K = ks[i], p = q[i];
    const working = [];
    const T = type === 'call' ? 'call' : 'put';
    const found = v.find((x) => x.rule === rule && (x.i === i || x.j === i)) || v.find((x) => x.i === i || x.j === i) || v[0];
    if (found.rule === 'intrinsic') {
      const intr = bs.intrinsic({ S, K, type });
      working.push(`The ${kStr(K)} ${T} at ${usd(p)} is below its intrinsic value: ${type === 'call' ? `S − K = ${num(S, 2)} − ${kStr(K)}` : `K − S = ${kStr(K)} − ${num(S, 2)}`} = ${usd(intr)}.`);
      working.push(type === 'call'
        ? `Buy the call, exercise it and sell the 100 shares: ${usd(intr - p)} per share, ${usd((intr - p) * 100)} per contract, with no risk.`
        : `Buy the put and 100 shares, then exercise the put: ${usd(intr - p)} per share, ${usd((intr - p) * 100)} per contract, with no risk.`);
    } else if (found.rule === 'monotone' || found.rule === 'slope') {
      const nb = found.i === i ? found.j : found.i;
      working.push(type === 'call'
        ? `The ${kStr(K)} call (${usd(p)}) costs more than the ${kStr(ks[nb])} call (${usd(q[nb])}). A call with a ${K > ks[nb] ? 'higher' : 'lower'} strike can never be worth ${K > ks[nb] ? 'more' : 'less'}.`
        : `The ${kStr(K)} put (${usd(p)}) costs more than the ${kStr(ks[nb])} put (${usd(q[nb])}). A put with a ${K < ks[nb] ? 'lower' : 'higher'} strike can never be worth ${K < ks[nb] ? 'more' : 'less'}.`);
      working.push(`Sell the ${kStr(K)} ${T} and buy the ${kStr(ks[nb])} ${T}: you collect ${usd(Math.abs(p - q[nb]))} now, and the spread can only add to that at expiration.`);
    } else {
      const a = q[i - 1], c = q[i + 1];
      const cost = cents(a - 2 * p + c);
      working.push(`Butterfly ${kStr(ks[i - 1])}/${kStr(K)}/${kStr(ks[i + 1])}: buy the ${kStr(ks[i - 1])} ${T} (${usd(a)}), sell two ${kStr(K)} ${T}s (${usd(p)} each), buy the ${kStr(ks[i + 1])} ${T} (${usd(c)}).`);
      working.push(`Cost = ${num(a, 2)} − 2 × ${num(p, 2)} + ${num(c, 2)} = ${usd(cost)}: you are paid to own a position that cannot lose at expiration. The ${kStr(K)} ${T} is overpriced against its neighbours.`);
    }
    const choices = ks.map((k) => `${kStr(k)} ${T}`);
    const answer = choices[i];
    const why = {};
    for (const ch of choices) if (ch !== answer) why[ch] = 'That price fits its neighbours once the broken strike is set aside.';
    return make('chain-arb', L, {
      prompt: `${spotLine(S)}. These are ${days}-day ${T} prices (American style). One price allows a riskless profit. Which strike?`,
      table: { head: ['Strike', T === 'call' ? 'Call' : 'Put'], rows: ks.map((k, j) => [kStr(k), usd(q[j])]) },
      kind: 'choice', choices, answer, unit: '', why, working, time: 35,
    });
  }
};

const EX_CHOICES = ['Exercise today', 'Hold the call'];
GEN['early-exercise'] = (R, L) => {
  const want = R.chance(0.5);
  const margin = 0.10 - 0.016 * L;
  let best = null;
  for (let tries = 0; tries < 200; tries++) {
    const S = spotFor(R, L), st = stepFor(S);
    const D = L === 0 ? 0.5 : L === 1 ? R.pick([0.25, 0.5, 0.75]) : cents(R.int(5, 40) * 0.05 * (S / 100));
    const days = L === 0 ? R.pick([9, 30, 58]) : R.int(2, 90);
    const sigma = ivFor(R, L);
    const K = atmStrike(S) - st * R.int(1, 4 + L);
    if (K <= 0 || S - D <= K) continue;
    const T = days / 365;
    const P = cents(bs.price({ S: S - D, K, T, r: RATE, q: 0, sigma, type: 'put' }));
    const carry = K * (1 - Math.exp(-RATE * T));
    const keep = P + carry;
    const ex = D > keep;
    if (Math.abs(D - keep) < margin) continue;
    best = { S, D, days, sigma, K, T, P, carry, keep, ex };
    if (ex === want) break;
  }
  const { S, D, days, K, P, carry, keep, ex } = best;
  const answer = ex ? EX_CHOICES[0] : EX_CHOICES[1];
  const why = ex
    ? { [EX_CHOICES[1]]: `Holding lets the stock drop by ${usd(D)} while the call keeps only ${usd(keep, 3)} of time value: ${usd(D - keep, 3)} per share given away.` }
    : { [EX_CHOICES[0]]: `Exercising gives up ${usd(keep, 3)} of time value to collect a ${usd(D)} dividend: ${usd(keep - D, 3)} per share lost.` };
  return make('early-exercise', L, {
    prompt: `${spotLine(S)} and goes ex-dividend tomorrow: ${usd(D)} per share. You own the ${kStr(K)} call, which expires ${days} days after the ex-date. Once the stock has dropped by the dividend, the ${kStr(K)} put with the same expiration will be worth ${P > 0 ? usd(P) : 'less than a cent'}. Rate 4%. Exercise the call today, or hold it?`,
    kind: 'choice', choices: EX_CHOICES.slice(), answer, unit: '', why, time: 45,
    working: [
      'Rule: exercise the day before the ex-date when D > P + K(1 − e^(−rT)), with P and T measured just after the stock goes ex.',
      `Interest on the strike: ${kStr(K)} × (1 − e^(−0.04 × ${days}/365)) = ${usd(carry, 3)}.`,
      `Time value the call keeps: P + interest = ${num(P, 2)} + ${num(carry, 3)} = ${usd(keep, 3)}.`,
      ex ? `Dividend ${usd(D)} > ${usd(keep, 3)}: exercise today.` : `Dividend ${usd(D)} < ${usd(keep, 3)}: hold the call.`,
    ],
  });
};

GEN.margin = (R, L) => {
  const S = spotFor(R, L), st = stepFor(S);
  const off = L === 0 ? R.int(0, 2) : L <= 2 ? R.int(-1, 3) : R.int(-2, 2 + L);
  const K = Math.max(st, atmStrike(S) - off * st);
  const days = daysFor(R, Math.min(L, 3));
  const prem = tick05(chainPrem(S, K, days, 'put'));
  const n = L <= 1 ? 1 : L <= 3 ? R.int(1, 5) : R.int(1, 10);
  const otm = Math.max(S - K, 0);
  const std = 0.2 * S - otm, min = 0.1 * K, base = Math.max(std, min);
  const answer = n * 100 * (prem + base);
  const working = [
    'Uncovered equity put, per contract: 100 × [premium + max(20% × S − out-of-the-money amount, 10% × K)].',
    `Out-of-the-money amount = max(S − K, 0) = ${usd(otm)}.`,
    `Standard: 20% × ${num(S, 2)} − ${num(otm, 2)} = ${usd(std)}. Minimum: 10% × ${kStr(K)} = ${usd(min)}. ${std >= min ? 'The standard figure' : 'The 10% minimum'} is larger.`,
    `Per share: ${num(base, 2)} + premium ${num(prem, 2)} = ${usd(base + prem)}; × 100${n > 1 ? ` × ${n}` : ''} = ${usd(answer, 0)}.`,
  ];
  const traps = [
    { value: n * 100 * base, name: 'Left out the premium: the requirement includes the option\'s current value.' },
    { value: n * 100 * (prem + 0.2 * S), name: 'Did not subtract the out-of-the-money amount.' },
    { value: answer / (100 * n), name: 'Gave the per-share figure; multiply by 100 per contract.' },
  ];
  if (n > 1) traps.push({ value: answer / n, name: `Counted one contract; the position has ${n}.` });
  return make('margin', L, {
    prompt: `${spotLine(S)}. You sell ${word(n)} ${kStr(K)} put${n > 1 ? 's' : ''} expiring in ${days} days for ${usd(prem)}${n > 1 ? ' each' : ''}, uncovered, in a margin account. What is the Reg T margin requirement for the whole position?`,
    answer, dp: 0, tolerance: { rel: 0.02 * tolFactor(L) }, working, traps, time: 45,
  });
};

GEN.assignment = (R, L) => {
  const kinds = ['short-call', 'short-put', 'long-call', 'long-put'];
  if (L >= 2) kinds.push('early-call');
  const kind = R.pick(kinds);
  const S0 = spotFor(R, Math.min(L, 3)), st = stepFor(S0);
  const K = atmStrike(S0) + st * R.int(-2, 2);
  const n = R.int(1, L <= 1 ? 2 : 5);
  const shares0 = kind === 'short-call' && R.chance(0.6) ? 100 * R.int(n, n + 3) : R.pick([0, 100, 200, 300, 500]);
  const cash0 = 1000 * R.int(5, 60);
  const type = kind.endsWith('put') ? 'put' : 'call';
  const isLong = kind.startsWith('long');
  const early = kind === 'early-call';
  const itm = early || L <= 1 ? true : R.chance(0.7);
  const d = L >= 3 && R.chance(0.3) ? R.int(1, 9) / 100 : cents(R.between(0.5, 2 * st));
  const ST = type === 'call' ? (itm ? K + d : K - d) : (itm ? K - d : K + d);
  const sign = { 'short-call': -1, 'early-call': -1, 'short-put': 1, 'long-call': 1, 'long-put': -1 }[kind];
  const full = sign * 100 * n;
  const hold = (sh, cash) => cap(`${sh > 0 ? `${int(sh)} shares` : sh < 0 ? `short ${int(-sh)} shares` : 'no shares'} and ${usd(cash, 0)} cash`);
  const dSh = itm ? full : 0;
  const answer = hold(shares0 + dSh, cash0 - dSh * K);
  const moves = isLong ? (type === 'call' ? 'buys' : 'sells') : (type === 'call' ? 'sells' : 'buys');
  const cands = [
    [hold(shares0 - full, cash0 + full * K), `${isLong ? 'Exercising' : 'Being assigned on'} a ${type} ${moves} shares at the strike; this answer moves them the other way.`],
    itm ? [hold(shares0, cash0), early ? 'The calls were assigned, so shares and cash change.' : 'Options $0.01 or more in the money are exercised at expiration; this one was.']
      : [hold(shares0 + full, cash0 - full * K), 'An out-of-the-money option expires worthless; nothing is exercised or assigned.'],
    [hold(shares0 + (itm ? full : -full), cash0), 'The shares change hands at the strike, so cash moves by strike × shares.'],
    [hold(shares0 + sign * n, cash0 - sign * n * K), 'Each contract covers 100 shares.'],
    [hold(shares0 + (itm ? full : -full), cash0 + (itm ? full : -full) * K), 'Cash moves opposite to the shares: buying shares spends cash, selling them brings it in.'],
  ];
  const why = {};
  const wrong = [];
  for (const [txt, w] of cands) if (txt !== answer && !why[txt]) { why[txt] = w; wrong.push(txt); }
  const choices = shuffle(R, [answer, ...wrong.slice(0, 3)]);
  const pos = `${isLong ? 'own' : 'are short'} ${word(n)} ${kStr(K)} ${type}${n > 1 ? 's' : ''}`;
  const start = `You hold ${shares0 ? `${int(shares0)} shares` : 'no shares'} and ${usd(cash0, 0)} cash, and you ${pos}.`;
  const event = early
    ? `Your broker reports that ${n === 1 ? 'the call was' : `all ${word(n)} calls were`} assigned last night, the day before an ex-dividend date.`
    : `On expiration day ${nameOf(S0)} closes at ${usd(ST)}.`;
  const working = [];
  if (!early) {
    working.push('At expiration, every option $0.01 or more in the money is exercised; short holders are assigned.');
    const amt = Math.abs(ST - K);
    working.push(itm ? `The ${kStr(K)} ${type} is ${usd(amt)} in the money: ${isLong ? 'exercised' : 'assigned'}.` : `The ${kStr(K)} ${type} is ${usd(amt)} out of the money: it expires worthless.`);
  }
  if (itm) {
    working.push(`Each ${isLong ? 'exercised' : 'assigned'} ${type} ${moves} 100 shares at ${usd(K)}: ${int(100 * n)} shares, ${usd(100 * n * K, 0)} ${moves === 'buys' ? 'paid' : 'received'}.`);
    working.push(`Shares: ${num(shares0, 0)} → ${num(shares0 + dSh, 0)}. Cash: ${usd(cash0, 0)} → ${usd(cash0 - dSh * K, 0)}.`);
  } else working.push('Shares and cash stay as they were; the options are gone.');
  return make('assignment', L, {
    prompt: `${start} ${event} Ignoring fees, what do you hold once it settles?`,
    kind: 'choice', choices, answer, unit: '', why, working, time: 35,
  });
};

// ---------- public API ----------
/** Build one Drill. Deterministic in (typeId, seed, level). */
export function makeDrill(typeId, seed, level = 0) {
  if (!GEN[typeId]) throw new Error(`drills: unknown type ${typeId}`);
  const L = clamp(Math.round(Number(level) || 0), 0, 5);
  const R = makeR(`${typeId}|${String(seed)}|${L}`);
  const d = GEN[typeId](R, L);
  d.seed = seed;
  return d;
}

/** Parse a typed number: accepts $, commas, spaces and the − sign. NaN when it is not a number. */
export function parseNumber(x) {
  if (typeof x === 'number') return x;
  if (x === null || x === undefined) return NaN;
  const s = String(x).trim().replace(/[−–—]/g, '-').replace(/[$,\s]/g, '');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
  return Number(s);
}

/** The largest error that still counts as right. */
export function allowedError(drill) {
  const t = drill.tolerance || {};
  return Math.max(t.abs || 0, (t.rel || 0) * Math.abs(drill.answer));
}

/** Format a value the way the Drill's answer is shown. */
export function formatValue(drill, v) {
  if (drill.kind === 'choice') return String(v);
  if (drill.unit === '$') return usd(v, drill.dp);
  if (drill.unit === 'shares') return `${num(v, drill.dp)} shares`;
  return num(v, drill.dp);
}

/**
 * Grade a response. Number Drills take a number or text; choice Drills take the choice text or its index.
 * Returns { correct, error } plus `trap` (the named mistake, when the answer matches a known one) or
 * `why` (for a wrong choice). `error` is response − answer for number Drills, null for a missing answer.
 */
export function check(drill, response) {
  if (drill.kind === 'choice') {
    const pick = typeof response === 'number' ? drill.choices[response] : response;
    if (pick === undefined || pick === null || pick === '') return { correct: false, error: null };
    const correct = pick === drill.answer;
    return correct ? { correct, error: 0 } : { correct, error: 1, why: drill.why?.[pick] };
  }
  let v = parseNumber(response);
  if (!Number.isFinite(v)) return { correct: false, error: null };
  if (drill.signFree) v = (drill.answer < 0 ? -1 : 1) * Math.abs(v);
  const error = v - drill.answer;
  const allowed = allowedError(drill);
  const correct = Math.abs(error) <= allowed + 1e-9;
  const out = { correct, error, allowed };
  if (!correct) {
    for (const t of drill.traps || []) {
      const tv = drill.signFree ? (drill.answer < 0 ? -1 : 1) * Math.abs(t.value) : t.value;
      if (!Number.isFinite(tv) || Math.abs(tv - drill.answer) <= allowed * 1.5) continue;
      const tol = Math.max(allowed * Math.max(1, Math.abs(tv) / Math.max(Math.abs(drill.answer), 1e-9)), drill.dp === 0 ? 1 : 0.01);
      if (Math.abs(v - tv) <= tol) { out.trap = t.name; break; }
    }
  }
  return out;
}

// ---------- record and adaptive selection ----------
const EMA_ALPHA = 0.3;
const HISTORY = 50;
const r3 = (x) => Math.round(x * 1000) / 1000;

export function emptyRecord() { return { n: 0, types: {}, sprints: { best: 0, history: [] } }; }

function normalize(rec) {
  const r = rec && typeof rec === 'object' ? rec : {};
  return {
    n: Number.isFinite(r.n) ? r.n : 0,
    types: r.types && typeof r.types === 'object' ? r.types : {},
    sprints: { best: r.sprints?.best || 0, history: Array.isArray(r.sprints?.history) ? r.sprints.history : [] },
  };
}

/** Current level (0–5) for a Drill type. */
export const levelFor = (record, id) => clamp(record?.types?.[id]?.lvl || 0, 0, 5);

/**
 * Add one answer to the record (returns a new record). Accuracy is an exponential moving average.
 * The type's level rises after 5 right in a row and falls after 2 misses in a row.
 */
export function updateRecord(record, typeId, correct, ms) {
  const r = normalize(record);
  const n = r.n + 1;
  const t = { seen: 0, right: 0, ema: 0, lvl: 0, run: 0, miss: 0, ...(r.types[typeId] || {}) };
  const x = correct ? 1 : 0;
  t.ema = t.seen === 0 ? x : r3(t.ema + EMA_ALPHA * (x - t.ema));
  t.seen += 1;
  if (correct) {
    t.right += 1;
    if (Number.isFinite(ms) && ms > 0) t.bestMs = Math.round(Math.min(t.bestMs ?? Infinity, ms));
    t.miss = 0;
    t.run = Math.min(t.run + 1, 5);
    if (t.run >= 5 && t.lvl < 5) { t.lvl += 1; t.run = 0; }
  } else {
    t.lastMissed = n;
    t.run = 0;
    t.miss += 1;
    if (t.miss >= 2) { t.lvl = Math.max(0, t.lvl - 1); t.miss = 0; }
  }
  return { ...r, n, types: { ...r.types, [typeId]: t } };
}

/** Add a finished Sprint (returns a new record). `at` is an ISO date string supplied by the caller. */
export function recordSprint(record, { at, score, n }) {
  const r = normalize(record);
  const history = [...r.sprints.history, { at: String(at || '').slice(0, 16), score, n }].slice(-HISTORY);
  return { ...r, sprints: { best: Math.max(r.sprints.best, score), history } };
}

/** How strongly the picker favours a type: weak, unseen and recently missed types weigh more. */
export function typeWeight(record, id) {
  const t = record?.types?.[id];
  if (!t || !t.seen) return 1 + 3 * 0.5 + 2;
  let w = 1 + 3 * (1 - (t.ema ?? 0));
  if (t.lastMissed) {
    const ago = (record.n || 0) - t.lastMissed;
    if (ago >= 0 && ago < 8) w += 2 * (1 - ago / 8);
  }
  return w;
}

/** Choose the next Drill type. opts.avoid lowers the weight of one type (the one just played). */
export function pickType(record, seed, { avoid, types = DRILL_TYPES.map((t) => t.id) } = {}) {
  const w = types.map((id) => typeWeight(record, id) * (id === avoid && types.length > 1 ? 0.2 : 1));
  const total = w.reduce((a, b) => a + b, 0);
  let x = rng(hashStr(`pick|${String(seed)}`))() * total;
  for (let i = 0; i < types.length; i++) { x -= w[i]; if (x < 0) return types[i]; }
  return types[types.length - 1];
}
