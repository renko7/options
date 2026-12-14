// Trading Floor Missions: definitions, sessions and the Decision Score (docs/adr/0004).
import * as F from './floor.js';
import { usd } from './fmt.js';
import * as SL from './slaps.js';

const EXDIV = { type: 'exdiv', date: '2026-12-10', amount: 0.5 };

/**
 * Each Mission: market config (minus seed), starting account, risk limit, weights and an objective
 * scorer. The objective scorer sees the finished session and returns { score: 0..1, notes: [] }.
 */
export const MISSIONS = [
  {
    id: 'first-call', number: 1, title: 'The first call', module: 'core-03', modules: [1, 3],
    brief: 'You think ACME will trade up to about $110 by the December expiration on Dec 18. Express that view with options, risking no more than $500. You can trade at any point, but the opening position is what gets graded for the view.',
    goal: 'A bullish position whose worst case is at most $500 and that pays well if ACME reaches $110.',
    market: { start: '2026-11-18', end: '2026-12-18', events: [EXDIV] },
    account: { cash: 10000 }, riskLimit: 500,
    weights: { execution: 0.25, risk: 0.25, objective: 0.5 },
    objective(s) {
      const first = s.snapshots.find((x) => x.hasOptions);
      if (!first) return { score: 0, notes: ['You never opened an option position.'] };
      const atTarget = first.payoffAt(110), worst = first.worst;
      if (atTarget <= 0) return { score: 0.05, notes: [`At $110 your opening position makes ${usd(atTarget, 0)}: it does not pay off on your own view.`] };
      const ratio = atTarget / Math.max(worst, 1);
      return { score: Math.min(1, ratio / 2.2), notes: [`At $110 the opening position makes ${usd(atTarget, 0)} for a worst case of ${usd(worst, 0)}: ${ratio.toFixed(2)} dollars per dollar risked.`, ratio < 1 ? 'Strikes at or above the target pay little when the target is hit; strikes below it pay more per dollar risked.' : 'Good use of the view: the payoff at the target is several times the risk.'] };
    },
  },
  {
    id: 'flat-fortnight', number: 3, title: 'The flat fortnight', module: 'core-05', modules: [4, 5],
    brief: 'You hold 2 ACME December 100 calls, bought today at the ask, because you expected a sharp move within two weeks. ACME then goes nowhere. Decide what to do as time passes.',
    goal: 'Recognize time decay: get out (or move to later expiry) once the move you paid for has not come, before most of the time value is gone.',
    market: { start: '2026-11-18', end: '2026-12-18', realized: 0.1, events: [EXDIV, { type: 'regime', date: '2026-12-07', realized: 0.3 }] },
    account: { cash: 10000 }, preload: [{ ins: { type: 'call', K: 100, expiry: '2026-12-18' }, qty: 2, at: 'ask' }],
    riskLimit: 1000, weights: { execution: 0.2, risk: 0.2, objective: 0.6 },
    objective(s) {
      const thesisEnd = '2026-12-04';
      const exitDay = s.firstDayFlat((p) => !(p.ins.type === 'call' && p.ins.expiry === '2026-12-18'));
      const addedMore = s.fills.some((f) => f.ins.type === 'call' && f.ins.expiry === '2026-12-18' && f.qty > 0 && f.why !== 'preload');
      let score;
      if (!exitDay) score = 0.05;
      else if (exitDay <= thesisEnd) score = 1;
      else score = Math.max(0.1, 1 - 0.12 * F.tradingDays(F.addDays(thesisEnd, 1), exitDay).length);
      if (addedMore) score = Math.max(0, score - 0.3);
      return { score, notes: [exitDay ? `You were out of the December calls on ${exitDay}; your two-week thesis ran out on ${thesisEnd}.` : 'You held the December calls to expiration, paying time decay every day after your reason for owning them had passed.', addedMore ? 'Buying more of a decaying option after the thesis failed doubled the bet on a view the market had already rejected.' : ''].filter(Boolean) };
    },
  },
  {
    id: 'earnings-night', number: 5, title: 'Earnings night', module: 'core-06', modules: [6],
    brief: 'ACME reports after the close on Tuesday, Jan 12. The January options (expiring Jan 15) price a large move. Trade the report with at most $1,000 at risk. Think about what the market is pricing and what usually happens to implied volatility the morning after.',
    goal: 'Hold a position through the report whose expected value is positive given how earnings moves actually turn out here, with risk inside the limit.',
    market: { start: '2027-01-05', end: '2027-01-15', events: [{ type: 'earnings', date: '2027-01-12', move: 0.045, priced: (0.062 / 0.045) ** 2 }] },
    account: { cash: 10000 }, riskLimit: 1000, weights: { execution: 0.2, risk: 0.25, objective: 0.55 },
    objective(s) {
      const through = s.snapshots.find((x) => x.date === '2027-01-12');
      if (!through || !through.hasOptions) return { score: 0.2, notes: ['You held no option position into the report, so there was nothing to grade on the event itself.'] };
      const ev = s.replay.mean;
      const score = Math.max(0, Math.min(1, 0.5 + ev / (0.2 * this.riskLimit)));
      return { score, notes: [`Across ${s.replay.n} Replays of the same decisions, the average result was ${usd(ev, 0)} (against holding cash).`, ev > 0 ? 'The options priced a bigger move than reports here deliver: selling that premium with defined risk had an edge.' : 'Buying the report paid for a move bigger than reports here usually deliver, and the volatility drop after the report took the rest.'] };
    },
  },
  {
    id: 'dividend-trap', number: 6, title: 'The dividend trap', module: 'core-07', modules: [7],
    brief: 'Earlier in the autumn you sold 5 ACME December 80 calls against 500 shares you have owned for years. Today is Tuesday, Dec 8. ACME is near $100 and goes ex-dividend ($0.50) on Thursday, Dec 10. You want to keep the shares this year.',
    goal: 'Keep the 500 shares: avoid being assigned on the December 80 calls before the ex-date, at a sensible cost.',
    market: { start: '2026-12-08', end: '2026-12-18', events: [EXDIV] },
    account: { cash: 2000, stock: 500, stockCost: 40 }, preload: [{ ins: { type: 'call', K: 80, expiry: '2026-12-18' }, qty: -5, at: 'bid' }],
    riskLimit: Infinity, weights: { execution: 0.3, risk: 0, objective: 0.7 },
    objective(s) {
      const assigned = s.events.some((e) => e.type === 'early assignment' || (e.type === 'assignment' && e.ins.K === 80));
      const shares = s.final.stock;
      if (assigned) return { score: 0, notes: ['The December 80 calls were assigned and your shares were called away: the holders exercised for the dividend, exactly as the rule predicts.'] };
      if (shares < 500) return { score: 0.3, notes: [`You kept only ${shares} shares.`] };
      return { score: 1, notes: ['You closed or rolled the short calls before the ex-date and kept all 500 shares.'] };
    },
  },
];

