import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as I from './intraday.js';
import * as Z from './zerodte.js';

const leg = (type, K, qty) => ({ ins: { type, K }, qty });
const atm = (s) => Math.round(Z.state(s).S / 5) * 5;
const fly = (K, w, n = 1) => [leg('put', K - w, n), leg('put', K, -n), leg('call', K, -n), leg('call', K + w, n)];

test('minute paths: deterministic, noon to 4:00 p.m., HBR starts at 5,000', () => {
  const a = I.generateMinutes({ seed: 4 }), b = I.generateMinutes({ seed: 4 });
  assert.deepEqual(a, b);
  assert.equal(a.minutes.length, 241);
  assert.equal(a.minutes[0].S, 5000);
  assert.equal(I.clock(a.minutes.at(-1).m), '4:00 p.m.');
});

test('quotes: puts and calls obey put-call parity at the mids within the spread; value goes to intrinsic at the close', () => {
  const p = I.generateMinutes({ seed: 2 });
  const st = I.stateAtMinute(p, 0);
  const c = I.quote(st, 5000, 'call'), pu = I.quote(st, 5000, 'put');
  assert.ok(Math.abs((c.theo - pu.theo)) < 1, `ATM call-put ${c.theo - pu.theo}`);
  assert.ok(c.theo > 5 && c.theo < 25, `4-hour ATM call ${c.theo}`);
  const end = I.stateAtMinute(p, 240);
  assert.equal(I.quote(end, 4900, 'call').theo, Math.max(end.S - 4900, 0));
});

test('naked short calls are refused; a spread with a call above is accepted', () => {
  const s = Z.start(3);
  const r = Z.act(s, { legs: [leg('call', 5020, -1)] });
  assert.equal(r.ok, false);
  assert.ok(Z.act(s, { legs: [leg('call', 5020, -1), leg('call', 5040, 1)] }).ok);
});

test('settlement: positions become cash at the 4:00 p.m. close', () => {
  const s = Z.start(5);
  Z.act(s, { legs: [leg('call', 5000, 1)] });
  while (Z.tick(s));
  assert.deepEqual(s.acct.positions, {});
  const X = Z.state(s).S;
  const settled = s.acct.events.find((e) => e.type === 'settlement');
  assert.ok(Math.abs(settled.cash - 100 * Math.max(X - 5000, 0)) < 1e-6);
});

test('selling a defined-risk iron butterfly at noon has an edge on average; buying a straddle loses', () => {
  const sell = Z.start(1);
  Z.act(sell, { legs: fly(atm(sell), 25), limit: undefined });
  const buy = Z.start(1);
  Z.act(buy, { legs: [leg('call', atm(buy), 1), leg('put', atm(buy), 1)] });
  const evSell = Array.from({ length: 300 }, (_, k) => I.replay(Z.ZERO_DTE.market, 25000, sell.log, 900 + k)).reduce((a, b) => a + b, 0) / 300;
  const evBuy = Array.from({ length: 300 }, (_, k) => I.replay(Z.ZERO_DTE.market, 25000, buy.log, 900 + k)).reduce((a, b) => a + b, 0) / 300;
  assert.ok(evSell > 0, `iron fly EV ${evSell}`);
  assert.ok(evBuy < 0, `straddle EV ${evBuy}`);
});

test('grading: a fly at the mid inside the limit outscores five flies over the limit and a market-order straddle', () => {
  const good = Z.start(8);
  const legs = fly(atm(good), 25);
  const mid = legs.reduce((a, l) => a + l.qty * I.quote(Z.state(good), l.ins.K, l.ins.type).mid, 0);
  let r = Z.act(good, { legs, limit: mid });
  if (!r.filled) { Z.cancelAll(good); Z.act(good, { legs }); }
  while (Z.tick(good));
  const g = Z.finish(good, 60);
  const big = Z.start(8);
  Z.act(big, { legs: fly(atm(big), 25, 5) });
  while (Z.tick(big));
  const b = Z.finish(big, 60);
  assert.ok(b.riskBreach && b.score <= 40, `5 flies ${b.score}`);
  assert.ok(g.score > b.score, `good ${g.score} vs big ${b.score}`);
});
