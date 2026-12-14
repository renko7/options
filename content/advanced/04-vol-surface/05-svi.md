---
title: Fitting a slice with SVI
summary: Use the five-parameter raw SVI formula to turn one expiration's noisy quotes into a smooth, arbitrage-checked smile, know what each parameter does, and test a fit for butterfly and calendar arbitrage.
builds_on: [advanced-04-no-arbitrage, advanced-04-building-the-surface, advanced-01]
---

```calc
const S = ACME.spot, r = RATE, q = ACME.q;
const quotes = (dte) => {
  const c = chain(ACME, { dte });
  const T = c.T, F = bs.forward({ S, T, r, q });
  return c.rows.map((row) => {
    const type = row.strike < F ? 'put' : 'call';
    const o = row[type];
    return { K: row.strike, bid: o.bid, k: Math.log(row.strike / F), vol: bs.impliedVol({ price: o.mid, S, K: row.strike, T, r, q, type }) };
  }).filter((p) => p.bid > 0);
};
const T30 = 30 / 365, F30 = bs.forward({ S, T: T30, r, q });
const pts30 = quotes(30);
const n2 = quotes(2).length, n9 = quotes(9).length;
const fit30 = surface.fitSVI(pts30, T30);
const P = fit30.params;
const sq = Math.sqrt(1 - P.rho * P.rho);
const kStar = P.m - P.rho * P.s / sq;
const wMin = P.a + P.b * P.s * sq;
const ks = Array.from({ length: 161 }, (_, i) => -0.8 + i * 0.01);
const kFine = Array.from({ length: 16001 }, (_, i) => -0.8 + i * 0.0001);
const gridMin = kFine.reduce((best, k) => (surface.sviW(P, k) < best.w ? { k, w: surface.sviW(P, k) } : best), { k: 0, w: Infinity });
const slopeAt = (p, k) => (surface.sviW(p, k + 1e-4) - surface.sviW(p, k - 1e-4)) / 2e-4;
const chk30 = surface.sviDensityCheck(P, ks);
const fitTbl = ['| Strike | k | Market IV (mid) | SVI IV | Difference (points) |', '|---|---|---|---|---|']
  .concat(pts30.map((p) => `| ${p.K} | ${num(p.k, 3)} | ${pct(p.vol, 2)} | ${pct(surface.sviVol(P, p.k, T30), 2)} | ${signed((surface.sviVol(P, p.k, T30) - p.vol) * 100, 2)} |`)).join('\n');
// g(k), the density factor checked by sviDensityCheck
const gOf = (p, k) => {
  const h = 1e-4, w = surface.sviW(p, k);
  const w1 = (surface.sviW(p, k + h) - surface.sviW(p, k - h)) / (2 * h);
  const w2 = (surface.sviW(p, k + h) - 2 * w + surface.sviW(p, k - h)) / (h * h);
  return (1 - k * w1 / (2 * w)) ** 2 - (w1 * w1 / 4) * (1 / w + 0.25) + w2 / 2;
};
// a hand-drawn slice: flat above 90, steep below, sharp corner
const B = { a: 0.0056, b: 0.06, rho: -0.89, m: -0.09, s: 0.0075 };
const chkB = surface.sviDensityCheck(B, ks);
const CB = (K) => bs.price({ S, K, T: T30, r, q, sigma: surface.sviVol(B, Math.log(K / F30), T30), type: 'call' });
const flyB = CB(86) - 2 * CB(88) + CB(90);
const kOfK = (K) => Math.log(K / F30);
// all expirations
const dtes = [30, 58, 121, 212, 394];
const fits = dtes.map((d) => ({ d, T: d / 365, n: quotes(d).length, ...surface.fitSVI(quotes(d), d / 365) }));
const cal = surface.calendarCheck(fits.map((f) => ({ T: f.T, params: f.params })), ks);
const parTbl = ['| Days | Quotes used | a | b | ρ | m | s | Fit error (vol points) | Density check |', '|---|---|---|---|---|---|---|---|---|']
  .concat(fits.map((f) => `| ${f.d} | ${f.n} | ${num(f.params.a, 5)} | ${num(f.params.b, 4)} | ${num(f.params.rho, 3)} | ${num(f.params.m, 3)} | ${num(f.params.s, 3)} | ${num(f.rmse * 100, 3)} | ${surface.sviDensityCheck(f.params, ks).ok ? 'passes' : 'fails'} |`)).join('\n');
const kg = (a, b, n = 120) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const vol = (p, k) => surface.sviVol(p, k, T30);
const atmQ = chain(ACME, { dte: 30 }).rows.find((x) => x.strike === 100).put;
const ivAt = (px) => bs.impliedVol({ price: px, S, K: 100, T: T30, r, q, type: 'put' });
const atmWidth = ivAt(atmQ.ask) - ivAt(atmQ.bid);
```

