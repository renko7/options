---
title: Which volatility to hedge at
summary: Choose between hedging at implied volatility and at your own forecast, derive what each choice does to the final P&L and to the marks along the way, and see the distributions side by side.
builds_on: [advanced-05-hedged-pnl, advanced-03, advanced-04]
---

```calc
const T = 30 / 365, steps = 960, iv = 0.30, fc = 0.35, N = 1000;
const call = (S, t, sig) => ({ S, K: 100, T: Math.max(T - t, 0), r: 0, q: 0, sigma: sig, type: 'call' });
// hedge an option bought at ivPrice, with deltas computed at ivHedge (no rates or dividends)
const hedgeAt = (path, ivPrice, ivHedge) => {
  const n = path.length - 1, h = T / n;
  let shares = -N * bs.greeks(call(path[0], 0, ivHedge)).delta;
  let cash = -N * bs.price(call(path[0], 0, ivPrice)) - shares * path[0];
  const mtm = [0];
  for (let i = 1; i <= n; i++) {
    const s = path[i];
    const v = i < n ? bs.price(call(s, i * h, ivPrice)) : Math.max(s - 100, 0);
    if (i < n) { const tg = -N * bs.greeks(call(s, i * h, ivHedge)).delta; cash -= (tg - shares) * s; shares = tg; }
    mtm.push(cash + shares * s + N * v);
  }
  return { pnl: mtm[n], mtm };
};
// paths whose realized volatility over the month is exactly `vol`
const exactPath = (seed, vol) => {
  const p = sim.gbmPath({ S0: 100, sigma: vol, T, steps, seed });
  const lr = statistics.logReturns(p);
  const k = vol / Math.sqrt(lr.reduce((a, x) => a + x * x, 0) / T);
  const out = [100];
  for (const x of lr) out.push(out[out.length - 1] * Math.exp(k * x));
  return out;
};
const M = 150;
const both = (vol) => {
  const a = [], b = [];
  for (let k = 0; k < M; k++) { const p = exactPath(700 + k, vol); a.push(hedgeAt(p, iv, iv).pnl); b.push(hedgeAt(p, iv, fc).pnl); }
  const V35x = 1000 * (bs.price(call(100, 0, fc)) - bs.price(call(100, 0, iv)));
  let pick = 0, bestScore = Infinity;
  a.forEach((x, k) => { const sc = Math.abs(b[k] - V35x) - 0.2 * Math.abs(x - V35x); if (sc < bestScore) { bestScore = sc; pick = k; } });
  return { pick, a, b, ma: statistics.mean(a), sa: statistics.stdev(a), mb: statistics.mean(b), sb: statistics.stdev(b), loA: Math.min(...a), hiA: Math.max(...a), loB: Math.min(...b), hiB: Math.max(...b) };
};
const R35 = both(0.35), R25 = both(0.25);
const V30 = bs.price(call(100, 0, iv)), V35 = bs.price(call(100, 0, fc));
const locked = N * (V35 - V30);
const vegaN = N * bs.greeks(call(100, 0, iv)).annual.vega;
// one path, both hedges, marks along the way
const p1 = exactPath(700 + R35.pick, 0.35);
const m1 = hedgeAt(p1, iv, iv).mtm, m2 = hedgeAt(p1, iv, fc).mtm;
const every = 32;
const pts = (m) => m.filter((_, i) => i % 8 === 0).map((v, i) => [i * 8 / every, v]);
const wanderLo = Math.min(...m2), wanderHi = Math.max(...m2);
// delta at implied vs at forecast across spot, 30 days out
const sGrid = Array.from({ length: 41 }, (_, i) => 80 + i);
const dIV = (S) => N * bs.greeks(call(S, 0, iv)).delta, dFC = (S) => N * bs.greeks(call(S, 0, fc)).delta;
// histogram of the two distributions
const lo = Math.floor(Math.min(R35.loA, R35.loB) / 100) * 100, hi = Math.ceil(Math.max(R35.hiA, R35.hiB) / 100) * 100;
const bins = 14, bw = (hi - lo) / bins;
const histA = statistics.histogram(R35.a, lo, hi + 1e-9, bins), histB = statistics.histogram(R35.b, lo, hi + 1e-9, bins);
// skew-adjusted delta on ACME's smile, if the smile moves with the stock (sticky delta)
const Tq = 30 / 365;
const ivK = (S) => smileIV({ ...ACME, spot: S }, 100, Tq);
const gq = bs.greeks({ S: 100, K: 100, T: Tq, r: RATE, q: ACME.q, sigma: ivK(100), type: 'call' });
const dSigdS = (ivK(100.01) - ivK(99.99)) / 0.02;
const stickyDelta = gq.delta + gq.annual.vega * dSigdS;
const dFCq = N * bs.greeks({ S: 100, K: 100, T: Tq, r: RATE, q: ACME.q, sigma: fc, type: 'call' }).delta;
const m2mid = m2[15 * 32];
```