export const missionById = (id) => MISSIONS.find((m) => m.id === id);

/** Stars from a Decision Score: three need 95, two 80, one 60. */
export const starsFor = (score) => (score >= 95 ? 3 : score >= 80 ? 2 : score >= 60 ? 1 : 0);

/** Start a session for a Mission on one Market Path. */
export function startMission(mission, seed) {
  const path = F.generatePath({ ...mission.market, seed });
  const acct = F.newAccount(mission.account || {});
  const s0 = F.stateAt(path, 0);
  for (const p of mission.preload || []) {
    const q = F.quote(s0, p.ins.K, p.ins.expiry, p.ins.type);
    const price = p.at === 'bid' ? q.bid : p.at === 'mid' ? q.mid : q.ask;
    acct.cash -= p.qty * F.MULT * price + Math.abs(p.qty) * F.PER_CONTRACT_FEE;
    acct.positions[`${p.ins.type}:${p.ins.K}:${p.ins.expiry}`] = { ins: p.ins, qty: p.qty, cost: p.qty * F.MULT * price };
    acct.fills.push({ date: s0.date, ins: p.ins, qty: p.qty, price, fee: Math.abs(p.qty) * F.PER_CONTRACT_FEE, why: 'preload', mid: q.mid, bid: q.bid, ask: q.ask });
  }
  const startAccount = structuredClone(acct);
  return { mission, seed, path, i: 0, acct, startAccount, startEquity: F.equity(acct, s0), log: [], snapshots: [snapshot(acct, s0)], slaps: [], fresh: [], done: false };
}

