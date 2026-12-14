---
title: Deriving the Black-Scholes formula
summary: Derive the Black-Scholes call price by integrating the payoff against the risk-neutral lognormal density, read N(d1) and N(d2) as probabilities, derive delta, and check every piece numerically.
builds_on: [advanced-02-risk-neutral-pricing, core-04-black-scholes, advanced-01]
---

```calc
const T = 30 / 365;
const K = 105;
const sig = smileIV(ACME, K, T);
const o = { S: 100, K, T, r: RATE, q: ACME.q, sigma: sig };
const g = bs.greeks({ ...o, type: 'call' });
const call = bs.price({ ...o, type: 'call' });
const put = bs.price({ ...o, type: 'put' });
const m = (RATE - ACME.q - sig * sig / 2) * T;
const sT = sig * Math.sqrt(T);
const Nd1 = normal.cdf(g.d1), Nd2 = normal.cdf(g.d2);
const A = 100 * Math.exp(-ACME.q * T) * Nd1;
const B = K * Math.exp(-RATE * T) * Nd2;
const zStar = (Math.log(K / 100) - m) / sT;
// numerical integration against the lognormal density (trapezoid rule)
const f = (x) => statistics.lognormalPdf(x, { S0: 100, mu: RATE - ACME.q, sigma: sig, T });
const xHi = 100 * Math.exp(m + 10 * sT);
const nGrid = 20000, hx = (xHi - K) / nGrid;
let I0 = 0, I1 = 0;
for (let i = 0; i <= nGrid; i++) { const x = K + i * hx, w = (i === 0 || i === nGrid) ? 0.5 : 1; I0 += w * f(x) * hx; I1 += w * x * f(x) * hx; }
const intCall = Math.exp(-RATE * T) * (I1 - K * I0);
const intA = Math.exp(-RATE * T) * I1;
const intB = Math.exp(-RATE * T) * K * I0;
const tree = binomial.price({ ...o, type: 'call', steps: 2000 }).price;
const dens = Array.from({ length: 101 }, (_, i) => 80 + i * 0.4).map((x) => [x, f(x)]);
const integrand = Array.from({ length: 51 }, (_, i) => K + i * 0.4).map((x) => [x, Math.exp(-RATE * T) * (x - K) * f(x)]);
const lhsId = 100 * Math.exp(-ACME.q * T) * normal.pdf(g.d1);
const rhsId = K * Math.exp(-RATE * T) * normal.pdf(g.d2);
const hS = 0.01;
const fdDelta = (bs.price({ ...o, S: 100 + hS, type: 'call' }) - bs.price({ ...o, S: 100 - hS, type: 'call' })) / (2 * hS);
const strikes = Array.from({ length: 46 }, (_, i) => 80 + i);
const nd = (k, which) => { const gg = bs.greeks({ S: 100, K: k, T, r: RATE, q: ACME.q, sigma: smileIV(ACME, k, T), type: 'call' }); return normal.cdf(which === 1 ? gg.d1 : gg.d2); };
// one year: risk-neutral density against the share-weighted density
const TL = 394 / 365, KL = 120, sigL = smileIV(ACME, KL, TL);
const fL = (x) => statistics.lognormalPdf(x, { S0: 100, mu: RATE - ACME.q, sigma: sigL, T: TL });
const FL = bs.forward({ S: 100, T: TL, r: RATE, q: ACME.q });
const gL = bs.greeks({ S: 100, K: KL, T: TL, r: RATE, q: ACME.q, sigma: sigL, type: 'call' });
const xsL = Array.from({ length: 121 }, (_, i) => 40 + i * 1.25);
// quiz
const g95 = bs.greeks({ S: 100, K: 95, T, r: RATE, q: ACME.q, sigma: smileIV(ACME, 95, T), type: 'call' });
const pv95 = 95 * Math.exp(-RATE * T) * normal.cdf(g95.d2);
const assetOrNothing = A;
```