The hedged-P&L formula in the [previous Lessons](#advanced-05-hedged-pnl) assumed one thing quietly: that the delta you hedge with is the Black-Scholes delta at the implied volatility, the same volatility the option is priced and marked at. Nothing forces that choice. If you bought ACME calls at 30% because you expect the stock to realize 35%, you could compute your hedge ratio at 35% instead. The two hedges differ by a few shares, but they produce P&L with different shapes, and the choice is one of the first a volatility trader makes.

## Two deltas for one option

With rates and dividends set to zero, as in all the simulations in this Lesson, the 30-day ACME 100 call's delta at $100 is {{ num(dIV(100) / N, 3) }} at 30% and {{ num(dFC(100) / N, 3) }} at 35%. Away from the strike the gap grows. Higher volatility pulls every delta toward the middle, so for 1,000 calls the 35% hedge is short fewer shares than the 30% hedge above the strike and more below it.

```figure line
{ caption: `Hedge, in shares, for 1,000 30-day ACME 100 calls at 30% and at 35%. At $100 the two differ by ${int(Math.abs(dIV(100) - dFC(100)))} shares; at $110 by ${int(Math.abs(dIV(110) - dFC(110)))}; at $90 by ${int(Math.abs(dIV(90) - dFC(90)))}.`, alt: 'Two S-shaped delta curves in shares against the ACME price, the 35% curve flatter than the 30% curve and crossing it near the strike.', x: { min: 80, max: 120, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'num0', label: 'Delta, shares' }, series: [{ name: 'Delta at 30% (implied)', tone: 'call', points: sGrid.map((S) => [S, dIV(S)]) }, { name: 'Delta at 35% (forecast)', tone: 's4', dash: true, points: sGrid.map((S) => [S, dFC(S)]) }], marks: [{ x: 100, label: 'Strike' }] }
```

A few shares of difference look like a detail. They are a different bet.

## Hedging at your forecast

Keep rates and dividends at zero to keep the algebra short; with them, every term below simply earns interest to expiration. Write \(V^i(S,t)\) for the Black-Scholes value at the implied volatility \(\sigma_i\) (the market's price and your mark) and \(V^h(S,t)\) for the value at the hedging volatility \(\sigma_h\). You own the option, worth \(V^i\) on your marks, and hold \(-\Delta^h = -\partial V^h/\partial S\) shares.

:::derivation The P&L of hedging at \(\sigma_h\)
**Step 1: split the step.** Over one step the position changes by \(\delta\Pi = \delta V^i - \Delta^h\,\delta S\). Add and subtract \(\delta V^h\):

\[ \delta\Pi = \big(\delta V^i - \delta V^h\big) + \big(\delta V^h - \Delta^h\,\delta S\big) . \]

**Step 2: the second bracket is a hedged \(V^h\).** It is exactly the position from the [hedged-P&L derivation](#advanced-05-hedged-pnl), with \(V^h\) in place of \(V\). \(V^h\) satisfies the Black-Scholes equation at \(\sigma_h\), so the same six steps give

\[ \delta V^h - \Delta^h\,\delta S = \tfrac12\,\Gamma^h S^2\left[\left(\frac{\delta S}{S}\right)^{2} - \sigma_h^2\,\delta t\right] , \]

with \(\Gamma^h = \partial^2 V^h/\partial S^2\).

**Step 3: add up the steps.** The first bracket telescopes: summed from 0 to \(t\) it is \(\big(V^i - V^h\big)_t - \big(V^i - V^h\big)_0\). So the P&L at time \(t\) is

\[ \Pi_t = \big(V^h_0 - V^i_0\big) + \big(V^i_t - V^h_t\big) + \sum_{\text{steps to } t} \tfrac12\,\Gamma^h S^2\left[\left(\frac{\delta S}{S}\right)^{2} - \sigma_h^2\,\delta t\right] . \]

**Step 4: expiration.** At \(T\) both values equal the payoff, so \(V^i_T - V^h_T = 0\):

\[ \Pi_T = \big(V^h_0 - V^i_0\big) + \sum_{\text{all steps} } \tfrac12\,\Gamma^h S^2\left[\left(\frac{\delta S}{S}\right)^{2} - \sigma_h^2\,\delta t\right] . \]

**Step 5: if the forecast is right.** If the stock delivers \(\sigma_h\), each bracket averages zero, and the sum is only noise from finite steps. The final P&L is \(V^h_0 - V^i_0\): the difference between the option's value at your volatility and at the price you paid, known on day one.
:::

Compare the two hedges:

- **Hedge at implied** (\(\sigma_h = \sigma_i\)): the middle term of Step 3 vanishes, so the marks move smoothly with the gamma-weighted sum, \(\sum \tfrac12\Gamma^i S^2[(\delta S/S)^2 - \sigma_i^2\,\delta t]\). The final P&L is that sum, which depends on the path, as the [previous Lesson](#advanced-05-hedged-pnl) showed.
- **Hedge at your forecast** (\(\sigma_h = \sigma_r\)): if the forecast is right, the final P&L is fixed at \(V^h_0 - V^i_0\), but along the way the marks carry the extra term \(V^i_t - V^h_t\), the difference between two option values at the current price. That term moves with the stock: in effect you carry a delta of \(\Delta^i - \Delta^h\) shares against the market's marks.

:::example 150 months at exactly 35%, two hedges
Buy 1,000 ACME calls at 30% and run them through 150 seeded paths that each realize exactly 35% over the month, hedging 32 times a day so that the gap between hedges is not the story. Step 5 predicts that hedging at 35% locks in \(1{,}000 \times (V^{35\%} - V^{30\%})\) = 1,000 × ({{ usd(V35) }} − {{ usd(V30) }}) = **{{ usd(locked) }}**.

| | Hedge at 30% (implied) | Hedge at 35% (forecast) |
|---|---|---|
| Average P&L | {{ signedUsd(R35.ma) }} | {{ signedUsd(R35.mb) }} |
| Standard deviation | {{ usd(R35.sa) }} | {{ usd(R35.sb) }} |
| Worst path | {{ signedUsd(R35.loA) }} | {{ signedUsd(R35.loB) }} |
| Best path | {{ signedUsd(R35.hiA) }} | {{ signedUsd(R35.hiB) }} |

Both hedges earn the same on average, about the locked-in {{ usd(locked) }}; hedging cannot create or destroy the five-point edge. What changes is the spread. Hedged at implied, the outcome depends on where each path delivered its variance, and the standard deviation is {{ usd(R35.sa, 0) }}. Hedged at 35%, the outcome is within the remaining hedging noise of the locked-in figure, with a standard deviation of {{ usd(R35.sb, 0) }}.
:::

```figure compare
{ caption: `Same average, different spread. Hedging at 30% averages ${signedUsd(R35.ma, 0)} with a standard deviation of ${usd(R35.sa, 0)}; hedging at the correct 35% averages ${signedUsd(R35.mb, 0)} with ${usd(R35.sb, 0)}.`, alt: 'Grouped bars for the two hedges: average P&L bars of equal height, standard deviation bars much larger for the implied hedge.', series: [{ name: 'Hedge at 30% (implied)', tone: 'call' }, { name: 'Hedge at 35% (forecast)', tone: 's4' }], groups: [{ label: 'Average P&L', values: [R35.ma, R35.mb] }, { label: 'Standard deviation', values: [R35.sa, R35.sb] }], axisFmt: 'usd0' }
```

```figure line
{ caption: `How the 150 outcomes spread. Hedged at the forecast, they cluster near the locked-in ${usd(locked, 0)}; hedged at implied, they run from ${signedUsd(R35.loA, 0)} to ${signedUsd(R35.hiA, 0)}.`, alt: 'Two histograms drawn as lines: a narrow tall peak for the forecast hedge and a wide low hump for the implied hedge, both centred near the same value.', x: { min: lo, max: hi, fmt: 'usd0', label: 'Final P&L' }, y: { fmt: 'num0', zero: true, label: 'Paths' }, series: [{ name: 'Hedge at 30% (implied)', tone: 'call', points: histA.map((b) => [b.mid, b.count]) }, { name: 'Hedge at 35% (forecast)', tone: 's4', points: histB.map((b) => [b.mid, b.count]) }], marks: [{ x: locked, label: 'Locked in' }] }
```

## The price: noisy marks

The forecast hedge's certainty is about the end. Along the way, its marks carry the term \(V^i_t - V^h_t\), and the position is not delta-neutral by the market's measure: the two hedges differ by only {{ int(Math.abs(dIV(100) - dFC(100))) }} shares at $100, but by {{ int(Math.abs(dIV(110) - dFC(110))) }} at $110 and {{ int(Math.abs(dIV(90) - dFC(90))) }} at $90.

:::example One path, two sets of marks
On one of the 35% paths, the implied hedge ends at {{ signedUsd(m1[steps]) }}. The forecast hedge ends at {{ signedUsd(m2[steps]) }}, close to the locked-in {{ usd(locked) }}, but its marks along the way ran from {{ signedUsd(wanderLo) }} to {{ signedUsd(wanderHi) }}, and at the halfway point they showed {{ signedUsd(m2mid) }}. The market keeps valuing the calls at 30%, so the {{ usd(locked) }} you expect to earn reaches the marks only as expiration pulls the two values together.
:::

```figure line
{ caption: `Marks along one 35% path. Hedged at the forecast, the P&L wanders but ends at ${signedUsd(m2[steps], 0)}, near the locked-in ${usd(locked, 0)}. Hedged at implied, it climbs with the variance delivered and ends at ${signedUsd(m1[steps], 0)}.`, alt: 'Two cumulative P&L lines over 30 days and a flat dashed line at the locked-in value; the forecast-hedge line ends on the dashed line.', x: { min: 0, max: 30, fmt: 'days', label: 'Days since purchase' }, y: { fmt: 'usd0', zero: true, label: 'Marked P&L' }, series: [{ name: 'Hedge at 30% (implied)', tone: 'call', points: pts(m1) }, { name: 'Hedge at 35% (forecast)', tone: 's4', points: pts(m2) }, { name: 'Locked in', tone: 'ink', dash: true, points: [[0, locked], [30, locked]] }] }
```

A risk manager looking at the forecast-hedged book sees a position that is not flat by the market's delta and whose daily P&L moves with the stock. For a fund that marks to market every day and has investors who see those marks, that is a real cost.

## When the forecast is wrong

The locked-in result holds only if the stock delivers \(\sigma_h\). If you hedge at 35% and the stock realizes 25%, Step 4's sum no longer averages zero: each bracket now averages \(\tfrac12\Gamma^h S^2(\sigma_r^2 - \sigma_h^2)\,\delta t\), a steady loss that wipes out the {{ usd(locked) }} you thought you had locked in, and more.

:::example The same calls, a 25% month
Now run the 1,000 calls bought at 30% through 150 paths that realize exactly 25%. Both hedges lose about the same on average: {{ signedUsd(R25.ma) }} hedged at implied and {{ signedUsd(R25.mb) }} hedged at 35%. But the forecast hedge, built for a volatility the stock did not deliver, spreads its outcomes wider: a standard deviation of {{ usd(R25.sb, 0) }}, against {{ usd(R25.sa, 0) }} for the implied hedge.
:::

```figure compare
{ caption: `With 25% realized, both hedges lose about the same on average (${signedUsd(R25.ma, 0)} and ${signedUsd(R25.mb, 0)}), but the wrong forecast widens the spread from ${usd(R25.sa, 0)} to ${usd(R25.sb, 0)}.`, alt: 'Grouped bars: two equal negative average P&L bars, and standard deviation bars with the forecast hedge larger.', series: [{ name: 'Hedge at 30% (implied)', tone: 'call' }, { name: 'Hedge at 35% (forecast)', tone: 's4' }], groups: [{ label: 'Average P&L', values: [R25.ma, R25.mb] }, { label: 'Standard deviation', values: [R25.sa, R25.sb] }], axisFmt: 'usd0' }
```

So the choice comes down to this:

| | Hedge at implied | Hedge at your forecast |
|---|---|---|
| Expected P&L (stock with no drift) | same | same |
| Final P&L if the forecast is exactly right | depends on the path | locked in at \(V^h_0 - V^i_0\) |
| Daily marks | smooth, delta-neutral by the market's measure | carry a delta of \(\Delta^i - \Delta^h\) against the market, so they wander and reach the locked-in profit only at expiration |
| If the forecast is wrong | no extra damage | wider spread of outcomes |

The equal averages are exact for a stock with no drift, as in these simulations. With a real-world drift the implied hedge's average shifts a little, because the drift changes where the path spends its time and so how much gamma its variance meets; the forecast hedge's locked-in amount does not depend on the drift.

:::practice What desks do
Market makers and most bank desks hedge at implied volatility, or more precisely at the delta their volatility surface gives. Their risk reports, P&L explain and limits are all built on market marks, so the hedge that keeps the marks flat is the natural one, and they manage the volatility exposure separately, through vega. Volatility-arbitrage funds that hold options to expiration sometimes hedge at their forecast, or at a volatility between the two, to cut the dependence on the path, and accept noisier marks in return. Nobody knows realized volatility in advance, so "hedging at realized" in practice means hedging at a forecast, with the risk in the last example.
:::

## The smile adds a third choice

On a real [[volatility surface]] the "implied" delta is itself a choice, because the option's implied volatility changes when the stock moves. If the smile stays attached to strikes ([[sticky strike]]), the Black-Scholes delta at the option's own volatility is the hedge. If the smile moves with the stock ([[sticky delta]]), the hedge must include the change in the option's volatility, \(\Delta + \text{vega} \times \partial\sigma/\partial S\). On ACME's 30-day smile, the at-the-money call's Black-Scholes delta is {{ num(gq.delta, 3) }}; under sticky delta its volatility rises by {{ num(dSigdS * 100, 3) }} points per $1 rally, adding {{ num(gq.annual.vega * dSigdS, 3) }} and giving a hedge ratio of {{ num(stickyDelta, 3) }}. On 1,000 calls that is {{ int(N * (stickyDelta - gq.delta)) }} shares, more than the gap between a 30% and a 35% hedge at the money.

```figure ladder
{ caption: `Three hedge ratios for 1,000 ACME at-the-money calls: ${int(N * gq.delta)} shares at the option's own implied volatility, ${int(N * stickyDelta)} if the smile moves with the stock, and ${int(dFCq)} at a flat 35% forecast (all with ACME's 4% rate and 2% yield).`, alt: 'Number line of hedge ratios in shares with three points close together: sticky strike, forecast at 35%, and sticky delta.', min: 500, max: 560, fmt: 'num0', points: [{ x: N * gq.delta, label: 'Sticky strike', tone: 'call' }, { x: N * stickyDelta, label: 'Sticky delta', tone: 's3' }, { x: dFCq, label: 'Forecast 35%', tone: 's4' }] }
```

Which smile dynamics hold is an empirical question that differs by market and by regime; [The volatility surface](#advanced-04) treats it, and the cross-Greek behind the adjustment, [[vanna]], is in [Higher-order Greeks](#advanced-03).

:::key
Hedging at implied and hedging at your forecast earn the same on average. Hedging at implied keeps the marks flat and delta-neutral by the market's measure, but leaves the final P&L dependent on the path. Hedging at a correct forecast locks in \(V^h_0 - V^i_0\) at the cost of noisy marks that carry a delta against the market; with a wrong forecast it widens the spread of outcomes. Most desks hedge at the delta their volatility surface gives and manage volatility through vega.
:::

```quiz
- q: >-
    You buy ACME calls at 30% implied, forecast 35% realized, and hedge at 35%. ACME realizes exactly 35%. Ignoring hedging noise, what is your final P&L on 1,000 calls?
  choices:
    - >-
      {{ usd(locked) }}, the difference between the calls' value at 35% and at 30%
    - >-
      {{ usd(vegaN * 0.05 * 2) }}, two times vega times the five-point gap
    - >-
      It depends on how much of the variance arrived near the strike
  answer: 0
  explain: >-
    With the hedge at the volatility the stock delivers, Step 5 of the derivation gives \(V^h_0 - V^i_0\) = {{ usd(locked) }}, independent of the path. "Depends on the path" is what happens when you hedge at implied: then the gamma weights come from the 30% gamma and the outcome varies. Doubling vega times the gap has no basis; vega times the gap, {{ usd(vegaN * 0.05) }}, is only an approximation to the locked-in amount.
- q: >-
    Halfway through the month, your forecast-hedged position shows only about half of the {{ usd(locked, 0) }} you expect to lock in, even though the stock has been realizing 35%. What is the most likely reason?
  choices:
    - >-
      The forecast was wrong
    - >-
      The marks include \(V^i_t - V^h_t\), which is negative and moves with the stock; the locked-in profit reaches the marks only as expiration approaches
    - >-
      The hedge ratio was computed incorrectly
  answer: 1
  explain: >-
    Along the way the P&L is \((V^h_0 - V^i_0) + (V^i_t - V^h_t)\) plus noise. The market still values the option at 30%, so \(V^i_t - V^h_t\) is negative and holds back part of the profit until the two values meet at expiration; on the one path in this Lesson the marks showed {{ signedUsd(m2mid, 0) }} at the halfway point. A mid-month shortfall is normal and says nothing about the forecast. Blaming the forecast is the tempting reaction, and it is how forecast hedgers get shaken out of correct trades.
- q: >-
    Why do most market makers hedge at implied volatility rather than at a forecast?
  choices:
    - >-
      Because it earns more on average
    - >-
      Because it keeps the book delta-neutral by the market's marks, so risk, P&L explain and limits all line up, and volatility is managed separately through vega
    - >-
      Because the forecast hedge is illegal for market makers
  answer: 1
  explain: >-
    Both hedges have the same expected P&L, so earning more is not the reason. The implied hedge makes the marked position flat in delta, which is what every desk risk system measures, and leaves volatility as a separate, explicit exposure. There is no rule against either choice; it is a question of which kind of P&L variation the desk prefers to live with.
- q: >-
    You hedge at 35% and ACME realizes only 25%. Compared with having hedged at implied 30%, what happens?
  choices:
    - >-
      You lose much more on average
    - >-
      About the same average loss, with a wider spread of outcomes
    - >-
      You avoid the loss, because the hedge was set for higher volatility
  answer: 1
  explain: >-
    In the 25% example both hedges averaged about {{ signedUsd(R25.ma, 0) }}, but the standard deviation rose from {{ usd(R25.sa, 0) }} to {{ usd(R25.sb, 0) }} with the 35% hedge. The hedge choice redistributes outcomes; it does not change the average, which is set by the gap between realized and implied volatility. No hedge ratio protects a long option from realizing less than it cost.
```
