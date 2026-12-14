---
title: Random variables, volatility and the normal distribution
summary: Compute expected values, variances and standard deviations, scale volatility with the square root of time, read z-scores with N(x), and explain why sums of many returns look normal.
builds_on: [advanced-01-exp-and-log, core-06-iv-rank-and-expected-move, core-04-black-scholes, core-06-realized-volatility]
---

```calc
const outs = [{ s: 88, p: 0.25 }, { s: 100, p: 0.5 }, { s: 112, p: 0.25 }];
const ev = outs.reduce((a, o) => a + o.p * o.s, 0);
const pay = (s) => Math.max(s - 105, 0);
const evPay = outs.reduce((a, o) => a + o.p * pay(o.s), 0);
const vr = outs.reduce((a, o) => a + o.p * (o.s - ev) ** 2, 0);
const sdv = Math.sqrt(vr);
const sDay = 0.30 / Math.sqrt(252);
const horizons = [{ l: '1 day', n: 1 }, { l: '1 week', n: 5 }, { l: '1 month', n: 21 }, { l: '1 quarter', n: 63 }, { l: '1 year', n: 252 }];
const long = sim.gbmPath({ S0: 100, mu: 0, sigma: 0.30, T: 20, steps: 5040, seed: 11 });
const lr = statistics.logReturns(long);
const sdD = statistics.stdev(lr);
const annV = statistics.annualizedVol(long);
const months = Array.from({ length: 240 }, (_, i) => lr.slice(i * 21, (i + 1) * 21).reduce((a, b) => a + b, 0));
const sdM = statistics.stdev(months);
const lr4 = Math.log(0.96);
const z4 = lr4 / sDay;
const p4 = normal.cdf(z4);
const w1 = normal.cdf(1) - normal.cdf(-1), w2 = normal.cdf(2) - normal.cdf(-2), w3 = normal.cdf(3) - normal.cdf(-3);
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const finals = Array.from({ length: 4000 }, (_, i) => sim.randomWalk({ steps: 100, seed: i + 1 })[100]);
const hist = statistics.histogram(finals, -43, 45, 22);
const step = hist.flatMap((b) => [[b.from, b.count / (4000 * 4)], [b.to, b.count / (4000 * 4)]]);
const sdW = statistics.stdev(finals);
const atm = (d) => bs.price({ S: 100, K: 100, T: d / 365, r: RATE, q: ACME.q, sigma: 0.30, type: 'call' });
const qd = 0.015;
```

Black-Scholes answers one question: what is an option's payoff worth on average, across everything the stock might do? To ask that question precisely you need the vocabulary of probability: random variables, expected values, variances, and the normal distribution that sits inside \(N(d_1)\) and \(N(d_2)\). This Lesson builds that vocabulary on ACME and ends with the reason the normal distribution shows up in markets at all.

## Random variables and expected value

A [[random variable]] is a number you will not know until something happens: ACME's closing price after its January earnings report, tomorrow's return, an option's payoff at expiration. You describe it by listing what it can be and how likely each value is.

Suppose, to keep the arithmetic visible, that ACME can finish the January expiration at only three prices: $88 with probability 25%, $100 with 50%, $112 with 25%. The [[expected value]] is the probability-weighted average:

\[ E[S] = 0.25 \times 88 + 0.50 \times 100 + 0.25 \times 112 = {{ num(ev, 2) }} . \]

It is the average you would see over many repetitions, not a value you expect on any one day. Expected value is *linear*: \(E[aX + b] = a\,E[X] + b\), and \(E[X + Y] = E[X] + E[Y]\) for any two random variables. But it does not pass through a curved function. The January 105 call pays \(\max(S - 105, 0)\): nothing at $88 or $100, $7 at $112. Its expected payoff is \(0.25 \times 7\) = {{ usd(evPay) }}, while the payoff *at* the expected price, \(\max(100 - 105, 0)\), is zero.

