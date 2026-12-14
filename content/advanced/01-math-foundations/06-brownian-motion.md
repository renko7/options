---
title: From random walks to Brownian motion
summary: Build Brownian motion as the limit of a random walk with steps of size √dt, state its properties, show numerically that (dW)² behaves like dt, and write geometric Brownian motion as the model for a stock price.
builds_on: [advanced-01-probability, advanced-01-lognormal, core-06-realized-volatility]
---

```calc
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const walk = (n, seed) => sim.randomWalk({ steps: n, size: Math.sqrt(1 / n), seed }).map((w, i) => [i / n, w]);
const bp = (seed, steps = 252) => sim.brownianPath({ T: 1, steps, seed });
const N = 2000;
const idx = [63, 126, 189, 252];
const cols = idx.map(() => []);
for (let s = 1; s <= N; s++) { const p = bp(1000 + s); idx.forEach((t, k) => cols[k].push(p[t].W)); }
const vars = cols.map((c) => statistics.variance(c));
const means = cols.map((c) => statistics.mean(c));
const qv = (n) => { const p = bp(10, n); let q = 0, a = 0, c = 0, d1 = 0; for (let i = 1; i <= n; i++) { const d = p[i].W - p[i - 1].W; q += d * d; a += Math.abs(d); c += d * d * d; d1 += d * (1 / n); } return { q, a, c, d1 }; };
const ns = [10, 100, 1000, 10000];
const tblQ = ns.map((n) => { const r = qv(n); return `| ${int(n)} | ${num(r.q, 4)} | ${num(Math.sqrt(2 / n), 4)} | ${num(r.a, 2)} | ${signed(r.c, 4)} |`; }).join('\n');
const p1000 = bp(10, 1000);
const run = p1000.reduce((acc, pt, i) => { if (i === 0) return [[0, 0]]; const d = pt.W - p1000[i - 1].W; acc.push([pt.t, acc[i - 1][1] + d * d]); return acc; }, []);
const z = sim.normals(99);
const z4 = Array.from({ length: 200000 }, () => z() ** 4).reduce((a, b) => a + b, 0) / 200000;
const mu = 0.08, sig = 0.30;
const g1 = sim.gbmPath({ S0: 100, mu, sigma: sig, T: 1, steps: 252, seed: 1 });
const g2 = sim.gbmPath({ S0: 100, mu, sigma: sig, T: 1, steps: 252, seed: 4 });
const g3 = sim.gbmPath({ S0: 100, mu, sigma: sig, T: 1, steps: 252, seed: 10 });
const rv = statistics.realizedVolZeroMean(g3);
const sdDay = Math.sqrt(1 / 252);
```

The last two Lessons described the stock price at one future date: a lognormal random variable. An option trader needs more than that. A hedge is adjusted along the way, so you need a model of the whole *path* the price takes. This Lesson builds that model from a coin-flipping random walk, arrives at Brownian motion, and finds the strange rule, \((dW)^2 = dt\), that makes calculus on random paths different from the calculus of the first Lesson.

## Random walks

A [[stochastic process]] is a random quantity that evolves over time: one random variable for every moment, like ACME's price at every instant between now and December 18. The simplest is the random walk of [the probability Lesson](#advanced-01-probability): start at zero and, at each tick, step up or down by the same amount with equal probability.

After \(n\) steps of size \(a\), the position is a sum of \(n\) independent steps, each with mean 0 and variance \(a^2\). So the position has mean 0 and variance \(n a^2\).

Now fit the walk into one year and make the ticks faster. With \(n\) ticks a year, each tick lasts \(dt = 1/n\). The step size has to shrink as the ticks get faster, or the walk explodes. The right size makes the variance after one year equal to 1, whatever \(n\) is:

\[ n\,a^2 = 1 \quad\Longrightarrow\quad a = \sqrt{1/n} = \sqrt{dt} . \]

Steps of size \(dt\) would be too small: the variance would be \(n\,dt^2 = dt \to 0\), and the walk would freeze. Steps of a fixed size would be too big: the variance \(n a^2\) would grow without limit. Only steps of size \(\sqrt{dt}\) keep the walk random and finite. The variance at any time \(t\) is then \((t/dt) \times dt = t\).

