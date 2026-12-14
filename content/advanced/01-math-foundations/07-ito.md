---
title: Itô's lemma
summary: Derive Itô's lemma from a second-order Taylor expansion with (dW)² = dt, use it to get the −σ²/2 drift of ln S, and apply it to an option's value to find the ½σ²S²Γ term that the Black-Scholes equation is built on.
builds_on: [advanced-01-brownian-motion, advanced-01-slopes-and-rates, advanced-01-lognormal, core-05-gamma]
---

```calc
const p = sim.brownianPath({ T: 1, steps: 1000, seed: 10 });
const ws = [[0, 0, 0]];
for (let i = 1; i <= 1000; i++) { const dW = p[i].W - p[i - 1].W; const prev = ws[i - 1]; ws.push([p[i].t, prev[1] + 2 * p[i - 1].W * dW, p[i].W ** 2]); }
const wEnd = ws[1000];
const every = (arr, k) => arr.filter((_, i) => i % k === 0);
const dt1 = 1 / 365;
const mu = 0.08, sig = 0.30;
const zz = sim.normals(25);
const nP = 10000;
let sumLn = 0, sumS = 0;
for (let k = 0; k < nP; k++) { let s = 1; for (let i = 0; i < 252; i++) s *= 1 + mu / 252 + sig * Math.sqrt(1 / 252) * zz(); sumLn += Math.log(s); sumS += s; }
const avgLn = sumLn / nP, avgS = sumS / nP;
const T = 30 / 365;
const o = { S: 100, K: 100, T, r: RATE, q: ACME.q, sigma: sig, type: 'call' };
const g = bs.greeks(o);
const thA = g.annual.theta;
const gamA = 0.5 * sig * sig * 100 * 100 * g.gamma;
const muA = mu * 100 * g.delta;
const itoDrift = (thA + muA + gamA) * dt1;
const eDV = (() => { const h = 0.001; let e = 0; for (let z = -8; z < 8; z += h) { const m = z + h / 2; const S1 = 100 * Math.exp((mu - sig * sig / 2) * dt1 + sig * Math.sqrt(dt1) * m); e += (bs.price({ ...o, S: S1, T: T - dt1 }) - g.price) * normal.pdf(m) * h; } return e; })();
const pde = RATE * (g.price - g.delta * 100) + ACME.q * 100 * g.delta;
const be = 100 * sig * Math.sqrt(dt1);
const hedged = (dS) => bs.price({ ...o, S: 100 + dS, T: T - dt1 }) - g.price - g.delta * dS;
const itoHedged = (dS) => 0.5 * g.gamma * dS * dS + g.theta;
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const sizes = [['\\(dt\\)', dt1], ['\\(dW\\) (one standard deviation)', Math.sqrt(dt1)], ['\\((dW)^2\\), on average', dt1], ['\\(dt\\,dW\\)', dt1 * Math.sqrt(dt1)], ['\\((dt)^2\\)', dt1 * dt1]];
const hp3 = 0.5 * g.gamma * (9 - be * be);
const beIto = Math.sqrt(-2 * g.theta / g.gamma);
const hs = (rv) => { const Th = 30 / 365, path = sim.gbmPath({ S0: 100, sigma: rv, T: Th, steps: 120, seed: 19 }); return sim.deltaHedge({ path, K: 100, T: Th, r: 0, q: 0, iv: 0.30, type: 'call', qty: 100, hedgeEvery: 4 }).pnl; };
```

