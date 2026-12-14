---
title: Integrals as accumulated area
summary: Add up a rate over an interval as an integral, use the fundamental theorem to turn integrals of Greeks into price changes, value a continuous cash stream, and price an option as the area under payoff times density.
builds_on: [advanced-01-slopes-and-rates, advanced-01-exp-and-log, advanced-01-probability]
---

```calc
const T = 30 / 365;
const o = { K: 100, T, r: RATE, q: ACME.q, sigma: 0.30, type: 'call' };
const Vt = (days) => bs.price({ ...o, S: 100, T: days / 365 });
const th = (days) => bs.greeks({ ...o, S: 100, T: days / 365 }).theta;
const decay = Vt(10) - Vt(30);
const riem = (n) => { const w = 20 / n; let s = 0; for (let i = 0; i < n; i++) s += th(30 - (i + 0.5) * w) * w; return s; };
const ns = [2, 4, 20, 200];
const C = (S) => bs.price({ ...o, S });
const D = (S) => bs.greeks({ ...o, S }).delta;
const dArea = (n) => { const h = 10 / n; let s = 0; for (let i = 0; i < n; i++) s += D(100 + (i + 0.5) * h) * h; return s; };
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const stepPts = (n) => { const w = 20 / n; const pts = []; for (let i = 0; i < n; i++) { const a = 30 - i * w, b = a - w, v = th(30 - (i + 0.5) * w); pts.push([a, v], [b, v]); } return pts; };
const pvC = 2 * (1 - Math.exp(-RATE)) / RATE;
const pvQ = [0.25, 0.5, 0.75, 1].reduce((a, t) => a + 0.5 * Math.exp(-RATE * t), 0);
const T394 = 394 / 365;
const pvDiv = 100 * (1 - Math.exp(-ACME.q * T394));
const F = bs.forward({ S: 100, T, r: RATE, q: ACME.q });
const sdS = 100 * 0.30 * Math.sqrt(T);
const dens = (x) => normal.pdf((x - F) / sdS) / sdS;
const nModel = (K) => { const h = 0.01; let s = 0; for (let x = K; x < F + 10 * sdS; x += h) { const m = x + h / 2; s += (m - K) * dens(m) * h; } return s * Math.exp(-RATE * T); };
const bsK = (K) => bs.price({ ...o, S: 100, K });
const atf = 0.4 * sdS * Math.exp(-RATE * T);
const bsF = bsK(F);
const strikes = [90, 95, 100, 105, 110, 115];
const T121 = 121 / 365;
const rule121 = 0.4 * 100 * 0.30 * Math.sqrt(T121);
const F121 = bs.forward({ S: 100, T: T121, r: RATE, q: ACME.q });
const bs121 = bs.price({ ...o, S: 100, K: F121, T: T121 });
const bs121k100 = bs.price({ ...o, S: 100, T: T121 });
const pv2 = (1 - Math.exp(-RATE * 2)) / RATE;
const th1 = th(30);
```

A derivative takes a total and gives you its rate. An integral goes the other way: it takes a rate and adds it up into a total. That one idea covers how much an option decays over three weeks, what a stream of dividends is worth today, and, most importantly, what an option is worth on average across every price the stock might reach. By the end of this Lesson you will price an option by computing an area.

## Adding up a rate

Hold ACME at $100 and let the December 100 call age from 30 days left to 10. Its [[theta]], the rate at which it loses value, is {{ usd(th1, 4) }} per day at the start and grows steadily larger as expiration approaches. How much does the call lose over the 20 days?

If theta were constant you would multiply: rate times time. It is not, so chop the 20 days into pieces short enough that theta is nearly constant on each one, multiply on each piece, and add:

\[ \text{total change} \approx \sum_{i=1}^{n} \Theta(t_i)\,\Delta t . \]

Here \(\Delta t\) is the length of each piece (\(\Delta\) means "a small change in", not the Greek), \(t_i\) is a point inside the \(i\)-th piece (this Lesson uses its midpoint), and \(\sum\) means "add up over \(i = 1\) to \(n\)". Each term is the area of a rectangle of height \(\Theta(t_i)\) and width \(\Delta t\), so the sum is the area of a staircase that hugs the theta curve. This is a *Riemann sum*. As the pieces shrink, the staircase becomes the area under the curve itself, and that limit is the [[integral]]:

\[ \int_a^b f(x)\,dx = \lim_{n \to \infty} \sum_{i=1}^{n} f(x_i)\,\Delta x . \]

