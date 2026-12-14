// Generated Missions and the Daily Challenge (CONTEXT.md). Each template turns a seed into a Mission
// in the same shape as the fixed ones in missions.js, graded the same way, with no hints.
import * as F from './floor.js';
import { rng } from './sim.js';
import { usd, pct, num } from './fmt.js';
import { RANKS } from './career.js';

const START_DATES = F.tradingDays('2026-11-18', '2027-02-26');
const pick = (u, xs) => xs[Math.floor(u() * xs.length)];
const between = (u, a, b) => a + (b - a) * u();
const round = (x, step) => Math.round(x / step) * step;
const fmtDate = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const nthTradingDay = (from, n) => F.tradingDays(from, F.addDays(from, n * 2 + 10))[n];
/** Monthly (third-Friday) expirations at least `minDays` after `from`. */
function monthlyAfter(from, minDays) {
  return F.expirationsBetween(F.addDays(from, minDays), F.addDays(from, minDays + 70)).find((e) => { const d = +e.slice(8); return d >= 15 && d <= 21; });
}
const marketFor = (rank, extra) => ({ ...(rank >= 2 ? { gapProb: 0.02, gapSize: 0.04 } : {}), ...extra });

/** Ratio of payoff at a target to worst case, for the best plain call/put or vertical at one expiry. */
function bestRatio(state, expiry, target, type) {
  const strikes = F.chainAt(state, { horizon: 400 }).find((c) => c.expiry === expiry)?.rows.map((r) => r.K) || [];
  const val = (K, X) => Math.max(type === 'call' ? X - K : K - X, 0);
  let best = 0;
  for (const K1 of strikes) {
    const c1 = F.quote(state, K1, expiry, type).mid;
    if (c1 > 0.05) best = Math.max(best, (val(K1, target) - c1) / c1);
    for (const K2 of strikes) {
      if (type === 'call' ? K2 <= K1 : K2 >= K1) continue;
      const debit = c1 - F.quote(state, K2, expiry, type).mid;
      if (debit > 0.05) best = Math.max(best, (val(K1, target) - val(K2, target) - debit) / debit);
    }
  }
  return best;
}