Lesson 1 left the desk with a cloud of points per expiration: {{ int(pts30.length) }} usable December quotes, each with a bid-ask range in volatility, and nothing at all beyond $80 or $120. A desk cannot price a $97.50 strike from that, cannot mark the far wing, and cannot test the cloud for arbitrage, because Lesson 4's conditions are about a continuous curve. It needs a formula: a smooth function of log-moneyness with a few parameters, fitted to the quotes, that is easy to check and that behaves sensibly where there are no quotes. The most widely used one in equity markets is [[SVI]], introduced at Merrill Lynch in 1999 and published by Jim Gatheral in 2004. The name stands for "stochastic volatility inspired": its shape matches what stochastic-volatility models produce for long expirations.

## The formula and its five parameters

Raw SVI writes the total implied variance of one expiration as a function of log-moneyness \( k = \ln(K/F) \):

\[ w(k) = a + b\left[ \rho\,(k - m) + \sqrt{(k - m)^2 + s^2}\, \right]. \]

Gatheral writes the last parameter as \( \sigma \); this Course writes \( s \) to keep \( \sigma \) for volatility. Implied volatility is \( \sqrt{w(k)/T} \). Each parameter has one job:

- \( a \) moves the whole curve up and down: the overall **level** of variance.
- \( b \) sets the angle between the two wings: how fast variance grows away from the money. With \( b = 0 \) the smile is flat.
- \( \rho \) (between −1 and 1) **rotates** the curve: negative \( \rho \) makes the left wing steeper than the right, which is equity skew.
- \( m \) moves the curve **sideways**, so the bottom of the smile need not sit at the forward.
- \( s \) (positive) **rounds the bottom**: small \( s \) gives a sharp V, large \( s \) a wide, smooth bowl.

The shape is a hyperbola: two straight lines (the wings) joined by a smooth curve. That is no accident. Lesson 4 showed that total variance can grow at most linearly in \( |k| \) far from the money, and SVI's wings are exactly linear.

:::derivation Wings, minimum and curvature of a raw SVI slice
Write \( u = k - m \), so \( w = a + b\left[\rho u + \sqrt{u^2 + s^2}\right] \).

**The wings.** For large positive \( u \), \( \sqrt{u^2 + s^2} = u\sqrt{1 + s^2/u^2} \approx u + s^2/(2u) \), which approaches \( u \). So \( w \approx a + b(1 + \rho)\,u \): a straight line with slope \( b(1 + \rho) \). For large negative \( u \), \( \sqrt{u^2 + s^2} \approx -u \), so \( w \approx a - b(1 - \rho)\,u \): slope \( -b(1 - \rho) \). The left wing is the steeper one when \( \rho < 0 \).

**The slope.** Differentiate: \( \dfrac{dw}{dk} = b\left[\rho + \dfrac{u}{\sqrt{u^2 + s^2} }\right] \). The fraction lies strictly between −1 and 1 and rises steadily with \( u \) (its derivative, below, is positive), so with \( b > 0 \) and \( |\rho| < 1 \) the slope runs from \( -b(1 - \rho) \) up to \( b(1 + \rho) \) and changes sign exactly once.

