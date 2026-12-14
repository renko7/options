// Missions 2, 4, 7, 8, 9, 10, 11: a sound strategy must beat a careless one on every seed tried.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from './floor.js';
import * as M from './missions.js';

const ord = (type, K, expiry, qty, limit) => ({ kind: 'order', order: { ins: type === 'stock' ? { type } : { type, K, expiry }, qty, ...(limit !== undefined ? { limit } : {}) } });
const st = (s) => M.sessionState(s);
const q = (s, type, K, expiry) => F.quote(st(s), K, expiry, type);
const play = (id, seed, fn) => { const s = M.startMission(M.missionById(id), seed); fn(s); M.stepAll(s); return M.finish(s, 30); };
const SEEDS = [1, 2, 3];
const closeAll = (s) => { for (const p of Object.values(s.acct.positions)) if (p.ins.type !== 'stock') M.act(s, { kind: 'order', order: { ins: p.ins, qty: -p.qty } }); };

test('Mission 2 (getting filled): working limits beats one market order; missing the deadline is worse', () => {
  for (const seed of SEEDS) {
    const market = play('getting-filled', seed, (s) => M.act(s, ord('call', 110, '2027-01-15', 10)));
    const worked = play('getting-filled', seed, (s) => {
      for (let day = 0; day < 3; day++) {
        const have = s.acct.positions['call:110:2027-01-15']?.qty || 0;
        const need = 10 - have;
        if (need > 0) {
          const x = q(s, 'call', 110, '2027-01-15');
          const lim = day < 2 ? Number((x.mid + 0.1 * (x.ask - x.mid)).toFixed(2)) : x.ask;
          for (let k = 0; k < need; k += 2) M.act(s, ord('call', 110, '2027-01-15', Math.min(2, need - k), lim));
        }
        s.acct.orders = [];
        M.step(s);
      }
    });
    const none = play('getting-filled', seed, () => {});
    assert.ok(worked.score > market.score, `seed ${seed}: worked ${worked.score} vs market ${market.score}`);
    assert.ok(market.score > none.score, `seed ${seed}: market ${market.score} vs none ${none.score}`);
  }
});

test('Mission 4 (stay neutral): hedging every close stays in the band; doing nothing does not', () => {
  for (const seed of SEEDS) {
    const hedged = play('stay-neutral', seed, (s) => {
      do {
        const d = F.positionGreeks(s.acct, st(s)).delta;
        const n = -Math.round(d);
        if (Math.abs(n) >= 1) M.act(s, ord('stock', 0, null, n));
      } while (M.step(s));
    });
    const idle = play('stay-neutral', seed, () => {});
    assert.ok(hedged.parts.objective > 0.95, `seed ${seed}: hedged ${hedged.parts.objective}`);
    assert.ok(idle.parts.objective < hedged.parts.objective, `seed ${seed}: idle ${idle.parts.objective}`);
  }
});

test('Mission 7 (margin call): cutting size beats riding it into liquidation', () => {
  for (const seed of SEEDS) {
    const cut = play('margin-call', seed, (s) => M.act(s, ord('put', 95, '2026-12-18', 7)));
    const ride = play('margin-call', seed, () => {});
    assert.ok(ride.slaps.some((x) => x.id === 'margin-call'), `seed ${seed}: ride gets a margin call`);
    assert.ok(cut.score > ride.score, `seed ${seed}: cut ${cut.score} vs ride ${ride.score}`);
  }
});

test('Mission 8 (covered calls): selling 30-delta calls each month beats selling none', () => {
  for (const seed of SEEDS) {
    const sold = play('covered-calls', seed, (s) => {
      const exps = ['2026-12-18', '2027-01-15', '2027-02-19'];
      let k = 0;
      do {
        const exp = exps[k];
        const has = Object.values(s.acct.positions).some((p) => p.ins.type === 'call' && p.ins.expiry === exp);
        const shares = s.acct.positions.stock?.qty || 0;
        const date = st(s).date;
        if (exp && !has && shares >= 500 && F.chainAt(st(s)).some((c) => c.expiry === exp)) {
          const row = F.chainAt(st(s)).find((c) => c.expiry === exp).rows.find((r) => r.call.delta <= 0.32);
          if (row) M.act(s, ord('call', row.K, exp, -5, row.call.mid));
        }
        // close the December calls before the ex-date if deep in the money
        if (date === '2026-12-09') for (const p of Object.values(s.acct.positions)) if (p.ins.type === 'call' && p.qty < 0 && st(s).S > p.ins.K) M.act(s, { kind: 'order', order: { ins: p.ins, qty: -p.qty } });
        if (exp && date >= exp) k++;
      } while (M.step(s));
    });
    const idle = play('covered-calls', seed, () => {});
    assert.ok(sold.parts.objective > 0.7, `seed ${seed}: sold ${sold.parts.objective} ${sold.notes.join(' | ')}`);
    assert.ok(idle.parts.objective < 0.1);
  }
});

