---
title: The Greeks as partial derivatives
summary: Read every Greek, from delta to color, as a partial derivative of the Black-Scholes value, derive the building blocks they all come from, and check any Greek by bumping the price.
builds_on: [core-04-black-scholes, core-05-greek-pnl, advanced-01, advanced-02]
---

```calc
const T = 30 / 365, r = RATE, q = ACME.q;
const sig = smileIV(ACME, 110, T);
const o = { S: 100, K: 110, T, r, q, sigma: sig, type: 'call' };
const P = (x = {}) => bs.price({ ...o, ...x });
const g = bs.greeks(o), m = bs.moreGreeks(o);
const sqT = Math.sqrt(T);
const nd1 = normal.pdf(g.d1), nd2 = normal.pdf(g.d2);
const left = 100 * Math.exp(-q * T) * nd1, right = 110 * Math.exp(-r * T) * nd2;
const deltaF = Math.exp(-q * T) * normal.cdf(g.d1);
const gammaF = Math.exp(-q * T) * nd1 / (100 * sig * sqT);
const vegaF = 100 * Math.exp(-q * T) * nd1 * sqT;
// bumps
const h = 0.01, k = 0.0001;
const dFD = (P({ S: 100 + h }) - P({ S: 100 - h })) / (2 * h);
const gFD = (P({ S: 100 + h }) - 2 * P() + P({ S: 100 - h })) / (h * h);
const vFD = (P({ sigma: sig + k }) - P({ sigma: sig - k })) / (2 * k);
const vannaFromDelta = (bs.greeks({ ...o, sigma: sig + k }).delta - bs.greeks({ ...o, sigma: sig - k }).delta) / (2 * k);
const vannaFromVega = (bs.greeks({ ...o, S: 100 + h }).annual.vega - bs.greeks({ ...o, S: 100 - h }).annual.vega) / (2 * h);
// per-contract desk units
const C = 100;
const desk = {
  delta: g.delta * C, gamma: g.gamma * C, vega: g.vega * C, theta: g.theta * C,
  vanna: g.vanna / 100 * C, volga: g.volga / 1e4 * C, charm: g.charm * C,
  veta: m.veta * C, speed: g.speed * C, zomma: m.zomma / 100 * C, color: m.color * C,
};
// Taylor in S
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const t1 = (S) => g.price + g.delta * (S - 100);
const t2 = (S) => t1(S) + 0.5 * g.gamma * (S - 100) ** 2;
const t3 = (S) => t2(S) + g.speed * (S - 100) ** 3 / 6;
const e = (f, dS) => P({ S: 100 + dS }) - f(100 + dS);
const dS8 = 8;
// identity across strikes
const idL = (K) => 100 * Math.exp(-q * T) * normal.pdf(bs.d1d2({ ...o, K }).d1);
const idR = (K) => K * Math.exp(-r * T) * normal.pdf(bs.d1d2({ ...o, K }).d2);
```

The Core Track used the Greeks as rules of thumb: delta is the share-equivalent, gamma is how fast delta changes, theta is the daily cost, vega is the price of a vol point. Each of those is a derivative of one function, the option's value. Once you see them that way, the "higher-order" Greeks stop being a zoo of names. They are the next derivatives of the same function, and they tell you how the first-order Greeks themselves move.

## One function, many derivatives

Hold the strike, rate and dividend yield fixed. An option's Black-Scholes value then depends on three things that change every day: the stock price \(S\), the implied volatility \(\sigma\), and calendar time \(t\). Write it \(V(S, \sigma, t)\). Time to expiry \(T\) runs the other way: when one day passes, \(t\) rises by \(1/365\) and \(T\) falls by the same amount, so \(\partial V/\partial t = -\partial V/\partial T\).

A **partial derivative** such as \(\partial V/\partial S\) is the rate of change of \(V\) when \(S\) moves and everything else is held still. Every Greek is one of these:

