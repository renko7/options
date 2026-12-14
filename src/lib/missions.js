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
    slapStep(s, prev, next) {
      const holding = Object.values(s.acct.positions).some((p) => p.ins.type === 'call' && p.ins.expiry === '2026-12-18' && p.qty > 0);
      if (holding && prev.date <= '2026-12-04' && next.date > '2026-12-04') {
        const g = F.positionGreeks(s.acct, next);
        return [{ id: 'thesis-expired', ...SL.SLAPS['thesis-expired'], date: next.date, cost: -g.theta, text: `Your two weeks are up and the move never came, yet you still hold the calls. They now lose about ${usd(-g.theta, 0)} a day to time decay, faster each day toward expiration. A thesis with a deadline needs an exit on that deadline.` }];
      }
      return [];
    },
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
  {
    id: 'getting-filled', number: 2, title: 'Getting filled', module: 'core-08', modules: [2, 8],
    brief: 'You want 10 ACME January 110 calls for a longer-term view. This strike trades thinly: the spread is wide and only a few contracts show at the bid and ask. Own all 10 by the close on Friday, Nov 20, paying as little over fair value as you can.',
    goal: 'Own 10 January 110 calls by the Nov 20 close, filled close to the mid.',
    hint: 'A market order for 10 takes the 2 contracts shown at the ask, then walks up the book. A limit near the mid often fills; the further toward the ask you go, the surer the fill. Each option gets one chance to fill inside the spread per day, so re-sending the same price the same day changes nothing.',
    market: { start: '2026-11-18', end: '2026-11-24', depth: 2, spreadMult: 4, realized: 0.25, events: [] },
    account: { cash: 10000 }, riskLimit: 3000, mustTrade: true,
    weights: { execution: 0.6, risk: 0, objective: 0.4 },
    objective(s) {
      const deadline = '2026-11-20';
      const target = { type: 'call', K: 110, expiry: '2027-01-15' };
      const owned = s.fills.filter((f) => f.date <= deadline && f.ins.type === 'call' && f.ins.K === target.K && f.ins.expiry === target.expiry).reduce((a, f) => a + f.qty, 0);
      const got = Math.max(0, Math.min(10, owned));
      const score = got >= 10 ? 1 : 0.6 * got / 10;
      return { score, notes: [got >= 10 ? 'You owned all 10 calls by the deadline.' : `By the Nov 20 close you owned ${got} of the 10 calls. A position you meant to have and didn't get is its own cost.`] };
    },
  },
  {
    id: 'stay-neutral', number: 4, title: 'Stay neutral', module: 'core-05', modules: [5],
    brief: 'Your desk sold 10 ACME December 100 straddles this morning (10 calls and 10 puts). The market has turned violent. Your job for the next eight sessions: keep the book within ±150 shares of delta at every close, hedging with ACME shares.',
    goal: 'At each close, after your trades, net delta between −150 and +150 shares.',
    hint: 'Short gamma: every move pushes your delta against you, so you must buy shares after rallies and sell after drops. The Delta stat under your positions is the number that is graded. Shares fill one cent from the price with no commission.',
    market: { start: '2026-11-18', end: '2026-12-01', realized: 0.5, gapProb: 0.15, gapSize: 0.03, events: [] },
    account: { cash: 60000 },
    preload: [{ ins: { type: 'call', K: 100, expiry: '2026-12-18' }, qty: -10, at: 'bid' }, { ins: { type: 'put', K: 100, expiry: '2026-12-18' }, qty: -10, at: 'bid' }],
    riskLimit: Infinity, weights: { execution: 0.15, risk: 0, objective: 0.85 },
    band: 150,
    slapStep(s, prev) {
      const d = F.positionGreeks(s.acct, prev).delta;
      (s.track = s.track || []).push({ date: prev.date, delta: d });
      if (Math.abs(d) <= this.band) return [];
      return [{ id: 'delta-band', ...SL.SLAPS['delta-band'], date: prev.date, cost: null, text: `You closed ${prev.date} with a net delta of ${Math.round(d)} shares, outside the ±${this.band} band. A ${usd(1)} move against you from here costs about ${usd(Math.abs(d), 0)}, and the gamma makes the next dollar cost more.` }];
    },
    objective(s) {
      const t = s.track || [];
      if (!t.length) return { score: 0, notes: ['No closes were recorded.'] };
      const ok = t.filter((x) => Math.abs(x.delta) <= this.band).length;
      const worst = t.reduce((a, x) => (Math.abs(x.delta) > Math.abs(a.delta) ? x : a));
      return { score: ok / t.length, notes: [`${ok} of ${t.length} closes inside the ±${this.band} band. Largest miss: ${Math.round(worst.delta)} shares on ${worst.date}.`] };
    },
  },
  {
    id: 'margin-call', number: 7, title: 'The margin call', module: 'core-08', modules: [8],
    brief: 'You sold 10 ACME December 95 puts in a $25,000 margin account, collecting the premium. The position uses most of your buying power. Run it to the December expiration.',
    goal: 'Get through December without a forced liquidation, and without a margin call if you can manage it.',
    hint: 'Naked puts are margined at 20% of the stock price minus the out-of-the-money amount, and the requirement rises as the stock falls, exactly when your losses grow. Watch buying power, not just P&L. A margin call must be met by the next close, or the broker closes positions for you at the bid and ask.',
    market: { start: '2026-11-18', end: '2026-12-18', realized: 0.32, events: [{ type: 'gap', date: '2026-11-24', size: -0.11 }, { type: 'regime', date: '2026-11-24', iv: 0.5, realized: 0.45 }, EXDIV] },
    account: { cash: 25000 },
    preload: [{ ins: { type: 'put', K: 95, expiry: '2026-12-18' }, qty: -10, at: 'bid' }],
    riskLimit: Infinity, weights: { execution: 0.2, risk: 0, objective: 0.8 },
    allowAssignment: (e) => e.type === 'assignment' && e.ins.type === 'put',
    objective(s) {
      const called = s.events.filter((e) => e.type === 'margin call');
      const forced = s.events.some((e) => e.type === 'forced close');
      if (forced) return { score: 0, notes: ['The broker liquidated your positions. A margin call left unmet for one day ends this way, at the worst prices of the move.'] };
      if (called.length) return { score: 0.55, notes: [`You received ${called.length} margin call${called.length > 1 ? 's' : ''} and met ${called.length > 1 ? 'them' : 'it'} in time. The position was sized so that one bad gap took the account to the edge.`] };
      return { score: 1, notes: ['No margin call: you cut size or bought protection before the drop could force your hand.'] };
    },
  },
  {
    id: 'covered-calls', number: 8, title: 'Three months of covered calls', module: 'core-09', modules: [9],
    brief: 'You own 500 ACME shares and want income from them through February. Sell covered calls each month: the December, January and February expirations. ACME goes ex-dividend on Dec 10 and reports earnings on Jan 12.',
    goal: 'Keep at least 4 calls sold against the shares in each of the three monthly cycles, at sensible strikes (delta 0.15 to 0.45 when sold), without losing the shares to early assignment.',
    hint: 'Being called away at expiration is part of the deal and is not penalised. Early assignment the night before the ex-date is: in-the-money calls with little time value get exercised for the dividend. Earnings week makes January premium richer, and riskier.',
    market: { start: '2026-11-18', end: '2027-02-19', events: [EXDIV, { type: 'earnings', date: '2027-01-12', move: 0.06, priced: 1.2 }] },
    account: { cash: 5000, stock: 500, stockCost: 100 },
    riskLimit: Infinity, weights: { execution: 0.25, risk: 0, objective: 0.75 },
    allowAssignment: (e) => e.type === 'assignment',
    objective(s) {
      const cycles = ['2026-12-18', '2027-01-15', '2027-02-19'];
      const calledAway = s.events.find((e) => e.type === 'assignment' && e.ins.type === 'call');
      const notes = [];
      const scores = cycles.map((exp) => {
        if (calledAway && calledAway.date < exp && !s.fills.some((f) => f.ins.type === 'call' && f.ins.expiry === exp && f.qty < 0)) { notes.push(`${exp}: shares already called away.`); return 0.7; }
        const sold = s.fills.filter((f) => f.ins.type === 'call' && f.ins.expiry === exp && f.qty < 0 && f.why !== 'forced');
        const n = -sold.reduce((a, f) => a + f.qty, 0);
        if (n < 4) { notes.push(`${exp} cycle: ${n} calls sold, fewer than the 4 needed.`); return 0.25 * n / 4; }
        const deltas = sold.map((f) => s.deltaAt(f));
        const avg = deltas.reduce((a, d) => a + d, 0) / deltas.length;
        const good = avg >= 0.15 && avg <= 0.45;
        notes.push(`${exp} cycle: ${n} calls sold at an average delta of ${avg.toFixed(2)}${good ? '.' : avg > 0.45 ? ', close enough to the money that the shares were likely to go.' : ', so little premium that the shares carried nearly all the risk for almost no income.'}`);
        return good ? 1 : 0.6;
      });
      return { score: scores.reduce((a, b) => a + b, 0) / 3, notes };
    },
  },
  {
    id: 'protect-the-gain', number: 9, title: 'Protect the gain', module: 'core-09', modules: [9],
    brief: 'You bought 500 ACME shares at $60 and they now trade near $100. Earnings come out after the close on Tuesday, Jan 12, and you will not sell before the report. Limit the damage a bad report can do, spending no more than $1,500 net on protection.',
    goal: 'From the first close through the morning after the report, a worst case at the Jan 15 expiration of at most $6,000, for a net cost of $1,500 or less, keeping the shares.',
    hint: 'Your worst case now is the whole $50,000 position. A put sets a floor; selling a call above the market pays for the put but caps the upside (a collar). Implied vol is high into the report, so puts are expensive and calls rich. You have until the first close to get the protection on.',
    market: { start: '2027-01-05', end: '2027-01-15', events: [{ type: 'earnings', date: '2027-01-12', move: 0.07, priced: 1.1 }] },
    account: { cash: 3000, stock: 500, stockCost: 60 },
    riskLimit: 6000, riskFromDay: 1, riskUntil: '2027-01-13', weights: { execution: 0.2, risk: 0.3, objective: 0.5 },
    objective(s) {
      const hedgeFills = s.fills.filter((f) => f.ins.type !== 'stock' && f.why !== 'preload' && f.date <= '2027-01-12');
      const net = hedgeFills.reduce((a, f) => a + f.qty * F.MULT * f.price + f.fee, 0);
      const shares = s.final.stock;
      const notes = [`Net spent on protection: ${usd(net, 0)} against a $1,500 budget.`];
      let score = net <= 1500 ? 1 : Math.max(0, 1 - (net - 1500) / 1500);
      if (shares < 500) { score *= 0.3; notes.push(`You ended with ${shares} shares: the brief was to keep them.`); }
      if (!hedgeFills.length) { score = 0; notes.push('No protection was bought: the report hit an unhedged $50,000 position.'); }
      return { score, notes };
    },
  },
  {
    id: 'defined-risk-bull', number: 10, title: 'Defined-risk bull', module: 'core-10', modules: [10],
    brief: 'You expect ACME to reach about $108 by the January expiration on Jan 15, but you will not risk more than $750 on the idea. Build the position, then manage it through the Dec 10 ex-dividend date, the Jan 12 report and expiration.',
    goal: 'A position whose worst case is at most $750 that pays as much as possible at $108, managed to the end without an unplanned assignment.',
    hint: 'A call spread trades some upside above your target for a much lower cost. The short strike near the target gives the most per dollar risked at the target. Watch the short call before the ex-date, and close the spread before expiration if the stock sits near a strike.',
    market: { start: '2026-11-18', end: '2027-01-15', events: [EXDIV, { type: 'earnings', date: '2027-01-12', move: 0.05, priced: 1 }] },
    account: { cash: 10000 }, riskLimit: 750,
    weights: { execution: 0.2, risk: 0.25, objective: 0.55 },
    objective(s) {
      const first = s.snapshots.find((x) => x.hasOptions);
      if (!first) return { score: 0, notes: ['You never opened a position.'] };
      if (!Number.isFinite(first.worst)) return { score: 0, notes: ['Your opening position had unlimited risk.'] };
      const atTarget = first.payoffAt(108), ratio = atTarget / Math.max(first.worst, 1);
      return { score: Math.max(0, Math.min(1, ratio / 1.6)), notes: [`At $108 the opening position makes ${usd(atTarget, 0)} for a worst case of ${usd(first.worst, 0)}: ${ratio.toFixed(2)} dollars per dollar risked.`, ratio < 0.8 ? 'A single long call pays for upside far past the target that the view does not need. Selling a call near the target pays for most of the one you buy.' : 'The structure matches the view: most of the payoff sits at the target.'] };
    },
  },
  {
    id: 'range-trade', number: 11, title: 'The range trade', module: 'core-12', modules: [11, 12],
    brief: 'You sold 2 ACME December 85/90/110/115 iron condors this morning for a credit, betting ACME stays between $90 and $110 until Dec 18. Manage the position as the month unfolds.',
    goal: 'If ACME tests a short strike (closes within $2 of it), cut or roll that side within two trading days. If it never does, leave the trade alone.',
    hint: 'The maximum loss is the $5 width minus the credit, times 200. Adjusting late is the classic way condors lose: the tested side gains delta fast as the stock approaches the short strike. Closing the whole condor is also a valid cut.',
    market: { start: '2026-11-18', end: '2026-12-18', drift: 0.6, events: [EXDIV, { type: 'gap', date: '2026-11-30', size: 0.05 }] },
    account: { cash: 10000 },
    preload: [
      { ins: { type: 'put', K: 85, expiry: '2026-12-18' }, qty: 2, at: 'ask' }, { ins: { type: 'put', K: 90, expiry: '2026-12-18' }, qty: -2, at: 'bid' },
      { ins: { type: 'call', K: 110, expiry: '2026-12-18' }, qty: -2, at: 'bid' }, { ins: { type: 'call', K: 115, expiry: '2026-12-18' }, qty: 2, at: 'ask' }],
    riskLimit: 1200, weights: { execution: 0.2, risk: 0.2, objective: 0.6 },
    objective(s) {
      const days = s.path.days.slice(0, s.i + 1);
      const tested = days.find((d) => d.close >= 108 || d.close <= 92);
      const side = tested ? (tested.close >= 108 ? 'call' : 'put') : null;
      const shortK = side === 'call' ? 110 : 90;
      const cut = s.fills.find((f) => f.why !== 'preload' && f.ins.type === side && f.ins.K === shortK && f.qty > 0);
      if (!tested) {
        const fiddled = s.fills.some((f) => f.why !== 'preload' && f.ins.type !== 'stock');
        return { score: fiddled ? 0.7 : 1, notes: [fiddled ? 'ACME never tested a short strike, so the adjustments only paid spreads and fees.' : 'ACME stayed in range and you let the trade work.'] };
      }
      if (!cut) return { score: 0, notes: [`ACME closed at ${usd(tested.close)} on ${tested.date}, testing the ${shortK} ${side}s, and you never cut that side.`] };
      const late = Math.max(0, F.tradingDays(tested.date, cut.date).length - 3);
      return { score: Math.max(0, 1 - 0.25 * late), notes: [`Tested on ${tested.date} (close ${usd(tested.close)}); you bought back the short ${shortK} ${side}s on ${cut.date}${late ? `, ${late} trading day${late > 1 ? 's' : ''} later than the rule` : ', inside two trading days'}.`] };
    },
  },
];

