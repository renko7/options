---
title: The lognormal distribution of prices
summary: Explain why stock prices are modeled as lognormal rather than normal, compute the mean, median and mode of a lognormal price, derive the −σ²/2 term, and reproduce Black-Scholes prices and N(d2) by integrating against the lognormal density.
builds_on: [advanced-01-integrals, advanced-01-probability, advanced-01-exp-and-log]
---

```calc
const T = 394 / 365, T30 = 30 / 365;
const mu = RATE - ACME.q, sig = 0.30;
const sT = sig * Math.sqrt(T);
const mT = (mu - sig * sig / 2) * T;
const med = 100 * Math.exp(mT), mean = 100 * Math.exp(mu * T), mode = 100 * Math.exp(mT - sT * sT);
const pAbove = normal.cdf(-sT / 2);
const xs = sim.gbmTerminals({ S0: 100, mu, sigma: sig, T, n: 20000, seed: 12 });
const simMean = statistics.mean(xs), simMed = statistics.percentile(xs, 0.5);
const simAbove = xs.filter((v) => v > mean).length / xs.length;
const hist = statistics.histogram(xs, 20, 260, 48);
const step = hist.flatMap((b) => [[b.from, b.count / (xs.length * 5)], [b.to, b.count / (xs.length * 5)]]);
const lpdf = (x, t = T) => statistics.lognormalPdf(x, { S0: 100, mu, sigma: sig, T: t });
const sdN = 100 * sig * Math.sqrt(T);
const npdf = (x) => normal.pdf((x - mean) / sdN) / sdN;
const pNeg = normal.cdf(-mean / sdN);
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const lnPrice = (K, t) => { const h = 0.01; let a = 0; for (let v = K; v < 400; v += h) { const m = v + h / 2; a += (m - K) * lpdf(m, t) * h; } return a * Math.exp(-RATE * t); };
const lnProb = (K, t) => { const h = 0.01; let a = 0; for (let v = K; v < 400; v += h) a += lpdf(v + h / 2, t) * h; return a; };
const bsP = (K, t) => bs.price({ S: 100, K, T: t, r: RATE, q: ACME.q, sigma: sig, type: 'call' });
const strikes = [90, 100, 105, 115];
const p105 = bs.probITM({ S: 100, K: 105, T: T30, r: RATE, q: ACME.q, sigma: sig, type: 'call' });
const g105 = bs.greeks({ S: 100, K: 105, T: T30, r: RATE, q: ACME.q, sigma: sig, type: 'call' });
const mc120 = xs.reduce((a, v) => a + Math.max(v - 120, 0), 0) / xs.length * Math.exp(-RATE * T);
const bs120 = bsP(120, T);
const se120 = statistics.stdev(xs.map((v) => Math.max(v - 120, 0) * Math.exp(-RATE * T))) / Math.sqrt(xs.length);
const F30 = bs.forward({ S: 100, T: T30, r: RATE, q: ACME.q });
const sd30 = 100 * sig * Math.sqrt(T30);
const nd30 = (x) => normal.pdf((x - F30) / sd30) / sd30;
const exps = [30, 121, 394];
const medAt = (d) => 100 * Math.exp((mu - sig * sig / 2) * d / 365);
const meanAt = (d) => 100 * Math.exp(mu * d / 365);
const pMed = bs.probITM({ S: 100, K: med, T, r: RATE, q: ACME.q, sigma: sig, type: 'call' });
const pMean = bs.probITM({ S: 100, K: mean, T, r: RATE, q: ACME.q, sigma: sig, type: 'call' });
const ratio = Math.exp(sig * sig * T / 2);
const nPrice105 = (() => { const h = 0.01; let a = 0; for (let v = 105; v < F30 + 10 * sd30; v += h) { const m = v + h / 2; a += (m - 105) * nd30(m) * h; } return a * Math.exp(-RATE * T30); })();
```