```figure line
{ caption: 'Random walks over one year with 10, 100 and 1,000 steps of size \\(\\sqrt{dt}\\). As the steps shrink the walk keeps the same overall spread but becomes ever more jagged, approaching Brownian motion.', alt: 'Three random-walk paths over one year: a coarse 10-step staircase, a 100-step path and a fine 1,000-step path that looks like a continuous jagged line.', x: { min: 0, max: 1, fmt: 'num', label: 'Time in years' }, y: { fmt: 'num', label: 'Position', zero: true }, series: [{ name: '10 steps', tone: 'muted', points: walk(10, 3) }, { name: '100 steps', tone: 's3', points: walk(100, 5) }, { name: '1,000 steps', tone: 'accent', points: walk(1000, 8) }] }
```

## Brownian motion

As \(n \to \infty\), the scaled random walk converges to [[Brownian motion]], written \(W_t\) (also called a Wiener process). That the whole path converges, not just its value at each date, is Donsker's theorem, which we state without proof. By the central limit theorem, the position at time \(t\), a sum of many tiny independent steps, becomes exactly normal. Brownian motion is defined by four properties:

1. \(W_0 = 0\).
2. **Normal increments:** for \(s < t\), the change \(W_t - W_s\) is normal with mean 0 and variance \(t - s\).
3. **Independent increments:** changes over non-overlapping intervals are independent. The past tells you nothing about the next move.
4. **Continuous paths:** \(W_t\) has no jumps.

In particular \(W_t\) itself is normal with mean 0 and standard deviation \(\sqrt t\), the square-root-of-time rule again. Over a short interval \(dt\), the increment \(dW = W_{t+dt} - W_t\) is normal with variance \(dt\), so you can write \(dW = \sqrt{dt}\,Z\) with \(Z\) standard normal. Over one trading day, \(dt = 1/252\) and the standard deviation of \(dW\) is {{ num(sdDay, 4) }}.

```figure line
{ caption: 'Two Brownian paths over a year against the one-standard-deviation band \\(\\pm\\sqrt t\\), which holds about 68% of paths at any date; path A spends the second half below it. The band widens fast at first and then more slowly, because spread grows with the square root of time.', alt: 'Two jagged Brownian motion paths starting at zero over one year, with two dashed curves at plus and minus the square root of t; one path ends near plus 1, the other drifts below minus 1.', x: { min: 0, max: 1, fmt: 'num', label: 'Time t in years' }, y: { fmt: 'num', label: 'W(t)', zero: true }, series: [{ name: 'Path A', tone: 'accent', points: bp(3).map((p) => [p.t, p.W]) }, { name: 'Path B', tone: 's3', points: bp(6).map((p) => [p.t, p.W]) }, { name: '+√t', tone: 'muted', dash: true, points: grid(0, 1, 0.01).map((t) => [t, Math.sqrt(t)]) }, { name: '−√t', tone: 'muted', dash: true, points: grid(0, 1, 0.01).map((t) => [t, -Math.sqrt(t)]) }] }
```

:::example The variance of W grows like t
Simulate {{ int(N) }} Brownian paths over one year, each with 252 daily steps, and look across them at four dates:

| Time \(t\) | Mean of \(W_t\) | Variance of \(W_t\) |
|---|---|---|
{{ idx.map((d, k) => `| ${num(d / 252, 2)} | ${signed(means[k], 3)} | ${num(vars[k], 3)} |`).join('\n') }}

The means sit near zero and the variances near \(t\), within the sampling noise of {{ int(N) }} paths.
:::

```figure compare
{ caption: `Variance of W across ${int(N)} simulated paths against elapsed time: ${num(vars[0], 3)} at a quarter year, ${num(vars[3], 3)} at a full year. Variance grows in proportion to time.`, alt: 'Paired bars of simulated variance of W and the value of t at 0.25, 0.5, 0.75 and 1 year; each pair is nearly equal.', series: [{ name: 'Simulated variance', tone: 'accent' }, { name: 't', tone: 'muted' }], groups: idx.map((d, k) => ({ label: `t = ${num(d / 252, 2)}`, values: [vars[k], d / 252] })), fmt: 'num', axisFmt: 'num' }
```

