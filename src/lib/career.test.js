import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from './floor.js';
import * as M from './missions.js';
import * as C from './career.js';

const order = (type, K, expiry, qty, limit) => ({ kind: 'order', order: { ins: { type, K, expiry }, qty, ...(limit !== undefined ? { limit } : {}) } });
const base = { seed: 3, start: '2026-11-18', end: '2026-12-18' };

// ---------- engine additions ----------
test('a limit at the mid sometimes fills at once, a limit at the touch side of halfway always does, and both repeat by seed', () => {
  const p = F.generatePath(base);
  const st = F.stateAt(p, 0);
  const q = F.quote(st, 100, '2026-12-18', 'call');
  const ins = { type: 'call', K: 100, expiry: '2026-12-18' };
  const near = F.newAccount();
  const r1 = F.placeOrder(near, st, { ins, qty: 1, limit: Number((q.mid + 0.6 * (q.ask - q.mid)).toFixed(2)) });
  assert.ok(r1.filled, 'past halfway fills');
  let fills = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const s2 = { ...st, cfg: { ...st.cfg, seed } };
    const a = F.newAccount();
    const r = F.placeOrder(a, s2, { ins, qty: 1, limit: q.mid });
    const b = F.newAccount();
    assert.equal(F.placeOrder(b, s2, { ins, qty: 1, limit: q.mid }).filled, r.filled, 'repeatable');
    if (r.filled) { fills++; assert.equal(r.price, q.mid); }
  }
  assert.ok(fills > 40 && fills < 110, `mid fills ${fills}/200 should be about 35%`);
});

test('a thin book: orders larger than the displayed size walk to worse prices', () => {
  const p = F.generatePath({ ...base, depth: 3, spreadMult: 3 });
  const st = F.stateAt(p, 0);
  const q = F.quote(st, 105, '2026-12-18', 'call');
  const normal = F.quote(F.stateAt(F.generatePath(base), 0), 105, '2026-12-18', 'call');
  assert.ok(q.ask - q.bid > 2 * (normal.ask - normal.bid), 'spread is wider');
  const a = F.newAccount();
  const r = F.placeOrder(a, st, { ins: { type: 'call', K: 105, expiry: '2026-12-18' }, qty: 10 });
  assert.ok(r.price > q.ask, `10 contracts at ${r.price} vs ask ${q.ask}`);
});

test('margin call: an unmet call ends in forced liquidation at the next close', () => {
  // short puts into a crash
  const p = F.generatePath({ ...base, realized: 0.0001, events: [{ type: 'gap', date: '2026-11-20', size: -0.2 }] });
  const acct = F.newAccount({ cash: 8000 });
  const st0 = F.stateAt(p, 0);
  const r = F.placeOrder(acct, st0, { ins: { type: 'put', K: 95, expiry: '2026-12-18' }, qty: -5 });
  assert.ok(r.ok && r.filled, r.reason);
  let prev = st0;
  for (let i = 1; i <= 3; i++) { const st = F.stateAt(p, i); F.advance(acct, prev, st); prev = st; }
  assert.ok(acct.events.some((e) => e.type === 'margin call'), 'margin call issued');
  assert.ok(acct.events.some((e) => e.type === 'forced close'), 'positions liquidated');
  assert.ok(F.buyingPower(acct, prev) >= -1, 'buying power restored');
});

// ---------- Slaps ----------
test('Slaps: a market order is named with its cost; a limit at the mid is not', () => {
  const s = M.startMission(M.missionById('first-call'), 11);
  const r = M.act(s, order('call', 100, '2026-12-18', 1));
  assert.ok(r.slaps.some((x) => x.id === 'market-order' && x.cost > 0));
  const s2 = M.startMission(M.missionById('first-call'), 11);
  const q = F.quote(M.sessionState(s2), 100, '2026-12-18', 'call');
  const r2 = M.act(s2, order('call', 100, '2026-12-18', 1, q.mid));
  assert.ok(!r2.slaps.some((x) => x.id === 'market-order'));
});

test('Slaps: naked short calls and a risk-limit breach are named', () => {
  const s = M.startMission(M.missionById('first-call'), 11);
  const r = M.act(s, order('call', 105, '2026-12-18', -1));
  assert.ok(r.slaps.some((x) => x.id === 'unlimited-risk'));
  const s2 = M.startMission(M.missionById('first-call'), 11);
  const r2 = M.act(s2, order('call', 100, '2026-12-18', 4));
  assert.ok(r2.slaps.some((x) => x.id === 'risk-breach'));
  M.stepAll(s2);
  const res = M.finish(s2, 10);
  assert.ok(res.score <= 40, `breach caps the score: ${res.score}`);
});

test('Slaps: early exercise without a dividend reason is named; the dividend trap assigns and caps at 30', () => {
  const s = M.startMission(M.missionById('first-call'), 11);
  M.act(s, order('call', 90, '2026-12-18', 1, 20));
  const r = M.act(s, { kind: 'exercise', ins: { type: 'call', K: 90, expiry: '2026-12-18' }, n: 1 });
  assert.ok(r.slaps.some((x) => x.id === 'early-exercise'), JSON.stringify(r.slaps.map((x) => x.id)));
  const idle = M.startMission(M.missionById('dividend-trap'), 2);
  M.stepToEnd(idle);
  assert.ok(idle.slaps.some((x) => x.id === 'dividend-assignment'));
  assert.ok(!idle.done, 'play stops at the Slap');
  M.stepAll(idle);
  assert.ok(M.finish(idle, 10).score <= 30);
});