The \(\int\) is a stretched S for "sum", and \(dx\) is the infinitely thin width that \(\Delta x\) becomes. Area below the horizontal axis counts as negative, which is what you want for a rate of loss.

```figure line
{ caption: `Theta of the December 100 call with ACME held at $100, from 30 to 10 days left. Four 5-day rectangles add to ${usd(riem(4), 4)}; the exact area under the curve is ${usd(decay, 4)}.`, alt: 'Theta per day plotted against days to expiration from 30 down to 10, a curve becoming more negative toward 10 days, with four flat rectangle tops following it.', x: { min: 30, max: 10, fmt: 'days', label: 'Days to expiration (time runs left to right)' }, y: { fmt: 'num', label: 'Theta per day', zero: true }, series: [{ name: 'Theta', tone: 'call', points: grid(10, 30, 0.25).map((d) => [d, th(d)]) }, { name: '5-day rectangles', tone: 's3', dash: true, points: stepPts(4) }] }
```

:::example Theta adds up to the decay
Repricing the call directly, it is worth {{ usd(Vt(30), 4) }} with 30 days left and {{ usd(Vt(10), 4) }} with 10, a change of {{ usd(decay, 4) }}. Riemann sums of theta approach it as the pieces shrink:

| Pieces \(n\) | Width | Sum of \(\Theta\,\Delta t\) |
|---|---|---|
{{ ns.map((n) => `| ${n} | ${num(20 / n, 1)} days | ${usd(riem(n), 4)} |`).join('\n') }}

With daily pieces the sum is already within {{ usd(Math.abs(riem(20) - decay), 4) }} of the repriced change.
:::

```figure compare
{ caption: `The error of the Riemann sum shrinks fast as the rectangles thin: ${num(Math.abs(riem(2) - decay) * 100, 2)} cents with 2 pieces, ${num(Math.abs(riem(4) - decay) * 100, 2)} with 4, ${num(Math.abs(riem(20) - decay) * 100, 2)} with 20 daily pieces.`, alt: 'Bars of the gap between the Riemann sum of theta and the repriced decay, in cents, for 2, 4, 20 and 200 pieces, falling from about 1.5 cents to nearly zero.', series: [{ name: 'Error in cents', tone: 'call' }], groups: ns.map((n) => ({ label: `n = ${n}`, values: [Math.abs(riem(n) - decay) * 100] })), fmt: 'num', axisFmt: 'num' }
```

## Integrating a derivative gives back the change

