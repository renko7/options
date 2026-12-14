---
title: The density inside the smile
summary: Derive the Breeden-Litzenberger result, read the market's risk-neutral distribution for ACME off the chain with butterflies, and see how the skew fattens the left tail and thins the right.
builds_on: [advanced-04-reading-the-surface, advanced-02, advanced-01, core-11-butterflies, core-10-debit-spreads]
---

```calc
const S = ACME.spot, r = RATE, q = ACME.q, T = 30 / 365;
const F = bs.forward({ S, T, r, q });
const disc = Math.exp(-r * T), grow = Math.exp(r * T);
const sig = (K) => smileIV(ACME, K, T);
const atm = sig(100);
const C = (K, flat) => bs.price({ S, K, T, r, q, sigma: flat ?? sig(K), type: 'call' });
const P = (K, flat) => bs.price({ S, K, T, r, q, sigma: flat ?? sig(K), type: 'put' });
const dens = (K, flat) => { const h = 0.05; return grow * (C(K - h, flat) - 2 * C(K, flat) + C(K + h, flat)) / (h * h); };
const below = (K, flat) => { const h = 0.01; return grow * (P(K + h, flat) - P(K - h, flat)) / (2 * h); };
const logn = (K) => statistics.lognormalPdf(K, { S0: S, mu: r - q, sigma: atm, T });
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
// butterflies from the chain
const ch = chain(ACME, { dte: 30 });
const row = (K) => ch.rows.find((x) => x.strike === K);
const side = (K) => (K <= 100 ? 'put' : 'call');
const fly = (K) => row(K - 5)[side(K)].mid - 2 * row(K)[side(K)].mid + row(K + 5)[side(K)].mid;
const centers = grid(75, 125, 5);
const flyProb = (K) => grow * fly(K) / 5;
const flySum = centers.reduce((a, K) => a + flyProb(K), 0);
const flyTbl = ['| Centre strike | Options used | Butterfly at the mids | Bucket probability from the fly | Same from the smooth surface |', '|---|---|---|---|---|']
  .concat(centers.map((K) => `| ${K} | ${side(K)}s ${K - 5}/${K}/${K + 5} | ${usd(fly(K), 3)} | ${pct(flyProb(K), 2)} | ${pct(dens(K) * 5, 2)} |`)).join('\n');
const c95 = row(95).call.mid, c100 = row(100).call.mid, c105 = row(105).call.mid;
const flyLegs = [{ kind: 'call', qty: 1, strike: 95, premium: c95, dte: 30 }, { kind: 'call', qty: -2, strike: 100, premium: c100, dte: 30 }, { kind: 'call', qty: 1, strike: 105, premium: c105, dte: 30 }];
const flyCost = c95 - 2 * c100 + c105;
// modes
let mode = 0, modeF = 0, md = 0, mdF = 0;
for (const K of grid(85, 115, 0.05)) { const d = dens(K), dF = dens(K, atm); if (d > md) { md = d; mode = K; } if (dF > mdF) { mdF = dF; modeF = K; } }
// digital put on the 90 strike
const naive90 = bs.probITM({ S, K: 90, T, r, q, sigma: sig(90), type: 'put' });
const g90 = bs.greeks({ S, K: 90, T, r, q, sigma: sig(90), type: 'put' });
const slope90 = (sig(90.01) - sig(89.99)) / 0.02;
const corr90 = naive90 + grow * g90.annual.vega * slope90;
// check: flat-vol second derivative against the lognormal density
const chk = dens(90, atm), chkL = logn(90);
const chkD = below(90, atm), chkN = bs.probITM({ S, K: 90, T, r, q, sigma: atm, type: 'put' });
```

Every option price is a bet on where the stock will be at expiration. A whole smile of option prices, one for each strike, is therefore a statement about the whole distribution of that price. In 1978 Douglas Breeden and Robert Litzenberger showed how to read it back out: the second derivative of the call price with respect to strike *is* the market's probability density for the stock at expiration, discounted. This Lesson derives the result, applies it to ACME's December chain using nothing more than butterflies, and shows what the skew says about crashes.