test('Slaps: buying an overpriced report is named before earnings', () => {
  const s = M.startMission(M.missionById('earnings-night'), 4);
  while (M.sessionState(s).date < '2027-01-11') M.step(s);
  const r = M.act(s, order('call', 100, '2027-01-15', 1));
  assert.ok(r.slaps.some((x) => x.id === 'earnings-premium'), JSON.stringify(r.slaps.map((x) => x.id)));
});

test('stars need 95, 80 and 60', () => {
  assert.deepEqual([100, 95, 94, 80, 79, 60, 59].map(M.starsFor), [3, 3, 2, 2, 1, 1, 0]);
});

// ---------- career ----------
const res = (o) => ({ id: 'first-call', score: 85, stars: 2, pnl: 0, ev: 0, sd: 100, riskBreach: false, generated: false, daily: null, at: '2026-12-14', ...o });

test('career: the Bankroll moves with realized results; Rank points need scores over 50 and grow with the Streak', () => {
  let c = C.newCareer();
  let out = C.applyResult(c, res({ pnl: -300, score: 90, generated: true }));
  assert.equal(out.career.bankroll, C.START_BANKROLL - 300);
  assert.equal(out.change.rpGained, Math.round(40 * 1.25));
  c = out.career;
  out = C.applyResult(c, res({ score: 90, generated: true }));
  assert.equal(out.career.streak, 2);
  assert.equal(out.change.rpGained, Math.round(40 * 1.5));
  out = C.applyResult(out.career, res({ score: 30, generated: true }));
  assert.ok(out.change.blowUp && out.change.streakBroken);
  assert.equal(out.career.streak, 0);
  assert.equal(out.change.rpGained, 0);
});

test('career: promotion, demotion at −25% from the Rank entry, restart at −50% from the peak', () => {
  let c = { ...C.newCareer(), rp: 199 };
  let out = C.applyResult(c, res({ score: 60, generated: true }));
  assert.equal(out.change.promoted, 'Active trader');
  c = out.career;
  out = C.applyResult(c, res({ score: 70, pnl: -0.26 * c.bankroll, generated: true }));
  assert.equal(out.change.demoted, 'Retail trader');
  assert.equal(out.career.rank, 0);
  assert.ok(out.career.rp < C.RANKS[1].rp, 'points drop below the threshold so promotion is not instant');
  c = { ...C.newCareer(), bankroll: 40000, peak: 40000 };
  out = C.applyResult(c, res({ pnl: -20500, missions: undefined }));
  assert.ok(out.change.restarted);
  assert.equal(out.career.bankroll, C.START_BANKROLL);
  assert.equal(out.career.restarts, 1);
  assert.ok(out.career.missions['first-call'], 'Mission records survive a restart');
  assert.equal(out.career.history.length, 1, 'history survives a restart');
});

test('career: the Daily Challenge counts once per date; replays of a fixed Mission earn less', () => {
  let out = C.applyResult(C.newCareer(), res({ id: 'daily', daily: '2026-12-14', pnl: 500 }));
  const again = C.applyResult(out.career, res({ id: 'daily', daily: '2026-12-14', pnl: 500 }));
  assert.equal(again.change.counted, false);
  assert.equal(again.career.bankroll, out.career.bankroll);
  const first = C.applyResult(C.newCareer(), res({ score: 90 }));
  const second = C.applyResult(first.career, res({ score: 90 }));
  assert.ok(second.change.rpGained < first.change.rpGained * 1.25 * 0.7);
});

test('career: the saved record stays small', () => {
  let c = C.newCareer();
  for (let k = 0; k < 2000; k++) c = C.applyResult(c, res({ id: `gen-${k % 50}`, generated: true, pnl: (k % 7) - 3, score: 40 + (k % 60) })).career;
  assert.ok(c.history.length <= C.HISTORY_MAX);
  assert.ok(JSON.stringify(c).length < 60000, `career is ${JSON.stringify(c).length} bytes`);
});

test('a spread ties up only its maximum loss: the debit, or the width less the credit', () => {
  const path = F.generatePath({ start: '2026-11-18', end: '2026-12-18', seed: 5 });
  const st = F.stateAt(path, 0);
  const exp = F.chainAt(st)[2].expiry;
  const call = (K) => ({ type: 'call', K, expiry: exp });
  for (const [lo, hi, debit] of [[100, 110, true], [110, 100, false]]) {
    const acct = F.newAccount({ cash: 10000 });
    const bp0 = F.buyingPower(acct, st);
    const r = F.placeCombo(acct, st, { legs: [{ ins: call(lo), qty: 1 }, { ins: call(hi), qty: -1 }] });
    assert.ok(r.ok && r.filled);
    const used = bp0 - F.buyingPower(acct, st);
    const fees = 2 * F.PER_CONTRACT_FEE;
    const cash = 10000 - acct.cash; // the debit paid (negative: the credit received), with fees
    if (debit) assert.ok(Math.abs(used - cash) < 1, `debit spread used ${used}, paid ${cash}`);
    else {
      const credit = -cash - fees;
      const slip = Math.abs(F.marketValue(acct, st) + credit); // mark versus fill
      assert.ok(Math.abs(used - (1000 - credit) - fees) <= slip + 1 + fees, `credit spread used ${used}, width less credit ${1000 - credit}`);
    }
  }
});