Ordinary calculus has a chain rule: if \(x\) changes by \(dx\), then \(f(x)\) changes by \(f'(x)\,dx\). On a Brownian path that rule gives wrong answers, because the path is too rough for its second-order terms to vanish. Itô's lemma is the corrected chain rule. It is the single most important result in option-pricing mathematics: applied to \(\ln S\), it produces the \(-\tfrac12\sigma^2\) you met in [the lognormal Lesson](#advanced-01-lognormal); applied to an option's value, it produces the \(\tfrac12\sigma^2S^2\Gamma\) term on which the Black-Scholes equation is built.

## The ordinary chain rule fails

Take \(f(W) = W^2\) with \(W\) a Brownian motion. The ordinary chain rule says \(d(W^2) = 2W\,dW\). Add that up along a path from 0 to \(T\), as a sum of \(2W\,\Delta W\) over small steps, and you should get \(W_T^2\).

You do not. The exact algebra of one step shows why. With \(W_{i}\) the value at the start of step \(i\) and \(\Delta W_i\) its increment,

\[ W_{i+1}^2 - W_i^2 = (W_i + \Delta W_i)^2 - W_i^2 = 2W_i\,\Delta W_i + (\Delta W_i)^2 . \]

Summing over all steps, the left side telescopes to \(W_T^2\), so

\[ W_T^2 = \sum 2W_i\,\Delta W_i + \sum (\Delta W_i)^2 . \]

In ordinary calculus the last sum would vanish. Here, as [the previous Lesson](#advanced-01-brownian-motion) showed, it converges to \(T\). The correct rule is

\[ d(W^2) = 2W\,dW + dt . \]

```figure line
{ caption: `Along one 1,000-step Brownian path, \\(W_t^2\\) and the chain-rule sum \\(\\sum 2W\\,\\Delta W\\) drift apart, and the gap grows like \\(t\\). At \\(t = 1\\): \\(W^2\\) = ${num(wEnd[2], 3)}, the sum is ${num(wEnd[1], 3)}, the gap ${num(wEnd[2] - wEnd[1], 3)}.`, alt: 'Over one year, W squared wanders near zero, the sum of 2W delta W falls to about minus 0.96, and their difference rises steadily along the dashed line t to about 1.02.', x: { min: 0, max: 1, fmt: 'num', label: 'Time t in years' }, y: { fmt: 'num', label: 'Value', zero: true }, series: [{ name: 'W²', tone: 'accent', points: every(ws, 5).map((w) => [w[0], w[2]]) }, { name: 'Σ 2W ΔW', tone: 's3', points: every(ws, 5).map((w) => [w[0], w[1]]) }, { name: 'Gap', tone: 's4', points: every(ws, 5).map((w) => [w[0], w[2] - w[1]]) }, { name: 't', tone: 'muted', dash: true, points: [[0, 0], [1, 1]] }] }
```

The extra \(dt\) is not a curiosity. Take expectations: \(E[2W\,dW] = 0\), because the next increment is independent of where \(W\) is now and has mean zero. Without the \(dt\), \(E[W_T^2]\) would be 0; with it, \(E[W_T^2] = T\), the variance of \(W_T\), as it must be.

## The derivation

Let \(X_t\) be a process that moves by

\[ dX = a\,dt + b\,dW \]

over each short interval, where \(a\) (the drift) and \(b\) (the volatility) may depend on \(X\) and \(t\). Geometric Brownian motion is the case \(X = S\), \(a = \mu S\), \(b = \sigma S\). Let \(f(t, x)\) be a smooth function, such as an option's value as a function of time and the stock price. Write \(f_t = \partial f/\partial t\), \(f_x = \partial f/\partial x\), \(f_{xx} = \partial^2 f/\partial x^2\), and so on.

:::derivation Itô's lemma
**Assumption.** \(f\) has continuous second partial derivatives, and \(X\) follows \(dX = a\,dt + b\,dW\) with \(W\) a Brownian motion.

**Step 1: a second-order Taylor expansion in two variables.** [The first Lesson](#advanced-01-slopes-and-rates) gave the one-variable version, \(f(x + h) \approx f(x) + f'(x)h + \tfrac12 f''(x)h^2\). Apply it in \(x\) with \(t + dt\) held fixed:

\[ f(t + dt, x + dX) \approx f(t + dt, x) + f_x(t + dt, x)\,dX + \tfrac12 f_{xx}(t + dt, x)\,(dX)^2 . \]

Now expand each piece in \(t\): \(f(t + dt, x) \approx f + f_t\,dt + \tfrac12 f_{tt}\,dt^2\), \(f_x(t + dt, x) \approx f_x + f_{xt}\,dt\), and \(f_{xx}(t + dt, x) \approx f_{xx}\) plus terms that only produce third-order products. Collecting, with every derivative evaluated at \((t, x)\):

\[ df \approx f_t\,dt + f_x\,dX + \tfrac12 f_{xx}\,(dX)^2 + f_{xt}\,dt\,dX + \tfrac12 f_{tt}\,dt^2 . \]

**Step 2: the size of each product.** Substitute \(dX = a\,dt + b\,dW\):

\[ (dX)^2 = a^2\,dt^2 + 2ab\,dt\,dW + b^2\,(dW)^2, \qquad dt\,dX = a\,dt^2 + b\,dt\,dW . \]

Over a short interval, \(dW\) is of the order of \(\sqrt{dt}\). So \(dt\,dW\) is of the order of \(dt^{3/2}\), and \(dt^2\) is smaller still; summed over the \(1/dt\) intervals in a unit of time, they total about \(\sqrt{dt}\) and \(dt\), which vanish as \(dt \to 0\). But \((dW)^2\) sums to elapsed time exactly ([previous Lesson](#advanced-01-brownian-motion)). The rules are:

\[ dt^2 = 0, \qquad dt\,dW = 0, \qquad (dW)^2 = dt . \]

*This step is the heuristic part of the derivation.* The rules describe sums over many short steps, not a single step: one \((dW)^2\) is still random. Two points are taken on trust. First, in \(df\) the \((dW)^2\) terms carry weights \(\tfrac12 b^2 f_{xx}\) that change along the path. Each weight is known at the start of its step and the next increment is independent of it, so the mean-and-variance argument of the previous Lesson still works with the weights inside, and the weighted sum of \((dW)^2\) converges to the same weighted sum of \(dt\). Second, the Taylor terms of third order and higher, such as \(\tfrac16 f_{xxx}\,(dX)^3\), are of the order of \(dt^{3/2}\) and vanish when summed, like \(dt\,dW\). A rigorous proof bounds both carefully; the result is the same.

**Step 3: apply them.** \((dX)^2 = b^2\,dt\) and \(dt\,dX = 0\), and the \(dt^2\) term drops:

\[ df = f_t\,dt + f_x\,(a\,dt + b\,dW) + \tfrac12 f_{xx}\,b^2\,dt . \]

**Step 4: collect the \(dt\) and \(dW\) terms.**

\[ \boxed{\,df = \left(f_t + a\,f_x + \tfrac12\,b^2 f_{xx}\right)dt + b\,f_x\,dW\,} \]
:::

This is [[Itô's lemma]]. Compared with the ordinary chain rule, the only new piece is \(\tfrac12 b^2 f_{xx}\,dt\): curvature times variance. In ordinary calculus \((dX)^2\) is negligible; here its average is \(b^2\,dt\) and it stays. The \(W^2\) example is the case \(a = 0\), \(b = 1\), \(f = x^2\): \(f_x = 2x\), \(f_{xx} = 2\), so \(d(W^2) = \tfrac12 \cdot 2\,dt + 2W\,dW\), as found above.

How small is small? For one calendar day, \(dt = 1/365\):

| Term | Typical size over one day |
|---|---|
{{ sizes.map(([l, v]) => `| ${l} | ${num(v, 6)} |`).join('\n') }}

\(dW\) is about {{ int(Math.sqrt(dt1) / dt1) }} times bigger than \(dt\), and \((dW)^2\) is the same size as \(dt\). The two dropped terms are {{ int(1 / Math.sqrt(dt1)) }} and {{ int(1 / dt1) }} times smaller than \(dt\).

```figure flow
{ caption: 'The derivation in four moves. Only the second-order term in \\(dX\\) survives the multiplication table, and it survives as \\(\\tfrac12 b^2 f_{xx}\\,dt\\).', alt: 'Four boxes in a row: second-order Taylor expansion, substitute dX equals a dt plus b dW, apply the table dt squared equals 0, dt dW equals 0, dW squared equals dt, and the result, Itô’s lemma.', steps: [{ label: 'Taylor to 2nd order', sub: 'fₜ dt + fₓ dX + ½fₓₓ dX²', tone: 'muted' }, { label: 'Substitute dX', sub: 'a dt + b dW', tone: 's3' }, { label: 'Multiplication table', sub: 'dW² = dt; dt², dt·dW = 0', tone: 'accent' }, { label: "Itô's lemma", sub: '(fₜ + a fₓ + ½b² fₓₓ) dt + b fₓ dW', tone: 'call' }] }
```

## Application 1: the log of a stock price

Let \(S\) follow geometric Brownian motion, \(dS = \mu S\,dt + \sigma S\,dW\), and take \(f = \ln S\). From [the exponentials Lesson](#advanced-01-exp-and-log): \(f_S = 1/S\), \(f_{SS} = -1/S^2\), and \(f_t = 0\). With \(a = \mu S\) and \(b = \sigma S\):

\[ d(\ln S) = \left(0 + \mu S \cdot \frac1S + \tfrac12\,\sigma^2 S^2 \cdot \left(-\frac{1}{S^2}\right)\right)dt + \sigma S \cdot \frac1S\,dW = \left(\mu - \tfrac12\sigma^2\right)dt + \sigma\,dW . \]

The right side has constant coefficients, so it adds up directly from 0 to \(t\): \(\ln S_t - \ln S_0 = (\mu - \tfrac12\sigma^2)\,t + \sigma W_t\), or

\[ S_t = S_0\,\exp\!\left(\left(\mu - \tfrac12\sigma^2\right)t + \sigma W_t\right) . \]

That proves the solution stated in [the previous Lesson](#advanced-01-brownian-motion). The \(-\tfrac12\sigma^2\) is Itô's correction: the logarithm is concave (\(f_{SS} < 0\)), and the variance of \(dS\) turns that curvature into a steady downward drift in the log price. It is the same \(-\tfrac12\sigma^2\) that [the lognormal Lesson](#advanced-01-lognormal) found from the mean of \(e^X\), reached here from the dynamics.

:::example Checking the log drift by simulation
Simulate {{ int(nP) }} one-year ACME paths in 252 daily steps, each step multiplying the price by \(1 + \mu\,dt + \sigma\sqrt{dt}\,Z\), with \(\mu = 8\%\) and \(\sigma = 30\%\). The ordinary chain rule predicts that \(\ln(S_T/S_0)\) averages \(\mu = 0.08\). Itô predicts \(\mu - \tfrac12\sigma^2 = 0.08 - 0.045\) = {{ num(mu - sig * sig / 2, 3) }}.

The simulated average of \(\ln(S_T/S_0)\) is {{ num(avgLn, 4) }}, while the average of \(S_T/S_0\) itself is {{ num(avgS, 4) }}, close to \(e^{0.08}\) = {{ num(Math.exp(mu), 4) }}. The price grows at \(\mu\) on average; its log grows at \(\mu - \tfrac12\sigma^2\).
:::

```figure compare
{ caption: `Average one-year log return of ${int(nP)} simulated ACME paths: ${num(avgLn, 4)}. Itô predicts ${num(mu - sig * sig / 2, 3)}; the ordinary chain rule predicts ${num(mu, 2)}.`, alt: 'Three bars: the ordinary chain-rule prediction of 0.08, the Itô prediction of 0.035, and the simulated average log return, about 0.035.', series: [{ name: 'Mean of ln(S_T/S_0)', tone: 'accent' }], groups: [{ label: 'Ordinary chain rule', values: [mu] }, { label: "Itô's lemma", values: [mu - sig * sig / 2] }, { label: 'Simulated', values: [avgLn] }], fmt: 'pct1', axisFmt: 'pct' }
```

## Application 2: an option's value

Now let \(f\) be an option's value \(V(S, t)\), with \(t\) the current time, and apply the lemma with \(a = \mu S\), \(b = \sigma S\). The partial derivatives are the [[Greeks]]: [[theta]] \(V_t = \Theta\) (per year), [[delta]] \(V_S = \Delta\) and [[gamma]] \(V_{SS} = \Gamma\). So

\[ dV = \left(\Theta + \mu S\,\Delta + \tfrac12\,\sigma^2 S^2\,\Gamma\right)dt + \sigma S\,\Delta\,dW . \]

Read it term by term. The \(dW\) term is the option's random move: \(\Delta\) times the stock's random move \(\sigma S\,dW\). The \(dt\) terms are its expected drift: time decay \(\Theta\), the stock's expected drift passed through delta, and Itô's term \(\tfrac12\sigma^2S^2\Gamma\), the average gain from convexity. It is the continuous form of the \(\tfrac12\Gamma\,dS^2\) term from [Gamma](#core-05-gamma), with \((dS)^2\) replaced by its average, \(\sigma^2S^2\,dt\).

:::example One day of the December 100 call
The ACME December 100 call (30 days, 30% volatility) has \(\Theta\) = {{ usd(thA, 2) }} per year, \(\Delta\) = {{ num(g.delta, 4) }} and \(\Gamma\) = {{ num(g.gamma, 5) }}. With \(\mu = 8\%\) and \(dt = 1/365\), the three drift terms for one day are:

- Time decay: \(\Theta\,dt\) = {{ usd(thA * dt1, 4) }}
- Stock drift: \(\mu S\Delta\,dt\) = {{ usd(muA * dt1, 4) }}
- Convexity: \(\tfrac12\sigma^2S^2\Gamma\,dt = \tfrac12 \times 0.09 \times 100^2 \times {{ num(g.gamma, 5) }} / 365\) = {{ usd(gamA * dt1, 4) }}

Itô's expected change is their sum, {{ usd(itoDrift, 4) }} per share. To check it, compute the exact expected change, \(E[V(S_{t+dt}, t + dt)] - V\), by integrating the repriced call against the lognormal distribution of tomorrow's price, as in [the integrals Lesson](#advanced-01-integrals): {{ usd(eDV, 4) }}.
:::

```figure compare
{ caption: `The December 100 call's expected change over one day, per share: decay ${signedUsd(thA * dt1, 4)}, stock drift ${signedUsd(muA * dt1, 4)}, convexity ${signedUsd(gamA * dt1, 4)}. Theta and the convexity term nearly cancel.`, alt: 'Bars for the one-day drift terms of the call: a large negative theta bar, a smaller positive stock-drift bar, a large positive convexity bar about the size of theta, and a small positive total.', series: [{ name: 'Cents per share, one day', tone: 'call' }], groups: [{ label: 'Theta', values: [100 * thA * dt1] }, { label: 'μSΔ', values: [100 * muA * dt1] }, { label: '½σ²S²Γ', values: [100 * gamA * dt1] }, { label: 'Total', values: [100 * itoDrift] }], fmt: 'num', axisFmt: 'num', xLabel: 'Cents per share over one day' }
```

## The hedged option: randomness and drift both disappear

Hold the option and sell \(\Delta\) shares against it, a [[delta hedge|delta hedging]]. The portfolio \(\Pi = V - \Delta S\) changes by \(dV - \Delta\,dS\) (holding \(\Delta\) fixed over the instant, and leaving dividends aside for now). Substitute \(dS = \mu S\,dt + \sigma S\,dW\):

\[ d\Pi = \left(\Theta + \mu S\Delta + \tfrac12\sigma^2S^2\Gamma\right)dt + \sigma S\Delta\,dW - \Delta\left(\mu S\,dt + \sigma S\,dW\right) = \left(\Theta + \tfrac12\sigma^2S^2\Gamma\right)dt . \]

Two things cancel. The \(dW\) terms: the hedged position has no random term at all over the instant. And the \(\mu\) terms: the stock's expected return has dropped out. What is left is a race between time decay and Itô's convexity term. A position with no risk must earn the risk-free rate, and setting \(d\Pi\) equal to that return gives the Black-Scholes equation, derived in [Pricing from first principles](#advanced-02). Because \(\mu\) has vanished, the price cannot depend on it, which is why [the Black-Scholes formula](#core-04-black-scholes) has no expected return in it.

You can already check the numbers. For the December 100 call, \(\Theta + \tfrac12\sigma^2S^2\Gamma\) = {{ usd(thA, 4) }} + {{ usd(gamA, 4) }} = {{ usd(thA + gamA, 4) }} per year. The financing of the hedged position, interest \(r(V - \Delta S)\) on its value plus the dividend yield \(q\,S\Delta\) that the short shares owe, comes to {{ usd(pde, 4) }}. They match to the cent, as [Pricing from first principles](#advanced-02) proves they must.

:::practice The break-even move
Over one day, the hedged option's P&L is approximately \(\tfrac12\Gamma\,(dS)^2 + \Theta\,dt\). Apart from the small financing term above, \(\Theta = -\tfrac12\sigma^2S^2\Gamma\), so once the hedge's financing is counted the P&L is about \(\tfrac12\Gamma\big((dS)^2 - \sigma^2S^2\,dt\big)\). It is zero when \((dS)^2 = \sigma^2S^2\,dt\), that is, when the stock moves by \(\sigma S\sqrt{dt}\) = \(0.30 \times 100 \times \sqrt{1/365}\) = {{ usd(be) }}. Bigger moves pay the long-option holder; smaller ones pay the writer. Desks call this the [[break-even move]], and [Delta hedging and gamma scalping](#advanced-05) builds the whole practice of trading volatility on it.
:::

```figure line
{ caption: `One day's P&L of the delta-hedged December 100 call against ACME's move. It is ${usd(hedged(0), 3)}, one day of decay, if ACME does not move, and crosses zero at about ±${usd(beIto)}, as Itô's \\(\\tfrac12\\Gamma(dS)^2 + \\Theta\\,dt\\) (dashed) predicts: a few cents beyond the one-standard-deviation move, ±${usd(be)} (marked), because this P&L leaves out the hedge's financing.`, alt: 'A U-shaped curve of hedged P&L per share against the stock move from minus 4 to plus 4 dollars, slightly below zero in the middle and crossing zero at about plus and minus 1.60 dollars, just outside marks at plus and minus 1.57 dollars, with a dashed parabola almost on top of it.', x: { min: -4, max: 4, fmt: 'signed', label: 'ACME move over one day' }, y: { fmt: 'usd', label: 'Hedged P&L per share', zero: true }, series: [{ name: 'Repriced', tone: 'call', points: grid(-4, 4, 0.05).map((d) => [d, hedged(d)]) }, { name: '½Γ dS² + Θ dt', tone: 'accent', dash: true, points: grid(-4, 4, 0.05).map((d) => [d, itoHedged(d)]) }], marks: [{ x: -be, label: `−${usd(be)}` }, { x: be, label: `+${usd(be)}` }] }
```

## Try it

The simulator hedges a long 30-day ACME call every day along a random path. With realized volatility equal to the implied volatility you paid, each day's \(\tfrac12\Gamma(dS)^2\) and \(\Theta\,dt\) roughly cancel and the hedged P&L wanders near zero: on the starting path it ends at {{ signedUsd(hs(0.30)) }} for one contract. Raise the realized volatility to 40%: the squared moves now average more than \(\sigma^2S^2dt\) at the implied 30%, the convexity term wins, and the same path ends at {{ signedUsd(hs(0.40)) }}. Lower it to 20% and theta wins: {{ signedUsd(hs(0.20)) }}.

```tool hedge-sim
{ K: 100, dte: 30, iv: 0.30, realized: 0.30, hedge: 'daily', side: 'long', seed: 19 }
```

:::key
Itô's lemma is the chain rule for random processes: for \(dX = a\,dt + b\,dW\), \(df = (f_t + a f_x + \tfrac12 b^2 f_{xx})\,dt + b f_x\,dW\). It comes from a second-order Taylor expansion in which \((dW)^2 = dt\) survives while \(dt^2\) and \(dt\,dW\) vanish. Applied to \(\ln S\) it gives the drift \(\mu - \tfrac12\sigma^2\); applied to an option it gives \(dV = (\Theta + \mu S\Delta + \tfrac12\sigma^2S^2\Gamma)\,dt + \sigma S\Delta\,dW\). A delta hedge removes both the \(dW\) term and \(\mu\), leaving \(\Theta + \tfrac12\sigma^2S^2\Gamma\).
:::

```quiz
- q: >-
    Using Itô's lemma, what is \(d(W^2)\) for a Brownian motion \(W\)?
  choices:
    - >-
      \(2W\,dW\)
    - >-
      \(2W\,dW + dt\)
    - >-
      \(2W\,dW + 2\,dt\)
  answer: 1
  explain: >-
    With \(a = 0\), \(b = 1\) and \(f = x^2\): \(f_x = 2x\), \(f_{xx} = 2\), so \(df = \tfrac12 \cdot 2\,dt + 2W\,dW = 2W\,dW + dt\). \(2W\,dW\) is the ordinary chain rule, which misses the \((dW)^2 = dt\) term and would wrongly give \(E[W_T^2] = 0\). \(2\,dt\) forgets the \(\tfrac12\) of the Taylor expansion.
- q: >-
    A stock follows geometric Brownian motion with \(\mu = 8\%\) and \(\sigma = 30\%\). What is the drift of \(\ln S\) per year?
  choices:
    - >-
      {{ pct(mu, 1) }}
    - >-
      {{ pct(mu - sig * sig / 2, 1) }}
    - >-
      {{ pct(mu - sig / 2, 1) }}
  answer: 1
  explain: >-
    Itô gives \(d\ln S = (\mu - \tfrac12\sigma^2)\,dt + \sigma\,dW\), so the drift is \(0.08 - \tfrac12 \times 0.09\) = {{ pct(mu - sig * sig / 2, 1) }}. {{ pct(mu, 1) }} is the drift of \(S\) itself in percentage terms, which the ordinary chain rule would wrongly carry over to \(\ln S\). Subtracting half of \(\sigma\) rather than half of \(\sigma^2\) mixes up volatility and variance.
- q: >-
    You hold the December 100 call delta-hedged with stock. Which terms of Itô's \(dV\) still affect your hedged position over the next instant?
  choices:
    - >-
      All of them, including \(\sigma S\Delta\,dW\)
    - >-
      Only \(\Theta\) and \(\tfrac12\sigma^2S^2\Gamma\)
    - >-
      Only \(\mu S\Delta\)
  answer: 1
  explain: >-
    Short \(\Delta\) shares change by \(-\Delta(\mu S\,dt + \sigma S\,dW)\), which cancels both \(\mu S\Delta\,dt\) and \(\sigma S\Delta\,dW\). What remains is \((\Theta + \tfrac12\sigma^2S^2\Gamma)\,dt\): decay against convexity. The random term is exactly what the hedge removes, and the stock's drift is removed along with it, which is why the option price does not depend on \(\mu\).
- q: >-
    The hedged December 100 call has a one-day break-even move of {{ usd(be) }}. ACME moves $3 today. Roughly what does the hedged position make or lose per share?
  choices:
    - >-
      About {{ signedUsd(hp3, 2) }}
    - >-
      About {{ signedUsd(-hp3, 2) }}
    - >-
      About {{ signedUsd(0.5 * g.gamma * 9, 2) }}
  answer: 0
  explain: >-
    The hedged P&L is about \(\tfrac12\Gamma\big((dS)^2 - \sigma^2S^2\,dt\big) = \tfrac12 \times {{ num(g.gamma, 4) }} \times (9 - {{ num(be * be, 2) }})\) = {{ signedUsd(hp3, 2) }}: the move is bigger than the break-even, so convexity beats decay and the long option gains. A loss would follow a move smaller than {{ usd(be) }}. {{ signedUsd(0.5 * g.gamma * 9, 2) }} counts the gamma gain but forgets the day's theta.
```
