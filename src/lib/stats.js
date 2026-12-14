// Descriptive statistics on arrays of numbers, used by Math Foundations and volatility Lessons.

export const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Sample variance (n − 1). */
export function variance(xs) {
  const m = mean(xs);
  return xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1);
}
export const stdev = (xs) => Math.sqrt(variance(xs));

/** Natural-log returns of a price series: ln(P_i / P_{i-1}). */
export const logReturns = (prices) => prices.slice(1).map((p, i) => Math.log(p / prices[i]));

/** Simple returns: P_i / P_{i-1} − 1. */
export const simpleReturns = (prices) => prices.slice(1).map((p, i) => p / prices[i] - 1);

/** Annualized volatility of log returns sampled `perYear` times a year (252 trading days by default). */
export const annualizedVol = (prices, perYear = 252) => stdev(logReturns(prices)) * Math.sqrt(perYear);

/** Realized volatility with zero-mean convention: sqrt(perYear × mean of squared log returns). */
export function realizedVolZeroMean(prices, perYear = 252) {
  const r = logReturns(prices);
  return Math.sqrt(perYear * r.reduce((a, x) => a + x * x, 0) / r.length);
}

/** Histogram: counts in `bins` equal-width bins between lo and hi. */
export function histogram(xs, lo, hi, bins) {
  const w = (hi - lo) / bins;
  const counts = new Array(bins).fill(0);
  for (const x of xs) if (x >= lo && x < hi) counts[Math.floor((x - lo) / w)]++;
  return counts.map((c, i) => ({ from: lo + i * w, to: lo + (i + 1) * w, mid: lo + (i + 0.5) * w, count: c }));
}

/** Percentile (0–1) by linear interpolation. */
export function percentile(xs, p) {
  const s = [...xs].sort((a, b) => a - b);
  const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}

/** Lognormal density of S_T given S_0, drift mu (continuously compounded), vol sigma, horizon T. */
export function lognormalPdf(x, { S0, mu = 0, sigma, T }) {
  if (x <= 0) return 0;
  const m = Math.log(S0) + (mu - sigma * sigma / 2) * T, s = sigma * Math.sqrt(T);
  return Math.exp(-((Math.log(x) - m) ** 2) / (2 * s * s)) / (x * s * Math.sqrt(2 * Math.PI));
}
