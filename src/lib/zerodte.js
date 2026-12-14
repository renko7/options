// Mission 12, The 0DTE afternoon: a real-time session on HBR's same-day expiration.
// Session state and grading; the page advances the clock one market minute at a time.
import * as I from './intraday.js';
import * as SL from './slaps.js';
import { usd, num } from './fmt.js';
import { starsFor } from './missions.js';

export const ZERO_DTE = {
  id: '0dte-afternoon', number: 12, kind: 'intraday', title: 'The 0DTE afternoon', module: 'core-13', modules: [13],
  brief: 'It is noon on an HBR expiration day. Today\'s options settle in cash on HBR\'s 4:00 p.m. close. Trade them this afternoon with at most $2,000 at risk at any moment. The clock runs in real time: one market minute every second, and it does not stop.',
  goal: 'Positions whose worst case never passes $2,000, traded near the mid, with decisions that make money on average across many afternoons.',
  hint: 'Same-day options lose time value by the minute, so sellers collect quickly, but gamma is enormous near the strikes in the last hour. A defined-risk short structure (an iron butterfly or condor) caps the damage from a sudden move. Spread orders fill near the mid; single market orders pay the full spread.',
  riskLimit: 2000, cash: 25000,
  market: { iv0: 0.17, realized: 0.12, spikeProb: 0.35 },
  weights: { execution: 0.2, risk: 0.3, objective: 0.5 },
};

export function start(seed) {
  const path = I.generateMinutes({ ...ZERO_DTE.market, seed });
  return { mission: ZERO_DTE, seed, path, i: 0, acct: I.newAccount(ZERO_DTE.cash), log: [], worst: 0, slaps: [], fresh: [], done: false, warnedGamma: false };
}

export const state = (s) => I.stateAtMinute(s.path, s.i);

function push(s, list) { for (const x of list) { s.slaps.push(x); s.fresh.push(x); } }
export function takeFresh(s) { const f = s.fresh; s.fresh = []; return f; }

const slap = (id, m, text, cost = null) => ({ id, date: I.clock(m), text, cost, ...SL.SLAPS[id] });

/** Place an order now. order: { legs: [{ ins: { type, K }, qty }], limit? }. */
export function act(s, order) {
  if (s.done) return { ok: false, reason: 'The market has closed.' };
  const st = state(s);
  const before = I.worstCase(s.acct, st);
  const res = I.placeOrder(s.acct, st, order);
  if (!res.ok) return { ...res, slaps: [] };
  s.log.push({ i: s.i, order });
  const out = [];
  if (res.filled && order.limit === undefined) {
    const cost = order.legs.reduce((a, l, k) => { const q = I.quote(st, l.ins.K, l.ins.type); return a + Math.abs(l.qty) * 100 * Math.abs(res.prices[k] - q.mid); }, 0);
    if (cost >= 10) out.push(slap('market-order', st.m, `Market order: ${usd(cost, 0)} paid over the mids. On same-day index options the spread is a large share of the price; a limit at the mid fills often.`, cost));
  }
  const w = I.worstCase(s.acct, st);
  s.worst = Math.max(s.worst, w);
  if (w > ZERO_DTE.riskLimit && before <= ZERO_DTE.riskLimit) out.push(slap('risk-breach', st.m, `Your worst case is now ${usd(w, 0)}, over the ${usd(ZERO_DTE.riskLimit, 0)} limit. That caps this Mission at 40.`, w - ZERO_DTE.riskLimit));
  push(s, out);
  return { ...res, slaps: out };
}

export function cancelAll(s) { s.acct.orders = []; s.log.push({ i: s.i, cancel: true }); }

