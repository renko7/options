import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from './missions.js';

const buy = (type, K, expiry, qty) => ({ kind: 'order', order: { ins: { type, K, expiry }, qty } });

test('Mission 1: a call below the target scores well; a call at the target scores badly', () => {
  const good = M.startMission(M.missionById('first-call'), 11);
  assert.ok(M.act(good, buy('call', 100, '2026-12-18', 1)).ok);
  M.stepToEnd(good);
  const g = M.finish(good, 40);
  const bad = M.startMission(M.missionById('first-call'), 11);
  M.act(bad, buy('call', 110, '2026-12-18', 4));
  M.stepToEnd(bad);
  const b = M.finish(bad, 40);
  assert.ok(g.parts.objective > 0.7, `good objective ${g.parts.objective}`);
  assert.ok(b.parts.objective < 0.3, `bad objective ${b.parts.objective}`);
  assert.ok(g.score > b.score);
});

test('Mission 1: over-risking is penalised', () => {
  const s = M.startMission(M.missionById('first-call'), 11);
  M.act(s, buy('call', 100, '2026-12-18', 4)); // about $1,440 at risk against a $500 limit
  M.stepToEnd(s);
  assert.ok(M.finish(s, 20).parts.risk < 0.5);
});

test('Mission 3: getting out after the thesis fails beats holding to expiry', () => {
  const out = M.startMission(M.missionById('flat-fortnight'), 5);
  for (let k = 0; k < 8; k++) M.step(out);
  M.act(out, buy('call', 100, '2026-12-18', -2));
  M.stepToEnd(out);
  const hold = M.startMission(M.missionById('flat-fortnight'), 5);
  M.stepToEnd(hold);
  assert.ok(M.finish(out, 20).parts.objective > 0.9);
  assert.ok(M.finish(hold, 20).parts.objective < 0.2);
});

test('Mission 6: doing nothing gets the shares called away; buying back the calls keeps them', () => {
  const idle = M.startMission(M.missionById('dividend-trap'), 2);
  M.stepToEnd(idle);
  const r1 = M.finish(idle, 10);
  assert.equal(r1.parts.objective, 0, r1.notes.join(' | '));
  const fix = M.startMission(M.missionById('dividend-trap'), 2);
  assert.ok(M.act(fix, buy('call', 80, '2026-12-18', 5)).ok);
  M.stepToEnd(fix);
  const r2 = M.finish(fix, 10);
  assert.equal(r2.parts.objective, 1, r2.notes.join(' | '));
});

test('Mission 5: selling the overpriced event with defined risk has a better Replay mean than buying it', () => {
  const ex = '2027-01-15';
  const sell = M.startMission(M.missionById('earnings-night'), 3);
  for (const [t, K, q] of [['put', 90, 2], ['put', 95, -2], ['call', 105, -2], ['call', 110, 2]]) M.act(sell, buy(t, K, ex, q));
  M.stepToEnd(sell);
  const buyS = M.startMission(M.missionById('earnings-night'), 3);
  M.act(buyS, buy('call', 100, ex, 1)); M.act(buyS, buy('put', 100, ex, 1));
  M.stepToEnd(buyS);
  const a = M.finish(sell, 150), b = M.finish(buyS, 150);
  assert.ok(a.replay.mean > b.replay.mean, `condor ${a.replay.mean} vs straddle ${b.replay.mean}`);
  assert.ok(b.replay.mean < 0);
});
