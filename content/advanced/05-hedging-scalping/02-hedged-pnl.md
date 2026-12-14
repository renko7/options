---
title: The P&L of a delta-hedged option
summary: Derive the hedged-P&L formula from the Black-Scholes equation, use it to explain any day's result, and see why the total depends on realized versus implied variance weighted by dollar gamma along the path.
builds_on: [advanced-05-hedging-mechanics, advanced-01, advanced-02, core-06-realized-volatility]
---

```calc
const iv = smileIV(ACME, 100, 30 / 365);
const N = 1000;
const dt = 1 / 365;
const o0 = { S: 100, K: 100, T: 30 / 365, r: RATE, q: ACME.q, sigma: iv, type: 'call' };
const g0 = bs.greeks(o0);
// one day, exact: calls repriced, shares held, cash carried
const exactDay = (m) => {
  const S1 = 100 * (1 + m);
  const cash = -N * g0.price + N * g0.delta * 100;
  const carry = cash * (Math.exp(RATE * dt) - 1) - N * g0.delta * S1 * (Math.exp(ACME.q * dt) - 1);
  return N * (bs.price({ ...o0, S: S1, T: 29 / 365 }) - g0.price) - N * g0.delta * (S1 - 100) + carry;
};
const formulaDay = (m) => 0.5 * N * g0.gamma * 100 * 100 * (m * m - iv * iv * dt);
const moves = [-0.03, -0.02, -0.01, 0, 0.01, 0.02, 0.03];
const beDay = iv * Math.sqrt(dt);
const mGrid = Array.from({ length: 61 }, (_, i) => -0.03 + i * 0.001);
// PDE check at the money: each term in dollars per year for one call
const pde = { theta: g0.annual.theta, drift: (RATE - ACME.q) * 100 * g0.delta, gam: 0.5 * iv * iv * 100 * 100 * g0.gamma, rv: -RATE * g0.price };
const pdeSum = pde.theta + pde.drift + pde.gam + pde.rv;
// a seeded 30-day path at 35% realized, hedged 4 times a day, no rates or dividends
const T = 30 / 365, steps = 120, h = T / steps, rv = 0.35;
const path = sim.gbmPath({ S0: 100, sigma: rv, T, steps, seed: 21 });
const run = sim.deltaHedge({ path, K: 100, T, iv, qty: N, hedgeEvery: 1 });
let cum = 0, gainSum = 0, rentSum = 0;
const formulaCum = [0];
for (let i = 1; i <= steps; i++) {
  const tl = T - (i - 1) * h;
  const G = bs.greeks({ S: path[i - 1], K: 100, T: tl, r: 0, q: 0, sigma: iv, type: 'call' }).gamma;
  const w = 0.5 * N * G * path[i - 1] ** 2;
  const x = path[i] / path[i - 1] - 1;
  gainSum += w * x * x; rentSum += w * iv * iv * h;
  cum += w * (x * x - iv * iv * h);
  formulaCum.push(cum);
}
const vegaN = N * bs.greeks({ S: 100, K: 100, T, r: 0, q: 0, sigma: iv, type: 'call' }).annual.vega;
const vegaEst = vegaN * (run.realizedVol - iv);
// paths that all realize exactly 35%
const steps2 = 960, h2 = T / steps2;
const exactPath = (seed) => {
  const p = sim.gbmPath({ S0: 100, sigma: rv, T, steps: steps2, seed });
  const lr = statistics.logReturns(p);
  const k = rv / Math.sqrt(lr.reduce((a, x) => a + x * x, 0) / T);
  const out = [100];
  for (const x of lr) out.push(out[out.length - 1] * Math.exp(k * x));
  return out;
};
const runs = Array.from({ length: 200 }, (_, k) => {
  const p = exactPath(300 + k);
  const res = sim.deltaHedge({ path: p, K: 100, T, iv, qty: N, hedgeEvery: 1 });
  return { p, pnl: res.pnl, rv: res.realizedVol };
});
const sorted = [...runs].sort((a, b) => a.pnl - b.pnl);
const worst = sorted[0], best = sorted[sorted.length - 1], median = sorted[100];
const pnls = runs.map((x) => x.pnl);
const p05 = statistics.percentile(pnls, 0.05), p95 = statistics.percentile(pnls, 0.95);
const dg = (p) => p.map((S, i) => [i / 32, i < steps2 ? N * bs.greeks({ S, K: 100, T: T - i * h2, r: 0, q: 0, sigma: iv, type: 'call' }).gamma * S * S / 100 : 0]).filter((_, i) => i % 8 === 0);
const dgBest = dg(best.p), dgWorst = dg(worst.p);
const avgDg = (d) => d.slice(0, d.length - 1).reduce((a, x) => a + x[1], 0) / (d.length - 1);
const m$ = (x) => usd(x).replace('$', '\\$');
const qW = 50000, qAns = qW * (0.0001 - 0.09 / 365);
const idCheck = g0.gamma * 100 * 100 * iv * (30 / 365);
const dist = (p) => Math.abs(p[p.length - 1] - 100);
// how much of the simulator-minus-formula gap arrives on the last day (the last 4 steps)
const lastDayGap = (run.pnl - run.records[steps - 4].pnl) - (formulaCum[steps] - formulaCum[steps - 4]);
```

