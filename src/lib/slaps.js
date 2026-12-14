// Slaps: the Trading Floor stops play the moment the Learner makes a known mistake and names it,
// with its dollar cost and the Module that teaches it (CONTEXT.md: Slap). Pure functions over the
// session objects in missions.js and the account in floor.js.
import * as F from './floor.js';
import { usd, num, pct } from './fmt.js';

/** Every kind of Slap: title, teaching Module and the points it takes off the Decision Score. */
export const SLAPS = {
  'market-order': { title: 'Paid the spread', module: 'core-08', penalty: 3 },
  'unlimited-risk': { title: 'Unlimited risk', module: 'core-03', penalty: 10 },
  'risk-breach': { title: 'Over the risk limit', module: 'core-12', penalty: 0 },
  'earnings-premium': { title: 'Bought an overpriced report', module: 'core-06', penalty: 6 },
  'earnings-cheap-sale': { title: 'Sold an underpriced report', module: 'core-06', penalty: 6 },
  'early-exercise': { title: 'Threw away time value', module: 'core-07', penalty: 6 },
  'dividend-assignment': { title: 'Assigned for the dividend', module: 'core-07', penalty: 10 },
  'pin-risk': { title: 'Pinned at expiration', module: 'core-10', penalty: 5 },
  'expiry-assignment': { title: 'Assigned at expiration', module: 'core-07', penalty: 4 },
  'margin-call': { title: 'Margin call', module: 'core-08', penalty: 5 },
  'forced-close': { title: 'Liquidated by the broker', module: 'core-08', penalty: 15 },
  'lottery-ticket': { title: 'Lottery ticket', module: 'core-03', penalty: 3 },
  'thesis-expired': { title: 'Holding past your thesis', module: 'core-05', penalty: 4 },
  'delta-band': { title: 'Out of your delta band', module: 'core-05', penalty: 2 },
};

const make = (id, date, text, cost = null) => ({ id, date, text, cost, ...SLAPS[id] });
const optName = (ins) => (ins.type === 'stock' ? 'shares' : `${num(ins.K, 0)} ${ins.type}${''}`);
const plural = (n, word) => `${n} ${word}${Math.abs(n) === 1 ? '' : 's'}`;

/** Earnings reports still to come that an option expiring on `expiry` spans. */
function reportsAhead(state, expiry) {
  return (state.cfg.events || []).filter((e) => e.type === 'earnings' && e.date >= state.date && e.date < expiry);
}

/**
 * Slaps for an order that just went through. `before` holds the account's worst case before the order.
 * mission: { riskLimit }.
 */