[The last Lesson](#advanced-01-integrals) priced options as the area under payoff times density and found that a normal density for the stock price gets at-the-money options right and out-of-the-money options wrong. The fix is the distribution Black-Scholes actually assumes: the stock price at expiration is *lognormal*. This Lesson explains why, works out the lognormal's surprising mean and median, and finishes by recovering Black-Scholes prices and \(N(d_2)\) from one integral.

## Why prices are not normal

Three facts rule out a normal distribution for a price.

1. **Prices cannot go below zero.** A normal distribution has tails in both directions. For ACME over the 394-day [[LEAPS]], a normal price with standard deviation \(S\sigma\sqrt T\) = {{ usd(sdN) }} gives a {{ pct(pNeg, 3) }} chance of a negative price: small, but impossible things should have probability zero, and for higher volatilities or longer horizons it is not small.
2. **Moves scale with the price.** A $5 day is ordinary for a $100 stock and dramatic for a $20 stock. What has a stable distribution is the *percentage* move.
3. **Returns compound.** Daily log returns add up to the log return over any horizon ([Exponentials, logarithms and log returns](#advanced-01-exp-and-log)), and by the central limit theorem ([the probability Lesson](#advanced-01-probability)) a sum of many independent daily log returns is approximately normal.

Put the last two together: the log return \(X = \ln(S_T/S_0)\) is normal, so the price \(S_T = S_0 e^X\) is the exponential of a normal variable. That is the definition of a [[lognormal distribution]]: a variable whose logarithm is normal.

```figure flow
{ caption: 'From daily returns to a lognormal price: daily log returns add, their sum is close to normal, and the price is the exponential of that sum.', alt: 'Four boxes in a row: daily log returns, their sum over the horizon, which is approximately normal, and the price S0 times e to that sum, which is lognormal.', steps: [{ label: 'Daily log returns', sub: 'small, independent', tone: 'muted' }, { label: 'Sum to expiration', sub: 'the log return X', tone: 'accent' }, { label: 'Normal', sub: 'by the central limit theorem', tone: 's3' }, { label: 'Price S₀ × eˣ', sub: 'lognormal', tone: 'call' }], edges: ['add', 'is', 'exp'] }
```

## The lognormal density

Write \(X = \ln(S_T/S_0)\) as normal with mean \(m\) and standard deviation \(s = \sigma\sqrt T\). The density of \(S_T\) follows from its cumulative distribution. Because \(\ln\) is increasing, \(S_T \le x\) exactly when \(X \le \ln(x/S_0)\), so

\[ P(S_T \le x) = N\!\left(\frac{\ln(x/S_0) - m}{s}\right) . \]

The density is the derivative of this with respect to \(x\). The slope of \(N\) is the normal density \(n\), and by the chain rule it is multiplied by the slope of the inside, \(\frac{d}{dx}\frac{\ln x - \ln S_0 - m}{s} = \frac{1}{x s}\):

\[ f(x) = \frac{1}{x\,s}\;n\!\left(\frac{\ln(x/S_0) - m}{s}\right) = \frac{1}{x\,s\sqrt{2\pi} }\exp\!\left(-\frac{\big(\ln(x/S_0) - m\big)^2}{2s^2}\right), \qquad x > 0 . \]

The \(1/x\) squeezes the density near zero and stretches it to the right. The curve starts at zero, rises steeply, and trails off in a long right tail: measured from the median, a rise of 50% is as likely as a fall of a third, because \(\ln 1.5 = -\ln(2/3)\).

```figure line
{ caption: `ACME in 394 days at 30% volatility, both with their mean at the forward, ${usd(mean)}. The normal (dashed) is symmetric, giving a fall to ${usd(mean - 52)} the same weight as a rise to ${usd(mean + 52)}; the lognormal is zero at $0, peaks at ${usd(mode)} and has the longer right tail.`, alt: 'Two densities of the ACME price in 394 days from 0 to 250 dollars: a symmetric dashed normal curve and a right-skewed lognormal curve peaking near 88 dollars.', x: { min: 0, max: 250, fmt: 'strike', label: 'ACME price in 394 days' }, y: { fmt: 'num', label: 'Density, % per $1', min: 0 }, series: [{ name: 'Lognormal', tone: 'call', points: grid(0.5, 250, 1).map((x) => [x, 100 * lpdf(x)]) }, { name: 'Normal, same mean, SD Sσ√T', tone: 'muted', dash: true, points: grid(0, 250, 1).map((x) => [x, 100 * npdf(x)]) }] }
```

## Mean, median and the −σ²/2 term

For a normal variable the mean and the median (the value with half the outcomes on each side) are the same. Exponentiating breaks that. The median survives: half the time \(X < m\), so half the time \(S_T < S_0 e^m\), and the median of \(S_T\) is \(S_0 e^m\). The mean does not.

:::derivation The mean of \(e^X\) for normal \(X\)
Let \(X\) be normal with mean \(m\) and standard deviation \(s\). By the expected-value integral,

\[ E[e^X] = \int_{-\infty}^{\infty} e^x\,\frac{1}{s\sqrt{2\pi} }\,e^{-(x-m)^2/(2s^2)}\,dx = \frac{1}{s\sqrt{2\pi} }\int_{-\infty}^{\infty} \exp\!\left(x - \frac{(x-m)^2}{2s^2}\right)dx . \]

Combine the exponent over the common denominator \(2s^2\) and expand:

\[ x - \frac{(x-m)^2}{2s^2} = -\frac{x^2 - 2mx + m^2 - 2s^2x}{2s^2} = -\frac{x^2 - 2(m + s^2)x + m^2}{2s^2} . \]

Complete the square. Since \(\big(x - (m + s^2)\big)^2 = x^2 - 2(m+s^2)x + m^2 + 2ms^2 + s^4\), the numerator is \(\big(x - (m + s^2)\big)^2 - 2ms^2 - s^4\), and

\[ x - \frac{(x-m)^2}{2s^2} = -\frac{\big(x - (m + s^2)\big)^2}{2s^2} + m + \frac{s^2}{2} . \]

The constant \(m + s^2/2\) comes out of the integral as a factor \(e^{m + s^2/2}\). What remains is the density of a normal with mean \(m + s^2\) and standard deviation \(s\), whose total area is 1:

\[ E[e^X] = e^{m + s^2/2}\cdot\frac{1}{s\sqrt{2\pi} }\int_{-\infty}^{\infty} e^{-(x - (m+s^2))^2/(2s^2)}\,dx = e^{m + s^2/2} . \]
:::

So \(E[S_T] = S_0\,e^{m + s^2/2}\): the mean exceeds the median \(S_0 e^m\) by the factor \(e^{s^2/2}\). Now suppose the stock is expected to grow at a continuously compounded rate \(\mu\), meaning \(E[S_T] = S_0 e^{\mu T}\). Matching exponents, with \(s^2 = \sigma^2 T\):

\[ m + \tfrac12\sigma^2 T = \mu T \quad\Longrightarrow\quad m = \left(\mu - \tfrac12\sigma^2\right)T . \]

That is the \(-\tfrac12\sigma^2\) in \(d_1\) and \(d_2\). The *average* price grows at \(\mu\); the *typical* price, the median, grows only at \(\mu - \tfrac12\sigma^2\). The average is pulled up by a few very large outcomes in the right tail, while most paths finish below it. You saw the same effect in [the log-return Lesson](#advanced-01-exp-and-log): log returns lag simple returns by about half the variance.

:::example ACME in 394 days
Use the risk-neutral growth rate of Black-Scholes, \(\mu = r - q = 2\%\), with \(\sigma = 30\%\) and \(T = 394/365\). Then \(s = \sigma\sqrt T\) = {{ num(sT, 4) }} and \(m = (0.02 - 0.045) \times 394/365\) = {{ num(mT, 4) }}.

- **Mean:** \(100\,e^{0.02 \times 394/365}\) = {{ usd(mean) }}, the [[forward price]].
- **Median:** \(100\,e^{ {{ num(mT, 4) }} }\) = {{ usd(med) }}.
- **Mode** (the peak of the density, \(S_0 e^{m - s^2}\)): {{ usd(mode) }}. To check the formula, set the derivative of the density to zero; \(f\) and \(\ln f\) peak at the same \(x\), and \(\ln f = -\ln x - \big(\ln(x/S_0) - m\big)^2/(2s^2)\) plus a constant has derivative \(-\frac{1}{x} - \frac{\ln(x/S_0) - m}{s^2 x}\), which is zero where \(\ln(x/S_0) = m - s^2\), that is at \(x = S_0 e^{m - s^2}\).
- **Chance of finishing above the mean:** \(P(X > m + s^2/2) = N(-s/2)\) = {{ pct(pAbove, 1) }}, not 50%.

Check with 20,000 simulated ACME prices drawn from this distribution: their average is {{ usd(simMean) }}, their median {{ usd(simMed) }}, and {{ pct(simAbove, 1) }} of them finish above {{ usd(mean) }}.
:::

```figure line
{ caption: `20,000 simulated 394-day ACME prices (histogram) against the lognormal density. Half finish below the median, ${usd(med)}; only ${pct(simAbove, 1)} finish above the mean, ${usd(mean)}.`, alt: 'Step histogram of simulated ACME prices from 20 to 260 dollars with the lognormal density curve along its top, and vertical marks at the median near 97 and the mean near 102.', x: { min: 20, max: 260, fmt: 'strike', label: 'ACME price in 394 days' }, y: { fmt: 'num', label: 'Density, % per $1', min: 0 }, series: [{ name: 'Simulated', tone: 's3', points: step.map(([x, y]) => [x, 100 * y]) }, { name: 'Lognormal density', tone: 'call', points: grid(20, 260, 1).map((x) => [x, 100 * lpdf(x)]) }], marks: [{ x: med, label: `Median ${usd(med)}` }, { x: mean, label: `Mean ${usd(mean)}` }] }
```

```figure ladder
{ caption: `Three different "centres" of the same 394-day distribution: the most likely price ${usd(mode)}, the median ${usd(med)} and the mean ${usd(mean)}, all apart from today's $100.`, alt: 'Price line from 85 to 105 dollars marking the mode near 88, the median near 97, today at 100 and the mean near 102.', min: 85, max: 105, fmt: 'usd', points: [{ x: mode, label: 'Mode', tone: 'muted' }, { x: med, label: 'Median', tone: 'call' }, { x: 100, label: 'Today', tone: 'ink' }, { x: mean, label: 'Mean (forward)', tone: 'accent' }] }
```

The gap grows with time, because the ratio of mean to median is \(e^{\sigma^2 T/2}\). For a 30-day option it barely matters; for a LEAPS it is several dollars.

```figure compare
{ caption: `How far the mean sits above the median grows with time: ${usd(meanAt(30) - medAt(30))} at 30 days (${usd(meanAt(30))} against ${usd(medAt(30))}), ${usd(meanAt(394) - medAt(394))} at 394 days (${usd(meanAt(394))} against ${usd(medAt(394))}).`, alt: 'Bars of the gap between the mean and the median ACME price at 30, 121 and 394 days, rising from under 50 cents to almost 5 dollars.', series: [{ name: 'Mean minus median', tone: 'accent' }], groups: exps.map((d) => ({ label: `${d} days`, values: [meanAt(d) - medAt(d)] })), fmt: 'usd', axisFmt: 'usd0' }
```

## Where N(d₂) comes from

The probability that a call finishes in the money is \(P(S_T > K)\). With the lognormal model and risk-neutral growth \(\mu = r - q\):

\[ P(S_T > K) = P\big(X > \ln(K/S_0)\big) = P\!\left(Z > \frac{\ln(K/S_0) - m}{s}\right) = N\!\left(\frac{m - \ln(K/S_0)}{s}\right), \]

where \(Z\) is standard normal and the last step uses \(P(Z > z) = 1 - N(z) = N(-z)\). Substitute \(m = (r - q - \tfrac12\sigma^2)T\), \(s = \sigma\sqrt T\) and \(-\ln(K/S_0) = \ln(S_0/K)\):

\[ P(S_T > K) = N\!\left(\frac{\ln(S_0/K) + (r - q - \tfrac12\sigma^2)T}{\sigma\sqrt T}\right) = N(d_2) . \]

So \(d_2\) is a z-score: minus the number of standard deviations the log of the strike sits above the median log price. Integrating the lognormal density above $105 for the December 105 call gives {{ pct(lnProb(105, T30), 3) }}; \(N(d_2)\) = {{ pct(p105, 3) }}.

## Pricing by integration, again

Repeat the integral of [the previous Lesson](#advanced-01-integrals), \(e^{-rT}\int_K^\infty (s - K) f(s)\,ds\), with the lognormal density in place of the normal one.

:::example The lognormal integral reproduces Black-Scholes
December expiration, 30 days, 30% volatility, integrating in 0.01-dollar slices:

| Strike | Lognormal integral | Black-Scholes |
|---|---|---|
{{ strikes.map((k) => `| ${k} | ${usd(lnPrice(k, T30), 4)} | ${usd(bsP(k, T30), 4)} |`).join('\n') }}

They agree to four decimals at every strike, including the 115 call that the normal model underpriced. Black-Scholes *is* this integral, done in closed form; [Pricing from first principles](#advanced-02) carries out that integration.

The simulated prices give a third route: average the 394-day 120 call's payoff over the 20,000 simulated prices and discount. The result, {{ usd(mc120) }}, has a standard error of about {{ usd(se120) }} from using only 20,000 prices, so it is within sampling noise of the Black-Scholes {{ usd(bs120) }}. That is Monte Carlo pricing, which desks use for payoffs with no formula.
:::

```figure line
{ caption: `Payoff times density for the December 105 call. The lognormal integrand keeps more area in the right tail; its discounted area is ${usd(lnPrice(105, T30))}, the Black-Scholes price.`, alt: 'Two hump-shaped integrand curves starting at 105 dollars: the lognormal one sits slightly lower near the strike and higher beyond about 115 dollars than the dashed normal one.', x: { min: 103, max: 135, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'num', label: 'Payoff × density', zero: true }, series: [{ name: 'Lognormal', tone: 'call', points: grid(103, 135, 0.25).map((s) => [s, Math.max(s - 105, 0) * lpdf(s, T30)]) }, { name: 'Normal', tone: 'muted', dash: true, points: grid(103, 135, 0.25).map((s) => [s, Math.max(s - 105, 0) * nd30(s)]) }] }
```

:::warning Mean or median for a target
A price target or a "where will it be" number is usually meant as a typical outcome, which is the median, not the mean. Quoting the forward as the level ACME has "even odds" of exceeding in 394 days overstates those odds: the chance is {{ pct(pMean, 1) }}, and the 50% level is the median, {{ usd(med) }}. The gap is the factor \(e^{\sigma^2T/2}\) = {{ num(ratio, 4) }}, and it grows with volatility and time.
:::

## Try it

The pricer's "Prob. finishing ITM" is \(N(d_2)\), the area under the lognormal density above the strike. Start at the 394-day 97 call: the probability is close to 50%, because $97 is close to the median, {{ usd(med) }}. Move the strike to 102, near the mean: the probability drops to about {{ pct(pMean, 0) }}. Then raise volatility and watch the 50% strike fall further below the forward.

```tool pricer
{ S: 100, K: 97, dte: 394, iv: 0.30, r: RATE, q: ACME.q, type: 'call' }
```

:::key
If log returns are normal, prices are lognormal: never negative, skewed right, with the mean above the median. For \(X\) normal with mean \(m\) and standard deviation \(s\), \(E[e^X] = e^{m + s^2/2}\), so a price expected to grow at \(\mu\) has median growth \(\mu - \tfrac12\sigma^2\): the source of the \(-\tfrac12\sigma^2\) in Black-Scholes. \(N(d_2)\) is the lognormal probability of finishing above the strike, and integrating payoff times the lognormal density reproduces the Black-Scholes price.
:::

```quiz
- q: >-
    In the model, which strike gives the ACME 394-day call a 50% probability of finishing in the money?
  choices:
    - >-
      The forward price, {{ usd(mean) }}
    - >-
      The median, about {{ usd(med) }}
    - >-
      Today's price, $100
  answer: 1
  explain: >-
    Half the outcomes lie below the median, \(S_0 e^{(r - q - \sigma^2/2)T}\) = {{ usd(med) }}. The forward is the mean, and the lognormal's long right tail puts the mean above the median, so only {{ pct(pMean, 1) }} of outcomes exceed it. Today's price lies between the two, with a probability of {{ pct(bs.probITM({ S: 100, K: 100, T, r: RATE, q: ACME.q, sigma: sig, type: 'call' }), 1) }}.
- q: >-
    \(X\) is normal with mean 0 and standard deviation 0.5. What is \(E[e^X]\)?
  choices:
    - >-
      1
    - >-
      {{ num(Math.exp(0.125), 4) }}
    - >-
      {{ num(Math.exp(0.5), 4) }}
  answer: 1
  explain: >-
    \(E[e^X] = e^{m + s^2/2} = e^{0 + 0.25/2} = e^{0.125}\) = {{ num(Math.exp(0.125), 4) }}. 1 is \(e^{E[X]}\), the median of \(e^X\), not its mean: the exponential is convex, so its average exceeds its value at the average. \(e^{0.5}\) adds the standard deviation instead of half the variance.
- q: >-
    Why does \(-\tfrac12\sigma^2\) appear in \(d_2\)?
  choices:
    - >-
      It is a correction for the dividend yield
    - >-
      Because the median log price grows at \(r - q - \tfrac12\sigma^2\) when the mean price grows at \(r - q\)
    - >-
      It is the theta of the option
  answer: 1
  explain: >-
    Black-Scholes requires the mean price to grow at \(r - q\). For a lognormal, mean = median × \(e^{\sigma^2T/2}\), so the log price must drift at \(r - q - \tfrac12\sigma^2\), and \(d_2\) is the z-score of the strike against that drift. The dividend yield is already in \(r - q\). Theta is a derivative of the price, not a term in the distribution.
- q: >-
    A colleague prices the December 105 call by integrating payoff times a normal price density and gets {{ usd(nPrice105) }}. Integrating against the lognormal density gives {{ usd(lnPrice(105, T30)) }}. Which matches the Black-Scholes price, and why does the other miss?
  choices:
    - >-
      The lognormal integral; the normal density has too thin a right tail
    - >-
      The normal integral; the lognormal density overweights large rises
    - >-
      Neither; Black-Scholes does not integrate over a distribution
  answer: 0
  explain: >-
    Black-Scholes is the discounted integral of payoff times the lognormal density, so it matches {{ usd(lnPrice(105, T30)) }} to the cent. The normal density is symmetric in dollars and gives large rises too little probability, which shrinks the area for out-of-the-money calls. Black-Scholes does integrate over a distribution; its closed form is that integral done by hand.
```