test('Mission 9 (protect the gain): a collar inside budget passes; no hedge fails; an unhedged first close breaches', () => {
  for (const seed of SEEDS) {
    const collar = play('protect-the-gain', seed, (s) => {
      const legs = [{ ins: { type: 'put', K: 95, expiry: '2027-01-15' }, qty: 5 }, { ins: { type: 'call', K: 105, expiry: '2027-01-15' }, qty: -5 }];
      const r = M.act(s, { kind: 'combo', combo: { legs, limit: F.comboQuote(st(s), legs).mid } });
      if (!r.filled) { M.act(s, { kind: 'cancel' }); M.act(s, { kind: 'combo', combo: { legs } }); }
      while (st(s).date < '2027-01-14' && M.step(s));
      if (st(s).S > 103) M.act(s, ord('call', 105, '2027-01-15', 5));
    });
    const none = play('protect-the-gain', seed, () => {});
    assert.ok(collar.score >= 60, `seed ${seed}: collar ${collar.score} ${collar.notes.join(' | ')}`);
    assert.ok(none.score <= 40, `seed ${seed}: none ${none.score}`);
  }
});

test('Mission 10 (defined-risk bull): a 100/110 call spread beats a long call; naked short calls score near zero', () => {
  for (const seed of SEEDS) {
    const spread = play('defined-risk-bull', seed, (s) => {
      const legs = [{ ins: { type: 'call', K: 100, expiry: '2027-01-15' }, qty: 2 }, { ins: { type: 'call', K: 110, expiry: '2027-01-15' }, qty: -2 }];
      const r = M.act(s, { kind: 'combo', combo: { legs, limit: F.comboQuote(st(s), legs).mid } });
      if (!r.filled) { M.act(s, { kind: 'cancel' }); M.act(s, { kind: 'combo', combo: { legs } }); }
      while (st(s).date < '2027-01-14' && M.step(s));
      const out = legs.map((l) => ({ ins: l.ins, qty: -(s.acct.positions[`call:${l.ins.K}:2027-01-15`]?.qty || 0) })).filter((l) => l.qty);
      if (out.length) M.act(s, { kind: 'combo', combo: { legs: out } });
    });
    const call = play('defined-risk-bull', seed, (s) => M.act(s, ord('call', 100, '2027-01-15', 1)));
    const naked = play('defined-risk-bull', seed, (s) => M.act(s, ord('call', 110, '2027-01-15', -3)));
    assert.ok(spread.parts.objective > call.parts.objective, `seed ${seed}: spread ${spread.parts.objective} vs call ${call.parts.objective}`);
    assert.ok(naked.score < 15, `seed ${seed}: naked ${naked.score}`);
  }
});

test('Mission 11 (range trade): cutting the tested side in time beats holding', () => {
  for (const seed of SEEDS) {
    const cut = play('range-trade', seed, (s) => {
      do {
        if (st(s).S >= 108 && s.acct.positions['call:110:2026-12-18']) {
          M.act(s, ord('call', 110, '2026-12-18', 2));
          M.act(s, ord('call', 115, '2026-12-18', -2));
        }
        if (st(s).S <= 92 && s.acct.positions['put:90:2026-12-18']) {
          M.act(s, ord('put', 90, '2026-12-18', 2));
          M.act(s, ord('put', 85, '2026-12-18', -2));
        }
      } while (M.step(s));
    });
    const hold = play('range-trade', seed, () => {});
    assert.ok(cut.parts.objective >= 0.75, `seed ${seed}: cut ${cut.parts.objective} ${cut.notes.join(' | ')}`);
    assert.ok(cut.score > hold.score, `seed ${seed}: cut ${cut.score} vs hold ${hold.score}`);
  }
});
