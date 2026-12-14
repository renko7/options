---
title: Reading the surface
summary: Summarize a volatility surface with a few standard numbers (level, skew slope, curvature and term structure), compare a stock's surface with an index's, and explain why the skew exists.
builds_on: [advanced-04-building-the-surface, core-06-skew-and-smile, core-05-delta, core-10-risk-reversals]
---

```calc
const r = RATE;
const fwdOf = (u, T) => bs.forward({ S: u.spot, T, r, q: u.q });
// strike whose smile delta equals the target (0.25 for calls, -0.25 for puts)
const kDelta = (u, T, d, type) => {
  let lo = u.spot * (type === 'call' ? 1 : 0.2), hi = u.spot * (type === 'call' ? 3 : 1);
  for (let i = 0; i < 100; i++) {
    const K = (lo + hi) / 2;
    const g = bs.greeks({ S: u.spot, K, T, r, q: u.q, sigma: smileIV(u, K, T), type }).delta;
    if (type === 'call') { if (g > d) lo = K; else hi = K; } else { if (g < -d) hi = K; else lo = K; }
  }
  return (lo + hi) / 2;
};
const measures = (u, dte) => {
  const T = dte / 365;
  const kp = kDelta(u, T, 0.25, 'put'), kc = kDelta(u, T, 0.25, 'call');
  const vp = smileIV(u, kp, T), vc = smileIV(u, kc, T), va = smileIV(u, fwdOf(u, T), T);
  const v90 = smileIV(u, 0.9 * u.spot, T), v110 = smileIV(u, 1.1 * u.spot, T);
  const F = fwdOf(u, T), h = 0.01;
  const vk = (k) => smileIV(u, F * Math.exp(k), T);
  const slope = (vk(h) - vk(-h)) / (2 * h);
  const curv = (vk(h) - 2 * vk(0) + vk(-h)) / (h * h);
  return { T, kp, kc, vp, vc, va, rr: vc - vp, bf: (vc + vp) / 2 - va, v90, v110, sk: v90 - v110, slope, curv };
};
const A = measures(ACME, 30), H = measures(HBR, 30);
const dA = (K) => bs.greeks({ S: 100, K, T: 30 / 365, r, q: ACME.q, sigma: smileIV(ACME, K, 30 / 365), type: K < 100 ? 'put' : 'call' }).delta;
const dtes = [9, 30, 58, 121, 212, 394];
const mA = dtes.map((d) => measures(ACME, d));
const mH = dtes.map((d) => measures(HBR, d));
const at = (d) => mA[dtes.indexOf(d)];
const grid = (a, b, n = 80) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const norm = (d) => { const T = d / 365, F = fwdOf(ACME, T), va = smileIV(ACME, F, T); return grid(-1.2, 1.2).map((z) => [z, smileIV(ACME, F * Math.exp(z * Math.sqrt(T)), T) / va]); };
const termDs = grid(9, 394, 77);
const qz = { c: 27.5, a: 29.0, p: 32.0 };
const qrr = qz.c - qz.p, qbf = (qz.c + qz.p) / 2 - qz.a;
```

A volatility surface for one stock holds hundreds of numbers. Nobody can watch hundreds of numbers, so traders compress each expiration's smile into three: its **level**, its **slope** and its **curvature**, and then look at how those three change from one expiration to the next. This Lesson defines the standard measures, computes them on ACME and the Harbor 100 index (HBR), and explains the economics that make equity surfaces look the way they do.

## Level, slope and curvature

Look at the December smile, 30 days out, through three strikes: the at-the-money-forward strike and the two strikes whose options have a delta of 0.25, one put and one call. On ACME's surface, the 25-delta put strike is {{ usd(A.kp) }} and the 25-delta call strike is {{ usd(A.kc) }}. Finding them takes a short iteration, because delta depends on the volatility and the volatility depends on the strike: guess a strike, read its volatility off the smile, compute its delta, adjust, repeat.

From those three points come the three standard numbers:

- **Level:** the at-the-money-forward volatility, {{ pct(A.va, 2) }}.
- **Slope:** the 25-delta [[risk reversal]], call volatility minus put volatility: {{ pct(A.vc, 2) }} − {{ pct(A.vp, 2) }} = {{ signed(A.rr * 100, 2) }} points. Negative means the downside is richer.
- **Curvature:** the 25-delta butterfly, the average of the two wings minus the middle: ({{ pct(A.vc, 2) }} + {{ pct(A.vp, 2) }})/2 − {{ pct(A.va, 2) }} = {{ signed(A.bf * 100, 2) }} points. Positive means the smile is convex: both wings sit above a straight line through the middle.

```figure line
{ caption: `ACME's December smile with its three reference points: the 25-delta put at ${usd(A.kp)} (${pct(A.vp, 1)}), the forward (${pct(A.va, 1)}) and the 25-delta call at ${usd(A.kc)} (${pct(A.vc, 1)}). The risk reversal is the drop from left dot to right dot, ${signed(A.rr * 100, 2)} points.`, alt: 'Implied volatility against strike from 80 to 120 for 30 days, a falling curve with three dots marking the 25-delta put strike, the forward and the 25-delta call strike.', x: { min: 80, max: 120, fmt: 'strike', label: 'Strike (December, 30 days)' }, y: { fmt: 'pct1', label: 'Implied volatility' }, series: [{ name: 'December smile', tone: 'accent', points: grid(80, 120).map((K) => [K, smileIV(ACME, K, 30 / 365)]) }], dots: [{ x: A.kp, y: A.vp, tone: 'put' }, { x: fwdOf(ACME, A.T), y: A.va, tone: 'ink' }, { x: A.kc, y: A.vc, tone: 'call' }], marks: [{ x: A.kp, label: `25Δ put ${pct(A.vp, 1)}` }, { x: fwdOf(ACME, A.T), label: `Forward ${pct(A.va, 1)}` }, { x: A.kc, label: `25Δ call ${pct(A.vc, 1)}` }] }
```

The three numbers rebuild the wings: the 25-delta put volatility is level + curvature − slope/2, and the 25-delta call is level + curvature + slope/2. Check it on ACME: {{ pct(A.va, 2) }} + {{ num(A.bf * 100, 2) }} + {{ num(-A.rr * 100 / 2, 2) }} = {{ pct(A.va + A.bf - A.rr / 2, 2) }} for the put. Desks quote and trade these as packages. A risk reversal (buy the 25-delta call, sell the 25-delta put, or the reverse) is a trade on the slope. A 25-delta strangle against an at-the-money straddle is a trade on the curvature.

Two other slope measures are common, and you will meet all three:

- **A fixed-moneyness spread**, such as the 90% strike minus the 110% strike: {{ pct(A.v90, 2) }} − {{ pct(A.v110, 2) }} = {{ num(A.sk * 100, 2) }} points for ACME in December. It is easy to read off a chain, which is why the Core Track used it.
- **The [[skew slope]] at the money**, \( \partial\sigma/\partial k \) at \( k = 0 \): the change in implied volatility per unit of log-moneyness. ACME's December value is {{ num(A.slope, 3) }}, which means about {{ num(-A.slope, 2) }} of a vol point for each 1% the strike sits below the forward. It is the number a model uses, and Lesson 6 needs it to compute smile-adjusted deltas. Its companion, the curvature \( \partial^2\sigma/\partial k^2 \), is {{ num(A.curv, 2) }}.

:::example Measuring the December skew
On ACME's December listed strikes, the closest options to 25 delta are the 95 put (delta {{ num(dA(95), 2) }}) and the 105 call (delta {{ num(dA(105), 2) }}). Their volatilities, {{ pct(smileIV(ACME, 95, 30 / 365), 2) }} and {{ pct(smileIV(ACME, 105, 30 / 365), 2) }}, give a strike-based risk reversal of {{ signed((smileIV(ACME, 105, 30 / 365) - smileIV(ACME, 95, 30 / 365)) * 100, 2) }} points, close to the {{ signed(A.rr * 100, 2) }} from exact 25-delta strikes. The skew slope predicts the same thing: the two strikes are about {{ num(Math.log(105 / 95), 3) }} apart in log-moneyness, and {{ num(Math.log(105 / 95), 3) }} × {{ num(A.slope, 3) }} = {{ num(Math.log(105 / 95) * A.slope, 4) }}, or {{ signed(Math.log(105 / 95) * A.slope * 100, 2) }} points. Three measures, one picture: the December downside is about two points richer than the upside at the 25-delta distance.
:::

## How the skew changes with expiration

Compute the same measures for every expiration and a pattern appears. The fixed-moneyness skew shrinks with maturity; the delta-based skew barely moves.

| Days | {{ dtes.join(' | ') }} |
|---|{{ dtes.map(() => '---').join('|') }}|
| ATM-forward vol | {{ mA.map((m) => pct(m.va, 1)).join(' | ') }} |
| 90% − 110% (points) | {{ mA.map((m) => num(m.sk * 100, 2)).join(' | ') }} |
| 25-delta risk reversal (points) | {{ mA.map((m) => num(m.rr * 100, 2)).join(' | ') }} |
| 25-delta put strike | {{ mA.map((m) => usd(m.kp)).join(' | ') }} |

The two measures disagree because they measure different distances. A 10% drop is a far bigger event in 9 days than in a year, so the 90% strike moves from the tail of the 9-day distribution to the body of the 394-day one. The 25-delta strike moves out with time instead, from {{ usd(at(9).kp) }} at 9 days to {{ usd(at(394).kp) }} at 394, so it always sits about the same number of standard deviations from the forward. Measured at a constant number of standard deviations, ACME's skew is nearly the same at every expiration.

```figure line
{ caption: `The 90%−110% skew falls from ${num(at(9).sk * 100, 1)} points at 9 days to ${num(at(394).sk * 100, 1)} at 394 days, while the 25-delta risk reversal stays between ${num(Math.min(...mA.map((m) => -m.rr)) * 100, 1)} and ${num(Math.max(...mA.map((m) => -m.rr)) * 100, 1)} points (shown with its sign flipped).`, alt: 'Two lines against days to expiration: the fixed-moneyness skew falls steeply then flattens; the 25-delta risk reversal is nearly flat around two points.', x: { min: 0, max: 400, fmt: 'days', label: 'Days to expiration' }, y: { fmt: 'num', label: 'Vol points', zero: true }, series: [{ name: '90% − 110% strike', tone: 'put', points: termDs.map((d) => [d, measures(ACME, d).sk * 100]) }, { name: '−(25-delta risk reversal)', flat: true, tone: 'call', points: termDs.map((d) => [d, -measures(ACME, d).rr * 100]) }] }
```

A standard deviation of the log return to expiration is \( \sigma\sqrt{T} \), so the natural way to put every expiration on one scale is to measure log-moneyness in units of \( \sqrt{T} \): plot \( k/\sqrt{T} \) on the horizontal axis. Divide each smile by its own at-the-money volatility as well, and ACME's slices fall almost on one curve. This is the square-root-of-time rule for skew: in vol points per unit of \( k \), skew falls roughly like \( 1/\sqrt{T} \). ACME's at-the-money skew slope is {{ num(at(30).slope, 3) }} at 30 days and {{ num(at(121).slope, 3) }} at 121 days; the rule predicts {{ num(at(30).slope * Math.sqrt(30 / 121), 3) }} for 121 days. Real surfaces follow the rule only roughly, so desks use it to extrapolate skew to expirations with poor quotes, not as a law.

```figure line
{ caption: 'Four ACME smiles, each divided by its own at-the-money-forward volatility and plotted against k/√T. Measured in units that scale with the square root of time, the 9-day and 394-day smiles have almost the same shape.', alt: 'Four nearly overlapping curves of implied volatility relative to at-the-money against log-moneyness divided by the square root of time, falling from about 1.4 on the left to a minimum near 0.95 and rising slightly to about 1.0 on the right.', x: { min: -1.2, max: 1.2, fmt: 'num', label: 'k / √T' }, y: { fmt: 'num', label: 'σ ÷ ATM σ' }, series: [9, 30, 121, 394].map((d, i) => ({ name: `${d} days`, tone: ['call', 'put', 's3', 's4'][i], points: norm(d) })), marks: [{ x: 0, label: 'Forward' }] }
```

## Term structure

The level of each slice, read across expirations, is the term structure. ACME's at-the-money-forward volatility rises from {{ pct(at(9).va, 1) }} at 9 days to {{ pct(at(394).va, 1) }} at 394 days; HBR's from {{ pct(mH[0].va, 1) }} to {{ pct(mH[5].va, 1) }}. Upward-sloping is the calm-market shape. After a shock, short-dated volatility jumps more than long-dated volatility and the curve inverts, which is the situation in this Module's Scenario Exercise. Three things to watch on a desk:

- **Events.** An expiration containing earnings, a drug trial result or an index rebalance carries extra variance. Lesson 1 showed it as a jump in total variance between two expirations.
- **The front end.** The shortest expirations move the most, because a given change in expected variance over a few days is a large change in annualized volatility.
- **Forward volatility.** Two expirations' total variances give the forward volatility between them; a forward volatility far from its neighbours is either an event or a mispricing.

```figure line
{ caption: `At-the-money-forward implied volatility by days to expiration. Both curves slope up: ACME from ${pct(at(9).va, 1)} to ${pct(at(394).va, 1)}, HBR from ${pct(mH[0].va, 1)} to ${pct(mH[5].va, 1)}.`, alt: 'Two rising curves of at-the-money volatility against days to expiration, ACME near 30% and HBR near 18%.', x: { min: 0, max: 400, fmt: 'days', label: 'Days to expiration' }, y: { fmt: 'pct', label: 'ATM-forward implied volatility' }, series: [{ name: 'ACME stock', tone: 'call', points: termDs.map((d) => [d, measures(ACME, d).va]) }, { name: 'HBR index', tone: 's4', points: termDs.map((d) => [d, measures(HBR, d).va]) }] }
```

Use the Tool to see the whole term structure for both underlyings, and the 10% out-of-the-money strikes alongside the at-the-money one; the gap between the lines is the fixed-moneyness skew, and it narrows as expiration lengthens.

```tool vol-surface
{ underlying: 'ACME', view: 'term' }
```

## A stock against an index

Put ACME and HBR side by side, 30 days out:

| 30 days | ACME | HBR |
|---|---|---|
| ATM-forward vol | {{ pct(A.va, 2) }} | {{ pct(H.va, 2) }} |
| 90% − 110% strike (points) | {{ num(A.sk * 100, 2) }} | {{ num(H.sk * 100, 2) }} |
| same, as a share of ATM | {{ pct(A.sk / A.va, 1) }} | {{ pct(H.sk / H.va, 1) }} |
| skew slope \( \partial\sigma/\partial k \) | {{ num(A.slope, 3) }} | {{ num(H.slope, 3) }} |
| 25-delta risk reversal (points) | {{ num(A.rr * 100, 2) }} | {{ num(H.rr * 100, 2) }} |
| 25-delta butterfly (points) | {{ num(A.bf * 100, 2) }} | {{ num(H.bf * 100, 2) }} |

In vol points per unit of log-moneyness, the two skews are almost the same, {{ num(A.slope, 3) }} against {{ num(H.slope, 3) }}. But HBR's volatility is much lower, so relative to its level the index's fixed-moneyness skew is {{ num(H.sk / H.va / (A.sk / A.va), 1) }} times as steep: a 10% fall is a larger event for an index that moves {{ pct(H.va, 0) }} a year than for a stock that moves {{ pct(A.va, 0) }}, and the market charges for it accordingly. Measured by delta, the risk reversals as a share of the level are similar ({{ pct(A.rr / A.va, 1) }} and {{ pct(H.rr / H.va, 1) }}). The stock has the larger butterfly, {{ pct(A.bf / A.va, 2) }} of its level against {{ pct(H.bf / H.va, 2) }}: single-stock smiles carry more curvature, because a stock can also jump up.

```figure compare
{ caption: `Skew and curvature as a share of each underlying's at-the-money level. The 90%−110% skew is ${pct(H.sk / H.va, 1)} of HBR's level and ${pct(A.sk / A.va, 1)} of ACME's; by delta the two skews are close, and ACME has more curvature.`, alt: 'Grouped bars for three measures, each with an ACME bar and an HBR bar: the fixed-moneyness skew bar is much taller for HBR; the risk reversal bars are similar; the butterfly bar is taller for ACME.', series: [{ name: 'ACME stock', tone: 'call' }, { name: 'HBR index', tone: 's4' }], groups: [{ label: '90%−110% ÷ ATM', values: [A.sk / A.va, H.sk / H.va] }, { label: '−RR25 ÷ ATM', values: [-A.rr / A.va, -H.rr / H.va] }, { label: 'BF25 ÷ ATM', values: [A.bf / A.va, H.bf / H.va] }], fmt: 'pct1', axisFmt: 'pct' }
```

Which comparison is "right" depends on the question. A portfolio manager hedging a 10% fall compares fixed-moneyness skews, because the hedge is a fixed strike. A volatility trader comparing how the market prices tail risk per standard deviation compares by delta. In real markets, index skew is steeper than single-stock skew by both measures, usually by a wide margin; the reasons below explain why.

## Why the skew exists

Before the October 1987 crash, US index option smiles were close to flat. Since then a downward skew has been a permanent feature of every equity and index surface. Three forces keep it there.

**Crash risk.** Prices fall in jumps more often than they rise in jumps. Black-Scholes assumes a lognormal distribution with no jumps; when the true distribution has a fat left tail, the only way to make Black-Scholes reproduce the price of a low-strike put is to give it a higher volatility. Lesson 3 reads that fat tail directly out of the smile.

**Volatility rises when prices fall.** For a company, a lower share price means more leverage, a riskier equity and larger percentage moves. For the market, falling prices bring forced selling, margin calls and fear. Either way spot and volatility are negatively correlated, so a low-strike put pays off in exactly the states where volatility is high, and it is worth more than a constant-volatility model says. For an index the effect is stronger: in a sell-off the correlation between its components rises, so index volatility rises faster than the volatility of the average stock. That is the main reason index skew is steeper than single-stock skew, and it is the subject of [Dispersion and correlation trading](#advanced-08).

**Supply and demand.** Investors who own stock portfolios buy index puts to protect them, and many also sell index calls against them (overwriting) to collect income. Dealers end up short downside puts and long upside calls, carrying crash risk they cannot fully hedge, and they charge for it in the price of low strikes. Single stocks have less one-sided demand and a real upside tail (takeovers, product surprises), which flattens their skew and adds curvature.

```figure flow
{ caption: 'The feedback loop that keeps equity skew negative: falling prices raise volatility and correlation, which makes downside options pay off when they are most valuable, so buyers pay up and dealers charge more for low strikes.', alt: 'Five boxes in a chain: prices fall; volatility and correlation rise; low-strike puts gain more than a constant-vol model predicts; hedgers buy puts and dealers end up short them; low strikes carry higher implied volatility.', steps: [{ label: 'Prices fall', sub: 'often in jumps', tone: 'loss' }, { label: 'Volatility and correlation rise', sub: 'leverage, forced selling' }, { label: 'Low-strike puts gain extra', sub: 'beyond a constant-vol model' }, { label: 'Hedgers buy puts', sub: 'dealers short crash risk' }, { label: 'Low strikes priced higher', sub: 'negative skew', tone: 'accent' }], perRow: 3 }
```

:::practice What a vol trader watches each morning
For each underlying: the at-the-money-forward volatility of the first few expirations, the 25-delta risk reversal and butterfly of each, and the forward volatilities between expirations, against their recent history. A risk reversal that has moved several points toward the upside on a stock often means takeover talk or a crowded call trade. A butterfly that has jumped means the market is paying for movement in either direction, typical before a binary event. A front-month level jumping while longer expirations stay put is an inverted term structure in the making.
:::

:::key
Summarize each expiration with a level (at-the-money-forward volatility), a slope (25-delta risk reversal, fixed-moneyness spread or \( \partial\sigma/\partial k \)) and a curvature (25-delta butterfly), then read them across expirations. Fixed-moneyness skew falls roughly like \( 1/\sqrt{T} \) while delta-based skew stays roughly constant, because delta measures distance in standard deviations. Equity skew exists because prices crash down rather than up, volatility and correlation rise as prices fall, and hedgers pay for downside protection.
:::

```quiz
- q: >-
    A 60-day smile has the 25-delta call at {{ num(qz.c, 1) }}%, the at-the-money-forward strike at {{ num(qz.a, 1) }}% and the 25-delta put at {{ num(qz.p, 1) }}%. What are the 25-delta risk reversal and butterfly?
  choices:
    - >-
      Risk reversal {{ signed(qrr, 2) }} points, butterfly {{ signed(qbf, 2) }} points
    - >-
      Risk reversal {{ signed(-qrr, 2) }} points, butterfly {{ signed(-qbf, 2) }} points
    - >-
      Risk reversal {{ signed(qrr, 2) }} points, butterfly {{ signed(qz.p - qz.a, 2) }} points
  answer: 0
  explain: >-
    Risk reversal = call vol − put vol = {{ num(qz.c, 1) }} − {{ num(qz.p, 1) }} = {{ signed(qrr, 2) }} points. Butterfly = average of the wings minus the middle = ({{ num(qz.c, 1) }} + {{ num(qz.p, 1) }})/2 − {{ num(qz.a, 1) }} = {{ signed(qbf, 2) }} points. The sign convention is the usual trap: a negative risk reversal means the put side is richer. A butterfly of {{ signed(qz.p - qz.a, 2) }} would come from subtracting the middle from the put wing alone, which measures skew, not curvature.