**The minimum.** Set the slope to zero: \( u/\sqrt{u^2 + s^2} = -\rho \). Square both sides: \( u^2 = \rho^2 (u^2 + s^2) \), so \( u^2 (1 - \rho^2) = \rho^2 s^2 \) and \( u = -\rho s / \sqrt{1 - \rho^2} \) (the sign must be opposite to \( \rho \), from the unsquared equation). At that point \( \sqrt{u^2 + s^2} = \sqrt{\rho^2 s^2/(1 - \rho^2) + s^2} = s/\sqrt{1 - \rho^2} \). Substituting:

\[ k^* = m - \frac{\rho\, s}{\sqrt{1 - \rho^2} }, \qquad w_{\min} = a + b\left[\frac{-\rho^2 s}{\sqrt{1 - \rho^2} } + \frac{s}{\sqrt{1 - \rho^2} }\right] = a + b\, s\sqrt{1 - \rho^2}. \]

**The curvature.** Differentiate the slope again. The derivative of \( u/\sqrt{u^2 + s^2} \) is \( \big(\sqrt{u^2 + s^2} - u^2/\sqrt{u^2 + s^2}\big)/(u^2 + s^2) = s^2/(u^2 + s^2)^{3/2} \), so

\[ \frac{d^2 w}{dk^2} = \frac{b\, s^2}{\left((k - m)^2 + s^2\right)^{3/2} } \ge 0, \qquad \text{equal to } \frac{b}{s} \text{ at } k = m. \]

Total variance is convex in \( k \) everywhere, most sharply curved near \( m \), and \( s \) sets how sharp: halving \( s \) doubles the curvature at the bottom.

**Basic requirements.** \( b \ge 0 \), \( |\rho| < 1 \), \( s > 0 \), and \( w_{\min} = a + b s \sqrt{1 - \rho^2} \ge 0 \) so variance is never negative. Lee's wing bound from Lesson 4 adds \( b(1 + |\rho|) \le 2 \).
:::