```figure compare
{ caption: `ACME averages ${usd(ev)} across the three outcomes, where the 105 call pays nothing; yet the call's expected payoff is ${usd(evPay)}, all of it from the $112 outcome.`, alt: 'Bars of the January 105 call payoff for ACME at 88, 100 and 112 dollars, with probabilities 25%, 50% and 25%: zero, zero and seven dollars.', series: [{ name: '105 call payoff', tone: 'call' }], groups: outs.map((o) => ({ label: `$${o.s} (${pct(o.p, 0)})`, values: [pay(o.s)] })), fmt: 'usd', axisFmt: 'usd0' }
```

This is a general fact about convex functions, called Jensen's inequality: if \(f\) curves upward, \(E[f(X)] \ge f(E[X])\). The option payoff is convex, so uncertainty itself has value to its holder, which is why an at-the-money option costs money even when the expected stock price equals the strike. It is the probabilistic face of the gamma you met in [the first Lesson](#advanced-01-slopes-and-rates).

## Variance and standard deviation

The expected value says where the outcomes centre; the [[variance]] says how far they spread. It is the expected squared distance from the mean, with \(\mu = E[X]\):

\[ \operatorname{Var}(X) = E\big[(X - \mu)^2\big] . \]

For the three-outcome ACME, \(\operatorname{Var}(S) = 0.25 \times (88 - 100)^2 + 0.5 \times 0 + 0.25 \times (112 - 100)^2\) = {{ num(vr, 0) }} squared dollars. Squared dollars mean nothing to a trader, so take the square root: the [[standard deviation]] is {{ usd(sdv) }}, back in dollars. Given a sample of data rather than known probabilities, you average the squared deviations over \(n - 1\) instead of \(n\) (one degree of freedom is used up estimating the mean). The difference is negligible for a year of daily returns.

[[Volatility]] is a standard deviation: \(\sigma\) is the standard deviation of a year's log return. ACME's 30% means a typical year's log return lies about 0.30 either side of its average.

## Uncertainty grows with the square root of time

How does one day's uncertainty become a year's? Log returns add across days, as [the previous Lesson](#advanced-01-exp-and-log) showed. The key step is what happens to the variance of a sum.

:::derivation Variances of independent returns add
Let \(X\) and \(Y\) be two random variables with means \(\mu_X, \mu_Y\). The sum has mean \(\mu_X + \mu_Y\), so

\[ \operatorname{Var}(X + Y) = E\big[\big((X - \mu_X) + (Y - \mu_Y)\big)^2\big] . \]

Expand the square and use linearity of \(E\):

\[ \operatorname{Var}(X + Y) = E\big[(X - \mu_X)^2\big] + E\big[(Y - \mu_Y)^2\big] + 2\,E\big[(X - \mu_X)(Y - \mu_Y)\big] . \]

The last term is twice the *covariance*. If \(X\) and \(Y\) are independent (knowing one tells you nothing about the other), the expected product of their deviations is the product of their expected deviations, \(E[X - \mu_X]\,E[Y - \mu_Y] = 0 \times 0\), so the covariance vanishes:

\[ \operatorname{Var}(X + Y) = \operatorname{Var}(X) + \operatorname{Var}(Y) . \]

Apply this to \(n\) independent daily log returns, each with standard deviation \(s\). The \(n\)-day log return is their sum, so its variance is \(n s^2\) and its standard deviation is

\[ s\sqrt{n} . \]
:::

Variance grows in proportion to time; standard deviation grows with its square root. Four times the horizon doubles the uncertainty. Markets measure \(n\) in *trading* days, because prices move when the exchange is open: a weekend carries far less variance than three trading days. With 252 trading days in a year, an annual volatility \(\sigma\) and a daily standard deviation \(s\) are linked by

\[ \sigma = s\sqrt{252}, \qquad s = \frac{\sigma}{\sqrt{252} } . \]

For ACME, \(s\) = 30% / \(\sqrt{252}\) = {{ pct(sDay, 2) }}: a one-standard-deviation day moves ACME about {{ usd(100 * sDay) }}. The common mistake is to multiply or divide by 252 itself. That treats standard deviations as if they added, and it turns a {{ pct(sDay, 2) }} day into a {{ pct(sDay * 252, 0) }} year.

```figure compare
{ caption: `One standard deviation of ACME's log return at 30% volatility: ${pct(sDay, 2)} over a day, ${pct(sDay * Math.sqrt(21), 2)} over a month of 21 trading days, 30% over a year. A year is 252 trading days but only ${num(Math.sqrt(252), 1)} times as uncertain as one day.`, alt: 'Bars of one-standard-deviation log returns for a day, week, month, quarter and year, rising like a square root from about 1.9% to 30%.', series: [{ name: 'One standard deviation', tone: 'accent' }], groups: horizons.map((h) => ({ label: h.l, values: [sDay * Math.sqrt(h.n)] })), fmt: 'pct1', axisFmt: 'pct' }
```

:::example Measuring ACME's volatility from twenty simulated years
Take 5,040 daily closes (20 years) from a simulated ACME path with 30% volatility. The standard deviation of the daily log returns is {{ pct(sdD, 3) }}. Times \(\sqrt{252}\), that is {{ pct(annV, 2) }} a year, the volatility the path was built with.

Now add the daily returns into 240 non-overlapping 21-day months. Their standard deviation is {{ pct(sdM, 2) }}, against the \(\sqrt{n}\) prediction of {{ pct(sDay, 2) }} \(\times \sqrt{21}\) = {{ pct(sDay * Math.sqrt(21), 2) }}. The gap is sampling noise: 240 months do not pin a standard deviation down closer than a few tenths of a percent.

Calendar-day option models, and the [[expected move]] traders quote from them, use \(T\) in years of 365 days, so 30 days to expiration is \(T = 30/365\) and the 30-day standard deviation is \(0.30\sqrt{30/365}\) = {{ pct(0.30 * Math.sqrt(30 / 365), 2) }}, close to the trading-day figure. Be consistent within a calculation; the problems start when one is mixed with the other.
:::

## The normal distribution

Many random variables in finance have a [[normal distribution]], the bell curve. A *continuous* random variable can take any value in a range, so instead of a probability for each value it has a *density*: a curve whose area over an interval is the probability of landing in that interval. The total area under a density is 1. The *standard normal* has mean 0, standard deviation 1 and density

\[ n(x) = \frac{1}{\sqrt{2\pi} }\,e^{-x^2/2} . \]

The factor \(1/\sqrt{2\pi}\) is what makes the total area exactly 1. A normal variable with mean \(\mu\) and standard deviation \(\sigma\) is \(X = \mu + \sigma Z\), where \(Z\) is standard normal. Turning it back,

\[ z = \frac{x - \mu}{\sigma} \]

is the *z-score* of a value \(x\): how many standard deviations it lies from the mean. Every normal question becomes a standard normal question through the z-score.

```figure line
{ caption: `The standard normal density. ${pct(w1, 1)} of the area lies within one standard deviation of the mean, ${pct(w2, 1)} within two and ${pct(w3, 1)} within three.`, alt: 'Bell-shaped standard normal density from minus 4 to plus 4, with vertical marks at minus 2, minus 1, plus 1 and plus 2.', x: { min: -4, max: 4, fmt: 'num0', label: 'z (standard deviations from the mean)' }, y: { fmt: 'num', label: 'Density', min: 0 }, series: [{ name: 'n(z)', tone: 'accent', points: grid(-4, 4, 0.05).map((z) => [z, normal.pdf(z)]) }], marks: [{ x: -2, label: '−2σ' }, { x: -1, label: '−1σ' }, { x: 1, label: '+1σ' }, { x: 2, label: '+2σ' }] }
```

The cumulative distribution \(N(x)\) is the area under \(n\) to the left of \(x\): the probability that a standard normal value comes out below \(x\). It rises from 0 to 1, passes 0.5 at zero, and by symmetry \(N(-x) = 1 - N(x)\). This is the \(N\) in Black-Scholes.

:::example How rare is a 4% down day?
ACME closes down 4% in a day. The log return is \(\ln 0.96\) = {{ num(lr4, 4) }}. With a daily standard deviation of {{ pct(sDay, 2) }} and a mean of about zero, the z-score is

\[ z = \frac{ {{ num(lr4, 4) }} }{ {{ num(sDay, 4) }} } = {{ num(z4, 2) }} . \]

\(N({{ num(z4, 2) }})\) = {{ pct(p4, 2) }}, so a normal model expects a day this bad about {{ num(p4 * 252, 1) }} times in a 252-day year.
:::

```figure line
{ caption: `\\(N(z)\\) is the area to the left of \\(z\\). At ${num(z4, 2)}, the z-score of a 4% down day for ACME, it is ${pct(p4, 2)}.`, alt: 'The S-shaped standard normal cumulative distribution from minus 4 to plus 4, passing 0.5 at zero, with a dot at z equal to minus 2.16.', x: { min: -4, max: 4, fmt: 'num0', label: 'z' }, y: { fmt: 'num', label: 'N(z)', min: 0, max: 1 }, series: [{ name: 'N(z)', tone: 'accent', points: grid(-4, 4, 0.05).map((z) => [z, normal.cdf(z)]) }], dots: [{ x: z4, y: p4, label: `N(${num(z4, 2)}) = ${num(p4, 4)}`, tone: 'loss', anchor: 'end' }, { x: 0, y: 0.5, label: 'N(0) = 0.5', tone: 'ink', anchor: 'end' }] }
```

:::warning Real returns have fatter tails
Real stocks have more 4% days than the normal distribution predicts, and far more 10% days: earnings, news and market-wide panics produce moves a bell curve treats as nearly impossible. The normal model is a good description of the middle of the distribution and a poor one of the tails. That gap is one reason out-of-the-money puts trade at higher implied volatilities than at-the-money options ([the volatility surface](#advanced-04)).
:::

## Why sums look normal: the central limit theorem

Why should returns be anywhere near normal? The [[central limit theorem]] says that the sum of many independent random effects, none of which dominates, is approximately normal *whatever the shape of the individual effects*. Precisely: if \(X_1, \dots, X_n\) are independent and all have the same distribution, with mean \(\mu\) and a finite standard deviation \(s\), the z-score of their sum,

\[ \frac{X_1 + \cdots + X_n - n\mu}{s\sqrt n} , \]

has a distribution that approaches the standard normal as \(n\) grows. Notice the \(s\sqrt{n}\): the same square-root scaling as above.

:::example A hundred coin flips
Each step of a random walk is +1 or −1 with equal probability: two values, nothing like a bell. Its mean is 0 and its variance is \(\tfrac12(1)^2 + \tfrac12(-1)^2 = 1\). Add 100 steps and the theorem predicts a normal with mean 0 and standard deviation \(\sqrt{100} = 10\).

Across 4,000 simulated walks, the final positions average {{ signed(statistics.mean(finals), 2) }} with a standard deviation of {{ num(sdW, 2) }}, against the predicted 0 and 10, and their histogram has the bell shape.
:::

```figure line
{ caption: `Where 4,000 hundred-step coin-flip walks end: the histogram follows a normal curve with standard deviation 10, though every single step was just +1 or −1. The sample standard deviation is ${num(sdW, 2)}.`, alt: 'A step-shaped histogram of final positions from minus 40 to plus 40, peaked at zero, with a smooth normal density curve of standard deviation 10 lying along its top.', x: { min: -42, max: 42, fmt: 'num0', label: 'Final position after 100 steps' }, y: { fmt: 'num', label: 'Density', min: 0 }, series: [{ name: 'Simulated walks', tone: 's3', points: step }, { name: 'Normal, SD 10', tone: 'accent', points: grid(-42, 42, 0.5).map((x) => [x, normal.pdf(x / 10) / 10]) }] }
```

A stock's log return over a month is the sum of its daily log returns, and each daily return is itself the sum of thousands of trades. So the theorem suggests monthly log returns are roughly normal, and that the price, the exponential of a sum, is *lognormal*. That is the model behind Black-Scholes, built in [the lognormal Lesson](#advanced-01-lognormal). The theorem's conditions also tell you where it fails: returns are not quite independent (volatility comes in clusters), and a single jump on earnings is not a small effect.

## Try it

Square-root scaling shows up directly in option prices. An at-the-money option's value is roughly proportional to the standard deviation of the stock over its life, so it grows with \(\sqrt{T}\). In the pricer, the 30-day 100 call is worth {{ usd(atm(30)) }}. Set days to expiration to 120, four times as long: the price is {{ usd(atm(120)) }}, close to double, not quadruple. Try 60 days ({{ usd(atm(60)) }}, about \(\sqrt 2\) times), then halve and double the volatility and see the price scale almost in proportion.

```tool pricer
{ S: 100, K: 100, dte: 30, iv: 0.30, r: RATE, q: ACME.q, type: 'call' }
```

:::key
The expected value of a random variable is its probability-weighted average; for a convex payoff, \(E[f(X)] \ge f(E[X])\), which is why uncertainty has value to an option holder. Variances of independent returns add, so standard deviation grows with \(\sqrt{T}\): annual volatility is daily standard deviation times \(\sqrt{252}\), never times 252. A z-score turns any normal question into \(N(z)\), and the central limit theorem explains why sums of many returns look normal.
:::

```quiz
- q: >-
    A stock's daily log returns have a standard deviation of {{ pct(qd, 1) }}. What is its annualized volatility?
  choices:
    - >-
      {{ pct(qd * 252, 0) }}
    - >-
      {{ pct(qd * Math.sqrt(252), 1) }}
    - >-
      {{ pct(qd * Math.sqrt(365), 1) }}
  answer: 1
  explain: >-
    Variances of independent daily returns add, so the variance of a year is 252 times the daily variance and the standard deviation is \(\sqrt{252}\) times the daily one: {{ pct(qd, 1) }} × {{ num(Math.sqrt(252), 2) }} = {{ pct(qd * Math.sqrt(252), 1) }}. Multiplying by 252 adds standard deviations as if they were variances, giving an absurd {{ pct(qd * 252, 0) }}. Using \(\sqrt{365}\) counts weekends and holidays as full trading days when the returns were measured over trading days, overstating volatility.