The theta example is an instance of the most useful fact in calculus. If \(F'\) is the derivative of \(F\), then

\[ \int_a^b F'(x)\,dx = F(b) - F(a) . \]

This is the *fundamental theorem of calculus*. The reason is visible in the Riemann sum: on a thin piece from \(x\) to \(x + \Delta x\), the rectangle \(F'(x)\,\Delta x\) is, by the meaning of the derivative, almost exactly the change \(F(x + \Delta x) - F(x)\). Adding those changes piece by piece, every intermediate value cancels with the next (\([F(x_1) - F(a)] + [F(x_2) - F(x_1)] + \cdots\)), leaving \(F(b) - F(a)\).

So adding up a Greek gives a price change. The area under the [[delta]] curve from $100 to $110 is the change in the call's value as ACME rises from $100 to $110: {{ usd(dArea(100), 4) }} by a 100-piece Riemann sum against {{ usd(C(110) - C(100), 4) }} by repricing. Delta at $100 times $10 would give only {{ usd(D(100) * 10, 2) }}, because delta keeps rising along the way.

```figure line
{ caption: `The area under the delta curve between $100 and $110 is the call's gain on that rally, ${usd(C(110) - C(100))}, more than delta at $100 times $10 (${usd(D(100) * 10)}) because delta rises from ${num(D(100), 2)} to ${num(D(110), 2)} on the way.`, alt: 'Delta of the December 100 call against ACME price from 90 to 120, with vertical marks at 100 and 110 bounding the area that equals the price change.', x: { min: 90, max: 120, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'num', label: 'Delta', min: 0, max: 1 }, series: [{ name: 'Delta', tone: 'call', points: grid(90, 120, 0.5).map((s) => [s, D(s)]) }], marks: [{ x: 100, label: 'From $100' }, { x: 110, label: 'To $110' }] }
```

Run the theorem backwards and every derivative you know gives an integral. Because \(\frac{d}{dx}\frac{x^{n+1} }{n+1} = x^n\) and \(\frac{d}{dx}\frac{e^{kx} }{k} = e^{kx}\),

\[ \int_a^b x^n\,dx = \frac{b^{n+1} - a^{n+1} }{n+1} \;\; (n \ne -1), \qquad \int_a^b e^{kx}\,dx = \frac{e^{kb} - e^{ka} }{k} . \]

## The present value of a stream

A payment of \(c\) dollars a year, arriving continuously for \(T\) years, delivers \(c\,dt\) dollars in each sliver of time \(dt\). A dollar at time \(t\) is worth \(e^{-rt}\) today, so the present value is the integral of discounted slivers.

:::derivation Present value of a continuous stream
\[ PV = \int_0^T c\,e^{-rt}\,dt = c \cdot \frac{e^{-rT} - e^{0} }{-r} = c \cdot \frac{1 - e^{-rT} }{r} . \]

The middle step is the integral of \(e^{kt}\) with \(k = -r\), from 0 to \(T\).
:::

:::example ACME's dividends as a stream
ACME pays $2.00 a year, as four $0.50 quarterly payments. Spread continuously over one year at \(r = 4\%\), the formula gives \(2 \times (1 - e^{-0.04})/0.04\) = {{ usd(pvC, 4) }}. The four actual payments, at the end of each quarter, are worth \(\sum 0.50\,e^{-0.04\,t_i}\) = {{ usd(pvQ, 4) }}, slightly less because each one arrives at the end of its quarter rather than spread through it.

This is why the Black-Scholes formula carries \(S e^{-qT}\). With dividends modeled as a continuous yield \(q\), the dividends ACME pays over the option's life are worth \(S(1 - e^{-qT})\) today. A call holder does not receive them, so the share the call delivers at expiration is worth only \(S - S(1 - e^{-qT}) = S e^{-qT}\) to the holder now. For the 394-day LEAPS, that is {{ usd(pvDiv) }} of dividends out of the $100 share price.
:::

```figure stack
{ caption: `A $100 ACME share split for a 394-day option holder: ${usd(pvDiv)} of dividends paid before expiration, which the holder misses, and ${usd(100 - pvDiv)}, the \\(S e^{-qT}\\) in Black-Scholes.`, alt: 'One bar of 100 dollars split into the part a call holder gets, about 97.86 dollars, and the present value of the dividends paid before expiration, about 2.14 dollars.', bars: [{ label: 'One ACME share', parts: [{ label: 'S e^(−qT)', value: 100 - pvDiv, tone: 'call' }, { label: 'Dividends to expiry', value: pvDiv, tone: 'muted' }] }], fmt: 'usd' }
```

## Probability is area

[The previous Lesson](#advanced-01-probability) described a continuous random variable by a density \(f\) whose area gives probability. In integral notation,

\[ P(a < X < b) = \int_a^b f(x)\,dx, \qquad \int_{-\infty}^{\infty} f(x)\,dx = 1 . \]

The expected value is the continuous version of the probability-weighted average: each value \(x\), weighted by the probability \(f(x)\,dx\) of landing in a sliver around it, added up.

\[ E[X] = \int_{-\infty}^{\infty} x\,f(x)\,dx, \qquad E[g(X)] = \int_{-\infty}^{\infty} g(x)\,f(x)\,dx . \]

The second formula is the one options run on. Put \(g\) equal to a call's payoff and \(X\) equal to the stock price at expiration, \(S_T\), with density \(f\). The payoff is zero below the strike, so

\[ E\big[\max(S_T - K, 0)\big] = \int_K^\infty (s - K)\,f(s)\,ds . \]

The expected payoff is the area under the curve "payoff times density". To turn it into a price, two things are needed. The density must be the *risk-neutral* one, the distribution centred on the forward price that [Black-Scholes](#core-04-black-scholes) uses (why is the subject of [Pricing from first principles](#advanced-02)). And the result must be discounted by \(e^{-rT}\), because the payoff arrives at expiration.

## A first model: normally distributed prices

Try the simplest density: \(S_T\) normal, centred on the [[forward|forward price]] \(F = S e^{(r-q)T}\), with standard deviation \(S\sigma\sqrt T\). For the December options, \(F\) = {{ usd(F) }} and \(S\sigma\sqrt T = 100 \times 0.30 \times \sqrt{30/365}\) = {{ usd(sdS) }}.

:::derivation The at-the-forward call is worth about \(0.4\,S\sigma\sqrt T\)
Set \(K = F\) and write \(s_d = S\sigma\sqrt T\). Measure prices from the forward, \(x = s - F\), so \(x\) is normal with mean 0 and standard deviation \(s_d\), with density \(\frac{1}{s_d\sqrt{2\pi} } e^{-x^2/(2s_d^2)}\). The payoff is \(x\) when \(x > 0\) and zero otherwise:

\[ E[\max(x, 0)] = \frac{1}{s_d\sqrt{2\pi} } \int_0^\infty x\,e^{-x^2/(2s_d^2)}\,dx . \]

Find a function whose derivative is the integrand. The derivative of \(-s_d^2\,e^{-x^2/(2s_d^2)}\) is \(-s_d^2 \cdot e^{-x^2/(2s_d^2)} \cdot \left(-\frac{2x}{2s_d^2}\right) = x\,e^{-x^2/(2s_d^2)}\), using \(\frac{d}{dx}e^{u(x)} = u'(x)\,e^{u(x)}\) (the same argument as for \(e^{kx}\), with the exponent's own slope in place of \(k\)). By the fundamental theorem,

\[ \int_0^\infty x\,e^{-x^2/(2s_d^2)}\,dx = \Big[-s_d^2\,e^{-x^2/(2s_d^2)}\Big]_0^\infty = 0 - (-s_d^2) = s_d^2 . \]

So \(E[\max(x, 0)] = s_d^2 / (s_d\sqrt{2\pi}) = s_d/\sqrt{2\pi}\). Since \(1/\sqrt{2\pi}\) = {{ num(1 / Math.sqrt(2 * Math.PI), 4) }}, the discounted price is

\[ C_{\text{at the forward} } \approx e^{-rT} \times 0.4\,S\sigma\sqrt T . \]
:::

Check it against the Black-Scholes price of a call struck at the forward, {{ usd(F) }}: the rule, discounted, gives {{ usd(atf, 3) }}, Black-Scholes gives {{ usd(bsF, 3) }}. Traders use \(0.4\,S\sigma\sqrt T\) to price at-the-money options in their heads, and to turn a [[straddle]] price into an [[implied volatility]]: a straddle is worth about twice the call, so \(\sigma \approx \text{straddle} / (0.8\,S\sqrt T)\).

For other strikes there is no shortcut, so compute the area numerically. The figure shows the integrand for the 105 call: zero below the strike, then payoff times density, rising as the payoff grows and fading as the density thins out.

```figure line
{ caption: `For the 105 call, payoff times density is zero below $105 and fades out above $125. Its area, discounted, is the normal model's price: ${usd(nModel(105))}.`, alt: 'A hump-shaped curve starting at zero at 105 dollars, peaking near 111 and tailing off toward 130, the product of the call payoff and the normal density of the price.', x: { min: 95, max: 135, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'num', label: 'Payoff × density', zero: true }, series: [{ name: '(s − 105) × f(s)', tone: 'call', points: grid(95, 135, 0.25).map((s) => [s, Math.max(s - 105, 0) * dens(s)]) }], marks: [{ x: 105, label: 'Strike $105' }] }
```

:::example The normal model against Black-Scholes
Integrating payoff times the normal density with 0.01-dollar slices and discounting:

| Strike | Normal model | Black-Scholes |
|---|---|---|
{{ strikes.map((k) => `| ${k} | ${usd(nModel(k))} | ${usd(bsK(k))} |`).join('\n') }}

At the money the two agree to within {{ usd(Math.abs(nModel(100) - bsK(100)), 3) }}. Out of the money they part: the normal model prices the 115 call at {{ usd(nModel(115)) }} against {{ usd(bsK(115)) }}. The method is right, but the density is wrong in the tails: a normal price is as likely to fall $15 as to rise $15, and can even go negative. The next Lesson replaces it with the lognormal density, and the same integral then reproduces Black-Scholes to the cent.
:::

```figure compare
{ caption: `The normal price model matches Black-Scholes at the money (${usd(nModel(100))} against ${usd(bsK(100))}) but underprices out-of-the-money calls: ${usd(nModel(115))} against ${usd(bsK(115))} at the 115 strike.`, alt: 'Paired bars of call prices from the normal model and from Black-Scholes at strikes 100 to 115; the pair matches at 100 and the normal-model bar falls further behind at each higher strike.', series: [{ name: 'Normal model', tone: 's3' }, { name: 'Black-Scholes', tone: 'call' }], groups: [100, 105, 110, 115].map((k) => ({ label: `${k} call`, values: [nModel(k), bsK(k)] })), fmt: 'usd', axisFmt: 'usd0' }
```

## Try it

Check the \(0.4\,S\sigma\sqrt T\) rule in the pricer. At 30 days and 30% volatility the 100 call shows about {{ usd(bsK(100)) }}. Move the days to 121: the rule gives \(0.4 \times 100 \times 0.30 \times \sqrt{121/365}\) = {{ usd(rule121) }} before discounting and {{ usd(rule121 * Math.exp(-RATE * T121)) }} after, against {{ usd(bs121) }} from Black-Scholes for a call struck at the 121-day forward, {{ usd(F121) }}. The pricer's 100 call shows a little more, {{ usd(bs121k100) }}, because at 121 days the 100 strike is {{ usd(F121 - 100) }} below the forward. Then try a volatility of 60% and confirm the price roughly doubles.

```tool pricer
{ S: 100, K: 100, dte: 30, iv: 0.30, r: RATE, q: ACME.q, type: 'call' }
```

:::key
An integral adds up a rate into a total and equals the area under its curve; by the fundamental theorem, integrating a derivative gives back the change in the function, so integrated theta is time decay and integrated delta is the price change over a move. A continuous stream is worth \(\int c\,e^{-rt}dt\). An option's price is the discounted area under payoff times the risk-neutral density, \(e^{-rT}\int_K^\infty (s - K) f(s)\,ds\); at the forward this gives the trader's rule \(0.4\,S\sigma\sqrt T\).
:::

```quiz
- q: >-
    What is the present value today of $1.00 a year paid continuously for 2 years, discounted at 4% continuously compounded?
  choices:
    - >-
      {{ usd(2) }}
    - >-
      {{ usd(pv2) }}
    - >-
      {{ usd(2 * Math.exp(-RATE * 2)) }}
  answer: 1
  explain: >-
    \(\int_0^2 e^{-0.04t}\,dt = (1 - e^{-0.08})/0.04\) = {{ usd(pv2) }}. $2.00 ignores discounting altogether. {{ usd(2 * Math.exp(-RATE * 2)) }} discounts every dollar as if it arrived at the end of year 2, when most of it arrives earlier.
- q: >-
    You integrate the December 100 call's delta from $100 to $110 and get {{ usd(C(110) - C(100)) }}. What does that number mean?
  choices:
    - >-
      The call's value at $110
    - >-
      The change in the call's value as ACME rises from $100 to $110
    - >-
      The average delta between $100 and $110
  answer: 1
  explain: >-
    By the fundamental theorem, the integral of a derivative over an interval is the change in the function: \(\int_{100}^{110} \Delta\,dS = C(110) - C(100)\). The value at $110 is {{ usd(C(110)) }}, the starting value plus this change. The average delta is the integral divided by the width of the interval, {{ num((C(110) - C(100)) / 10, 3) }}.
- q: >-
    ACME is at $100 and its 121-day implied volatility is 30%. Using the \(0.4\,S\sigma\sqrt T\) rule, roughly what is an at-the-forward 121-day straddle worth?
  choices:
    - >-
      About {{ usd(rule121) }}
    - >-
      About {{ usd(2 * rule121) }}
    - >-
      About {{ usd(0.4 * 100 * 0.30 * T121 * 2) }}
  answer: 1
  explain: >-
    One at-the-forward call is about \(0.4 \times 100 \times 0.30 \times \sqrt{121/365}\) = {{ usd(rule121) }}, and at the forward the put is worth the same, so the straddle is about {{ usd(2 * rule121) }} (a little less after discounting). {{ usd(rule121) }} is only one leg. Using \(T\) instead of \(\sqrt T\) makes the standard deviation scale with time instead of its square root and badly underprices the straddle.
- q: >-
    The normal price model and Black-Scholes agree on the December 100 call but not on the 115 call ({{ usd(nModel(115)) }} against {{ usd(bsK(115)) }}). What causes the gap?
  choices:
    - >-
      The numerical integration is too coarse
    - >-
      The normal density gives too little probability to large rises, so the area above $115 is too small
    - >-
      Black-Scholes does not discount the payoff
  answer: 1
  explain: >-
    The price is the area under payoff times density, and for the 115 call all of that area sits in the right tail. A normal price distribution is symmetric, so it gives a $15 rise the same small probability as a $15 fall; the lognormal distribution behind Black-Scholes gives rises more room. The integration uses 0.01-dollar slices and matches at the money to within a fraction of a cent, so it is not the integration. Both prices are discounted.
```