Brownian paths are continuous but nowhere smooth. Over a step \(dt\), the path moves about \(\sqrt{dt}\), so its secant slope is about \(\sqrt{dt}/dt = 1/\sqrt{dt}\), which grows without limit as \(dt \to 0\). The derivative of [the first Lesson](#advanced-01-slopes-and-rates) does not exist anywhere on the path. (This size argument is a heuristic; the full proof that a Brownian path has a derivative at no point is harder, and we take the result on trust.) You cannot write \(dW/dt\); you can only work with the increments \(dW\) themselves, and that changes the rules.

## Why (dW)² behaves like dt

In ordinary calculus, a squared small change is negligible: if \(dx\) is of the order of \(dt\), then \((dx)^2\) is of the order of \(dt^2\), which vanishes next to \(dt\). Brownian increments are much bigger, of the order of \(\sqrt{dt}\), so their squares are of the order of \(dt\): exactly as big as the terms you keep.

More than that, the squares stop being random.

:::derivation The sum of squared increments converges to T
Split \([0, T]\) into \(n\) steps of length \(dt = T/n\). Each increment is \(\Delta W_i = \sqrt{dt}\,Z_i\) with the \(Z_i\) independent standard normals, so \((\Delta W_i)^2 = dt\,Z_i^2\).

*Mean.* \(E[Z^2] = \operatorname{Var}(Z) + (E[Z])^2 = 1\), so \(E[(\Delta W_i)^2] = dt\), and the sum of \(n\) of them has mean \(n\,dt = T\).

*Spread.* For a standard normal, \(E[Z^4] = 3\) (a property of the normal density; 200,000 simulated draws give {{ num(z4, 3) }}). So \(\operatorname{Var}(Z^2) = E[Z^4] - (E[Z^2])^2 = 3 - 1 = 2\), and \(\operatorname{Var}\big((\Delta W_i)^2\big) = 2\,dt^2\). The squares are independent, so their variances add:

\[ \operatorname{Var}\Big(\sum_{i=1}^n (\Delta W_i)^2\Big) = n \cdot 2\,dt^2 = \frac{2T^2}{n} . \]

As \(n \to \infty\) the mean stays at \(T\) and the standard deviation, \(T\sqrt{2/n}\), goes to zero. The sum of squared increments converges to the non-random number \(T\):

\[ \sum_{i=1}^n (\Delta W_i)^2 \;\longrightarrow\; T . \]
:::

Each individual \((\Delta W)^2\) is random, but added up over many steps they behave exactly like \(dt\) added up over the same steps. That is the meaning of the shorthand

\[ (dW)^2 = dt . \]

Higher powers really do vanish: \(\sum |\Delta W|^3\) is of the order of \(n \cdot dt^{3/2} = T\sqrt{dt} \to 0\), and so is \(\sum \Delta W\,dt\). The sum of absolute increments, \(\sum |\Delta W|\), goes the other way: of the order of \(n\sqrt{dt} = \sqrt{nT}\), it grows without limit, another sign of how rough the path is.

:::example Squared increments along one path
Simulate a Brownian path on \([0, 1]\) with \(n\) steps, for larger and larger \(n\) (a new path for each row):

| Steps \(n\) | \(\sum (\Delta W)^2\) | Predicted SD \(\sqrt{2/n}\) | \(\sum \lvert\Delta W\rvert\) | \(\sum (\Delta W)^3\) |
|---|---|---|---|---|
{{ tblQ }}

The sum of squares closes in on 1 at the predicted rate, the sum of cubes on 0, and the sum of absolute values keeps growing.
:::

```figure line
{ caption: `Along one 1,000-step path, the running sum of \\((\\Delta W)^2\\) climbs almost exactly along the line \\(t\\), ending at ${num(run[1000][1], 3)}. The randomness of the individual squares has averaged out.`, alt: 'A slightly wiggly rising line from 0 to about 1.02 over one year, lying close to the dashed straight line y equals t.', x: { min: 0, max: 1, fmt: 'num', label: 'Time t in years' }, y: { fmt: 'num', label: 'Running sum of (ΔW)²', zero: true }, series: [{ name: 'Sum of (ΔW)²', tone: 'accent', points: run.filter((_, i) => i % 5 === 0) }, { name: 't', tone: 'muted', dash: true, points: [[0, 0], [1, 1]] }] }
```

:::practice Realized variance is a sum of squared returns
Traders measure [[realized volatility]] the same way: add up squared daily log returns and annualize. For a stock driven by Brownian motion with volatility \(\sigma\), the squared log returns add up to about \(\sigma^2 T\), just as the squared increments of \(W\) add up to \(T\). On a simulated year of ACME with \(\sigma = 30\%\), the square root of 252 times the average squared daily log return is {{ pct(rv, 1) }}, close to the 30% the path was built with; a single year of data cannot pin it down more tightly. [Delta hedging and gamma scalping](#advanced-05) shows why a hedged option's P&L depends on exactly this sum, the [[realized variance]].
:::

## Geometric Brownian motion

Brownian motion itself is a poor model for a price: it can go negative and its moves do not scale with the price level. The model Black-Scholes uses applies Brownian motion to *percentage* changes. Over a short interval \(dt\), the stock's return is a small predictable drift plus a random shock:

\[ \frac{dS}{S} = \mu\,dt + \sigma\,dW \qquad\text{or}\qquad dS = \mu S\,dt + \sigma S\,dW . \]

This is [[geometric Brownian motion]]. Here \(\mu\) is the expected rate of return (the drift) and \(\sigma\) the volatility. Read it as a recipe: over one tick, multiply the price by \(1 + \mu\,dt + \sigma\sqrt{dt}\,Z\). The drift term is of the order of \(dt\) and the shock of the order of \(\sqrt{dt}\), so over a single day the randomness dwarfs the drift: with \(\mu = 8\%\) and \(\sigma = 30\%\), one day's drift is {{ pct(mu / 252, 3) }} and one day's standard deviation {{ pct(sig * sdDay, 2) }}.

The solution of this equation, proved in [the next Lesson](#advanced-01-ito) with Itô's lemma, is

\[ S_t = S_0 \exp\!\left(\left(\mu - \tfrac12\sigma^2\right)t + \sigma W_t\right) . \]

Since \(W_t\) is normal with variance \(t\), \(\ln(S_t/S_0)\) is normal with mean \((\mu - \tfrac12\sigma^2)t\) and standard deviation \(\sigma\sqrt t\): exactly the lognormal distribution of [the previous Lesson](#advanced-01-lognormal), with its median growing at \(\mu - \tfrac12\sigma^2\) and its mean at \(\mu\). The path model and the one-date model agree.

```figure line
{ caption: `Two simulated one-year ACME paths under geometric Brownian motion with an 8% drift and 30% volatility, ending at ${usd(g1[252])} and ${usd(g2[252])}. The mean path grows to ${usd(100 * Math.exp(mu))}, the median only to ${usd(100 * Math.exp(mu - sig * sig / 2))}.`, alt: 'Two jagged price paths over one trading year starting at 100 dollars, one rising and one falling, with a smooth dashed mean curve and a lower smooth median curve.', x: { min: 0, max: 252, fmt: 'num0', label: 'Trading day' }, y: { fmt: 'usd0', label: 'ACME price' }, series: [{ name: 'Path A', tone: 'accent', points: g1.map((p, i) => [i, p]) }, { name: 'Path B', tone: 's3', points: g2.map((p, i) => [i, p]) }, { name: 'Mean', tone: 'muted', dash: true, points: grid(0, 252, 4).map((i) => [i, 100 * Math.exp(mu * i / 252)]) }, { name: 'Median', flat: true, tone: 'ink', dash: true, points: grid(0, 252, 4).map((i) => [i, 100 * Math.exp((mu - sig * sig / 2) * i / 252)]) }] }
```

```figure flow
{ caption: 'The chain of models in this Lesson: shrink a random walk\'s steps to \\(\\sqrt{dt}\\) to get Brownian motion, then drive percentage price changes with it to get geometric Brownian motion, whose price at any date is lognormal.', alt: 'Four boxes in a row: random walk, Brownian motion, geometric Brownian motion, lognormal price at T.', steps: [{ label: 'Random walk', sub: '±a each tick', tone: 'muted' }, { label: 'Brownian motion', sub: 'Var W(t) = t', tone: 'accent' }, { label: 'Geometric BM', sub: 'dS = μS dt + σS dW', tone: 's3' }, { label: 'Lognormal S(T)', sub: 'median grows at μ − σ²/2', tone: 'call' }], edges: ['a = √dt', 'returns', 'at T'] }
```

Real stocks depart from geometric Brownian motion in the ways [the probability Lesson](#advanced-01-probability) listed: they jump, and their volatility changes over time. Geometric Brownian motion is still the reference model every desk starts from, and its departures are measured against it.

:::key
Brownian motion \(W_t\) is the limit of a random walk with steps of size \(\sqrt{dt}\): continuous, with independent normal increments of variance equal to elapsed time, and nowhere differentiable. Because increments are of size \(\sqrt{dt}\), their squares add up to elapsed time exactly: \((dW)^2 = dt\), while \(dt\,dW\) and \((dt)^2\) vanish. Geometric Brownian motion, \(dS = \mu S\,dt + \sigma S\,dW\), is the stock model behind Black-Scholes, and its price at any date is lognormal.
:::

```quiz
- q: >-
    A random walk over one year has \(n\) steps. Which step size keeps the variance at the end of the year equal to 1 as \(n\) grows?
  choices:
    - >-
      \(1/n\)
    - >-
      \(1/\sqrt n\)
    - >-
      1
  answer: 1
  explain: >-
    The variance after \(n\) independent steps of size \(a\) is \(n a^2\), which equals 1 when \(a = 1/\sqrt n = \sqrt{dt}\). Steps of \(1/n\) give a variance of \(1/n\), which vanishes: the walk freezes. Steps of size 1 give a variance of \(n\), which explodes.
- q: >-
    \(W\) is a Brownian motion. What is the standard deviation of \(W_{0.75} - W_{0.5}\)?
  choices:
    - >-
      0.25
    - >-
      0.5
    - >-
      {{ num(Math.sqrt(0.75) - Math.sqrt(0.5), 3) }}
  answer: 1
  explain: >-
    The increment over an interval of length \(0.75 - 0.5 = 0.25\) is normal with variance 0.25, so its standard deviation is \(\sqrt{0.25} = 0.5\). 0.25 is the variance, not the standard deviation. Subtracting \(\sqrt{0.5}\) from \(\sqrt{0.75}\) treats standard deviations as if they added across time; it is variances that add.
- q: >-
    Over a year split into \(n\) equal steps, what happens to \(\sum (\Delta W)^2\) as \(n\) grows large?
  choices:
    - >-
      It goes to zero, because each square is tiny
    - >-
      It settles at 1, the length of the interval
    - >-
      It grows without limit, because the path is so rough
  answer: 1
  explain: >-
    Each square has mean \(dt\) and the \(n\) of them add to a mean of \(n\,dt = 1\), while the standard deviation of the sum, \(\sqrt{2/n}\), goes to zero; that is \((dW)^2 = dt\). The squares are tiny but there are many of them, so they do not vanish. It is \(\sum |\Delta W|\), not the sum of squares, that grows without limit.
- q: >-
    Under geometric Brownian motion with \(\mu = 8\%\) and \(\sigma = 30\%\), which term dominates ACME's move over a single trading day?
  choices:
    - >-
      The drift, \(\mu\,dt\) = {{ pct(mu / 252, 3) }}
    - >-
      The random shock, with standard deviation \(\sigma\sqrt{dt}\) = {{ pct(sig * sdDay, 2) }}
    - >-
      They are about equal
  answer: 1
  explain: >-
    The drift is of the order of \(dt\) and the shock of the order of \(\sqrt{dt}\), which is much larger when \(dt\) is small: {{ pct(sig * sdDay, 2) }} against {{ pct(mu / 252, 3) }}, about {{ int(sig * sdDay / (mu / 252)) }} times bigger. That is why a stock's expected return is almost invisible in daily data, and why hedgers care about volatility far more than drift.
```