| Order | Greek | Derivative | Desk unit (per contract) | December 110 call |
|---|---|---|---|---|
| 1 | Delta | \(\partial V/\partial S\) | shares | {{ num(desk.delta, 1) }} |
| 1 | Vega | \(\partial V/\partial \sigma\) | $ per vol point | {{ usd(desk.vega) }} |
| 1 | Theta | \(\partial V/\partial t\) | $ per day | {{ signedUsd(desk.theta) }} |
| 2 | Gamma | \(\partial^2 V/\partial S^2\) | shares per $1 | {{ num(desk.gamma, 2) }} |
| 2 | [[Vanna]] | \(\partial^2 V/\partial S\,\partial\sigma\) | shares per vol point | {{ signed(desk.vanna, 3) }} |
| 2 | [[Volga]] | \(\partial^2 V/\partial \sigma^2\) | $ of vega per vol point | {{ signed(desk.volga, 3) }} |
| 2 | [[Charm]] | \(\partial^2 V/\partial S\,\partial t\) | shares per day | {{ signed(desk.charm, 3) }} |
| 2 | [[Veta]] | \(\partial^2 V/\partial \sigma\,\partial t\) | $ of vega per day | {{ signed(desk.veta, 3) }} |
| 3 | [[Speed]] | \(\partial^3 V/\partial S^3\) | shares of gamma per $1 | {{ signed(desk.speed, 3) }} |
| 3 | [[Zomma]] | \(\partial^3 V/\partial S^2\,\partial\sigma\) | shares of gamma per vol point | {{ signed(desk.zomma, 4) }} |
| 3 | [[Color]] | \(\partial^3 V/\partial S^2\,\partial t\) | shares of gamma per day | {{ signed(desk.color, 4) }} |

The last column is the ACME December 110 call (30 days, {{ pct(sig, 2) }} implied volatility, ACME at $100), per contract. Read each row as a sentence. Vanna of {{ signed(desk.vanna, 2) }} says: if implied volatility rises one point, this contract's delta rises by about {{ num(desk.vanna, 2) }} shares. Charm of {{ signed(desk.charm, 2) }} says: if a day passes and nothing else happens, delta falls by {{ num(-desk.charm, 2) }} shares.