export function slapsForOrder(mission, acct, state, order, res, before) {
  const out = [];
  if (!res.ok) return out;
  const { ins, qty } = order;
  const n = Math.abs(qty);
  const isOption = ins.type !== 'stock';
  const q = isOption ? F.quote(state, ins.K, ins.expiry, ins.type) : null;

  if (res.filled && isOption && order.limit === undefined) {
    const cost = n * F.MULT * Math.abs(res.price - q.mid);
    if (cost >= 10) out.push(make('market-order', state.date, `Market order: you ${qty > 0 ? 'paid' : 'sold for'} ${usd(Math.abs(res.price - q.mid))} ${qty > 0 ? 'over' : 'under'} the mid on ${plural(n, 'contract')}. That is ${usd(cost, 0)} handed to the market maker. A limit at or near the mid fills often, and costs nothing when it doesn't.`, cost));
  }

  const worst = F.worstCase(acct, state);
  if (!Number.isFinite(worst) && Number.isFinite(before.worst)) {
    out.push(make('unlimited-risk', state.date, 'This left you short calls with no shares or long calls behind them. A gap up has no ceiling, and your loss has none either.'));
  } else if (Number.isFinite(mission.riskLimit) && worst > mission.riskLimit && before.worst <= mission.riskLimit) {
    out.push(make('risk-breach', state.date, `Your worst case is now ${Number.isFinite(worst) ? usd(worst, 0) : 'unlimited'}, over the ${usd(mission.riskLimit, 0)} limit. A breach caps this Mission's Decision Score at 40, however it ends.`, Number.isFinite(worst) ? worst - mission.riskLimit : null));
  }

  if (res.filled && isOption) {
    const reports = reportsAhead(state, ins.expiry).filter((e) => F.tradingDays(state.date, e.date).length <= 3);
    for (const e of reports) {
      const priced = e.priced ?? 1;
      const fair = F.quote({ ...state, cfg: { ...state.cfg, events: state.cfg.events.map((x) => (x === e ? { ...x, priced: 1 } : x)) } }, ins.K, ins.expiry, ins.type).theo;
      const implied = e.move * Math.sqrt(priced);
      if (qty > 0 && priced > 1.05 && !hedgesStock(acct, ins)) {
        const cost = n * F.MULT * (res.price - fair);
        if (cost > 5) out.push(make('earnings-premium', state.date, `You bought options priced for an earnings move of about ${pct(implied, 1)}. Reports here move about ${pct(e.move, 1)}, and implied vol collapses the morning after. Against the move this stock actually delivers, you overpaid by about ${usd(cost, 0)}.`, cost));
      }
      if (qty < 0 && priced < 0.95) {
        const cost = n * F.MULT * (fair - res.price);
        if (cost > 5) out.push(make('earnings-cheap-sale', state.date, `You sold options priced for an earnings move of about ${pct(implied, 1)}, while reports here move about ${pct(e.move, 1)}. You sold that insurance about ${usd(cost, 0)} too cheap.`, cost));
      }
    }
    if (qty > 0 && Math.abs(q.delta) < 0.08 && F.daysBetween(state.date, ins.expiry) <= 10 && !hedgesStock(acct, ins)) {
      out.push(make('lottery-ticket', state.date, `${Math.abs(q.delta) < 0.01 ? 'An option with a delta under 0.01' : `A ${num(Math.abs(q.delta), 2)}-delta option`} with ${F.daysBetween(state.date, ins.expiry)} days left ${Math.abs(q.delta) < 0.05 ? 'almost never finishes in the money' : `expires worthless roughly ${Math.round((1 - Math.abs(q.delta)) * 10)} times in 10`}. You paid ${usd(n * F.MULT * res.price, 0)} for it.`, n * F.MULT * res.price));
    }
  }
  return out;
}

/** Slaps for a spread order: paying the natural price, and the same risk checks as single orders. */
export function slapsForCombo(mission, acct, state, combo, res, before) {
  const out = [];
  if (!res.ok) return out;
  if (res.filled && combo.limit === undefined) {
    const cost = combo.legs.reduce((a, l, k) => {
      if (l.ins.type === 'stock') return a;
      const q = F.quote(state, l.ins.K, l.ins.expiry, l.ins.type);
      return a + Math.abs(l.qty) * F.MULT * Math.abs(res.prices[k] - q.mid);
    }, 0);
    if (cost >= 10) out.push(make('market-order', state.date, `Spread at the natural price: every leg filled at its bid or ask, ${usd(cost, 0)} worse than the mids. Spreads entered as one order at a net limit near the mid usually fill there.`, cost));
  }
  const worst = F.worstCase(acct, state);
  if (!Number.isFinite(worst) && Number.isFinite(before.worst)) out.push(make('unlimited-risk', state.date, 'This spread left you short more calls than it covers. A gap up has no ceiling, and your loss has none either.'));
  else if (Number.isFinite(mission.riskLimit) && worst > mission.riskLimit && before.worst <= mission.riskLimit) {
    out.push(make('risk-breach', state.date, `Your worst case is now ${Number.isFinite(worst) ? usd(worst, 0) : 'unlimited'}, over the ${usd(mission.riskLimit, 0)} limit. A breach caps this Mission's Decision Score at 40, however it ends.`, Number.isFinite(worst) ? worst - mission.riskLimit : null));
  }
  return out;
}

/** A long put against long stock, or a long call against short stock, is a hedge, not a bet. */
function hedgesStock(acct, ins) {
  const stock = acct.positions.stock?.qty || 0;
  return (ins.type === 'put' && stock > 0) || (ins.type === 'call' && stock < 0);
}

