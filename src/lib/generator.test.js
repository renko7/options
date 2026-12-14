import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from './floor.js';
import * as M from './missions.js';
import * as G from './generator.js';

test('every template generates playable, gradable Missions across seeds and Ranks', () => {
  for (const t of Object.keys(G.TEMPLATES)) {
    for (let seed = 1; seed <= 12; seed++) {
      const m = G.generateMission(seed, seed % 6, t);
      assert.ok(m.title && m.brief && m.goal, `${t} ${seed} text`);
      const s = M.startMission(m, seed);
      const st = M.sessionState(s);
      // whatever expiry the brief names must be in the listed chain
      const listed = new Set(F.chainAt(st, { horizon: m.chainHorizon || 100 }).map((c) => c.expiry));
      for (const p of Object.values(s.acct.positions)) if (p.ins.expiry) assert.ok(listed.has(p.ins.expiry), `${t} ${seed}: ${p.ins.expiry} listed`);
      M.stepAll(s);
      const r = M.finish(s, 8);
      assert.ok(Number.isFinite(r.score) && r.score >= 0 && r.score <= 100, `${t} ${seed} score ${r.score}`);
    }
  }
});

test('generated Missions are deterministic; the Daily Challenge is the same for everyone on a date and differs by date', () => {
  assert.equal(JSON.stringify(G.generateMission(7, 0)), JSON.stringify(G.generateMission(7, 0)));
  const a = G.dailyMission('2026-12-14'), b = G.dailyMission('2026-12-14'), c = G.dailyMission('2026-12-15');
  assert.equal(a.brief, b.brief);
  assert.equal(a.id, 'daily-2026-12-14');
  assert.notEqual(a.brief + a.seed, c.brief + c.seed);
});

test('higher Ranks size Missions up', () => {
  const lo = G.generateMission(3, 0, 'view'), hi = G.generateMission(3, 5, 'view');
  assert.ok(hi.riskLimit > lo.riskLimit * 5);
});

test('view: a vertical near the target outscores a far out-of-the-money option', () => {
  const m = G.generateMission(5, 0, 'view');
  const up = m.title.startsWith('Bull'), type = up ? 'call' : 'put';
  const target = +m.title.match(/\$(\d+)/)[1];
  const s = M.startMission(m, 1), s2 = M.startMission(m, 1);
  const st = M.sessionState(s);
  const expiry = m.market.end;
  const K1 = 100, K2 = Math.round(target / 5) * 5;
  M.act(s, { kind: 'combo', combo: { legs: [{ ins: { type, K: K1, expiry }, qty: 1 }, { ins: { type, K: K2, expiry }, qty: -1 }] } });
  const far = up ? 130 : 70;
  const farK = F.chainAt(st).find((c) => c.expiry === expiry).rows.map((r) => r.K).reduce((a, k) => (Math.abs(k - far) < Math.abs(a - far) ? k : a));
  M.act(s2, { kind: 'order', order: { ins: { type, K: farK, expiry }, qty: 1 } });
  M.stepAll(s); M.stepAll(s2);
  const a = M.finish(s, 8), b = M.finish(s2, 8);
  assert.ok(a.parts.objective > b.parts.objective, `${a.parts.objective} vs ${b.parts.objective}`);
});

test('shares or options: across seeds, shares are sometimes the best tool and sometimes not', () => {
  const winners = new Set();
  for (let seed = 1; seed <= 14 && winners.size < 2; seed++) {
    const m = G.generateMission(seed, 0, 'sharesOrOptions');
    const s = M.startMission(m, 1);
    M.act(s, { kind: 'order', order: { ins: { type: 'stock' }, qty: 100 } });
    M.stepAll(s);
    const r = M.finish(s, 40);
    winners.add(r.notes[0].includes('Best here: 100 shares') ? 'shares' : 'options');
  }
  assert.equal(winners.size, 2, `winners: ${[...winners]}`);
});