```figure compare
{ caption: `Three things move the December 110 call's delta: a $1 rise in ACME adds ${num(desk.gamma, 2)} shares per contract (gamma), a one-point rise in implied volatility adds ${num(desk.vanna, 2)} (vanna), and one day passing removes ${num(-desk.charm, 2)} (charm).`, alt: 'Bar chart of the change in delta per contract for a $1 stock move, a one-point vol rise and one day passing: two positive bars and one negative bar.', series: [{ name: 'Change in delta (shares per contract)', tone: 'call' }], groups: [{ label: 'ACME +$1 (gamma)', values: [desk.gamma] }, { label: 'Vol +1 point (vanna)', values: [desk.vanna] }, { label: 'One day (charm)', values: [desk.charm] }], fmt: 'num', axisFmt: 'num' }
```

The second- and third-order Greeks are Greeks of Greeks. Gamma is the delta of delta, vanna the vega of delta, charm the theta of delta, speed the delta of gamma, zomma the vega of gamma, color the theta of gamma, volga the vega of vega, veta the theta of vega. The list is not exhaustive (ultima, \(\partial^3 V/\partial\sigma^3\), and the rate Greeks exist too), but these are the ones a desk runs.

```figure flow
{ caption: `Differentiating in the stock price again and again, for one December 110 call contract: value ${usd(g.price * C)}, delta ${num(desk.delta, 1)} shares, gamma ${num(desk.gamma, 2)} shares per $1, speed ${signed(desk.speed, 3)} shares of gamma per $1.`, alt: 'Flow of four boxes, value, delta, gamma and speed, each obtained from the previous one by differentiating with respect to the stock price.', steps: [{ label: 'Value', sub: `${usd(g.price * C)} per contract` }, { label: 'Delta', sub: `${num(desk.delta, 1)} shares`, tone: 'call' }, { label: 'Gamma', sub: `${num(desk.gamma, 2)} shares per $1`, tone: 'call' }, { label: 'Speed', sub: `${signed(desk.speed, 3)} per $1`, tone: 'call' }], edges: ['∂/∂S', '∂/∂S', '∂/∂S'], perRow: 4 }
```


## Why the order of differentiation does not matter

Vanna appears twice in that list: it is how delta changes with volatility, \(\partial(\partial V/\partial S)/\partial\sigma\), and how vega changes with the stock, \(\partial(\partial V/\partial\sigma)/\partial S\). For any function whose second derivatives are continuous, and the Black-Scholes value is one for \(T > 0\), mixed partial derivatives do not depend on the order you take them (Schwarz's theorem). So one number answers two desk questions: how much delta a vol move creates, and how much vega a stock move creates. In desk units per contract the two even read the same: the December 110 call gains {{ num(desk.vanna, 3) }} shares of delta per vol point, and {{ usd(desk.vanna, 3) }} of vega per $1 rise in ACME. The same holds for charm (delta's theta equals theta's delta) and for every other mixed partial.

## The Taylor expansion

A [[Taylor expansion]] writes the change in a smooth function as a sum of its derivatives times powers of the change in its inputs. For one input,

\[ f(x + h) = f(x) + f'(x)\,h + \tfrac12 f''(x)\,h^2 + \tfrac16 f'''(x)\,h^3 + \cdots \]

where \(f'\), \(f''\), \(f'''\) are the first, second and third derivatives at \(x\) and \(h\) is the change. Each term is smaller than the last when \(h\) is small, so cutting the sum off after a few terms gives a good approximation. [Math Foundations](#advanced-01) checked the first two terms; the general expansion is a standard theorem of calculus (Taylor's theorem), used here without proof. For two inputs, with changes \(h\) in \(x\) and \(k\) in \(y\),

\[ f(x+h, y+k) = f + f_x h + f_y k + \tfrac12\left(f_{xx}h^2 + 2 f_{xy}\,hk + f_{yy}k^2\right) + \cdots \]

where subscripts mean partial derivatives (\(f_{xy} = \partial^2 f/\partial x\,\partial y\)). The cross term carries a factor 2 because \(f_{xy}\) and \(f_{yx}\) are equal and both appear. Put \(x = S\), \(y = \sigma\) and the expansion is the Core Track's P&L estimate with two new terms: vanna times \(dS\,d\sigma\) and half the volga times \(d\sigma^2\). [P&L attribution](#advanced-03-pnl-attribution) builds the full version with time.

The figure shows the expansion in \(S\) alone for the December 110 call. The first-order line (delta only) drifts away from the curve within a few dollars of $100. Adding the gamma term follows it much further, and the speed term further still.

```figure line
{ caption: `The December 110 call's value against ACME, with the Taylor expansion around $100 cut off after one, two and three terms. At ${usd(100 + dS8, 0)} the delta line is off by ${usd(e(t1, dS8))} per share, the gamma parabola by ${usd(e(t2, dS8))}, and with the speed term the error is ${usd(e(t3, dS8))}.`, alt: 'Line chart of the option value against stock price with three approximations: a tangent line, a parabola and a cubic, each hugging the curve over a wider range.', x: { min: 90, max: 115, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'usd', label: 'Value per share' }, series: [{ name: 'Black-Scholes value', tone: 'call', points: grid(90, 115, 0.25).map((x) => [x, P({ S: x })]) }, { name: 'Delta only', tone: 'muted', dash: true, points: grid(90, 115, 0.25).map((x) => [x, t1(x)]) }, { name: 'Plus gamma', tone: 's3', dash: true, points: grid(90, 115, 0.25).map((x) => [x, t2(x)]) }, { name: 'Plus speed', flat: true, tone: 's4', dash: true, points: grid(90, 115, 0.25).map((x) => [x, t3(x)]) }], marks: [{ x: 100, label: 'Expansion point $100' }] }
```

The error of each cut-off grows with a higher power of the move. Doubling the move roughly quadruples the error of the delta-only estimate, multiplies the delta-plus-gamma error by eight, and so on. That is why the Greek estimate is excellent on a quiet day and poor after a gap.

```figure line
{ caption: `The error of each Taylor cut-off for the December 110 call across moves in ACME. For a $${dS8} rise the error falls from ${usd(e(t1, dS8))} (delta only) to ${usd(e(t2, dS8))} (plus gamma) to ${usd(e(t3, dS8))} (plus speed).`, alt: 'Line chart of approximation error against the size of the stock move for three cut-offs; the delta-only error is a large U shape, the others are much flatter near zero.', x: { min: -10, max: 10, fmt: 'num0', label: 'Move in ACME ($)' }, y: { fmt: 'usd', label: 'Actual minus estimate', zero: true }, series: [{ name: 'Delta only', tone: 'muted', points: grid(-10, 10, 0.25).map((x) => [x, e(t1, x)]) }, { name: 'Plus gamma', tone: 's3', points: grid(-10, 10, 0.25).map((x) => [x, e(t2, x)]) }, { name: 'Plus speed', flat: true, tone: 's4', points: grid(-10, 10, 0.25).map((x) => [x, e(t3, x)]) }] }
```

## The building blocks

Every closed-form Greek in this Module comes from differentiating the Black-Scholes formula, and every one of those calculations reuses five small facts. Derive them once here.

:::derivation Five facts about d1, d2 and the normal density
**Setup.** Recall \(d_1 = \dfrac{\ln(S/K) + (r - q + \tfrac12\sigma^2)T}{\sigma\sqrt{T} }\) and \(d_2 = d_1 - \sigma\sqrt{T}\). Let \(n(x) = \dfrac{1}{\sqrt{2\pi} }e^{-x^2/2}\) be the standard normal density; it is the derivative of \(N(x)\), so \(N'(x) = n(x)\).

**Fact 1: sensitivity to the stock.** Only \(\ln(S/K)\) contains \(S\), and \(\partial \ln(S/K)/\partial S = 1/S\). So
\[ \frac{\partial d_1}{\partial S} = \frac{\partial d_2}{\partial S} = \frac{1}{S\sigma\sqrt{T} } . \]
(They are equal because \(d_2\) differs from \(d_1\) by \(\sigma\sqrt{T}\), which does not contain \(S\).)

**Fact 2: sensitivity to volatility.** Split \(d_1\) into three pieces:
\[ d_1 = \frac{\ln(S/K)}{\sigma\sqrt{T} } + \frac{(r-q)\sqrt{T} }{\sigma} + \frac{\sigma\sqrt{T} }{2} . \]
Differentiate each with respect to \(\sigma\):
\[ \frac{\partial d_1}{\partial\sigma} = -\frac{\ln(S/K)}{\sigma^2\sqrt{T} } - \frac{(r-q)\sqrt{T} }{\sigma^2} + \frac{\sqrt{T} }{2} = -\frac{1}{\sigma}\left[\frac{\ln(S/K)}{\sigma\sqrt{T} } + \frac{(r-q)\sqrt{T} }{\sigma} - \frac{\sigma\sqrt{T} }{2}\right] . \]
The bracket is \(d_1 - \sigma\sqrt{T} = d_2\). Hence
\[ \frac{\partial d_1}{\partial\sigma} = -\frac{d_2}{\sigma}, \qquad \frac{\partial d_2}{\partial\sigma} = \frac{\partial d_1}{\partial\sigma} - \sqrt{T} = -\frac{d_2 + \sigma\sqrt{T} }{\sigma} = -\frac{d_1}{\sigma} . \]

**Fact 3: sensitivity to time to expiry.** Write \(d_1 = \dfrac{\ln(S/K)}{\sigma}T^{-1/2} + \left(\dfrac{r-q}{\sigma} + \dfrac{\sigma}{2}\right)T^{1/2}\) and differentiate:
\[ \frac{\partial d_1}{\partial T} = -\frac{\ln(S/K)}{2\sigma T^{3/2} } + \frac{r - q + \tfrac12\sigma^2}{2\sigma\sqrt{T} } = \frac{-\ln(S/K) + (r - q + \tfrac12\sigma^2)T}{2T\sigma\sqrt{T} } . \]
From the definition, \(\ln(S/K) = d_1\sigma\sqrt{T} - (r - q + \tfrac12\sigma^2)T\). Substitute it into the numerator:
\[ -d_1\sigma\sqrt{T} + 2(r-q)T + \sigma^2 T = 2(r-q)T - \sigma\sqrt{T}\,(d_1 - \sigma\sqrt{T}) = 2(r-q)T - d_2\sigma\sqrt{T} . \]
So
\[ \frac{\partial d_1}{\partial T} = \frac{2(r-q)T - d_2\sigma\sqrt{T} }{2T\sigma\sqrt{T} } . \]

**Fact 4: the density's slope.** Differentiate \(n(x)\) with the chain rule: \(n'(x) = \dfrac{1}{\sqrt{2\pi} }e^{-x^2/2}\cdot(-x) = -x\,n(x)\).

**Fact 5: the key identity.** Square \(d_2 = d_1 - \sigma\sqrt{T}\): \(d_2^2 = d_1^2 - 2d_1\sigma\sqrt{T} + \sigma^2 T\). Therefore
\[ n(d_2) = n(d_1)\,e^{d_1\sigma\sqrt{T} - \sigma^2 T/2} . \]
The exponent is \(d_1\sigma\sqrt{T} - \tfrac12\sigma^2T = \ln(S/K) + (r-q)T\), by the definition of \(d_1\). So \(n(d_2) = n(d_1)\cdot\dfrac{S}{K}e^{(r-q)T}\), which rearranges to
\[ S\,e^{-qT}\,n(d_1) = K\,e^{-rT}\,n(d_2) . \]

**A tool: the log-derivative.** For a positive function \(f\), \(\partial f/\partial x = f\cdot\partial(\ln f)/\partial x\). When \(f\) is a product, \(\ln f\) is a sum, and sums are easy to differentiate. Several Greeks below use this.
:::

The identity in Fact 5 is what makes Black-Scholes Greeks short. Plotted across strikes, the two sides are one curve:

```figure line
{ caption: `The two sides of the identity across strikes for 30-day ACME options at one volatility: S·e^(−qT)·n(d1) and K·e^(−rT)·n(d2) lie on top of each other. At the 110 strike both equal ${num(left, 4)}.`, alt: 'Two identical bell-shaped curves across strikes, one solid and one dashed, lying on top of each other.', x: { min: 70, max: 130, fmt: 'strike', label: 'Strike' }, y: { fmt: 'num', zero: true }, series: [{ name: 'S·e^(−qT)·n(d1)', tone: 'call', points: grid(70, 130, 1).map((K) => [K, idL(K)]) }, { name: 'K·e^(−rT)·n(d2)', tone: 'put', dash: true, points: grid(70, 130, 1).map((K) => [K, idR(K)]) }], marks: [{ x: 110, label: 'Strike $110' }] }
```

:::derivation Delta, gamma and vega from the building blocks
**Delta.** Differentiate \(C = S e^{-qT}N(d_1) - K e^{-rT}N(d_2)\) with respect to \(S\), using the product rule on the first term and the chain rule on both:
\[ \frac{\partial C}{\partial S} = e^{-qT}N(d_1) + S e^{-qT}n(d_1)\frac{\partial d_1}{\partial S} - K e^{-rT}n(d_2)\frac{\partial d_2}{\partial S} . \]
By Fact 1 the two derivatives of \(d_1\) and \(d_2\) are equal, and by Fact 5 \(S e^{-qT}n(d_1) = K e^{-rT}n(d_2)\), so the last two terms cancel: \(\Delta_C = e^{-qT}N(d_1)\). Put-call parity, \(C - P = S e^{-qT} - K e^{-rT}\), gives \(\Delta_P = \Delta_C - e^{-qT} = -e^{-qT}N(-d_1)\).

**Gamma.** Differentiate delta again with Fact 1:
\[ \Gamma = e^{-qT}n(d_1)\frac{\partial d_1}{\partial S} = \frac{e^{-qT}n(d_1)}{S\sigma\sqrt{T} } , \]
the same for calls and puts, because their deltas differ by a constant.

**Vega.** Differentiate \(C\) with respect to \(\sigma\); only \(d_1\) and \(d_2\) depend on it:
\[ \frac{\partial C}{\partial\sigma} = S e^{-qT}n(d_1)\frac{\partial d_1}{\partial\sigma} - K e^{-rT}n(d_2)\frac{\partial d_2}{\partial\sigma} = S e^{-qT}n(d_1)\left(\frac{\partial d_1}{\partial\sigma} - \frac{\partial d_2}{\partial\sigma}\right) \]
by Fact 5. Fact 2 gives \(\partial d_1/\partial\sigma - \partial d_2/\partial\sigma = (-d_2 + d_1)/\sigma = \sqrt{T}\), so \(\text{vega} = S e^{-qT}n(d_1)\sqrt{T}\), again the same for both types. Divide by 100 for vega per vol point.
:::

:::example Checking the building blocks on the December 110 call
For the December 110 call, \(d_1\) = {{ num(g.d1, 4) }} and \(d_2\) = {{ num(g.d2, 4) }}. The two sides of Fact 5 are \(100\,e^{-qT}n(d_1)\) = {{ num(left, 6) }} and \(110\,e^{-rT}n(d_2)\) = {{ num(right, 6) }}: equal.

The formulas give delta \(e^{-qT}N(d_1)\) = {{ num(deltaF, 5) }}, gamma {{ num(gammaF, 5) }}, and vega {{ num(vegaF / 100, 5) }} per vol point, the same as the library's {{ num(g.delta, 5) }}, {{ num(g.gamma, 5) }} and {{ num(g.vega, 5) }}.
:::

## Checking any Greek by bumping

A desk never trusts a Greek it cannot reproduce. The check is a **bump**: reprice the option with one input nudged up and down, and divide the change by the size of the nudge. For a first derivative, \(\partial V/\partial S \approx [V(S+h) - V(S-h)]/2h\). For a second, \(\partial^2 V/\partial S^2 \approx [V(S+h) - 2V(S) + V(S-h)]/h^2\). For a cross derivative, bump the first Greek in the second input.

:::example Bumping the December 110 call
Bump ACME by a cent (\(h = 0.01\)) and volatility by a hundredth of a point (\(k = 0.0001\)), and reprice:

| Greek (per share) | Bump recipe | Library | Bump |
|---|---|---|---|
| Delta | \([V(S+h) - V(S-h)]/2h\) | {{ num(g.delta, 6) }} | {{ num(dFD, 6) }} |
| Gamma | \([V(S+h) - 2V + V(S-h)]/h^2\) | {{ num(g.gamma, 6) }} | {{ num(gFD, 6) }} |
| Vega (per 1.00 vol) | \([V(\sigma+k) - V(\sigma-k)]/2k\) | {{ num(g.annual.vega, 5) }} | {{ num(vFD, 5) }} |
| Vanna, from delta | \([\Delta(\sigma+k) - \Delta(\sigma-k)]/2k\) | {{ num(g.vanna, 5) }} | {{ num(vannaFromDelta, 5) }} |
| Vanna, from vega | \([\text{vega}(S+h) - \text{vega}(S-h)]/2h\) | {{ num(g.vanna, 5) }} | {{ num(vannaFromVega, 5) }} |

The two vanna bumps agree with each other and with the closed form, which is Schwarz's theorem in numbers.
:::


:::practice Conventions differ; check them before comparing numbers
Risk systems disagree on units. Theta and charm may be per calendar day or per trading day; vega per vol point or per 1% of vol (a relative change); vanna per vol point, per 1.00 of vol, or as dollar vega per 1% stock move. This Course quotes per calendar day and per vol point, as the chain does. When two systems disagree by a factor of 100, 252/365 or the stock price, it is almost always a units problem.
:::

## Try it

Set the pricer to the December 110 call. Move implied volatility from {{ pct(sig, 0) }} to 35% and watch delta rise: that is vanna. Then shorten the days to expiration and watch delta fall: that is charm.

```tool pricer
{ S: 100, K: 110, dte: 30, iv: Math.round(sig * 100) / 100, type: 'call' }
```

:::key
Every Greek is a partial derivative of the option value \(V(S, \sigma, t)\): first order for delta, vega and theta; second order for gamma, vanna, volga, charm and veta; third order for speed, zomma and color. Mixed partials do not depend on order, so vanna is both delta's sensitivity to volatility and vega's sensitivity to the stock. Every closed form rests on five facts about \(d_1\), \(d_2\) and \(n\), and any Greek can be checked by bumping the price.
:::

```quiz
- q: >-
    A risk report says an option's vanna is +0.90 shares per vol point per contract. ACME rises $1 and implied volatility is unchanged. About how much does the contract's vega change?
  choices:
    - >-
      It does not change; vanna is about volatility moves, not stock moves
    - >-
      It rises by about $0.90 per vol point
    - >-
      It rises by about $90 per vol point
    - >-
      It falls by about $0.90 per vol point
  answer: 1
  explain: >-
    Vanna is the mixed partial \(\partial^2 V/\partial S\,\partial\sigma\), and mixed partials do not depend on order: the same number is delta's change per vol point and vega's change per $1. Per contract, 0.90 shares of delta per vol point is $0.90 of vega per $1 rise. Thinking vanna only acts through volatility misses half its meaning; $90 forgets that per-contract vega is already in dollars per vol point.