- q: >-
    In the three-outcome example, what is the January 105 call's expected payoff, and what is its payoff at ACME's expected price?
  choices:
    - >-
      Both {{ usd(0) }}
    - >-
      {{ usd(evPay) }} and {{ usd(0) }}
    - >-
      Both {{ usd(evPay) }}
  answer: 1
  explain: >-
    The expected payoff weights each outcome's payoff: \(0.25 \times 0 + 0.5 \times 0 + 0.25 \times 7\) = {{ usd(evPay) }}. The expected price is {{ usd(ev) }}, where the call pays nothing. They differ because the payoff is convex; Jensen's inequality says the expected payoff is at least the payoff at the expected price, and the gap is the value of uncertainty to the holder.
- q: >-
    ACME's daily standard deviation is {{ pct(sDay, 2) }}. Assuming independent days, what is the standard deviation of its log return over 4 trading days?
  choices:
    - >-
      {{ pct(sDay * 2, 2) }}
    - >-
      {{ pct(sDay * 4, 2) }}
    - >-
      {{ pct(sDay, 2) }}
  answer: 0
  explain: >-
    The 4-day variance is 4 times the daily variance, so the standard deviation is \(\sqrt 4 = 2\) times the daily one: {{ pct(sDay * 2, 2) }}. Multiplying by 4 adds standard deviations, which only happens if the four days always move together. Leaving it unchanged ignores that more days mean more room to move.
- q: >-
    A trader says ACME's 4% down day was a "one-in-a-hundred-years" event. Using the normal model with ACME's {{ pct(sDay, 2) }} daily standard deviation, how often should such a day occur?
  choices:
    - >-
      Roughly {{ num(p4 * 252, 0) }} times a year
    - >-
      Once in a hundred years
    - >-
      Never; it is more than three standard deviations away
  answer: 0
  explain: >-
    The z-score is {{ num(z4, 2) }} and \(N({{ num(z4, 2) }})\) = {{ pct(p4, 2) }}, so about {{ num(p4 * 252, 1) }} days in a 252-day year. A 4% day is only about two standard deviations, not three; it feels rare to someone thinking in simple percentages rather than in units of the stock's own volatility. Real stocks have such days even more often than the normal model says.
```