```figure line
{ caption: `ACME's fitted December slice in total variance (solid) with its two wing asymptotes (dashed): slope ${num(P.b * (1 + P.rho), 4)} on the right, ${num(-P.b * (1 - P.rho), 4)} on the left. The minimum sits at k* = ${num(kStar, 3)}, above the forward, where 100w = ${num(wMin * 100, 3)}.`, alt: 'A convex curve of total variance against log-moneyness from minus 0.8 to 0.8, approaching two dashed straight lines in the wings, steeper on the left, with its lowest point slightly right of zero.', x: { min: -0.8, max: 0.8, fmt: 'num', label: 'Log-moneyness k' }, y: { fmt: 'num', label: 'Total variance w × 100', min: 0 }, series: [{ name: 'SVI slice', tone: 'accent', points: kg(-0.8, 0.8).map((k) => [k, surface.sviW(P, k) * 100]) }, { name: 'Right wing', tone: 'call', dash: true, points: [[P.m, (P.a) * 100], [0.8, (P.a + P.b * (1 + P.rho) * (0.8 - P.m)) * 100]] }, { name: 'Left wing', tone: 'put', dash: true, points: [[-0.8, (P.a - P.b * (1 - P.rho) * (-0.8 - P.m)) * 100], [P.m, P.a * 100]] }], marks: [{ x: kStar, label: 'Minimum k*' }] }
```

:::example Checking the formulas on the December fit
The December fit (next section) has \( a \) = {{ num(P.a, 5) }}, \( b \) = {{ num(P.b, 5) }}, \( \rho \) = {{ num(P.rho, 4) }}, \( m \) = {{ num(P.m, 4) }} and \( s \) = {{ num(P.s, 4) }}.

- Minimum: the formula gives \( k^* \) = {{ num(kStar, 4) }} and \( w_{\min} \) = {{ num(wMin, 6) }}. Searching the curve on a grid of step 0.0001 finds the lowest point at {{ num(gridMin.k, 4) }} with \( w \) = {{ num(gridMin.w, 6) }}.
- Wings: the formula gives slopes {{ num(P.b * (1 + P.rho), 4) }} and {{ num(-P.b * (1 - P.rho), 4) }}. The curve's slope measured at \( k = +3 \) and \( k = -3 \) is {{ num(slopeAt(P, 3), 4) }} and {{ num(slopeAt(P, -3), 4) }}, already close: the gap, about \( b s^2/(2u^2) \), is {{ num(Math.abs(slopeAt(P, 3) - P.b * (1 + P.rho)), 5) }} on the right and keeps shrinking further out.
- Lee's bound: \( b(1 + |\rho|) \) = {{ num(P.b * (1 + Math.abs(P.rho)), 4) }}, far below 2. Short-dated equity smiles rarely come near it.
:::

The parameters interact, so it helps to move one at a time. Below, the December fit is redrawn as implied volatility with \( \rho \) changed and everything else held fixed; then with \( s \) changed.

```figure line
{ caption: `Changing ρ alone rotates the smile. At the fitted ${num(P.rho, 2)} the left wing is steeper; at 0 the smile is symmetric about m; at −0.9 almost all the curvature moves to the downside.`, alt: 'Three implied volatility curves against log-moneyness from minus 0.4 to 0.4 that cross near the money: the rho equals minus 0.9 curve rises steeply on the left and is flat on the right, the rho equals zero curve is a symmetric smile.', x: { min: -0.4, max: 0.4, fmt: 'num', label: 'Log-moneyness k' }, y: { fmt: 'pct', label: 'Implied volatility (30 days)' }, series: [{ name: 'ρ = −0.9', tone: 'put', points: kg(-0.4, 0.4).map((k) => [k, vol({ ...P, rho: -0.9 }, k)]) }, { name: `ρ = ${num(P.rho, 2)} (fit)`, tone: 'accent', points: kg(-0.4, 0.4).map((k) => [k, vol(P, k)]) }, { name: 'ρ = 0', tone: 'call', points: kg(-0.4, 0.4).map((k) => [k, vol({ ...P, rho: 0 }, k)]) }] }
```

```figure line
{ caption: `Changing s alone, with a adjusted to keep the lowest total variance at ${num(wMin * 100, 3)} (×100). A small s gives a sharp V; the fitted ${num(P.s, 2)} gives the gentle bowl ACME's quotes show.`, alt: 'Three implied volatility curves against log-moneyness from minus 0.4 to 0.4 sharing the same minimum level: one with a sharp V-shaped bottom, one smooth and one very flat and wide.', x: { min: -0.4, max: 0.4, fmt: 'num', label: 'Log-moneyness k' }, y: { fmt: 'pct', label: 'Implied volatility (30 days)' }, series: [0.03, P.s, 0.8].map((sv, i) => ({ name: i === 1 ? `s = ${num(sv, 2)} (fit)` : `s = ${num(sv, 2)}`, tone: ['put', 'accent', 's4'][i], points: kg(-0.4, 0.4).map((k) => [k, vol({ ...P, s: sv, a: wMin - P.b * sv * sq }, k)]) })) }
```

## Fitting the December slice

Fitting means choosing the five parameters that make \( w(k) \) as close as possible to the market's total variances. The December points are the {{ int(pts30.length) }} strikes from Lesson 1 that have a bid, each converted to \( (k, w) \) with \( w = \sigma_{\text{mid} }^2 T \). The fit minimizes the sum of squared differences in \( w \), with three guard rails: \( b \) and \( s \) are kept positive and \( \rho \) inside (−1, 1) by construction, and the search starts from several different guesses, because a five-parameter fit can settle in a poor local minimum. Error is then reported in volatility points, the unit traders think in.

:::example The ACME December fit
{{ fitTbl }}

The fit error (root mean square) is {{ num(fit30.rmse * 100, 3) }} volatility points. Every difference is far inside the bid-ask range of Lesson 1, which was {{ num(atmWidth * 100, 1) }} points at the money and wider in the wings. The fitted slice puts its lowest volatility well above the forward, at \( k^* \) = {{ num(kStar, 3) }} (strike {{ usd(F30 * Math.exp(kStar), 2) }}), which is the faint upturn in the right wing that Core called a smirk.

The density check from Lesson 4 evaluates \( g(k) \) across \( k \) from −0.8 to 0.8 (strikes {{ usd(F30 * Math.exp(-0.8), 2) }} to {{ usd(F30 * Math.exp(0.8), 2) }}). Its minimum is {{ num(chk30.min, 3) }}, at \( k \) = {{ num(chk30.at, 2) }}: positive everywhere, so the slice is free of butterfly arbitrage.
:::

```figure line
{ caption: `The SVI fit (line) through the ${int(pts30.length)} December quotes that have a bid (dots). The fit error is ${num(fit30.rmse * 100, 3)} vol points, too small to see at this scale.`, alt: `A smooth falling smile of implied volatility against strike from 75 to 125 passing through ${int(pts30.length)} dots from ${pts30[0].K} to ${pts30[pts30.length - 1].K}.`, x: { min: 75, max: 125, fmt: 'strike', label: 'December strike' }, y: { fmt: 'pct', label: 'Implied volatility' }, series: [{ name: 'SVI fit', tone: 'accent', points: kg(75, 125).map((K) => [K, vol(P, kOfK(K))]) }], dots: pts30.map((p) => ({ x: p.K, y: p.vol, tone: p.K < F30 ? 'put' : 'call' })) }
```

The fit is good inside the quotes. Outside them, the formula is all there is. At the $70 strike SVI gives {{ pct(vol(P, kOfK(70)), 1) }}, and at $60 {{ pct(vol(P, kOfK(60)), 1) }}; the surface the chain is built on has {{ pct(smileIV(ACME, 70, T30), 1) }} and {{ pct(smileIV(ACME, 60, T30), 1) }}. Neither is "right": nobody is bidding those strikes. A desk sets its wings by judgment, by trades when they happen, and by what longer expirations imply, and it uses a parameterization like SVI precisely because the wings it produces are straight lines that cannot break Lee's bound or curl into arbitrage.

```figure line
{ caption: `Beyond the quotes, two smiles that agree from $80 to $120 part company: at $60 the SVI fit gives ${pct(vol(P, kOfK(60)), 1)} and the chain's own surface ${pct(smileIV(ACME, 60, T30), 1)}. Between the two marked strikes the market pins the smile down; outside them the formula decides.`, alt: 'Two implied volatility curves against strike from 55 to 150 that overlap between 80 and 120 and separate below 80, where the chain surface rises faster; above 120 they stay close.', x: { min: 55, max: 150, fmt: 'strike', label: 'December strike' }, y: { fmt: 'pct', label: 'Implied volatility' }, series: [{ name: 'SVI fit', tone: 'accent', points: kg(55, 150).map((K) => [K, vol(P, kOfK(K))]) }, { name: 'Chain surface', tone: 'muted', dash: true, points: kg(55, 150).map((K) => [K, smileIV(ACME, K, T30)]) }], marks: [{ x: 80, label: 'Lowest quote' }, { x: 120, label: 'Highest quote' }] }
```

Move the sliders below to feel each parameter. The dashed line is the 30-day smile from ACME's chain; the check under the chart runs the same density test after every change. Try setting \( s \) near 0.01 and then raising \( b \) past about 0.15, and watch the check fail.

```tool vol-surface
{ underlying: 'ACME', view: 'svi' }
```

## A slice that fails

A formula does not guarantee an arbitrage-free slice; only parameters that pass the check do. Suppose a trader, impatient with the optimizer, types in a December smile by hand: about 27% from $92 to $100, rising gently above, and rising steeply below $90, with a sharp corner at the 90 strike. In SVI terms that is \( a \) = {{ num(B.a, 4) }}, \( b \) = {{ num(B.b, 2) }}, \( \rho \) = {{ num(B.rho, 2) }}, \( m \) = {{ num(B.m, 2) }}, \( s \) = {{ num(B.s, 4) }}: a sharp corner (curvature \( b/s \) = {{ num(B.b / B.s, 1) }} at the bottom, against {{ num(P.b / P.s, 3) }} for the fit) on top of a low level.

:::example The hand-drawn slice
The volatilities look plausible: {{ pct(vol(B, kOfK(85)), 1) }} at $85, {{ pct(vol(B, kOfK(90)), 1) }} at $90, {{ pct(vol(B, kOfK(95)), 1) }} at $95, {{ pct(vol(B, kOfK(100)), 1) }} at $100. But the density check returns a minimum of {{ num(chkB.min, 3) }} at \( k \) = {{ num(chkB.at, 2) }}, near the {{ usd(F30 * Math.exp(chkB.at), 2) }} strike. Priced off this slice, the 86/88/90 call butterfly is worth {{ usd(flyB, 4) }} a share, {{ usd(flyB * 100, 2) }} per contract: a negative price for a payoff that can never be negative. A client asking for that butterfly would be paid to take it.
:::

```figure line
{ caption: `The density factor g(k) for the December fit and for the hand-drawn slice. The fit stays above zero (minimum ${num(chk30.min, 2)}); the hand-drawn slice dips to ${num(chkB.min, 2)} just below its corner, which is negative probability.`, alt: 'Two curves of g against log-moneyness from minus 0.3 to 0.2: the fitted one stays near 1, the hand-drawn one swings sharply and goes below zero around minus 0.12.', x: { min: -0.3, max: 0.2, fmt: 'num', label: 'Log-moneyness k' }, y: { fmt: 'num', label: 'g(k)' }, series: [{ name: 'December fit', tone: 'accent', points: kg(-0.3, 0.2, 250).map((k) => [k, gOf(P, k)]) }, { name: 'Hand-drawn slice', tone: 'warn', points: kg(-0.3, 0.2, 250).map((k) => [k, gOf(B, k)]) }, { name: 'Zero', tone: 'muted', dash: true, points: [[-0.3, 0], [0.2, 0]] }] }
```

The cure is to let the corner round off (a larger \( s \)) or to soften the left wing (a smaller \( b \)), and refit under the constraint that the check passes. Production systems build that constraint into the fit itself.

## The whole surface

Fitting every expiration the same way gives a surface of five-number slices. Here are ACME's fits for the five expirations with enough quotes (the 2-day and 9-day expirations have {{ int(n2) }} and {{ int(n9) }} usable strikes, too few for five parameters):

{{ parTbl }}

Every slice passes the density check. The calendar check compares neighbouring slices at every \( k \) from −0.8 to 0.8 and asks whether total variance ever falls with maturity: it {{ cal.ok ? 'passes, with no violations' : `fails at ${cal.violations.length} points` }}. Notice that the parameters wander from slice to slice even though the smiles change smoothly: \( m \) and \( s \) in particular trade off against each other when the quotes span only part of the curve. That is a known weakness of raw SVI. Desks that need stable parameters over time, for risk reports or for interpolating between expirations, use constrained versions such as SSVI (surface SVI), which ties all slices to a few parameters and builds both no-arbitrage conditions into the parameterization.

:::practice How desks run SVI
A typical setup refits every slice every few seconds from live mids, weights each quote by its vega or by the inverse of its bid-ask width so the wings do not dominate, rejects parameter sets that fail the density or calendar check, and falls back to the previous fit if the new one is unstable. Traders override the far wings by hand, within the formula. The fitted parameters, not the raw quotes, feed the pricer, the risk system and the end-of-day marks.
:::

:::key
Raw SVI fits each expiration with \( w(k) = a + b[\rho(k - m) + \sqrt{(k - m)^2 + s^2}] \): \( a \) level, \( b \) wing angle, \( \rho \) rotation, \( m \) horizontal shift, \( s \) roundness of the bottom. Its wings are straight lines with slopes \( b(1 \pm \rho) \), its minimum is \( a + bs\sqrt{1 - \rho^2} \), and it is convex everywhere. A good fit matches the quotes to a fraction of a vol point, but only a slice that passes the density check, \( g(k) \ge 0 \), and a surface that passes the calendar check are safe to price from.
:::

```quiz
- q: >-
    An SVI slice has \( b \) = 0.05 and \( \rho \) = −0.6. What are its wing slopes in total variance?
  choices:
    - >-
      Right wing {{ num(0.05 * (1 - 0.6), 2) }}, left wing −{{ num(0.05 * (1 + 0.6), 2) }}
    - >-
      Right wing {{ num(0.05 * (1 + 0.6), 2) }}, left wing −{{ num(0.05 * (1 - 0.6), 2) }}
    - >-
      Both {{ num(0.05, 2) }}: \( \rho \) only shifts the curve sideways
  answer: 0
  explain: >-
    The wings are \( b(1 + \rho) \) on the right and \( -b(1 - \rho) \) on the left: 0.05 × 0.4 = {{ num(0.05 * 0.4, 2) }} and −0.05 × 1.6 = −{{ num(0.05 * 1.6, 2) }}. With negative \( \rho \) the left wing is the steeper one, which is equity skew. Swapping the signs is the common slip and would describe a call-skewed smile. Sideways movement is \( m \)'s job, not \( \rho \)'s.