The Core Track stated the Black-Scholes formula and used it. With risk-neutral pricing in hand, deriving it takes one integral: the call is worth its discounted expected payoff under \(Q\), the stock is lognormal under \(Q\), and a change of variable plus one algebraic trick turns the integral into the formula. This Lesson does that integral with every step shown, reads off what \(N(d_1)\) and \(N(d_2)\) are, derives delta from the result, and checks each piece against the pricing library's numbers for the December 105 call.

## What is being computed

From the [previous Lesson](#advanced-02-risk-neutral-pricing), a European call with strike \(K\) and expiration \(T\) is worth
\[ C = e^{-rT}\,E^{Q}\bigl[\max(S_T - K,\,0)\bigr], \]
and under \(Q\), with constant \(r\), \(q\) and \(\sigma\),
\[ S_T = S\,e^{\,m + s Z}, \qquad m = \bigl(r - q - \tfrac12\sigma^2\bigr)T, \qquad s = \sigma\sqrt{T}, \qquad Z \sim \text{Normal}(0,1) . \]
\(S\) is today's price, \(m\) the mean and \(s\) the standard deviation of the log return \(\ln(S_T/S)\). Equivalently, \(S_T\) has the [[lognormal distribution]] with density
\[ f(x) = \frac{1}{x\,s\sqrt{2\pi} }\exp\!\left(-\frac{\bigl(\ln(x/S) - m\bigr)^2}{2s^2}\right), \qquad x > 0 . \]

For the December 105 call, \(\sigma\) = {{ pct(sig, 2) }} (the chain's volatility at that strike), so \(m\) = {{ num(m, 6) }} and \(s\) = {{ num(sT, 6) }}.

```figure line
{ caption: `The risk-neutral density of ACME's December price. The call pays only to the right of the $105 strike, and the area there, the probability of finishing in the money, is ${pct(Nd2, 1)}.`, alt: 'A lognormal density curve centred near $100 with a vertical mark at $105; the region to the right of the mark is where the call pays.', x: { min: 80, max: 120, fmt: 'strike', label: 'ACME price at December expiration' }, y: { fmt: 'pct1', label: 'Probability per $1', zero: true }, series: [{ name: 'Risk-neutral density', tone: 'accent', points: dens }], marks: [{ x: K, label: 'Strike $105' }] }
```

## The Derivation

:::derivation The Black-Scholes call price
**Assumptions.** The stock follows geometric Brownian motion with constant volatility \(\sigma\) and pays a continuous dividend yield \(q\); the risk-free rate \(r\) is constant; the option is European. Under these, risk-neutral pricing applies, and \(n(z) = e^{-z^2/2}/\sqrt{2\pi}\) and \(N(z) = \int_{-\infty}^{z} n(y)\,dy\) are the standard normal density and cumulative distribution.

**Step 1: write the expectation as an integral.** The payoff is zero for \(x \le K\), so
\[ C = e^{-rT}\int_{K}^{\infty} (x - K)\,f(x)\,dx . \]

**Step 2: change variable from \(x\) to \(z\).** Put \(x = S e^{m + s z}\), so \(z = (\ln(x/S) - m)/s\) and \(dx = x\,s\,dz\). Then
\[ f(x)\,dx = \frac{1}{x\,s\sqrt{2\pi} }\,e^{-z^2/2}\cdot x\,s\,dz = n(z)\,dz . \]
The lower limit \(x = K\) becomes \(z = z^{*}\), where
\[ z^{*} = \frac{\ln(K/S) - m}{s} = -\,\frac{\ln(S/K) + \bigl(r - q - \tfrac12\sigma^2\bigr)T}{\sigma\sqrt{T} } . \]
Define \(d_2\) as the fraction on the right, so that \(z^* = -d_2\). The integral becomes
\[ C = e^{-rT}\int_{-d_2}^{\infty} \bigl(S e^{m + s z} - K\bigr)\,n(z)\,dz = \underbrace{e^{-rT}\int_{-d_2}^{\infty} S e^{m + s z}\,n(z)\,dz}_{A} \;-\; \underbrace{e^{-rT} K\int_{-d_2}^{\infty} n(z)\,dz}_{B} . \]

**Step 3: the strike term.** The integral of \(n\) from \(-d_2\) to \(\infty\) is \(1 - N(-d_2)\). Because the normal density is symmetric, \(1 - N(-d_2) = N(d_2)\). So
\[ B = K e^{-rT} N(d_2) . \]

**Step 4: the stock term, by completing the square.** Collect the exponents inside \(A\):
\[ e^{m + s z}\,n(z) = \frac{1}{\sqrt{2\pi} }\exp\!\Bigl(m + s z - \tfrac12 z^2\Bigr) . \]
Rewrite \(s z - \tfrac12 z^2 = -\tfrac12\bigl(z^2 - 2 s z + s^2\bigr) + \tfrac12 s^2 = -\tfrac12 (z - s)^2 + \tfrac12 s^2\). Hence
\[ e^{m + s z}\,n(z) = e^{m + \frac12 s^2}\,n(z - s) . \]
Now \(m + \tfrac12 s^2 = (r - q - \tfrac12\sigma^2)T + \tfrac12\sigma^2 T = (r - q)T\), so
\[ A = e^{-rT} S\,e^{(r-q)T}\int_{-d_2}^{\infty} n(z - s)\,dz = S e^{-qT}\int_{-d_2 - s}^{\infty} n(y)\,dy , \]
substituting \(y = z - s\). Define \(d_1 = d_2 + s = d_2 + \sigma\sqrt{T}\). By the same symmetry as Step 3, the last integral is \(N(d_1)\):
\[ A = S e^{-qT} N(d_1) . \]

**Step 5: put it together.**
\[ C = S e^{-qT} N(d_1) - K e^{-rT} N(d_2), \qquad d_1 = \frac{\ln(S/K) + \bigl(r - q + \tfrac12\sigma^2\bigr)T}{\sigma\sqrt{T} }, \qquad d_2 = d_1 - \sigma\sqrt{T} . \]
This is the Black-Scholes formula from the [Core Track](#core-04-black-scholes), now proved. The put follows from the same integral over \(x < K\), or directly from put-call parity: \(P = C - S e^{-qT} + K e^{-rT} = K e^{-rT} N(-d_2) - S e^{-qT} N(-d_1)\), using \(1 - N(d) = N(-d)\).
:::

```figure flow
{ caption: 'The Derivation in five moves. The strike term needs only the normal distribution; the stock term needs one completed square, which shifts the normal by σ√T and turns d2 into d1.', alt: 'Flowchart: discounted expectation, change of variable to a standard normal, split into stock and strike terms, strike term gives N(d2), completing the square gives N(d1).', steps: [{ label: 'Expected payoff', sub: '∫ (x − K) f(x) dx' }, { label: 'Change variable', sub: 'f(x) dx = n(z) dz' }, { label: 'Split', sub: 'A minus B' }, { label: 'Strike term B', sub: 'K e^(−rT) N(d2)' }, { label: 'Stock term A', sub: 'complete the square: S e^(−qT) N(d1)', tone: 'accent' }], perRow: 5 }
```

## Checking it numerically

:::example The December 105 call, three ways
With \(S\) = $100, \(K\) = $105, \(T = 30/365\), \(r\) = 4%, \(q\) = 2% and \(\sigma\) = {{ pct(sig, 2) }}:

- \(d_2 = -z^*\) = {{ num(g.d2, 4) }} and \(d_1 = d_2 + \sigma\sqrt{T}\) = {{ num(g.d1, 4) }}.
- Stock term \(A = 100\,e^{-0.02 \times 30/365}\,N(d_1)\) = {{ num(A, 6) }}; strike term \(B = 105\,e^{-0.04 \times 30/365}\,N(d_2)\) = {{ num(B, 6) }}.
- Formula: \(C = A - B\) = **{{ usd(call, 4) }}**, the same as the library's Black-Scholes price.

Now skip the algebra and integrate Step 1 directly, adding up \(e^{-rT}(x - 105)f(x)\) over {{ int(nGrid) }} small slices from $105 to {{ usd(xHi, 0) }}. The sum is {{ usd(intCall, 4) }}. Its two halves match the two terms: \(e^{-rT}\int_K^\infty x f(x)\,dx\) = {{ num(intA, 6) }} against \(A\) = {{ num(A, 6) }}, and \(\int_K^\infty f(x)\,dx\) = {{ num(I0, 6) }} against \(N(d_2)\) = {{ num(Nd2, 6) }}.

A 2,000-step binomial tree, which knows nothing of integrals, gives {{ usd(tree, 4) }}. Three methods, one price.
:::

```figure line
{ caption: `The integrand of Step 1, the discounted payoff times the density, for ACME prices above $105. The area under this curve is the call price, ${usd(intCall, 4)}.`, alt: 'A hump-shaped curve starting at zero at $105, peaking a few dollars above the strike and decaying to the right.', x: { min: K, max: K + 20, fmt: 'strike', label: 'ACME price at December expiration' }, y: { fmt: 'num', label: 'Discounted payoff × density', zero: true }, series: [{ name: 'e^(−rT)(x − K) f(x)', tone: 'call', points: integrand }] }
```

```figure compare
{ caption: `The December 105 call as stock term minus strike term: ${usd(A)} of stock less ${usd(B)} of discounted strike leaves ${usd(call)}.`, alt: 'Three bars: a positive stock term, a negative strike term of similar size, and the small call price that is their difference.', series: [{ name: 'December 105 call', tone: 'call' }], groups: [{ label: 'Stock term A', values: [A] }, { label: 'Strike term −B', values: [-B] }, { label: 'Call = A − B', values: [call] }], fmt: 'usd', axisFmt: 'usd0' }
```

## What N(d2) and N(d1) are

The Derivation says exactly what each piece means; nothing has to be taken on faith.

**\(N(d_2)\) is the risk-neutral probability of exercise.** Step 3 computed \(\int_K^\infty f(x)\,dx = Q(S_T > K)\) and found \(N(d_2)\). So the strike term, \(K e^{-rT}N(d_2)\), is the present value of paying the strike, weighted by the \(Q\)-probability that you will pay it. For the December 105 call that probability is {{ pct(Nd2, 2) }}.

**\(S e^{-qT}N(d_1)\) is the present value of receiving the stock when you exercise.** Step 4 computed \(e^{-rT}E^Q[S_T\,\mathbf{1}\{S_T > K\}]\), where \(\mathbf{1}\{\cdot\}\) is 1 if the condition holds and 0 otherwise: the discounted expected value of the shares you get, counting only the outcomes where you exercise. Dividing by \(S e^{-qT}\), the present value of a share delivered at \(T\) in every outcome, leaves \(N(d_1)\). It is also a probability of exercise, but measured with probabilities weighted by the stock's own value in each outcome (high outcomes count more), sometimes called the *share measure*. Because high prices get extra weight, \(N(d_1)\) is always above \(N(d_2)\): here {{ pct(Nd1, 2) }} against {{ pct(Nd2, 2) }}.

```figure line
{ caption: `Across December strikes, N(d1) sits above N(d2) everywhere; the gap is largest near the money. At the 105 strike they are ${pct(Nd1, 1)} and ${pct(Nd2, 1)}.`, alt: 'Two falling S-shaped curves against strike from $80 to $125, N(d1) slightly above N(d2).', x: { min: 80, max: 125, fmt: 'strike', label: 'December strike' }, y: { fmt: 'pct', label: 'Probability', zero: true }, series: [{ name: 'N(d1), share measure', tone: 'call', points: strikes.map((k) => [k, nd(k, 1)]) }, { name: 'N(d2), risk-neutral', tone: 'accent', dash: true, points: strikes.map((k) => [k, nd(k, 2)]) }], marks: [{ x: K, label: '105' }] }
```

The share-weighted density is the risk-neutral density multiplied by \(x/F\), where \(F\) is the forward: it shifts the distribution toward higher prices. Over a month the shift is small; over a year it is easy to see.

```figure line
{ caption: `For ACME a year out, the share-weighted density (the risk-neutral density times x/F, with F = ${usd(FL)}) is shifted right. The area beyond the $120 strike is N(d1) = ${pct(normal.cdf(gL.d1), 1)} under it and N(d2) = ${pct(normal.cdf(gL.d2), 1)} under the risk-neutral density.`, alt: 'Two density curves for a one-year horizon; the share-weighted one lies to the right of the risk-neutral one, with a mark at $120.', x: { min: 40, max: 190, fmt: 'strike', label: 'ACME price on Dec 17, 2027' }, y: { fmt: 'pct1', label: 'Probability per $1', zero: true }, series: [{ name: 'Risk-neutral', tone: 'accent', points: xsL.map((x) => [x, fL(x)]) }, { name: 'Share-weighted', tone: 'call', dash: true, points: xsL.map((x) => [x, fL(x) * x / FL]) }], marks: [{ x: KL, label: 'Strike $120' }] }
```

## Delta, derived

The formula also gives the hedge. Differentiating \(C\) with respect to \(S\) looks messy, because \(d_1\) and \(d_2\) both depend on \(S\). One identity makes the mess cancel.

:::derivation Delta of a call is e^(−qT) N(d1)
**An identity.** Since \(d_1 = d_2 + \sigma\sqrt{T}\),
\[ d_1^2 - d_2^2 = (d_1 - d_2)(d_1 + d_2) = \sigma\sqrt{T}\cdot\frac{2\ln(S/K) + 2(r - q)T}{\sigma\sqrt{T} } = 2\ln(S/K) + 2(r - q)T , \]
using \(d_1 + d_2 = \bigl(2\ln(S/K) + 2(r-q)T\bigr)/(\sigma\sqrt{T})\), which follows from adding the two definitions. Then
\[ n(d_1) = n(d_2)\,e^{-(d_1^2 - d_2^2)/2} = n(d_2)\,\frac{K}{S}\,e^{-(r-q)T}, \qquad\text{so}\qquad S e^{-qT}\,n(d_1) = K e^{-rT}\,n(d_2) . \]

**Differentiate.** Both \(d_1\) and \(d_2\) have \(\partial d_1/\partial S = \partial d_2/\partial S = 1/(S\sigma\sqrt{T})\). By the product and chain rules,
\[ \frac{\partial C}{\partial S} = e^{-qT}N(d_1) + S e^{-qT}\,n(d_1)\,\frac{1}{S\sigma\sqrt{T} } - K e^{-rT}\,n(d_2)\,\frac{1}{S\sigma\sqrt{T} } . \]
By the identity, the last two terms are equal and cancel:
\[ \Delta_{\text{call} } = \frac{\partial C}{\partial S} = e^{-qT}N(d_1) . \]
:::

The cancellation is not luck. It says that moving \(S\) slightly changes the probability of exercise, but at the strike, where that change happens, the stock you would receive is worth exactly the strike you would pay, so the marginal change adds nothing. Only the "how many shares" factor survives.

:::example Checking delta and the identity
For the December 105 call, \(S e^{-qT} n(d_1)\) = {{ num(lhsId, 6) }} and \(K e^{-rT} n(d_2)\) = {{ num(rhsId, 6) }}: equal, as the identity says. The formula gives \(\Delta = e^{-qT}N(d_1)\) = {{ num(g.delta, 6) }}. Reprice the call with ACME a cent higher and a cent lower and divide the change by two cents: {{ num(fdDelta, 6) }}.
:::

Use the pricer to see the formula respond. Move the spot by a dollar and the call price changes by about the delta above; raise the volatility and the density in the first Figure spreads out, putting more probability beyond the strike, so the call gains.

```tool pricer
{ S: 100, K: 105, dte: 30, iv: sig, r: RATE, q: ACME.q, type: 'call' }
```

:::key
\(C = e^{-rT}E^Q[(S_T - K)^+]\) with a lognormal \(S_T\) becomes, after the substitution \(x = S e^{m + sz}\) and one completed square, \(C = S e^{-qT}N(d_1) - K e^{-rT}N(d_2)\). \(N(d_2)\) is the risk-neutral probability of exercise; \(S e^{-qT}N(d_1)\) is the present value of the stock received on exercise, and \(N(d_1)\) is the exercise probability under share-weighted probabilities. Delta is \(e^{-qT}N(d_1)\) because the identity \(S e^{-qT}n(d_1) = K e^{-rT}n(d_2)\) cancels everything else.
:::

```quiz
- q: >-
    In the Derivation, which step produces \(N(d_1)\) rather than \(N(d_2)\)?
  choices:
    - >-
      Changing variable from the price \(x\) to the standard normal \(z\)
    - >-
      Completing the square in the stock term, which shifts the normal density by \(\sigma\sqrt{T}\)
    - >-
      Using put-call parity to get the put
  answer: 1
  explain: >-
    The strike term integrates the plain normal density from \(-d_2\) and gives \(N(d_2)\). The stock term carries an extra \(e^{sz}\); completing the square turns \(e^{sz}n(z)\) into a constant times \(n(z - s)\), and shifting by \(s = \sigma\sqrt{T}\) moves the limit to \(-d_1\). The change of variable is needed for both terms but creates neither; parity is used only afterwards, for the put.
- q: >-
    For the December 95 call, \(N(d_2)\) = {{ num(normal.cdf(g95.d2), 4) }}. What does \(95\,e^{-rT}N(d_2)\) = {{ usd(pv95, 4) }} represent?
  choices:
    - >-
      The present value of the strike payment, weighted by the risk-neutral probability of exercising
    - >-
      The call's delta in dollars
    - >-
      The real-world expected cost of exercising
  answer: 0
  explain: >-
    \(N(d_2)\) is \(Q(S_T > K)\), so \(K e^{-rT}N(d_2)\) is what you expect, under \(Q\), to pay for the stock, discounted to today. Delta is \(e^{-qT}N(d_1)\) = {{ num(g95.delta, 4) }}, a share count, not this. And nothing in the formula is real-world: \(N(d_2)\) uses the risk-free drift.
- q: >-
    A contract pays one ACME share at December expiration if ACME finishes above $105, and nothing otherwise. Using the Derivation, what is it worth?
  choices:
    - >-
      {{ usd(assetOrNothing, 4) }}, the stock term \(S e^{-qT}N(d_1)\)
    - >-
      {{ usd(100 * Math.exp(-ACME.q * T) * Nd2, 4) }}, the share's present value times \(N(d_2)\)
    - >-
      {{ usd(call, 4) }}, the call price
  answer: 0
  explain: >-
    Step 4 computed exactly \(e^{-rT}E^Q[S_T\,\mathbf{1}\{S_T > K\}]\) = \(S e^{-qT}N(d_1)\) = {{ usd(assetOrNothing, 4) }}. Multiplying the share's value by \(N(d_2)\) ignores that the shares you receive are worth more than average in exactly the outcomes where you receive them. The call price is this contract minus the strike term, because the call also makes you pay $105.
- q: >-
    You compute \(\partial C/\partial S\) for the December 105 call and get \(e^{-qT}N(d_1)\) plus two terms involving \(n(d_1)\) and \(n(d_2)\). Why do those two terms drop out?
  choices:
    - >-
      They are second-order and small for a 30-day option
    - >-
      They are equal and opposite, because \(S e^{-qT}n(d_1) = K e^{-rT}n(d_2)\) holds exactly for any inputs
    - >-
      \(n(d_1)\) and \(n(d_2)\) are both zero at the strike
  answer: 1
  explain: >-
    The identity follows from \(d_1^2 - d_2^2 = 2\ln(S/K) + 2(r-q)T\) and holds for every \(S\), \(K\), \(T\): here both sides are {{ num(lhsId, 6) }}. So the cancellation is exact, not an approximation for short-dated options, and the normal density is never zero.
```