export const TEMPLATES = {
  view(u, rank, size) {
    const start = pick(u, START_DATES);
    const up = u() < 0.6;
    const move = round(between(u, 0.05, 0.12), 0.01);
    const expiry = monthlyAfter(start, Math.round(between(u, 20, 50)));
    const target = round(100 * (1 + (up ? move : -move)), 1);
    const limit = round(between(u, 400, 1000) * size, 50);
    const type = up ? 'call' : 'put';
    return {
      title: `${up ? 'Bull' : 'Bear'} view to ${usd(target, 0)}`, module: 'core-10', modules: [3, 10],
      brief: `You expect ACME to ${up ? 'rise' : 'fall'} to about ${usd(target, 0)} by the ${fmtDate(expiry)} expiration. Express the view with at most ${usd(limit, 0)} at risk.`,
      goal: `A position whose worst case is at most ${usd(limit, 0)} and that pays as much as possible per dollar risked at ${usd(target, 0)}.`,
      market: marketFor(rank, { start, end: expiry, events: [] }), account: { cash: 10000 * size }, riskLimit: limit,
      weights: { execution: 0.2, risk: 0.25, objective: 0.55 },
      objective(s) {
        const first = s.snapshots.find((x) => x.hasOptions);
        if (!first || !Number.isFinite(first.worst) || first.worst <= 0) return { score: 0, notes: [first ? 'Your opening position had unlimited risk.' : 'You never opened a position.'] };
        const ratio = first.payoffAt(target) / first.worst;
        const best = bestRatio(F.stateAt(s.path, 0), expiry, target, type);
        return { score: Math.max(0, Math.min(1, ratio / (0.85 * best))), notes: [`At ${usd(target, 0)} your opening position makes ${num(ratio, 2)} dollars per dollar risked. The best single ${type} or vertical in that expiration made ${num(best, 2)}.`] };
      },
    };
  },

  earnings(u, rank, size) {
    const start = pick(u, START_DATES.slice(0, -20));
    const date = nthTradingDay(start, 3);
    const expiry = F.expirationsBetween(F.addDays(date, 1), F.addDays(date, 9))[0];
    const move = round(between(u, 0.04, 0.08), 0.005);
    const pricedMove = move * pick(u, [0.75, 0.85, 1.2, 1.35]);
    const limit = round(1000 * size, 50);
    return {
      title: `Earnings on ${fmtDate(date)}`, module: 'core-06', modules: [6, 11],
      brief: `ACME reports after the close on ${fmtDate(date)}. The options expiring ${fmtDate(expiry)} price the report. Trade it, or don't, with at most ${usd(limit, 0)} at risk. Nothing tells you whether the market has the move right.`,
      goal: 'Decisions with a positive expected value across many reports like this one, with risk inside the limit.',
      market: marketFor(rank, { start, end: expiry, events: [{ type: 'earnings', date, move, priced: (pricedMove / move) ** 2 }] }),
      account: { cash: 10000 * size }, riskLimit: limit, weights: { execution: 0.2, risk: 0.25, objective: 0.55 },
      objective(s) {
        const ev = s.replay.mean;
        const traded = s.fills.some((f) => f.ins.type !== 'stock');
        const rich = pricedMove > move;
        const notes = [`The options priced a move of about ${pct(pricedMove, 1)}; reports here move about ${pct(move, 1)}. The report was ${rich ? 'overpriced: selling defined-risk premium had the edge' : 'underpriced: buying the move had the edge'}.`];
        if (!traded) return { score: 0.35, notes: [...notes, 'You stayed out. With a mispriced report in front of you, that left the edge on the table.'] };
        notes.push(`Across ${s.replay.n} Replays your decisions averaged ${usd(ev, 0)}.`);
        return { score: Math.max(0, Math.min(1, 0.5 + ev / (0.2 * limit))), notes };
      },
    };
  },

  dividend(u, rank, size) {
    const ex = pick(u, F.tradingDays('2026-12-01', '2027-02-26'));
    const start = F.tradingDays(F.addDays(ex, -9), ex).slice(-3)[0];
    const n = Math.max(1, Math.round(5 * size));
    const amount = round(between(u, 0.4, 1.2), 0.05);
    const depth = pick(u, [0.75, 0.82, 0.88, 0.95]);
    const K = round(100 * depth, 5);
    const expiry = monthlyAfter(ex, 3);
    return {
      title: `Dividend of ${usd(amount)} on ${fmtDate(ex)}`, module: 'core-07', modules: [7],
      brief: `You own ${n * 100} ACME shares and are short ${n} ${fmtDate(expiry)} ${K} calls against them. ACME goes ex-dividend ${usd(amount)} on ${fmtDate(ex)}. You want to keep the shares, and you do not want to pay for protection you do not need.`,
      goal: 'Keep the shares through the ex-date, acting only if the calls are really at risk of early assignment.',
      market: marketFor(rank, { start, end: F.addDays(ex, 3), events: [{ type: 'exdiv', date: ex, amount }] }),
      account: { cash: 2000 * size, stock: n * 100, stockCost: 70 }, preload: [{ ins: { type: 'call', K, expiry }, qty: -n, at: 'bid' }],
      riskLimit: Infinity, weights: { execution: 0.3, risk: 0, objective: 0.7 },
      objective(s) {
        if (s.events.some((e) => e.type === 'early assignment')) return { score: 0, notes: ['The calls were assigned for the dividend and the shares went with them.'] };
        const k = s.path.days.findIndex((d) => F.tradingDays(F.addDays(d.date, 1), ex).length === 1 && d.date < ex);
        const atRisk = k >= 0 && F.shouldExerciseForDividend(F.stateAt(s.path, k), { type: 'call', K, expiry }, { date: ex, amount });
        const acted = s.fills.some((f) => f.why !== 'preload' && f.ins.type === 'call' && f.ins.K === K && f.qty > 0);
        if (atRisk) return { score: acted ? 1 : 0.5, notes: [`The day before the ex-date the ${K} calls' remaining time value was below the ${usd(amount)} dividend: they were at risk. ${acted ? 'You closed or rolled them in time.' : 'They escaped assignment on this path only by luck.'}`] };
        return { score: acted ? 0.6 : 1, notes: [`The ${K} calls still held more time value than the ${usd(amount)} dividend, so exercising them early made no sense for their holders. ${acted ? 'Buying them back paid spread and fees for protection you did not need.' : 'You correctly left them alone.'}`] };
      },
    };
  },

  hedge(u, rank, size) {
    const start = pick(u, START_DATES.slice(0, -20));
    const date = nthTradingDay(start, Math.round(between(u, 2, 5)));
    const expiry = F.expirationsBetween(F.addDays(date, 1), F.addDays(date, 9))[0];
    const shares = Math.round(between(u, 3, 8) * size) * 100;
    const budget = round(shares * between(u, 1.5, 3.5), 50);
    const floorPct = round(between(u, 0.08, 0.14), 0.01);
    const limit = round(shares * 100 * floorPct, 50);
    return {
      title: `Hedge ${shares} shares through a report`, module: 'core-09', modules: [9],
      brief: `You hold ${shares} ACME shares and will not sell them before the report after the close on ${fmtDate(date)}. Cap the damage at ${usd(limit, 0)} (worst case at the ${fmtDate(expiry)} expiration) from the first close through the morning after, spending at most ${usd(budget, 0)} net.`,
      goal: `Worst case at most ${usd(limit, 0)} through the report, net cost at most ${usd(budget, 0)}, shares kept.`,
      market: marketFor(rank, { start, end: expiry, events: [{ type: 'earnings', date, move: round(between(u, 0.05, 0.09), 0.005), priced: 1.1 }] }),
      account: { cash: 3000 * size, stock: shares, stockCost: 80 }, riskLimit: limit, riskFromDay: 1, riskUntil: F.tradingDays(F.addDays(date, 1), F.addDays(date, 6))[0],
      weights: { execution: 0.2, risk: 0.35, objective: 0.45 },
      objective(s) {
        const fills = s.fills.filter((f) => f.ins.type !== 'stock' && f.date <= date);
        if (!fills.length) return { score: 0, notes: ['No protection was bought.'] };
        const net = fills.reduce((a, f) => a + f.qty * F.MULT * f.price + f.fee, 0);
        let score = net <= budget ? 1 : Math.max(0, 1 - (net - budget) / budget);
        if (s.final.stock < shares) score *= 0.3;
        return { score, notes: [`Net spent on protection: ${usd(net, 0)} against a ${usd(budget, 0)} budget.`, s.final.stock < shares ? 'Some shares were called away.' : ''].filter(Boolean) };
      },
    };
  },

  decay(u, rank, size) {
    const start = pick(u, START_DATES.slice(0, -30));
    const expiry = monthlyAfter(start, 25);
    const days = Math.round(between(u, 6, 10));
    const thesisEnd = nthTradingDay(start, days);
    const n = Math.max(1, Math.round(2 * size));
    const K = pick(u, [100, 105]);
    return {
      title: `A ${days}-day thesis`, module: 'core-05', modules: [4, 5],
      brief: `You bought ${n} ACME ${fmtDate(expiry)} ${K} calls expecting a sharp rise within ${days} trading days, by ${fmtDate(thesisEnd)}. Manage them.`,
      goal: 'Hold while the thesis is alive; once its deadline passes without the move, get out (or keep the position only if the move came).',
      market: marketFor(rank, { start, end: expiry, realized: pick(u, [0.12, 0.2, 0.35]), drift: pick(u, [0, 0, 0.8]), events: [] }),
      account: { cash: 10000 * size }, preload: [{ ins: { type: 'call', K, expiry }, qty: n, at: 'ask' }],
      riskLimit: Infinity, weights: { execution: 0.2, risk: 0, objective: 0.8 },
      objective(s) {
        const k = s.path.days.findIndex((d) => d.date === thesisEnd);
        const moved = k >= 0 && s.path.days[k].close >= K + 4;
        const exitDay = s.firstDayFlat((p) => !(p.ins.type === 'call' && p.ins.K === K && p.ins.expiry === expiry));
        if (moved) return { score: exitDay && exitDay < thesisEnd ? 0.6 : 1, notes: [`ACME closed at ${usd(s.path.days[k].close)} on the deadline: the thesis came true.${exitDay && exitDay < thesisEnd ? ' You sold before it had its chance.' : ''}`] };
        if (!exitDay) return { score: 0.05, notes: ['The move never came and you held to expiration, paying time decay long after the reason to own the calls had gone.'] };
        const late = Math.max(0, F.tradingDays(F.addDays(thesisEnd, 1), exitDay).length);
        return { score: exitDay <= thesisEnd ? 0.9 : Math.max(0.1, 1 - 0.15 * late), notes: [`The deadline ${thesisEnd} passed without the move; you were out on ${exitDay}${late ? `, ${late} trading day${late > 1 ? 's' : ''} late` : ''}.`] };
      },
    };
  },

  sharesOrOptions(u, rank, size) {
    const start = pick(u, START_DATES.slice(0, 40));
    const months = pick(u, [1, 2, 4]);
    const end = F.tradingDays(F.addDays(start, months * 30), F.addDays(start, months * 30 + 6))[0];
    const drift = pick(u, [0.15, 0.3, 0.6]);
    const iv = pick(u, [0.24, 0.3, 0.4]);
    const realized = pick(u, [0.22, 0.3]);
    const expiry = monthlyAfter(end, 0) || end;
    return {
      title: `${months}-month bull view`, module: 'core-03', modules: [3],
      brief: `You expect ACME to drift higher over the next ${months} month${months > 1 ? 's' : ''} (you'll be graded at the ${fmtDate(end)} close). Implied volatility is ${pct(iv, 0)}. Choose your instrument: shares, calls or a spread. Size does not matter here; return for the risk taken does.`,
      goal: 'The best return per unit of risk across many paths: the ratio of the average result to its spread, compared with shares, an at-the-money call and a call spread.',
      market: marketFor(rank, { start, end, ivBase: iv, iv0: iv, realized, drift, events: [] }), account: { cash: 100000 }, chainHorizon: 200,
      riskLimit: Infinity, weights: { execution: 0.15, risk: 0, objective: 0.85 },
      benchmarks: [
        { name: '100 shares', legs: [{ ins: { type: 'stock' }, qty: 100 }] },
        { name: `1 ${fmtDate(expiry)} 100 call`, legs: [{ ins: { type: 'call', K: 100, expiry }, qty: 1 }] },
        { name: `1 ${fmtDate(expiry)} 100/110 call spread`, legs: [{ ins: { type: 'call', K: 100, expiry }, qty: 1 }, { ins: { type: 'call', K: 110, expiry }, qty: -1 }] },
      ],
      objective(s) {
        const sharpe = (xs) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1)) || 1; return m / sd; };
        const runs = this.benchmarks.map((b) => ({ name: b.name, sr: sharpe(Array.from({ length: s.replay.n }, (_, k) => F.replayDecisions(this.market, s.startAccount, [{ day: 0, action: { kind: 'combo', combo: { legs: b.legs } } }], 50000 + k))) }));
        const best = runs.reduce((a, b) => (b.sr > a.sr ? b : a));
        if (!s.log.length) return { score: 0, notes: ['You took no position.'] };
        const mine = sharpe(s.replay.results);
        return { score: Math.max(0, Math.min(1, mine / Math.max(best.sr, 0.05))), notes: [`Return per unit of risk across ${s.replay.n} paths: yours ${num(mine, 2)}; ${runs.map((r) => `${r.name} ${num(r.sr, 2)}`).join(', ')}. Best here: ${best.name}.`, best.name.includes('shares') ? 'This time shares were the better tool: the move was slow or the options expensive.' : 'This time an option structure beat the shares.'] };
      },
    };
  },
};

const TEMPLATE_IDS = Object.keys(TEMPLATES);

/** A Generated Mission from a seed and a Rank (0 = Retail trader). */
export function generateMission(seed, rank = 0, template) {
  const u = rng(seed * 2654435761 % 2147483647 || 1);
  const id = template || TEMPLATE_IDS[Math.floor(u() * TEMPLATE_IDS.length)];
  const size = RANKS[Math.min(rank, RANKS.length - 1)].size;
  const m = TEMPLATES[id](u, rank, size);
  return { ...m, id: `gen-${id}-${seed}`, template: id, number: null, generated: true, seed, rank };
}

/** The Daily Challenge for a UTC date (YYYY-MM-DD): the same Mission for every Learner. */
export function dailyMission(date) {
  let h = 0;
  for (const ch of `daily|${date}`) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  const m = generateMission(h % 1e9, 1);
  return { ...m, id: `daily-${date}`, daily: date, title: `Daily Challenge: ${m.title}` };
}

export const todayUTC = () => new Date().toISOString().slice(0, 10);