MISSIONS.sort((a, b) => a.number - b.number);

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
  // copies, so later exercises and assignments cannot rewrite what this day looked like
  const pos = Object.values(acct.positions).map((p) => ({ ins: p.ins, qty: p.qty }));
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

/** Apply a Learner action now: { kind: 'order', order }, { kind: 'combo', combo }, { kind: 'cancel' } or { kind: 'exercise', ins, n }. Returns the result with any new Slaps. */
export function act(s, action) {
  const st = sessionState(s);
  const before = { worst: F.worstCase(s.acct, st) };
  const q = action.kind === 'exercise' ? F.quote(st, action.ins.K, action.ins.expiry, action.ins.type) : null;
  const res = action.kind === 'order' ? F.placeOrder(s.acct, st, action.order)
    : action.kind === 'combo' ? F.placeCombo(s.acct, st, action.combo)
    : action.kind === 'cancel' ? (s.acct.orders = [], { ok: true })
    : F.exercise(s.acct, st, action.ins, action.n);
  let slaps = [];
  if (res.ok) {
    s.log.push({ day: s.i, action });
    s.snapshots[s.snapshots.length - 1] = snapshot(s.acct, st);
    slaps = action.kind === 'order' ? SL.slapsForOrder(s.mission, s.acct, st, action.order, res, before)
      : action.kind === 'combo' ? SL.slapsForCombo(s.mission, s.acct, st, action.combo, res, before)
      : action.kind === 'exercise' ? SL.slapsForExercise(st, action.ins, action.n, q) : [];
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

/** Advance to the end without stopping (tests and automated play). */
export function stepAll(s) { while (step(s)); }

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
  // the starting book left untouched, on this path and on the Replay paths: what the decisions changed
  const untouched = F.replayDecisions(m.market, s.startAccount, [], s.seed);
  const baseMean = s.startAccount && Object.keys(s.startAccount.positions).length
    ? Array.from({ length: n }, (_, k) => F.replayDecisions(m.market, s.startAccount, [], 50000 + k)).reduce((a, b) => a + b, 0) / n : 0;
  const replay = { n, results, mean, sd, p10: sorted[Math.floor(n * 0.1)], p50: sorted[Math.floor(n * 0.5)], p90: sorted[Math.floor(n * 0.9)], rank: results.filter((x) => x < pnl).length / n };

  const fills = s.acct.fills.filter((f) => f.why !== 'preload' && f.ins.type !== 'stock');
  let execution = fills.length || !m.mustTrade ? 1 : 0;
  if (fills.length) {
    const w = fills.reduce((a, f) => a + Math.abs(f.qty), 0);
    const rel = fills.reduce((a, f) => {
      const half = Math.max((f.ask - f.bid) / 2, 0.005);
      const cost = f.qty > 0 ? (f.price - f.mid) / half : (f.mid - f.price) / half;
      return a + Math.abs(f.qty) * Math.max(0, cost);
    }, 0) / w;
    execution = Math.max(0, Math.min(1, 1 - 0.6 * rel));
  }
  // risk is judged on the closes the Learner managed: from riskFromDay to the day before the end
  // (the final close is after expiration settled, when the Mission is already over)
  const from = m.riskFromDay || 0;
  const managed = s.snapshots.slice(from, Math.max(from + 1, s.snapshots.length - 1)).filter((x) => !m.riskUntil || x.date <= m.riskUntil);
  const worst = Math.max(0, ...managed.map((x) => x.worst));
  const risk = !Number.isFinite(m.riskLimit) ? 1 : worst <= m.riskLimit ? 1 : Number.isFinite(worst) ? m.riskLimit / worst : 0;
  const riskBreach = Number.isFinite(m.riskLimit) && worst > m.riskLimit;
  const unintended = s.acct.events.some((e) => (e.type === 'early assignment' || (e.type === 'assignment' && !SL.netsOut(s.acct.events, e.date))) && !(m.allowAssignment && m.allowAssignment(e)));
  const liquidated = s.acct.events.some((e) => e.type === 'forced close');

  const finished = { ...s, fills: s.acct.fills, events: s.acct.events, replay, final: { stock: s.acct.positions.stock?.qty || 0 },
    deltaAt: (f) => { const k = s.path.days.findIndex((d) => d.date === f.date); return Math.abs(F.quote(F.stateAt(s.path, Math.max(0, k)), f.ins.K, f.ins.expiry, f.ins.type).delta); },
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
    decisionPnl: pnl - untouched, ev: mean - baseMean,
    parts: { execution, risk, objective: obj.score },
    worst, notes: [
      ...obj.notes,
      fills.length ? `Execution: ${Math.round(execution * 100)}/100 (filling at the mid scores 100, at the bid or ask 40).` : 'You made no option trades.',
      Number.isFinite(m.riskLimit) ? (worst <= m.riskLimit ? `Your worst case stayed within the ${usd(m.riskLimit, 0)} limit (largest: ${usd(worst, 0)}).` : `Your worst case reached ${Number.isFinite(worst) ? usd(worst, 0) : 'unlimited'}, over the ${usd(m.riskLimit, 0)} limit.`) : '',
    ].filter(Boolean),
  };
}
