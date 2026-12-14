import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from './floor.js';
import * as bs from './bs.js';
import { ACME, RATE } from './market.js';

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} expected ${b}, got ${a}`);
const base = { seed: 3, start: '2026-11-18', end: '2026-12-18' };

test('calendar: trading days skip weekends and Thanksgiving; expirations are Fridays', () => {
  const d = F.tradingDays('2026-11-23', '2026-11-30');
  assert.deepEqual(d, ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27', '2026-11-30']);
  assert.ok(F.expirationsBetween('2026-11-18', '2026-12-31').includes('2026-12-18'));
  assert.ok(F.expirationsBetween('2026-12-19', '2027-01-02').includes('2026-12-24'), 'Christmas Friday moves to Thursday');
});

test('paths are deterministic per seed and differ across seeds', () => {
  const a = F.generatePath(base), b = F.generatePath(base), c = F.generatePath({ ...base, seed: 4 });
  assert.deepEqual(a, b);
  assert.notEqual(a.days.at(-1).close, c.days.at(-1).close);
  assert.equal(a.days[0].date, '2026-11-18');
});

test('realized volatility of long paths matches the setting', () => {
  const p = F.generatePath({ seed: 9, start: '2026-11-18', end: '2030-11-18', realized: 0.3 });
  const r = p.days.map((d) => d.ret);
  const sd = Math.sqrt(r.reduce((a, x) => a + x * x, 0) / r.length) * Math.sqrt(252);
  close(sd, 0.3, 0.02);
});

test('ex-dividend: stock opens lower and holders are paid', () => {
  const cfg = { ...base, realized: 0.0001, events: [{ type: 'exdiv', date: '2026-12-10', amount: 0.5 }] };
  const p = F.generatePath(cfg);
  const i = p.days.findIndex((d) => d.date === '2026-12-10');
  close(p.days[i].open, p.days[i - 1].close - 0.5, 1e-9);
  const acct = F.newAccount({ cash: 0, stock: 100 });
  F.advance(acct, F.stateAt(p, i - 1), F.stateAt(p, i));
  assert.ok(acct.events.some((e) => e.type === 'dividend' && Math.abs(e.amount - 50) < 1e-9));
});

test('quotes: escrowed-dividend pricing, American floor, bid <= theo <= ask', () => {
  const p = F.generatePath({ ...base, events: [{ type: 'exdiv', date: '2026-12-10', amount: 0.5 }] });
  const st = F.stateAt(p, 0);
  const q = F.quote(st, 100, '2026-12-18', 'call');
  const sigma = F.impliedVol(st, 100, '2026-12-18');
  const pv = 0.5 * Math.exp(-RATE * 22 / 365);
  close(q.theo, bs.price({ S: st.S - pv, K: 100, T: 30 / 365, r: RATE, q: 0, sigma, type: 'call' }), 1e-9);
  assert.ok(q.bid <= q.theo && q.theo <= q.ask);
  const deep = F.quote(st, 60, '2026-12-18', 'put');
  assert.ok(deep.theo >= 0);
  const itm = F.quote(st, 130, '2026-12-18', 'put');
  assert.ok(itm.theo >= 130 - st.S - 1e-9);
});

test('earnings: event variance raises vol for expiries after the report and disappears after it', () => {
  const ev = [{ type: 'earnings', date: '2027-01-12', move: 0.06 }];
  const p = F.generatePath({ seed: 1, start: '2027-01-05', end: '2027-01-15', events: ev });
  const before = F.stateAt(p, 0), after = F.stateAt(p, p.days.findIndex((d) => d.date === '2027-01-13'));
  const vb = F.impliedVol(before, 100, '2027-01-15'), va = F.impliedVol(after, 100, '2027-01-15');
  assert.ok(vb > va + 0.1, `before ${vb}, after ${va}`);
  assert.ok(vb > 0.42);
});

test('orders: market buy at the ask with fees; refused without buying power', () => {
  const p = F.generatePath(base); const st = F.stateAt(p, 0);
  const acct = F.newAccount({ cash: 10000 });
  const ins = { type: 'call', K: 105, expiry: '2026-12-18' };
  const q = F.quote(st, 105, '2026-12-18', 'call');
  const r = F.placeOrder(acct, st, { ins, qty: 2 });
  assert.ok(r.ok && r.filled);
  close(acct.cash, 10000 - 2 * 100 * q.ask - 2 * F.PER_CONTRACT_FEE, 1e-9);
  const big = F.placeOrder(F.newAccount({ cash: 100 }), st, { ins, qty: 5 });
  assert.equal(big.ok, false);
});

test('margin: naked put matches the FINRA formula net of premium; covered call needs none', () => {
  const p = F.generatePath(base); const st = F.stateAt(p, 0);
  const acct = F.newAccount({ cash: 10000 });
  F.placeOrder(acct, st, { ins: { type: 'put', K: 95, expiry: '2026-12-18' }, qty: -1 });
  const otm = Math.max(st.S - 95, 0);
  close(F.requirement(acct, st), 100 * Math.max(0.2 * st.S - otm, 0.1 * 95), 1e-9);
  const cc = F.newAccount({ cash: 0, stock: 100 });
  const stockOnly = F.requirement(cc, st);
  F.placeOrder(cc, st, { ins: { type: 'call', K: 105, expiry: '2026-12-18' }, qty: -1 });
  close(F.requirement(cc, st), stockOnly, 1e-9, 'the covered call adds nothing');
});

test('expiration: in-the-money long call becomes 100 shares at the strike; out-of-the-money expires', () => {
  const cfg = { ...base, realized: 0.0001, drift: 0, spot0: 110 };
  const p = F.generatePath(cfg);
  const acct = F.newAccount({ cash: 20000 });
  F.placeOrder(acct, F.stateAt(p, 0), { ins: { type: 'call', K: 100, expiry: '2026-12-18' }, qty: 1 });
  F.placeOrder(acct, F.stateAt(p, 0), { ins: { type: 'call', K: 120, expiry: '2026-12-18' }, qty: 1 });
  for (let i = 1; i < p.days.length; i++) F.advance(acct, F.stateAt(p, i - 1), F.stateAt(p, i));
  assert.equal(acct.positions.stock.qty, 100);
  assert.equal(Object.keys(acct.positions).length, 1);
  assert.ok(acct.events.some((e) => e.type === 'expired'));
});

test('early assignment: deep in-the-money short call is assigned the night before the ex-date', () => {
  const cfg = { ...base, realized: 0.0001, events: [{ type: 'exdiv', date: '2026-12-10', amount: 0.5 }] };
  const p = F.generatePath(cfg);
  const acct = F.newAccount({ cash: 0, stock: 100 });
  F.placeOrder(acct, F.stateAt(p, 0), { ins: { type: 'call', K: 80, expiry: '2026-12-18' }, qty: -1 });
  const i9 = p.days.findIndex((d) => d.date === '2026-12-09');
  for (let i = 1; i <= i9; i++) F.advance(acct, F.stateAt(p, i - 1), F.stateAt(p, i));
  assert.ok(acct.events.some((e) => e.type === 'early assignment'));
  assert.equal(acct.positions.stock, undefined, 'shares delivered');
});

test('worst case: long call is its cost; short call is unbounded', () => {
  const p = F.generatePath(base); const st = F.stateAt(p, 0);
  const a = F.newAccount({ cash: 10000 });
  F.placeOrder(a, st, { ins: { type: 'call', K: 105, expiry: '2026-12-18' }, qty: 1 });
  close(F.worstCase(a, st), 100 * F.quote(st, 105, '2026-12-18', 'call').mid, 1e-6);
  const b = F.newAccount({ cash: 10000 });
  F.placeOrder(b, st, { ins: { type: 'call', K: 105, expiry: '2026-12-18' }, qty: -1 });
  assert.equal(F.worstCase(b, st), Infinity);
});

test('replay: same decisions on many paths give a fair-value bet a mean near minus costs', () => {
  const start = F.newAccount({ cash: 10000 });
  const log = [{ day: 0, action: { kind: 'order', order: { ins: { type: 'call', K: 100, expiry: '2026-12-18' }, qty: 1 } } }];
  const res = Array.from({ length: 800 }, (_, k) => F.replayDecisions({ ...base, realized: 0.3 }, start, log, 1000 + k));
  const mean = res.reduce((a, b) => a + b, 0) / res.length;
  const se = Math.sqrt(res.reduce((a, b) => a + (b - mean) ** 2, 0) / res.length / res.length);
  // buying at the ask plus fees costs about $20-25; allow three standard errors of sampling noise
  assert.ok(mean < -20 + 3 * se && mean > -20 - 3 * se - 20, `mean ${mean}, se ${se}`);
});