export const sessionState = (s) => F.stateAt(s.path, s.i);

function snapshot(acct, st) {
  const pos = Object.values(acct.positions);
  const value = (S) => pos.reduce((a, p) => a + (p.ins.type === 'stock' ? p.qty * S : p.qty * F.MULT * Math.max(p.ins.type === 'call' ? S - p.ins.K : p.ins.K - S, 0)), 0);
  const v0 = F.marketValue(acct, st);
  return {
    date: st.date,
    hasOptions: pos.some((p) => p.ins.type !== 'stock'),
    positions: pos.map((p) => ({ ins: p.ins, qty: p.qty })),
    worst: F.worstCase(acct, st),
    payoffAt: (S) => value(S) - v0,
  };
}

/** Apply a Learner action now: { kind: 'order', order } or { kind: 'exercise', ins, n }. Returns the result with any new Slaps. */
export function act(s, action) {
  const st = sessionState(s);
  const before = { worst: F.worstCase(s.acct, st) };
  const q = action.kind === 'exercise' ? F.quote(st, action.ins.K, action.ins.expiry, action.ins.type) : null;
  const res = action.kind === 'order' ? F.placeOrder(s.acct, st, action.order) : F.exercise(s.acct, st, action.ins, action.n);
  let slaps = [];
  if (res.ok) {
    s.log.push({ day: s.i, action });
    s.snapshots[s.snapshots.length - 1] = snapshot(s.acct, st);
    slaps = action.kind === 'order' ? SL.slapsForOrder(s.mission, s.acct, st, action.order, res, before) : SL.slapsForExercise(st, action.ins, action.n, q);
    addSlaps(s, slaps);
  }
  return { ...res, slaps };
}

function addSlaps(s, slaps) {
  for (const x of slaps) { s.slaps.push(x); s.fresh.push(x); }
}

/** Slaps raised since the last call (the UI shows these and stops play). */
export function takeFresh(s) { const f = s.fresh; s.fresh = []; return f; }

/** Advance one trading day. Returns false when the Mission has ended. */
export function step(s) {
  if (s.i >= s.path.days.length - 1) { s.done = true; return false; }
  const prev = sessionState(s);
  const nEvents = s.acct.events.length;
  s.i += 1;
  const next = sessionState(s);
  F.advance(s.acct, prev, next);
  s.snapshots.push(snapshot(s.acct, next));
  addSlaps(s, SL.slapsForStep(s.mission, s.acct, prev, next, s.acct.events.slice(nEvents)));
  if (s.mission.slapStep) addSlaps(s, s.mission.slapStep(s, prev, next) || []);
  if (s.i >= s.path.days.length - 1) s.done = true;
  return !s.done;
}

/** Advance to the next day with an event (earnings, ex-dividend, expiration), to the end, or until a Slap. */
export function stepToEvent(s) {
  const evDates = new Set([...(s.mission.market.events || []).flatMap((e) => [e.date, F.addDays(e.date, -1)]), ...Object.values(s.acct.positions).filter((p) => p.ins.expiry).map((p) => p.ins.expiry)]);
  do { if (!step(s)) break; } while (!evDates.has(sessionState(s).date) && !s.fresh.length);
}

/** Advance to the end, stopping early at any Slap. */
export function stepToEnd(s) { while (step(s)) if (s.fresh.length) break; }

