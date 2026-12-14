import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from './drills.js';

const SEEDS = 200;

function wrongFor(d) {
  if (d.kind === 'choice') return d.choices.find((c) => c !== d.answer);
  const sign = d.answer < 0 ? -1 : 1;
  return d.answer + sign * (Math.abs(d.answer) + 10 * D.allowedError(d) + 10);
}

for (const t of D.DRILL_TYPES) {
  test(`${t.id}: valid Drills for ${SEEDS} seeds at levels 0 and 5`, () => {
    for (const level of [0, 5]) {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const d = D.makeDrill(t.id, seed, level);
        const where = `${t.id} seed ${seed} level ${level}`;
        assert.equal(d.type, t.id, where);
        assert.ok(typeof d.prompt === 'string' && d.prompt.length > 20, `${where}: prompt`);
        assert.ok(!/NaN|undefined|Infinity|null/.test(d.prompt + d.working.join(' ') + JSON.stringify(d.table || {})), `${where}: bad text in ${d.prompt}`);
        assert.ok(Array.isArray(d.working) && d.working.length >= 1, `${where}: working`);
        assert.ok(d.timeLimit > 5 && d.timeLimit <= 60, `${where}: time limit`);
        assert.ok(d.kind === 'number' || d.kind === 'choice', where);
        if (d.kind === 'number') {
          assert.ok(Number.isFinite(d.answer), `${where}: answer ${d.answer}`);
          assert.ok(D.allowedError(d) > 0, `${where}: tolerance`);
          assert.ok(D.allowedError(d) < Math.abs(d.answer) || d.tolerance.abs, `${where}: tolerance wider than the answer`);
        } else {
          assert.ok(Array.isArray(d.choices) && d.choices.length >= 2, `${where}: choices`);
          assert.ok(d.choices.includes(d.answer), `${where}: choices contain the answer`);
          assert.equal(new Set(d.choices).size, d.choices.length, `${where}: choices unique`);
        }
        assert.equal(D.check(d, d.answer).correct, true, `${where}: right answer passes`);
        if (d.kind === 'number') assert.equal(D.check(d, D.formatValue(d, d.answer).replace(/ shares$/, '')).correct, true, `${where}: formatted answer passes`);
        else assert.equal(D.check(d, d.choices.indexOf(d.answer)).correct, true, `${where}: index passes`);
        assert.equal(D.check(d, wrongFor(d)).correct, false, `${where}: wrong answer fails`);
        assert.equal(D.check(d, null).correct, false, `${where}: no answer fails`);
      }
    }
  });
}

test('chain-arb: exactly one strike breaks the chain, and it is the answer', () => {
  for (const level of [0, 2, 5]) for (let seed = 1; seed <= SEEDS; seed++) {
    const d = D.makeDrill('chain-arb', seed, level);
    const S = D.parseNumber(d.prompt.match(/at \$([\d,]+\.\d\d)/)[1]);
    const type = d.table.head[1] === 'Call' ? 'call' : 'put';
    const ks = d.table.rows.map((r) => Number(r[0]));
    const ps = d.table.rows.map((r) => D.parseNumber(r[1]));
    assert.ok(D.chainViolations(type, S, ks, ps).length > 0, `seed ${seed}: chain has an arbitrage`);
    const fixes = ks.filter((_, j) => !D.chainViolations(type, S, ks.filter((__, k) => k !== j), ps.filter((__, k) => k !== j)).length);
    assert.deepEqual(fixes.map((k) => `${k} ${type}`), [d.answer], `seed ${seed} level ${level}`);
  }
});

test('early-exercise and parity-side answers are not all the same', () => {
  for (const id of ['early-exercise', 'parity-side', 'assignment']) {
    const answers = new Set(Array.from({ length: 60 }, (_, s) => D.makeDrill(id, s, 2).answer));
    assert.ok(answers.size >= 2, id);
  }
});

test('levels in between also generate', () => {
  for (const t of D.DRILL_TYPES) for (const level of [1, 2, 3, 4]) for (let seed = 1; seed <= 30; seed++) {
    const d = D.makeDrill(t.id, seed, level);
    assert.equal(D.check(d, d.answer).correct, true, `${t.id} ${seed} ${level}`);
  }
});

test('Drills are deterministic by seed and vary across seeds', () => {
  for (const t of D.DRILL_TYPES) {
    assert.deepEqual(D.makeDrill(t.id, 42, 2), D.makeDrill(t.id, 42, 2));
    const prompts = new Set(Array.from({ length: 20 }, (_, i) => D.makeDrill(t.id, i, 3).prompt));
    assert.ok(prompts.size > 5, `${t.id}: only ${prompts.size} distinct prompts`);
  }
});

test('higher levels tighten tolerance and time', () => {
  const a = D.makeDrill('price', 5, 0), b = D.makeDrill('price', 5, 5);
  assert.ok(b.tolerance.rel < a.tolerance.rel);
  assert.ok(b.timeLimit < a.timeLimit);
});