- q: >-
    ACME's 90%−110% skew is {{ num(at(30).sk * 100, 2) }} points at 30 days and {{ num(at(121).sk * 100, 2) }} at 121 days, while its 25-delta risk reversal is {{ num(at(30).rr * 100, 2) }} and {{ num(at(121).rr * 100, 2) }}. What explains the difference?
  choices:
    - >-
      The market expects a crash within 30 days but not afterwards
    - >-
      The 90% strike is about twice as many standard deviations away at 30 days as at 121 days, while a 25-delta strike is always about the same number of standard deviations away
    - >-
      The 121-day options are less liquid, so their skew is underestimated
  answer: 1
  explain: >-
    A standard deviation of the log return grows with \( \sqrt{T} \), and \( \sqrt{121/30} \) ≈ {{ num(Math.sqrt(121 / 30), 2) }}. A fixed 10% strike is therefore about half as far out, in standard deviations, at 121 days, so it carries less of the skew. Delta rescales distance by \( \sigma\sqrt{T} \) automatically. Reading the faster-falling fixed-strike skew as a forecast of a near-term crash is the tempting misreading; on this surface the delta-based skew says the market prices tail risk about the same at every horizon.
- q: >-
    Why is index skew normally steeper than single-stock skew?
  choices:
    - >-
      Indexes are cash-settled, which makes their puts more valuable
    - >-
      Index volatility is lower, so every index option is cheaper
    - >-
      In a sell-off the correlation between index components rises, so index volatility rises more than single-stock volatility, and portfolio hedgers concentrate their put buying in indexes
  answer: 2
  explain: >-
    Index volatility depends on component volatilities and their correlation. Correlations jump in sell-offs, so the index's own volatility rises sharply exactly when it falls, which is what makes low-strike index puts valuable; and the largest buyers of protection buy index puts. Settlement style does not shift volatility between strikes, and a lower level of volatility says nothing by itself about the slope.
- q: >-
    Using the square-root-of-time rule, ACME's at-the-money skew slope of {{ num(at(30).slope, 3) }} at 30 days implies what slope at 121 days?
  choices:
    - >-
      About {{ num(at(30).slope * Math.sqrt(30 / 121), 3) }}
    - >-
      About {{ num(at(30).slope * 30 / 121, 3) }}
    - >-
      {{ num(at(30).slope, 3) }}: skew slope does not depend on expiration
  answer: 0
  explain: >-
    The rule says slope in vol per unit of \( k \) scales like \( 1/\sqrt{T} \): {{ num(at(30).slope, 3) }} × \( \sqrt{30/121} \) = {{ num(at(30).slope * Math.sqrt(30 / 121), 3) }}. ACME's surface shows {{ num(at(121).slope, 3) }}, close to the rule. Scaling by \( 30/121 \) instead of its square root is the tempting slip, and it would make long-dated skew far too flat.
```