/** One market minute. Returns false once 4:00 p.m. settlement has happened. */
export function tick(s) {
  if (s.done) return false;
  const prev = state(s);
  s.i += 1;
  const next = state(s);
  I.advanceMinute(s.acct, prev, next);
  if (next.m < I.CLOSE_MIN) s.worst = Math.max(s.worst, I.worstCase(s.acct, next));
  // short options near the money in the last 30 minutes: gamma decides the result, not you
  if (!s.warnedGamma && next.m >= I.CLOSE_MIN - 30 && next.m < I.CLOSE_MIN) {
    const near = Object.values(s.acct.positions).filter((p) => p.qty < 0 && Math.abs(p.ins.K - next.S) <= 10);
    if (near.length) {
      s.warnedGamma = true;
      const g = I.greeks(s.acct, next);
      push(s, [slap('pin-risk', next.m, `It is ${I.clock(next.m)} and you are short the ${near.map((p) => num(p.ins.K, 0)).join(' and ')} ${near.length > 1 ? 'strikes' : near[0].ins.type}, within 10 points of HBR. Your gamma is ${num(g.gamma, 1)}: a 10-point move changes your delta by ${num(Math.abs(g.gamma) * 10, 0)}. In the last half hour, near-the-money shorts are a coin flip at the settlement price.`)]);
    }
  }
  if (next.m >= I.CLOSE_MIN) s.done = true;
  return !s.done;
}

/** Grade: Replay the decisions over n afternoons (with and without spikes, as drawn). */
export function finish(s, n = 120) {
  const m = ZERO_DTE;
  const pnl = s.acct.cash - m.cash;
  const results = Array.from({ length: n }, (_, k) => I.replay(m.market, m.cash, s.log, 70000 + k));
  const mean = results.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(results.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1));
  const sorted = [...results].sort((a, b) => a - b);
  const replay = { n, results, mean, sd, p10: sorted[Math.floor(n * 0.1)], p50: sorted[Math.floor(n * 0.5)], p90: sorted[Math.floor(n * 0.9)], rank: results.filter((x) => x < pnl).length / n };

  const fills = s.acct.fills;
  let execution = fills.length ? 1 : 0;
  if (fills.length) {
    const w = fills.reduce((a, f) => a + Math.abs(f.qty), 0);
    const rel = fills.reduce((a, f) => { const half = Math.max((f.ask - f.bid) / 2, 0.005); return a + Math.abs(f.qty) * Math.max(0, f.qty > 0 ? (f.price - f.mid) / half : (f.mid - f.price) / half); }, 0) / w;
    execution = Math.max(0, Math.min(1, 1 - 0.6 * rel));
  }
  const riskBreach = s.worst > m.riskLimit;
  const risk = riskBreach ? m.riskLimit / s.worst : 1;
  // the edge in same-day premium is small: $120 a trade on average (6% of the risk limit) scores full marks
  const objective = fills.length ? Math.max(0, Math.min(1, 0.5 + mean / (0.12 * m.riskLimit))) : 0;
  const raw = Math.round(100 * (m.weights.execution * execution + m.weights.risk * risk + m.weights.objective * objective));
  const caps = riskBreach ? [{ cap: 40, why: 'risk limit breached' }] : [];
  const penalty = SL.slapPenalty(s.slaps);
  const score = Math.max(0, Math.min(raw, riskBreach ? 40 : 100) - penalty);
  const notes = [
    fills.length ? `Across ${n} Replays of your orders, at the same minutes on other afternoons, the average result was ${usd(mean, 0)}.` : 'You made no trades, so there was nothing to grade.',
    mean > 0 ? 'Same-day options here price more movement than usually happens, so defined-risk selling had an edge on average, paid for with the occasional spike.' : fills.length ? 'Your orders lost money on average across afternoons: same-day premium bought here is usually worth less than its price.' : '',
    fills.length ? `Execution: ${Math.round(execution * 100)}/100.` : '',
    riskBreach ? `Your worst case reached ${usd(s.worst, 0)}, over the ${usd(m.riskLimit, 0)} limit.` : `Your worst case stayed within ${usd(m.riskLimit, 0)} (largest ${usd(s.worst, 0)}).`,
    s.path.spike ? `This afternoon's spike: HBR jumped ${(s.path.spike.size * 100).toFixed(1)}% at ${I.clock(s.path.spike.minute)}.` : 'This afternoon had no spike.',
  ].filter(Boolean);
  return { score, stars: starsFor(score), pnl, decisionPnl: pnl, ev: mean, replay, raw, caps, penalty, slaps: s.slaps, riskBreach, worst: s.worst, parts: { execution, risk, objective }, notes };
}