test('known answers: level-0 ACME expected move and margin formula', () => {
  for (let seed = 1; seed < 50; seed++) {
    const d = D.makeDrill('expected-move', seed, 0);
    assert.ok(Math.abs(d.answer - 100 * 0.3 * Math.sqrt(30 / 365)) < 1e-9);
    const m = D.makeDrill('margin', seed, 0);
    const [, K] = m.prompt.match(/sell one (\d+) put/);
    const [, prem] = m.prompt.match(/for \$(\d+\.\d\d)/);
    const otm = Math.max(100 - K, 0);
    assert.ok(Math.abs(m.answer - 100 * (Number(prem) + Math.max(20 - otm, 0.1 * K))) < 1e-6);
  }
});

test('check: parsing, sign-free answers and named mistakes', () => {
  assert.equal(D.parseNumber('$1,234.50'), 1234.5);
  assert.equal(D.parseNumber('−0.45'), -0.45);
  assert.ok(Number.isNaN(D.parseNumber('abc')));
  const th = D.makeDrill('theta', 3, 0);
  assert.ok(th.answer < 0);
  assert.equal(D.check(th, -th.answer).correct, true, 'theta accepts the decay as a positive number');
  const perShare = D.check(th, th.answer / 100);
  assert.equal(perShare.correct, false);
  assert.match(perShare.trap, /per-share/);
  const del = Array.from({ length: 50 }, (_, s) => D.makeDrill('delta', s, 0)).find((d) => d.answer < -0.2);
  assert.match(D.check(del, -del.answer).trap, /sign/);
  const em = D.makeDrill('expected-move', 1, 0);
  assert.match(D.check(em, 100 * 0.3 * 30 / 365).trap, /square root/);
  const ch = D.makeDrill('assignment', 2, 0);
  const wrong = ch.choices.find((c) => c !== ch.answer);
  const r = D.check(ch, wrong);
  assert.equal(r.correct, false);
  assert.ok(r.why && r.why.length > 10);
});

test('adaptive picker favours weak, unseen and recently missed types', () => {
  const ids = D.DRILL_TYPES.map((t) => t.id);
  let rec = D.emptyRecord();
  for (const id of ids) for (let i = 0; i < 20; i++) rec = D.updateRecord(rec, id, id !== 'margin', 4000);
  for (let i = 0; i < 20; i++) rec = D.updateRecord(rec, 'price', true, 4000);
  const counts = Object.fromEntries(ids.map((id) => [id, 0]));
  for (let s = 0; s < 4000; s++) counts[D.pickType(rec, s)]++;
  const others = ids.filter((id) => id !== 'margin').map((id) => counts[id]);
  assert.ok(counts.margin > 2.5 * Math.max(...others), `margin ${counts.margin} vs others max ${Math.max(...others)}`);
  // unseen beats mastered
  const rec2 = D.updateRecord(D.updateRecord(D.emptyRecord(), 'price', true, 1), 'price', true, 1);
  assert.ok(D.typeWeight(rec2, 'delta') > D.typeWeight(rec2, 'price'));
  // a fresh miss weighs more than an old one at the same accuracy
  let rec3 = D.emptyRecord();
  rec3 = D.updateRecord(rec3, 'delta', false, 1);
  const fresh = D.typeWeight(rec3, 'delta');
  for (let i = 0; i < 10; i++) rec3 = D.updateRecord(rec3, 'price', true, 1);
  assert.ok(fresh > D.typeWeight(rec3, 'delta'));
  // avoid lowers the chance of a repeat
  const flat = D.emptyRecord();
  let same = 0;
  for (let s = 0; s < 2000; s++) if (D.pickType(flat, s, { avoid: 'price' }) === 'price') same++;
  assert.ok(same < 2000 / ids.length / 2);
  assert.equal(D.pickType(rec, 7), D.pickType(rec, 7), 'deterministic by seed');
});

test('updateRecord is pure and moves levels: up after 5 right in a row, down after 2 misses', () => {
  const r0 = D.emptyRecord();
  const frozen = JSON.stringify(r0);
  let r = r0;
  for (let i = 0; i < 5; i++) r = D.updateRecord(r, 'delta', true, 3000 - i * 100);
  assert.equal(JSON.stringify(r0), frozen);
  assert.equal(D.levelFor(r, 'delta'), 1);
  assert.equal(r.types.delta.bestMs, 2600);
  assert.equal(r.types.delta.seen, 5);
  r = D.updateRecord(r, 'delta', false, 1000);
  assert.equal(D.levelFor(r, 'delta'), 1);
  r = D.updateRecord(r, 'delta', false, 1000);
  assert.equal(D.levelFor(r, 'delta'), 0);
  assert.equal(r.types.delta.lastMissed, r.n);
  for (let i = 0; i < 40; i++) r = D.updateRecord(r, 'delta', true, 1000);
  assert.equal(D.levelFor(r, 'delta'), 5);
});

test('record stays under 20 KB after 10,000 updates and many Sprints', () => {
  let r = D.emptyRecord();
  const ids = D.DRILL_TYPES.map((t) => t.id);
  for (let i = 0; i < 10000; i++) {
    r = D.updateRecord(r, ids[i % ids.length], i % 3 !== 0, 1000 + (i % 977) * 37);
    if (i % 50 === 0) r = D.recordSprint(r, { at: '2026-12-14T10:00:00.000Z', score: i % 40, n: 50 });
  }
  const size = JSON.stringify(r).length;
  assert.ok(size < 20 * 1024, `record is ${size} bytes`);
  assert.equal(r.sprints.history.length, 50);
  assert.equal(r.sprints.best, 30);
});