- q: >-
    A trader halves \( s \) on a slice and adjusts \( a \) to keep \( w_{\min} \) unchanged. What happens to the curvature at the bottom of the smile, and why does it matter?
  choices:
    - >-
      It halves; a flatter bottom can never cause arbitrage
    - >-
      It doubles, because curvature at the bottom is \( b/s \); a sharper corner on a low variance level is what can make \( g(k) \) go negative
    - >-
      It is unchanged, because \( w_{\min} \) is unchanged
  answer: 1
  explain: >-
    The second derivative at \( k = m \) is \( b/s \), so halving \( s \) doubles it. Holding the minimum level fixed does not hold the shape fixed; the corner gets sharper. A sharp corner on a low level of variance is what pushed the hand-drawn slice's \( g \) to {{ num(chkB.min, 2) }}. The tempting answer confuses the level of the minimum with the shape around it.
- q: >-
    The December SVI fit matches the {{ int(pts30.length) }} quoted strikes to {{ num(fit30.rmse * 100, 2) }} vol points. A client asks for a price on the December 65 put. What should the desk rely on?
  choices:
    - >-
      The SVI volatility at that strike, {{ pct(vol(P, kOfK(65)), 1) }}, without further thought, since the fit is excellent
    - >-
      The SVI wing as a starting point, checked against judgment, trades and longer expirations, because no quote pins the smile down at $65
    - >-
      The at-the-money volatility, since there are no quotes
  answer: 1
  explain: >-
    A tight fit inside the quotes says nothing about the wings: there the formula is extrapolating. At $65 the fit gives {{ pct(vol(P, kOfK(65)), 1) }} while the chain's own surface has {{ pct(smileIV(ACME, 65, T30), 1) }}. SVI's straight-line wings make a sensible, arbitrage-free starting point, but desks set far wings by judgment. Using the at-the-money volatility ignores the skew entirely and would sell the put far too cheaply.
- q: >-
    Two neighbouring SVI slices each pass the density check. What else must be checked before the surface is used?
  choices:
    - >-
      Nothing: each slice is arbitrage-free, so the surface is
    - >-
      That total variance does not fall from the shorter slice to the longer one at any log-moneyness, the calendar check
    - >-
      That the two slices have the same \( \rho \)
  answer: 1
  explain: >-
    The density check is about one expiration at a time. Two individually valid slices can still cross in total variance, which is calendar arbitrage (Lesson 4), so neighbouring slices are compared at every \( k \). Their parameters, \( \rho \) included, can differ freely; ACME's fitted \( \rho \) ranges from {{ num(Math.max(...fits.map((f) => f.params.rho)), 2) }} to {{ num(Math.min(...fits.map((f) => f.params.rho)), 2) }} across expirations.
```