The five-day example in the [previous Lesson](#advanced-05-hedging-mechanics) ended with a column labelled "Formula" that predicted each day's hedged P&L to within a few dollars, using nothing but the morning's gamma and the size of the day's move. This Lesson derives that formula from the Black-Scholes equation, checks it against the library, and follows it to its main consequence: a delta-hedged option is a position in *variance*, and the payout depends on when the variance arrives.

## The setup

Hold one option whose value is \(V(S,t)\), priced and marked with the Black-Scholes formula at the implied volatility \(\sigma_i\). Write the option's Greeks as partial derivatives of that function:

- \(\Delta = \partial V/\partial S\), the delta;
- \(\Gamma = \partial^2 V/\partial S^2\), the gamma;
- \(\Theta = \partial V/\partial t\), the theta **per year** (the library quotes theta per calendar day, which is \(\Theta/365\)).

Against the option you hold \(-\Delta\) shares, and the cash account \(B\) holds whatever is left: \(B = \Delta S - V\), so the whole position is worth zero when you set it up. Cash earns the rate \(r\), and the short shares owe the dividend yield \(q\). The hedge is reset at the start of each step of length \(\delta t\) and held fixed during it. The stock moves by \(\delta S\) during the step.

:::derivation The hedged P&L over one step
**Step 1: the option.** Expand \(V\) in a [[Taylor series|Taylor expansion]] around \((S, t)\). Keep the terms of first order in \(\delta t\) and up to second order in \(\delta S\):

\[ \delta V = \Theta\,\delta t + \Delta\,\delta S + \tfrac12\,\Gamma\,\delta S^2 + \dots \]

The \(\delta S^2\) term stays because a stock move over a step of length \(\delta t\) has a size of order \(\sqrt{\delta t}\), so \(\delta S^2\) is of order \(\delta t\), the same as the theta term. This is the observation behind [[Itô's lemma]] ([Math Foundations](#advanced-01)). Terms in \(\delta t\,\delta S\), \(\delta t^2\) and \(\delta S^3\) are of higher order and are dropped.

**Step 2: the shares.** Short \(\Delta\) shares change in value by \(-\Delta\,\delta S\). They also owe the dividend, \(-q\,\Delta S\,\delta t\).

**Step 3: the cash.** The balance \(B = \Delta S - V\) earns \(r B\,\delta t = r(\Delta S - V)\,\delta t\).

**Step 4: add the three.** The change in the position's value \(\Pi\) is

\[ \delta\Pi = \underbrace{\Theta\,\delta t + \Delta\,\delta S + \tfrac12\Gamma\,\delta S^2}_{\text{option} } \;\underbrace{-\,\Delta\,\delta S - q\Delta S\,\delta t}_{\text{shares} } \;+\; \underbrace{r(\Delta S - V)\,\delta t}_{\text{cash} } . \]

The two \(\Delta\,\delta S\) terms cancel; that cancellation is the hedge. Collect the rest:

\[ \delta\Pi = \tfrac12\Gamma\,\delta S^2 + \big[\,\Theta + (r - q)\,S\,\Delta - rV\,\big]\,\delta t . \]

**Step 5: use the Black-Scholes equation.** Because \(V\) is the Black-Scholes value at \(\sigma_i\), it satisfies the [[Black-Scholes partial differential equation|Black-Scholes PDE]] derived in [Pricing from first principles](#advanced-02):

\[ \Theta + (r-q)\,S\,\Delta + \tfrac12\,\sigma_i^2 S^2\,\Gamma - rV = 0 . \]

So the bracket in Step 4 equals \(-\tfrac12\sigma_i^2 S^2\,\Gamma\). Substitute it:

\[ \delta\Pi = \tfrac12\Gamma\,\delta S^2 - \tfrac12\sigma_i^2 S^2\,\Gamma\,\delta t . \]

**Step 6: factor.** Take out \(\tfrac12\Gamma S^2\):

\[ \boxed{\;\delta\Pi = \tfrac12\,\Gamma S^2\left[\left(\frac{\delta S}{S}\right)^{2} - \sigma_i^2\,\delta t\right]\;} \]

The first term in the bracket is the squared return the stock actually delivered over the step. The second is the squared return the option's price charged for, the [[implied variance]] \(\sigma_i^2\) times the length of the step.
:::

Three things have disappeared: the direction of the move (the hedge removed it), the stock's expected return \(\mu\) (it never appeared), and the interest and dividends (the Black-Scholes equation absorbed them into theta). What remains is a contest between two squared returns, scaled by \(\tfrac12\Gamma S^2\). For a short option, \(\Gamma\) is negative and every sign flips.

```figure flow
{ caption: 'The derivation in four moves. The hedge cancels the delta terms, the Black-Scholes equation turns theta and carry into −½σ²S²Γ, and what remains compares the squared return with implied variance.', alt: 'Flow of four boxes: Taylor expansion of the option, hedge cancels delta, Black-Scholes equation replaces theta and carry, result ½ΓS² times squared return minus implied variance.', steps: [{ label: 'Taylor expand V', sub: 'Θδt + ΔδS + ½ΓδS²' }, { label: 'Hedge −Δ shares', sub: 'ΔδS terms cancel' }, { label: 'Black-Scholes PDE', sub: 'Θ + carry = −½σ²S²Γ' }, { label: '½ΓS²[(δS/S)² − σ²δt]', tone: 'accent' }], perRow: 4 }
```

:::example Checking one day against a full reprice
The 10 ACME December 100 calls from the previous Lesson, priced at {{ pct(iv, 0) }}, have \(\Gamma\) = {{ num(g0.gamma, 6) }} per call, so for the position \(\tfrac12\Gamma S^2\) = \(\tfrac12 \times 1{,}000 \times {{ num(g0.gamma, 6) }} \times 100^2\) = {{ usd(0.5 * N * g0.gamma * 1e4) }}. One day is \(\delta t = 1/365\), so the implied variance for the day is \({{ num(iv, 2) }}^2/365\) = {{ num(iv * iv * dt, 8) }}, a daily standard deviation of {{ pct(beDay, 2) }}.

For a 2% move, the formula gives

\[ {{ m$(0.5 * N * g0.gamma * 1e4) }} \times (0.02^2 - {{ num(iv * iv * dt, 8) }}) = {{ m$(formulaDay(0.02)) }} . \]

Repricing the calls at $102 with 29 days left, adding the shares' loss and a day of interest and dividends gives {{ signedUsd(exactDay(0.02)) }}. The full table:

| ACME move | Exact (repriced) | Formula |
|---|---|---|
{{ moves.map((m) => `| ${pct(m, 0)} | ${signedUsd(exactDay(m))} | ${signedUsd(formulaDay(m))} |`).join('\n') }}

The two agree to within a few dollars for moves up to 2%; the gap at 3% comes from the terms the Taylor expansion dropped (how gamma itself changes with the stock and with time, which [Higher-order Greeks](#advanced-03) covers). The PDE itself checks out too: for one call at $100, theta of {{ num(pde.theta, 4) }}, carry of {{ num(pde.drift + pde.rv, 4) }} and the gamma term of {{ num(pde.gam, 4) }}, all per year, sum to {{ num(pdeSum, 6) }}.
:::

```figure line
{ caption: `One day of the hedged position against ACME's percentage move: the formula (dashed) sits on the repriced value. Both cross zero near ±${pct(beDay, 2)}, the day's implied standard deviation.`, alt: 'Two nearly identical U-shaped curves of one-day hedged P&L against the percentage move from −3% to +3%, crossing zero near plus and minus 1.6%.', x: { min: -0.03, max: 0.03, fmt: 'pct1', label: 'ACME move over the day' }, y: { fmt: 'usd0', zero: true, label: 'P&L' }, series: [{ name: 'Exact (repriced)', tone: 'accent', points: mGrid.map((m) => [m, exactDay(m)]) }, { name: 'Formula', tone: 'ink', dash: true, points: mGrid.map((m) => [m, formulaDay(m)]) }], marks: [{ x: -beDay, label: `−${pct(beDay, 2)}` }, { x: beDay, label: `+${pct(beDay, 2)}` }] }
```

## From one step to the whole life

Now add up the steps. Suppose the stock follows the model from [Math Foundations](#advanced-01), \(\delta S/S = \mu\,\delta t + \sigma_r\sqrt{\delta t}\,Z\) with \(Z\) standard normal and \(\sigma_r\) the stock's actual volatility. Then

\[ \left(\frac{\delta S}{S}\right)^2 = \sigma_r^2\,\delta t\,Z^2 + (\text{terms of order } \delta t^{3/2}) , \]

and since \(E[Z^2] = 1\), each step's squared return averages \(\sigma_r^2\,\delta t\). Over many small steps the \(Z^2\) average out, which is Itô's rule \((dS)^2 = \sigma_r^2 S^2\,dt\). Summing the boxed formula from the start to expiration \(T\):

\[ \text{P\&L} = \sum_{\text{steps} } \tfrac12\,\Gamma_t S_t^2 \left[\left(\frac{\delta S_t}{S_t}\right)^{2} - \sigma_i^2\,\delta t\right] \;\longrightarrow\; \int_0^T \tfrac12\,\Gamma_t S_t^2\,\big(\sigma_{r,t}^2 - \sigma_i^2\big)\,dt . \]

(Each step's P&L also earns interest until expiration, a factor \(e^{r(T-t)}\) that is close to 1 over a month and is left out here.) The square of the realized volatility is the [[realized variance]]. So the hedged option pays the gap between realized and implied variance, step by step, with a weight of \(\tfrac12\Gamma_t S_t^2\). Since [[dollar gamma]] is \(\Gamma S^2/100\), the weight is just 50 times the position's dollar gamma at that moment.

If the weight were constant, a quick approximation recovers the rule of thumb the hedging simulator shows as its "vol-gap estimate". Every Black-Scholes option satisfies \(\Gamma S^2 \sigma_i T = \text{vega}\), with vega per 1.00 of volatility, because \(\Gamma = e^{-qT} n(d_1)/(S\sigma_i\sqrt{T})\) and \(\text{vega} = S e^{-qT} n(d_1)\sqrt{T}\). (For the December 100 call, \(\Gamma S^2\sigma_i T\) = {{ num(idCheck, 4) }} and the library's annual vega is {{ num(g0.annual.vega, 4) }}.) With \(\tfrac12\Gamma S^2\) held at its starting value:

\[ \text{P\&L} \approx \tfrac12\,\Gamma S^2\,T\,(\sigma_r^2 - \sigma_i^2) = \frac{\text{vega} }{2\sigma_i}(\sigma_r - \sigma_i)(\sigma_r + \sigma_i) \approx \text{vega}\times(\sigma_r - \sigma_i) , \]

where the last step uses \(\sigma_r + \sigma_i \approx 2\sigma_i\) when the two are close.

:::example A month of a 35% volatility stock
ACME's calls are bought at {{ pct(iv, 0) }} implied, and the stock then follows a seeded path drawn at 35% volatility, whose realized volatility comes out at {{ pct(run.realizedVol, 1) }}. The position (1,000 calls, no rates or dividends, so that only volatility matters) is hedged four times a day to expiration.

- The library's hedging simulator gives a final P&L of **{{ signedUsd(run.pnl) }}**.
- Summing the boxed formula over the 120 steps, with each step's gamma, gives **{{ signedUsd(formulaCum[steps]) }}**: gamma gains of {{ usd(gainSum) }} against a rent of {{ usd(rentSum) }}.
- The constant-gamma shortcut, vega of {{ usd(vegaN) }} per 1.00 of volatility times {{ pct(run.realizedVol - iv, 1) }}, gives {{ signedUsd(vegaEst) }}.

The formula tracks the simulator until the final day. The {{ usd(Math.abs(run.pnl - formulaCum[steps])) }} gap is the sum of the terms the Taylor expansion dropped, and {{ usd(lastDayGap) }} of it arrives on that last day, when the option sits near the strike with hours left and its gamma changes sharply within each six-hour step. (Both numbers contain the noise from hedging only four times a day, the subject of [Hedge frequency](#advanced-05-discrete-hedging).) The shortcut is the right size but misses by {{ usd(Math.abs(vegaEst - run.pnl)) }}, because gamma did not stay at its starting value.
:::

```figure line
{ caption: `Along the seeded path, the summed formula (dashed) follows the simulator's hedged P&L day by day, ending at ${signedUsd(formulaCum[steps], 0)} against ${signedUsd(run.pnl, 0)}.`, alt: 'Two lines of cumulative hedged P&L over 30 days, the simulator and the summed formula, moving together.', x: { min: 0, max: 30, fmt: 'days', label: 'Days since purchase' }, y: { fmt: 'usd0', zero: true, label: 'Cumulative P&L' }, series: [{ name: 'Simulator', tone: 'accent', points: run.records.map((x) => [x.i / 4, x.pnl]) }, { name: 'Summed formula', tone: 'ink', dash: true, points: formulaCum.map((v, i) => [i / 4, v]) }] }
```

The decomposition is worth keeping in view. The gamma gains come from the moves, so they arrive in lumps: a big day pays a lot, a quiet day nothing. The rent is charged every step whether the stock moves or not.

```figure compare
{ caption: `The month in two lines: ${usd(gainSum, 0)} earned from squared moves, ${usd(rentSum, 0)} of rent charged at the implied variance, ${signedUsd(gainSum - rentSum, 0)} net.`, alt: 'Three bars: gamma gains positive, rent negative, net positive and smaller.', series: [{ name: 'Dollars', tone: 'accent' }], groups: [{ label: 'Gamma gains', values: [gainSum] }, { label: 'Rent at implied variance', values: [-rentSum] }, { label: 'Net', values: [gainSum - rentSum] }] }
```

## Path dependence

The weight \(\tfrac12\Gamma_t S_t^2\) is not constant. Gamma is largest when the stock is near the strike and when expiration is near, and it shrinks as the stock wanders away. So the same realized variance pays a different amount depending on *when* and *where* it is delivered: a big move near the strike late in the option's life is worth far more than the same move far from the strike.

:::example 200 months, all at exactly 35%
Take 200 seeded paths and scale each one's returns so that every path realizes exactly 35% volatility over the month. Hedge the same 1,000 calls bought at {{ pct(iv, 0) }} on each, 32 times a day so that the gaps between hedges add little noise. If only realized volatility mattered, every path would make the same amount. Instead:

- the worst path {{ worst.pnl < 0 ? `loses ${usd(-worst.pnl)}` : `makes ${signedUsd(worst.pnl)}` }} and the best makes {{ signedUsd(best.pnl) }};
- the median is {{ signedUsd(median.pnl) }}, and 90% of paths fall between {{ signedUsd(p05) }} and {{ signedUsd(p95) }}.

Every path delivered the same five-point edge over implied volatility, yet the best made {{ usd(best.pnl - worst.pnl, 0) }} more than the worst. The best path finished {{ usd(dist(best.p)) }} from the strike and kept an average dollar gamma of {{ usd(avgDg(dgBest), 0) }}; the worst finished {{ usd(dist(worst.p)) }} away, with an average dollar gamma of {{ usd(avgDg(dgWorst), 0) }}. Its moves happened where the options had little gamma left to earn from.
:::

```figure line
{ caption: `Two of the 200 paths, both realizing exactly 35%. The best (P&L ${signedUsd(best.pnl, 0)}) spends the last ten days near the $100 strike, where gamma is largest; the worst (${signedUsd(worst.pnl, 0)}) falls away from it in the first week.`, alt: 'Two ACME price paths over 30 days: one dipping into the low 90s and returning to about 100, the other falling below 80 and ending in the low 80s.', x: { min: 0, max: 30, fmt: 'days', label: 'Days since purchase' }, y: { fmt: 'strike', label: 'ACME' }, series: [{ name: 'Best path', tone: 's3', points: best.p.map((S, i) => [i / 32, S]).filter((_, i) => i % 8 === 0) }, { name: 'Worst path', tone: 's4', points: worst.p.map((S, i) => [i / 32, S]).filter((_, i) => i % 8 === 0) }], marks: [] }
```

```figure line
{ caption: `The weight each path's variance received: the position's dollar gamma, averaging ${usd(avgDg(dgBest), 0)} on the best path and ${usd(avgDg(dgWorst), 0)} on the worst. Same realized variance, very different weights.`, alt: 'Dollar gamma over 30 days for the two paths: high and rising toward expiration on the best path, falling toward zero on the worst.', x: { min: 0, max: 30, fmt: 'days', label: 'Days since purchase' }, y: { fmt: 'usd0', zero: true, label: 'Dollar gamma' }, series: [{ name: 'Best path', tone: 's3', points: dgBest.slice(0, -1) }, { name: 'Worst path', tone: 's4', points: dgWorst.slice(0, -1) }] }
```

This is the central fact of option trading with a hedge: **a delta-hedged option is a bet on realized variance against implied variance, but a gamma-weighted one.** A trader who buys options because they expect realized volatility to beat implied can be right about volatility and still make much less than expected (or, with the noise of less frequent hedging added, lose) if the movement comes while the stock is far from the strike. The [Variance swaps and VIX](#advanced-07) Module shows a portfolio of options whose weight does not depend on where the stock is, which turns this path-dependent bet into a clean one on realized variance.

```figure compare
{ caption: `P&L across the 200 equal-volatility paths: from ${signedUsd(worst.pnl, 0)} to ${signedUsd(best.pnl, 0)}, median ${signedUsd(median.pnl, 0)}. The constant-gamma shortcut predicts ${signedUsd(vegaN * (rv - iv), 0)} for all of them.`, alt: 'Bars for the worst, 5th percentile, median, 95th percentile and best path P&L, next to the single shortcut estimate.', series: [{ name: 'Hedged P&L', tone: 'accent' }], groups: [{ label: 'Worst', values: [worst.pnl] }, { label: '5th pct', values: [p05] }, { label: 'Median', values: [median.pnl] }, { label: '95th pct', values: [p95] }, { label: 'Best', values: [best.pnl] }, { label: 'Shortcut', values: [vegaN * (rv - iv)] }], axisFmt: 'usd0' }
```

## Try it

In the simulator below the call is bought at 30% and the stock realizes 35%. Press "New price path" several times and compare the final P&L with the "vol-gap estimate": every path realizes about the same volatility, but the P&L moves around with where the path spends its time. Then set realized volatility to 25%: the same spread appears around a loss.

```tool hedge-sim
{ K: 100, dte: 30, iv: 0.30, realized: 0.35, hedge: 'intraday', side: 'long', seed: 21 }
```

:::key
Over a short step, a delta-hedged option earns \(\tfrac12\Gamma S^2\big[(\delta S/S)^2 - \sigma_i^2\,\delta t\big]\): the squared return delivered minus the implied variance charged, scaled by half the dollar gamma. Direction, drift, interest and dividends all drop out. Over the option's life the P&L is the gap between realized and implied variance weighted by \(\tfrac12\Gamma_t S_t^2\), so it depends on the path: variance delivered near the strike and close to expiration pays most.
:::

```quiz
- q: >-
    A delta-hedged position has \(\tfrac12\Gamma S^2\) = $50,000 and is priced at 30% implied volatility. Over one day (1/365 of a year) the stock moves 1%. What does the formula give for the day?
  choices:
    - >-
      About {{ signedUsd(qW * 0.0001) }}
    - >-
      About {{ signedUsd(qAns) }}
    - >-
      About {{ signedUsd(qW * 0.01) }}
    - >-
      About {{ signedUsd(-qW * 0.09 / 365) }}
  answer: 1
  explain: >-
    The implied variance for a day is 0.30² / 365 = {{ num(0.09 / 365, 8) }}. The squared move is 0.01² = 0.0001. The difference, {{ num(0.0001 - 0.09 / 365, 8) }}, times $50,000 is {{ signedUsd(qAns) }}: a 1% move is smaller than the day's implied standard deviation of {{ pct(0.3 / Math.sqrt(365), 2) }}, so the position loses. {{ signedUsd(qW * 0.0001) }} counts the gamma gain and forgets the rent; {{ signedUsd(-qW * 0.09 / 365) }} counts the rent and forgets the gain; {{ signedUsd(qW * 0.01) }} also forgets to square the move.
- q: >-
    In the derivation, what makes the interest and dividend terms disappear from the final formula?
  choices:
    - >-
      The hedge cancels them, just as it cancels the delta terms
    - >-
      The Black-Scholes equation: theta plus the carry terms equals −½σ²S²Γ, so carry is already inside theta
    - >-
      They are assumed to be zero
  answer: 1
  explain: >-
    The hedge cancels only the \(\Delta\,\delta S\) terms. Interest on the cash and dividends on the shares remain after Step 4, inside the bracket \(\Theta + (r-q)S\Delta - rV\). The Black-Scholes equation says that bracket equals \(-\tfrac12\sigma_i^2S^2\Gamma\), which is how they drop out. No assumption of zero rates is needed; the one-day check above used 4% and 2%.
- q: >-
    Two traders each buy ACME calls at 30% implied and hedge them continuously. Over the month both stocks realize exactly 35%. Trader A's stock spends the month near the strike; trader B's drifts 15% away in the first week. Who makes more?
  choices:
    - >-
      They make the same, since realized volatility was the same
    - >-
      Trader A, because the realized variance arrived while gamma was large
    - >-
      Trader B, because a large move is worth more than many small ones
  answer: 1
  explain: >-
    The P&L is realized minus implied variance weighted by \(\tfrac12\Gamma S^2\). Near the strike gamma is large, so A's variance is paid at a high weight; B's option goes out of the money early and its gamma, and so its weight, shrinks. Equal realized volatility gives equal P&L only if the weight is constant, which it is not. B's early 15% move did earn something, but only at the weight it had when it happened.
- q: >-
    A trader says: "I am long gamma and delta-neutral, so I make money whenever the stock moves." What is wrong with that?
  choices:
    - >-
      Nothing; long gamma always gains from a move
    - >-
      The position also pays \(\tfrac12\Gamma S^2\sigma_i^2\,\delta t\) every step, so it makes money only when the squared move beats the implied variance
    - >-
      Long gamma positions make money only when the stock rises
  answer: 1
  explain: >-
    A move always produces a gamma gain, \(\tfrac12\Gamma\,\delta S^2\), but the rent is charged regardless. In the one-day table, a 1% move still lost {{ usd(-formulaDay(0.01)) }} because 1% is below the day's implied standard deviation of {{ pct(beDay, 2) }}. Direction does not matter at all once the position is hedged.
```