/** Slaps for exercising a long option early. `q` is its quote just before the exercise. */
export function slapsForExercise(state, ins, n, q) {
  const intrinsic = Math.max(ins.type === 'call' ? state.S - ins.K : ins.K - state.S, 0);
  const exTomorrow = (state.cfg.events || []).find((e) => e.type === 'exdiv' && e.date > state.date && F.tradingDays(F.addDays(state.date, 1), e.date).length === 1);
  const forDividend = ins.type === 'call' && exTomorrow && F.shouldExerciseForDividend(state, ins, exTomorrow);
  const lost = n * F.MULT * (q.bid - intrinsic);
  if (forDividend || F.daysBetween(state.date, ins.expiry) <= 0 || lost < 5) return [];
  return [make('early-exercise', state.date, `Exercising captured only the intrinsic value (${usd(intrinsic)} a share). Selling the ${plural(n, 'option')} at the bid would have brought ${usd(lost, 0)} more. Early exercise pays only for a dividend, and only when the dividend beats the time value left.`, lost)];
}

/**
 * Slaps for one step of the market: events the engine produced during the step (assignments,
 * margin calls, forced closes). `events` are the account events added by the step.
 */
export function slapsForStep(mission, acct, prev, next, events) {
  const out = [];
  const paired = netsOut(events, next.date);
  for (const e of events) {
    if (e.type === 'early assignment') {
      const ex = (next.cfg.events || []).find((x) => x.type === 'exdiv' && x.date > next.date);
      const div = ex ? ex.amount : 0;
      out.push(make('dividend-assignment', next.date, `Your ${plural(Math.abs(e.n), `short ${optName(e.ins)}`)} were assigned the night before the ex-dividend date. The holders exercised to collect the ${usd(div)} dividend that you would have received, and you are now ${e.shares < 0 ? `down ${Math.abs(e.shares)} shares` : `holding ${e.shares} more shares`}. Short in-the-money calls whose time value is below the dividend get assigned: close or roll them the day before.`, Math.abs(e.shares) * div));
    }
    if (e.type === 'assignment' && !paired && !(mission.allowAssignment && mission.allowAssignment(e))) {
      const dist = Math.abs(next.S - e.ins.K);
      if (dist < 1) out.push(make('pin-risk', next.date, `You held a short ${optName(e.ins)} into expiration with ACME ${usd(dist)} from the strike. Whether you'd be assigned was a coin flip decided after the close, and you now hold ${e.shares > 0 ? e.shares : `${Math.abs(e.shares)} short`} shares over the weekend that you never chose. Close short options near the strike before the last day.`));
      else out.push(make('expiry-assignment', next.date, `Your short ${optName(e.ins)} expired ${usd(dist)} in the money and was assigned: you now hold ${e.shares > 0 ? `${e.shares} shares` : `${Math.abs(e.shares)} shares short`}, which you did not plan for.`));
    }
    if (e.type === 'margin call') out.push(make('margin-call', next.date, `Your equity no longer covers the margin requirement: you are ${usd(e.amount, 0)} short. Reduce positions before the next close, or the broker closes them for you at the bid and ask, largest requirement first.`, e.amount));
    if (e.type === 'forced close') out.push(make('forced-close', next.date, `The broker closed ${plural(Math.abs(e.n), optName(e.ins).replace(/s$/, ''))} at ${usd(e.price)}, at the bid or ask, at the worst moment, without asking. A margin call ignored for one day ends this way.`));
  }
  return out;
}

/** True when the exercises and assignments on `date` leave no net shares (a spread settling at expiration). */
export function netsOut(events, date) {
  const day = events.filter((e) => e.date === date && (e.type === 'assignment' || e.type === 'exercise'));
  return day.some((e) => e.type === 'assignment') && Math.abs(day.reduce((a, e) => a + e.shares, 0)) < 1e-9;
}

/** Total Decision Score points taken off by a list of Slaps. */
export const slapPenalty = (slaps) => slaps.reduce((a, s) => a + (s.penalty || 0), 0);