- q: >-
    Which derivative is charm?
  choices:
    - >-
      \(\partial^2 V/\partial S^2\)
    - >-
      \(\partial^2 V/\partial S\,\partial t\)
    - >-
      \(\partial^2 V/\partial \sigma\,\partial t\)
    - >-
      \(\partial^3 V/\partial S^2\,\partial t\)
  answer: 1
  explain: >-
    Charm is the change in delta as time passes, so it differentiates once in \(S\) (to get delta) and once in \(t\). \(\partial^2 V/\partial S^2\) is gamma; \(\partial^2 V/\partial\sigma\,\partial t\) is veta, the time decay of vega; \(\partial^3 V/\partial S^2\,\partial t\) is color, the time decay of gamma.
- q: >-
    For a 6-dollar move, the delta-only estimate of an option's price change is off by $0.40. Roughly how far off is it for a 12-dollar move, if the option's gamma dominates the error?
  choices:
    - >-
      About $0.80
    - >-
      About $1.60
    - >-
      About $3.20
  answer: 1
  explain: >-
    The first omitted term of the Taylor expansion is \(\tfrac12\Gamma\,dS^2\), so the error grows with the square of the move: twice the move, four times the error, about $1.60. $0.80 treats the error as proportional to the move; $3.20 is the cube, which describes the error left after you add the gamma term.
- q: >-
    You derive a new Greek and want to check it against the pricing library. What is the right test?
  choices:
    - >-
      Compare it with the same Greek from a different expiration
    - >-
      Reprice the option with the relevant input nudged up and down, and compare the difference quotient with your formula
    - >-
      Check that it is positive for calls and negative for puts
  answer: 1
  explain: >-
    A bump (central difference) approximates the derivative directly from prices, so it tests your formula against the definition. Other expirations have different Greeks, so they prove nothing. Sign rules do not hold for most higher-order Greeks: vanna, for example, is identical for a call and a put at the same strike and changes sign across strikes.
```