## The derivation

The density in question is the risk-neutral one from [Pricing from first principles](#advanced-02): the distribution under which every option price equals its discounted expected payoff. It is not a forecast of real-world probabilities. It folds in what investors will pay to avoid bad outcomes, which is why it puts more weight on crashes than history does. It is still the distribution every price on the chain agrees with, and it is the one a desk needs to price anything else consistently.

:::derivation Breeden-Litzenberger: the density is the second strike-derivative of the call price
**Assumptions.** European options on one expiration \( T \); a constant interest rate \( r \); a risk-neutral density \( q(s) \) for the stock price \( S_T \) at expiration, so that any payoff \( f(S_T) \) is worth \( e^{-rT} \int_0^\infty f(s)\, q(s)\, ds \) today. Call prices exist for every strike \( K \) and are smooth in \( K \).

**Step 1: write the call price as an integral.** The call pays \( (S_T - K) \) when \( S_T > K \) and nothing otherwise, so

\[ C(K) = e^{-rT} \int_K^\infty (s - K)\, q(s)\, ds. \]

**Step 2: differentiate once in \( K \).** \( K \) appears in two places, the lower limit and the integrand. Leibniz's rule for an integral \( \int_K^\infty g(s, K)\, ds \) gives \( -g(K, K) + \int_K^\infty \partial g/\partial K\, ds \). Here \( g(s, K) = (s - K) q(s) \), so \( g(K, K) = 0 \) and \( \partial g/\partial K = -q(s) \):

\[ \frac{\partial C}{\partial K} = -e^{-rT} \int_K^\infty q(s)\, ds = -e^{-rT}\, \mathbb{Q}(S_T > K). \]

The slope of the call price in strike is minus the discounted risk-neutral probability of finishing above the strike.

**Step 3: differentiate again.** Now \( K \) appears only as the lower limit of \( \int_K^\infty q(s)\, ds \), whose derivative is \( -q(K) \):

\[ \frac{\partial^2 C}{\partial K^2} = e^{-rT} q(K), \qquad\text{so}\qquad q(K) = e^{rT} \frac{\partial^2 C}{\partial K^2}. \]

**The same for puts.** The put \( P(K) = e^{-rT} \int_0^K (K - s) q(s)\, ds \) gives, by the same two steps, \( \partial P/\partial K = e^{-rT}\mathbb{Q}(S_T < K) \) and \( \partial^2 P/\partial K^2 = e^{-rT} q(K) \). Put-call parity says \( C - P = e^{-rT}(F - K) \), which is linear in \( K \), so its second derivative is zero and puts and calls give the same density.
:::

:::example Checking it where the answer is known
If every strike carried the same volatility, Black-Scholes would hold exactly, and the density would be lognormal. Take ACME's at-the-money volatility, {{ pct(atm, 2) }}, at every strike. The second difference of Black-Scholes call prices around the 90 strike, times \( e^{rT} \), is {{ num(chk, 6) }} per dollar; the lognormal density at $90 with the same volatility and drift \( r - q \) is {{ num(chkL, 6) }}. The first derivative works too: \( e^{rT}\,\partial P/\partial K \) at 90 is {{ pct(chkD, 3) }}, and the Black-Scholes risk-neutral probability of the 90 put finishing in the money, \( N(-d_2) \), is {{ pct(chkN, 3) }}.
:::

## Butterflies are slices of the density

The second derivative has a tradable version. A long [[butterfly spread]] with centre \( K \) and wings \( h \) away (long one \( K - h \) call, short two \( K \) calls, long one \( K + h \) call) costs

\[ \text{fly}(K) = C(K - h) - 2C(K) + C(K + h) \approx h^2 \frac{\partial^2 C}{\partial K^2} = h^2 e^{-rT} q(K). \]

The payoff explains why. At expiration the butterfly pays a tent: zero outside \( K \pm h \), rising to \( h \) at \( K \). Its price is the discounted average of that tent under \( q \). A tent of height \( h \) and half-width \( h \) has area \( h^2 \); when \( h \) is small, the density is nearly constant under it, so the price is about \( e^{-rT} q(K) h^2 \). Dividing by \( h \) instead of \( h^2 \) gives a probability: \( e^{rT}\,\text{fly}/h \) is approximately the chance of finishing within \( h/2 \) of \( K \).

```figure payoff
{ caption: `The December 95/100/105 call butterfly at the mids costs ${usd(flyCost * 100, 2)} a contract and pays a tent: nothing outside $95 to $105, up to $500 with ACME at exactly $100, a profit of ${usd((5 - flyCost) * 100, 2)}. Its price is the market's discounted bet on ACME finishing near $100.`, alt: 'Payoff at expiration of a long call butterfly with strikes 95, 100 and 105: a small loss outside 95 to 105, rising to a peak profit at 100.', legs: flyLegs, range: [88, 112], marks: [{ x: 95, label: '95' }, { x: 100, label: '100' }, { x: 105, label: '105' }], spot: false, breakevens: false }
```

On ACME's chain the strikes are $5 apart, so \( h \) = 5. Using puts for centres at or below $100 and calls above (the out-of-the-money options from Lesson 1), each butterfly gives one bucket of the distribution.

:::example Reading ACME's December distribution off the chain
{{ flyTbl }}

The fourth column is \( e^{rT} \times \text{fly} \div 5 \), the chain's own answer for the probability of ACME finishing within $2.50 of each centre strike, read from three mids. The last column is the same number from the smooth surface the chain is built on; the two differ by tick rounding, which matters most where the butterflies cost a few cents.

There is a neat check on the whole column. The tents centred on every strike, each divided by \( h \), add up to exactly 1 at any price between the outermost centres. So the probabilities in the fourth column should add up to roughly the chance of finishing between $75 and $125, which is nearly certain. They add up to {{ pct(flySum, 2) }}.
:::

```figure line
{ caption: `The December density read from eleven chain butterflies (dots) against the smooth surface's density (line), both per dollar. The butterflies trace the same shape, peaking near $${num(mode, 0)}, with tick noise in the wings.`, alt: 'A smooth bell-shaped density curve from 70 to 130 with dots at every five-dollar strike lying close to it.', x: { min: 70, max: 130, fmt: 'strike', label: 'ACME price at December expiration' }, y: { fmt: 'pct1', label: 'Probability per $1', min: 0 }, series: [{ name: 'Smooth surface', tone: 'accent', points: grid(70, 130, 0.5).map((K) => [K, dens(K)]) }], dots: centers.map((K) => ({ x: K, y: flyProb(K) / 5, tone: side(K) })) }
```

Look at the butterflies on the chain yourself: the highlighted 95, 100 and 105 calls make the butterfly in the figure above. The mids give its price, and the bid and ask show what it would really cost to buy, which is why desks use the fitted surface rather than raw butterflies once the strikes get far from the money.

```tool chain
{ underlying: 'ACME', dte: 30, view: 'quote', highlight: [{ strike: 95, type: 'call' }, { strike: 100, type: 'call' }, { strike: 105, type: 'call' }] }
```

## What the skew does to the distribution

Now compare ACME's smile-implied density with the lognormal density Black-Scholes would give at a flat {{ pct(atm, 1) }}. Both have the same mean, the forward, {{ usd(F, 2) }}, because every risk-neutral distribution must price the forward contract correctly. The shapes differ.

```figure line
{ caption: `ACME's December density from the smile against the lognormal at a flat ${pct(atm, 0)}. The smile puts more weight below $85 and less above $115, and its peak sits at about ${usd(mode, 2)}, to the right of the lognormal's ${usd(modeF, 2)}.`, alt: 'Two bell-shaped density curves from 65 to 135: the smile density has a longer, heavier left tail, a thinner right tail and a peak slightly to the right of the lognormal curve.', x: { min: 65, max: 135, fmt: 'strike', label: 'ACME price at December expiration' }, y: { fmt: 'pct1', label: 'Probability per $1', min: 0 }, series: [{ name: 'From the smile', tone: 'put', points: grid(65, 135, 0.5).map((K) => [K, dens(K)]) }, { name: `Lognormal, flat ${pct(atm, 0)}`, tone: 'muted', dash: true, points: grid(65, 135, 0.5).map((K) => [K, logn(K)]) }], marks: [{ x: F, label: 'Forward' }] }
```

Three differences, each a direct consequence of the downward skew:

- **A fat left tail.** The probability of ACME finishing below $80 is {{ pct(below(80), 2) }} from the smile and {{ pct(below(80, atm), 2) }} from the lognormal, {{ num(below(80) / below(80, atm), 1) }} times as much. That is the crash risk of Lesson 2, now as a probability.
- **A thin right tail.** Above $120 the smile gives {{ pct(1 - below(120), 2) }} against {{ pct(1 - below(120, atm), 2) }}.
- **A peak shifted right.** The extra mass in the left tail has to come from somewhere, and the mean cannot move. So the smile's distribution is more likely than the lognormal to finish modestly up, and less likely to finish far up. Its peak is near {{ usd(mode, 2) }}, against {{ usd(modeF, 2) }}.

The picture is the market's version of a familiar pattern in stock returns: many small up-moves, occasional large down-moves. It is negatively skewed in the statistical sense, which is where "skew" gets its name.

```figure compare
{ caption: `Tail probabilities for December from the smile and from a flat ${pct(atm, 0)} lognormal. Below $80 the smile gives ${pct(below(80), 2)} against ${pct(below(80, atm), 2)}; above $120 it gives ${pct(1 - below(120), 2)} against ${pct(1 - below(120, atm), 2)}.`, alt: 'Grouped bars for four tail events, each with a smile bar and a flat-volatility bar: the smile bars are taller for the two downside events and shorter for the two upside events.', series: [{ name: 'From the smile', tone: 'put' }, { name: `Flat ${pct(atm, 0)}`, tone: 'muted' }], groups: [{ label: 'Below $80', values: [below(80), below(80, atm)] }, { label: 'Below $85', values: [below(85), below(85, atm)] }, { label: 'Above $115', values: [1 - below(115), 1 - below(115, atm)] }, { label: 'Above $120', values: [1 - below(120), 1 - below(120, atm)] }], fmt: 'pct1', axisFmt: 'pct' }
```

Dividing one density by the other shows where the smile adds weight and where it takes it away, and the answer is more detailed than "more downside". The smile adds probability to crashes and to modest gains, and takes it from moderate declines and from large gains.

```figure line
{ caption: `The smile's density divided by the flat-volatility lognormal's. Above 1 the smile adds probability: ${num(dens(80) / logn(80), 2)} times as much at $80, ${num(dens(105) / logn(105), 2)} at $105. Below 1 it removes it: ${num(dens(90) / logn(90), 2)} at $90, ${num(dens(120) / logn(120), 2)} at $120.`, alt: 'A curve of the density ratio against ACME price from 75 to 125: very high on the far left, below 1 between about 85 and 97, above 1 from the forward to about 113, and below 1 further right.', x: { min: 75, max: 125, fmt: 'strike', label: 'ACME price at December expiration' }, y: { fmt: 'num', label: 'Smile density ÷ lognormal' }, series: [{ name: 'Ratio', tone: 'put', points: grid(75, 125, 0.5).map((K) => [K, dens(K) / logn(K)]) }, { name: 'Equal', tone: 'muted', dash: true, points: [[75, 1], [125, 1]] }], marks: [{ x: F, label: 'Forward' }] }
```

## Pricing a digital off the smile

The first derivative from Step 2 has its own trade. A digital put that pays $1 if ACME finishes below $90 is worth \( e^{-rT}\mathbb{Q}(S_T < 90) = \partial P/\partial K \): a very tight put spread, scaled up. A common mistake is to price it with Black-Scholes at the 90 strike's own volatility. That ignores the fact that moving the strike also moves the volatility.

:::example The digital put on the 90 strike
Write the market put price as Black-Scholes evaluated at the smile volatility, \( P(K) = P_{BS}(K, \sigma(K)) \). By the chain rule,

\[ e^{rT}\frac{\partial P}{\partial K} = e^{rT}\frac{\partial P_{BS} }{\partial K} + e^{rT}\frac{\partial P_{BS} }{\partial \sigma}\,\frac{\partial \sigma}{\partial K} = N(-d_2) + e^{rT}\,\mathcal{V}\,\sigma'(K), \]

where \( \mathcal{V} \) is the put's vega per 1.00 of volatility and \( \sigma'(K) \) the smile's slope in strike. At 90, the strike's own volatility of {{ pct(sig(90), 2) }} gives \( N(-d_2) \) = {{ pct(naive90, 2) }}. The vega is {{ num(g90.annual.vega, 2) }} and the smile slope is {{ num(slope90 * 100, 3) }} vol points per dollar, so the correction is {{ signed(grow * g90.annual.vega * slope90 * 100, 2) }} percentage points, and the probability is {{ pct(corr90, 2) }}. A tight put spread on the smooth surface gives {{ pct(below(90), 2) }}: the same number.

Priced naively, the digital would cost {{ usd(disc * naive90, 4) }} per $1 of payout instead of {{ usd(disc * below(90), 4) }}, an overcharge of {{ pct(naive90 / below(90) - 1, 0) }}. A desk that priced digitals this way would quote them far too high, and any client who compared the quote with a tight put spread would see it. The skew slope is part of the price.
:::

```figure compare
{ caption: `Risk-neutral probability of finishing below each strike: priced at the strike's own volatility, N(−d₂), against the smile-consistent value. At 90 the naive number is ${pct(naive90, 1)} and the right one ${pct(below(90), 1)}.`, alt: 'Grouped bars for strikes 80, 85, 90 and 95: in each pair the naive bar is taller than the smile-consistent bar.', series: [{ name: 'Own-strike vol, N(−d₂)', tone: 'muted' }, { name: 'Smile-consistent', tone: 'put' }], groups: [80, 85, 90, 95].map((K) => ({ label: `Below $${K}`, values: [bs.probITM({ S, K, T, r, q, sigma: sig(K), type: 'put' }), below(K)] })), fmt: 'pct1', axisFmt: 'pct' }
```

:::practice What desks use the density for
Desks extract the density to check their surface (a negative butterfly anywhere means a negative "probability", the subject of the next Lesson), to price payoffs that depend only on the terminal price (digitals, range binaries, capped and floored structures) consistently with the vanillas, and to talk about risk in plain terms: "the market prices a {{ pct(below(80), 1) }} chance of ACME below $80 by December". They do not read it as a forecast. The risk-neutral density overweights bad outcomes by exactly the premium investors pay to avoid them.
:::

:::key
The second strike-derivative of the call price is the discounted risk-neutral density, \( q(K) = e^{rT}\,\partial^2 C/\partial K^2 \), and the first is minus the discounted probability of finishing above the strike. A butterfly with wings \( h \) apart costs about \( h^2 e^{-rT} q(K) \), so a chain of butterflies is a histogram of the market's distribution. Downward skew means a fat left tail, a thin right tail and a peak to the right of the lognormal's; it also lowers the price of a low-strike digital below what the strike's own volatility suggests.
:::

```quiz
- q: >-
    The December 85/90/95 put butterfly costs {{ usd(fly(90), 3) }} at the mids, and \( e^{rT} \) is {{ num(grow, 4) }}. Roughly what probability does the market assign to ACME finishing between $87.50 and $92.50?
  choices:
    - >-
      {{ pct(flyProb(90), 1) }}
    - >-
      {{ pct(fly(90), 1) }}
    - >-
      {{ pct(flyProb(90) / 5, 2) }}
  answer: 0
  explain: >-
    A butterfly with wings \( h \) apart costs about \( h^2 e^{-rT} q(K) \), so \( e^{rT}\,\text{fly}/h \) ≈ \( q(K)\cdot h \), the probability of a bucket \( h \) wide: {{ num(grow, 4) }} × {{ num(fly(90), 3) }} ÷ 5 = {{ pct(flyProb(90), 1) }}. Reading the butterfly's price as a probability directly forgets to divide by the $5 maximum payoff. {{ pct(flyProb(90) / 5, 2) }} is the density per dollar, the probability of a $1-wide bucket, not a $5 one.
- q: >-
    Which statement about ACME's December risk-neutral density is true?
  choices:
    - >-
      Its mean is below the forward, because the skew adds weight to low prices
    - >-
      Its mean equals the forward, so the extra weight in the left tail is offset by moving weight toward modest gains, and the peak sits to the right of the lognormal's
    - >-
      It is the market's forecast of the real-world probability of each price
  answer: 1
  explain: >-
    Every risk-neutral distribution must price the forward contract correctly, so its mean is pinned at {{ usd(F, 2) }}. The fat left tail must therefore be balanced by more weight a little above the middle, which pushes the peak right, to about {{ usd(mode, 2) }}. It is tempting to think the skew lowers the expected price, but that would misprice the forward. The density is risk-neutral: it includes the premium investors pay to avoid crashes, so it is not a forecast.
- q: >-
    A client asks for a price on a December digital put paying $100 if ACME finishes below $90. A junior trader prices it with Black-Scholes at the 90 strike's {{ pct(sig(90), 2) }} volatility. What is wrong?
  choices:
    - >-
      Nothing: the 90 strike's volatility is the right volatility for a 90-strike payoff
    - >-
      The digital is the strike-derivative of the put price, and the smile's slope adds a term; ignoring it overprices the digital, about {{ usd(100 * disc * naive90, 2) }} instead of {{ usd(100 * disc * below(90), 2) }}
    - >-
      Digitals must be priced at the at-the-money volatility
  answer: 1
  explain: >-
    A digital is a limit of tight put spreads, so its value is \( \partial P/\partial K \), and the put's volatility changes with strike. The extra term \( e^{rT}\mathcal{V}\sigma'(K) \) is negative for a downward skew, cutting the probability from {{ pct(naive90, 2) }} to {{ pct(below(90), 2) }}. Using one strike's volatility is right for a vanilla at that strike, which is why it is tempting, but wrong for a payoff that depends on the slope of prices across strikes. At-the-money volatility has no special role here.
- q: >-
    A butterfly on some expiration of some stock is offered at a negative price: you would be paid to own it. What does Breeden-Litzenberger say about this?
  choices:
    - >-
      The market assigns a negative probability to finishing near the centre strike, which is impossible; buying the butterfly locks in a profit
    - >-
      The market expects the stock to avoid the centre strike, so the butterfly is fairly priced
    - >-
      Nothing: Breeden-Litzenberger applies only to calls
  answer: 0
  explain: >-
    The butterfly's price is about \( h^2 e^{-rT} q(K) \), so a negative price means a negative density, which no distribution can have. The trade pays at least zero at expiration in every state and you are paid to enter it: an arbitrage, the subject of the next Lesson. "The market expects the stock to avoid the strike" would justify a small positive price, never a negative one. Puts give the same density as calls by put-call parity.
```