/**
 * Finish: Replay the decisions over `n` Market Paths and compute the Decision Score.
 * Execution: fills near the mid score 1, at the bid/ask 0.5. Risk: worst case within the limit scores 1.
 */
export function finish(s, n = 120) {
  const m = s.mission;
  const st = sessionState(s);
  const pnl = F.pnlVsCash(s.acct, st, s.startEquity, s.path.days[0].date);
  const results = Array.from({ length: n }, (_, k) => F.replayDecisions(m.market, s.startAccount, s.log, 50000 + k));
  const mean = results.reduce((a, b) => a + b, 0) / n;
  const sorted = [...results].sort((a, b) => a - b);
  const sd = Math.sqrt(results.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1));
  const replay = { n, results, mean, sd, p10: sorted[Math.floor(n * 0.1)], p50: sorted[Math.floor(n * 0.5)], p90: sorted[Math.floor(n * 0.9)], rank: results.filter((x) => x < pnl).length / n };

  const fills = s.acct.fills.filter((f) => f.why !== 'preload' && f.ins.type !== 'stock');
  let execution = 1;
  if (fills.length) {
    const w = fills.reduce((a, f) => a + Math.abs(f.qty), 0);
    const rel = fills.reduce((a, f) => {
      const half = Math.max((f.ask - f.bid) / 2, 0.005);
      const cost = f.qty > 0 ? (f.price - f.mid) / half : (f.mid - f.price) / half;
      return a + Math.abs(f.qty) * Math.max(0, cost);
    }, 0) / w;
    execution = Math.max(0, Math.min(1, 1 - 0.6 * rel));
  }
  const worst = Math.max(0, ...s.snapshots.map((x) => x.worst));
  const risk = !Number.isFinite(m.riskLimit) ? 1 : worst <= m.riskLimit ? 1 : Number.isFinite(worst) ? m.riskLimit / worst : 0;
  const riskBreach = Number.isFinite(m.riskLimit) && worst > m.riskLimit;
  const unintended = s.acct.events.some((e) => (e.type === 'assignment' || e.type === 'early assignment') && !(m.allowAssignment && m.allowAssignment(e)));
  const liquidated = s.acct.events.some((e) => e.type === 'forced close');

  const finished = { ...s, fills: s.acct.fills, events: s.acct.events, replay, final: { stock: s.acct.positions.stock?.qty || 0 },
    firstDayFlat: (pred) => { for (const snap of s.snapshots) if (snap.positions.every((p) => pred(p))) return snap.date; return null; } };
  const obj = m.objective.call(m, finished);
  const w = m.weights;
  const raw = Math.round(100 * (w.execution * execution + w.risk * risk + w.objective * obj.score));
  const caps = [];
  if (riskBreach) caps.push({ cap: 40, why: 'risk limit breached' });
  if (unintended) caps.push({ cap: 30, why: 'unintended assignment' });
  if (liquidated) caps.push({ cap: 20, why: 'liquidated by the broker' });
  const cap = Math.min(100, ...caps.map((c) => c.cap));
  const penalty = SL.slapPenalty(s.slaps);
  const score = Math.max(0, Math.min(raw, cap) - penalty);
  const stars = starsFor(score);
  return {
    score, stars, pnl, replay, raw, caps, penalty, slaps: s.slaps, riskBreach,
    parts: { execution, risk, objective: obj.score },
    worst, notes: [
      ...obj.notes,
      fills.length ? `Execution: ${Math.round(execution * 100)}/100 (filling at the mid scores 100, at the bid or ask 40).` : 'You made no option trades.',
      Number.isFinite(m.riskLimit) ? (worst <= m.riskLimit ? `Your worst case stayed within the ${usd(m.riskLimit, 0)} limit (largest: ${usd(worst, 0)}).` : `Your worst case reached ${Number.isFinite(worst) ? usd(worst, 0) : 'unlimited'}, over the ${usd(m.riskLimit, 0)} limit.`) : '',
    ].filter(Boolean),
  };
}
