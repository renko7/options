// The Trading Floor career: Bankroll, Rank, Streak and the result history the Edge Record reads.
// Pure functions over a small plain object that the page saves to the Learner's Claude account.
// See CONTEXT.md (Bankroll, Rank, Streak, Blow-up) and docs/adr/0005.

export const START_BANKROLL = 25000;
export const HISTORY_MAX = 400;

/** The career ladder. `rp` is the Rank points needed; `size` scales Generated Missions. */
export const RANKS = Object.freeze([
  { id: 'retail', title: 'Retail trader', rp: 0, size: 1 },
  { id: 'active', title: 'Active trader', rp: 200, size: 1.5 },
  { id: 'junior-prop', title: 'Junior prop trader', rp: 600, size: 2.5 },
  { id: 'prop', title: 'Prop trader', rp: 1200, size: 4 },
  { id: 'market-maker', title: 'Market maker', rp: 2200, size: 6 },
  { id: 'head-vol', title: 'Head of volatility', rp: 3600, size: 10 },
]);

export function newCareer() {
  return { v: 1, bankroll: START_BANKROLL, peak: START_BANKROLL, rank: 0, rankEntry: START_BANKROLL, rp: 0, streak: 0, bestStreak: 0, restarts: 0, missions: {}, daily: {}, history: [] };
}

/** Merge a saved career with defaults (older or partial saves). */
export function loadCareer(saved) {
  const c = { ...newCareer(), ...(saved || {}) };
  c.missions = { ...(saved?.missions || {}) };
  c.daily = { ...(saved?.daily || {}) };
  c.history = Array.isArray(saved?.history) ? saved.history.slice(-HISTORY_MAX) : [];
  return c;
}

export const streakMultiplier = (streak) => 1 + 0.25 * Math.min(streak, 8);

/** A Blow-up: score under 40, a risk-limit breach, or a loss of more than 10% of the Bankroll. */
export const isBlowUp = (r, bankrollBefore) => r.score < 40 || !!r.riskBreach || r.pnl < -0.1 * bankrollBefore;

/**
 * Apply one finished Mission to the career.
 * r: { id, score, stars, pnl, ev, sd, riskBreach, generated, daily (UTC date string or null), at (date) }
 * Returns { career, change } and never mutates its input.
 * - A Daily Challenge counts only on the first attempt of its date; later attempts are practice.
 * - Replays of a fixed Mission earn fewer Rank points each time (1 / (1 + 0.5 × earlier plays)).
 */
export function applyResult(career, r) {
  const c = structuredClone(career);
  const change = { counted: true, rpGained: 0, multiplier: 1, promoted: null, demoted: null, restarted: false, blowUp: false, streakBroken: false, bankrollBefore: c.bankroll };

  // the Mission record (best score and stars) always updates
  const m = c.missions[r.id] || { best: 0, stars: 0, plays: 0 };
  const earlierPlays = m.plays;
  m.plays += 1; m.best = Math.max(m.best, r.score); m.stars = Math.max(m.stars, r.stars);
  m.last = { score: r.score, pnl: Math.round(r.pnl), at: r.at };
  c.missions[r.id] = m;

  if (r.daily) {
    if (c.daily[r.daily]) { change.counted = false; return { career: c, change }; }
    c.daily[r.daily] = { score: r.score, pnl: Math.round(r.pnl) };
    const dates = Object.keys(c.daily).sort();
    for (const d of dates.slice(0, Math.max(0, dates.length - 60))) delete c.daily[d];
  }

  // Bankroll: the realized result, luck included
  c.bankroll += r.pnl;
  c.peak = Math.max(c.peak, c.bankroll);

  // Streak and Rank points
  change.blowUp = isBlowUp(r, change.bankrollBefore);
  if (change.blowUp) { change.streakBroken = c.streak > 0; c.streak = 0; }
  else if (r.score >= 80) { c.streak += 1; c.bestStreak = Math.max(c.bestStreak, c.streak); }
  change.multiplier = streakMultiplier(c.streak);
  const decay = r.generated || r.daily ? 1 : 1 / (1 + 0.5 * earlierPlays);
  change.rpGained = Math.round(Math.max(0, r.score - 50) * change.multiplier * decay);
  c.rp += change.rpGained;

  c.history.push({ at: r.at, id: r.id, s: r.score, p: Math.round(r.pnl), ev: Math.round(r.ev ?? 0), sd: Math.round(r.sd ?? 0), g: r.generated ? 1 : 0 });
  if (c.history.length > HISTORY_MAX) c.history = c.history.slice(-HISTORY_MAX);

  // career restart: down 50% from the peak
  if (c.bankroll <= 0.5 * c.peak) {
    const keep = { missions: c.missions, daily: c.daily, history: c.history, restarts: c.restarts + 1, bestStreak: c.bestStreak };
    Object.assign(c, newCareer(), keep);
    change.restarted = true;
    return { career: c, change };
  }
  // demotion: down 25% from the Bankroll at which the current Rank was reached
  if (c.rank > 0 && c.bankroll <= 0.75 * c.rankEntry) {
    change.demoted = RANKS[c.rank - 1].title;
    c.rank -= 1;
    c.rp = Math.min(c.rp, RANKS[c.rank + 1].rp - 1);
    c.rankEntry = c.bankroll;
  }
  // promotion (one Rank at a time)
  else if (c.rank < RANKS.length - 1 && c.rp >= RANKS[c.rank + 1].rp) {
    c.rank += 1;
    c.rankEntry = c.bankroll;
    change.promoted = RANKS[c.rank].title;
  }
  return { career: c, change };
}

/** Progress toward the next Rank, 0..1 (1 at the top Rank). */
export function rankProgress(c) {
  if (c.rank >= RANKS.length - 1) return 1;
  const lo = RANKS[c.rank].rp, hi = RANKS[c.rank + 1].rp;
  return Math.max(0, Math.min(1, (c.rp - lo) / (hi - lo)));
}

/** Bankroll level that triggers demotion, and the one that restarts the career. */
export const demotionLevel = (c) => (c.rank > 0 ? 0.75 * c.rankEntry : null);
export const restartLevel = (c) => 0.5 * c.peak;
