---
title: The Black-Scholes PDE
summary: Derive the Black-Scholes partial differential equation from a self-financing delta hedge and Itô's lemma, read it as theta paying for gamma, and verify numerically that the Black-Scholes price satisfies it.
builds_on: [advanced-02-black-scholes-derivation, advanced-02-binomial-trees, core-05-gamma, core-05-theta, advanced-01]
---

```calc
const T = 30 / 365;
const sig = smileIV(ACME, 100, T);
const o = { S: 100, K: 100, T, r: RATE, q: ACME.q, sigma: sig };
const V = (S, tt, type = 'call') => bs.price({ ...o, S, T: tt, type });
// finite differences: h in dollars for S, k in years for time
const h = 0.01, k = 1e-5;
const fd = (S, type = 'call') => {
  const v = V(S, T, type), up = V(S + h, T, type), dn = V(S - h, T, type);
  const vt = (V(S, T - k, type) - V(S, T + k, type)) / (2 * k); // dV/dt = -dV/dT
  const vs = (up - dn) / (2 * h), vss = (up - 2 * v + dn) / (h * h);
  const tTheta = vt, tGamma = 0.5 * sig * sig * S * S * vss, tDelta = (RATE - ACME.q) * S * vs, tR = -RATE * v;
  return { v, vt, vs, vss, tTheta, tGamma, tDelta, tR, res: tTheta + tGamma + tDelta + tR };
};
const c = fd(100), p = fd(100, 'put');
const g = bs.greeks({ ...o, type: 'call' });
const maxRes = Math.max(...Array.from({ length: 41 }, (_, i) => 80 + i).map((S) => Math.abs(fd(S).res)));
const sweep = Array.from({ length: 81 }, (_, i) => 80 + i * 0.5);
const thetaDay = sweep.map((S) => [S, fd(S).tTheta / 365]);
const gammaDay = sweep.map((S) => [S, -fd(S).tGamma / 365]);
// replication along a simulated path, with a 10% real-world drift
const steps = 30 * 24;
const path = sim.gbmPath({ S0: 100, mu: 0.10, sigma: sig, T, steps, seed: 1 });
const rep = sim.deltaHedge({ path, K: 100, T, r: RATE, q: ACME.q, iv: sig, type: 'call', qty: -1, hedgeEvery: 1 });
const optLine = rep.records.filter((x) => x.i % 12 === 0).map((x) => [x.i / 24, x.optVal]);
const repLine = rep.records.filter((x) => x.i % 12 === 0).map((x) => [x.i / 24, x.optVal + x.pnl]);
const endS = path[steps];
const endRep = rep.records[steps].optVal + rep.pnl;
// replication error across many paths, by rebalancing frequency
const nP = 200;
const errSd = (every) => statistics.stdev(Array.from({ length: nP }, (_, s) => sim.deltaHedge({ path: sim.gbmPath({ S0: 100, mu: 0.10, sigma: sig, T, steps, seed: 100 + s }), K: 100, T, r: RATE, q: ACME.q, iv: sig, type: 'call', qty: -1, hedgeEvery: every }).pnl * 100));
const sdW = errSd(168), sdD = errSd(24), sdH = errSd(1);
const bsC = bs.price({ ...o, type: 'call' });
// quiz numbers
const gammaRentDay = c.tGamma / 365;
const qTheta = -(0.5 * 0.36 * 100 * 100 * 0.04) / 365;
```

The [previous Lesson](#advanced-02-black-scholes-derivation) derived the Black-Scholes formula from an expectation. Black and Scholes themselves got there another way: they built a hedge, showed it was riskless, and concluded that the option's value had to satisfy a differential equation. That equation, the [[Black-Scholes PDE]], is how desks think about the daily life of a hedged option. It says theta is the rent you pay for gamma, it holds for every European payoff at once, and its numerical solution is how many exotic and American options are priced. This Lesson derives it in full, using the self-financing idea from the [binomial trees Lesson](#advanced-02-binomial-trees) and [[Itô's lemma]] from [Math Foundations](#advanced-01), and then checks it against the formula.

## The tools

Two results from Math Foundations are needed, restated here.

**The stock.** Under real-world probabilities ACME follows [[geometric Brownian motion]]:
\[ dS = \mu S\,dt + \sigma S\,dW_t , \]
where \(\mu\) is the stock's expected return (unknown, and it will drop out), \(\sigma\) its volatility and \(W_t\) a Brownian motion. Over a short interval \(dt\), the increment \(dW_t\) is normal with mean 0 and variance \(dt\).

**Itô's lemma.** For a smooth function \(V(S, t)\),
\[ dV = \frac{\partial V}{\partial t}\,dt + \frac{\partial V}{\partial S}\,dS + \frac12\,\frac{\partial^2 V}{\partial S^2}\,(dS)^2, \qquad (dS)^2 = \sigma^2 S^2\,dt . \]
The last term is what ordinary calculus would drop: \((dW_t)^2\) is of size \(dt\), not \(dt^2\), so the curvature of \(V\) contributes to its drift. Substituting \(dS\):
\[ dV = \Bigl(\frac{\partial V}{\partial t} + \mu S\,\frac{\partial V}{\partial S} + \frac12\sigma^2 S^2\,\frac{\partial^2 V}{\partial S^2}\Bigr)dt + \sigma S\,\frac{\partial V}{\partial S}\,dW_t . \]

The shorthand \(V_t\), \(V_S\) and \(V_{SS}\) is used below for \(\partial V/\partial t\), \(\partial V/\partial S\) and \(\partial^2 V/\partial S^2\). In Greek terms, \(V_S\) is delta, \(V_{SS}\) is gamma and \(V_t\) is theta (per year, with \(t\) running forward in calendar time).

## The Derivation

:::derivation The Black-Scholes PDE
**Assumptions.** ACME follows the geometric Brownian motion above with constant \(\sigma\), and pays a continuous dividend yield \(q\). Cash earns or costs the constant rate \(r\). Trading is continuous, costless, and shares can be shorted. The option's value is a smooth function \(V(S, t)\) of the stock price and time.

**Step 1: a self-financing replicating portfolio.** Hold \(\Delta_t\) shares and \(M_t\) dollars of cash, with total value \(X_t = \Delta_t S_t + M_t\). The portfolio is a [[self-financing portfolio]]: after it is set up, no money is added or removed, so its value changes only through the share price, the dividends on the shares and the interest on the cash:
\[ dX = \Delta\,dS + q\,\Delta S\,dt + r M\,dt = \Delta\,dS + q\,\Delta S\,dt + r\,(X - \Delta S)\,dt . \]
Rebalancing \(\Delta\) moves money between shares and cash but does not change \(X\), which is why it does not appear.

**Step 2: substitute the stock's dynamics.**
\[ dX = \bigl(\Delta\mu S + q\Delta S + rX - r\Delta S\bigr)\,dt + \Delta\,\sigma S\,dW_t . \]

**Step 3: demand that the portfolio track the option.** Suppose \(X_t = V(S_t, t)\) at every moment. Then \(dX = dV\) over every interval, so the random parts and the predictable parts must match separately.

*Random parts.* The \(dW_t\) terms of \(dX\) and \(dV\) must be equal:
\[ \Delta\,\sigma S = \sigma S\,V_S \quad\Longrightarrow\quad \Delta = V_S . \]
The replicating portfolio holds delta shares. With this choice the portfolio and the option carry exactly the same risk.

*Predictable parts.* With \(\Delta = V_S\) and \(X = V\), the \(dt\) terms must be equal:
\[ V_S\,\mu S + q S V_S + rV - r S V_S = V_t + \mu S\,V_S + \tfrac12\sigma^2 S^2\,V_{SS} . \]

**Step 4: the expected return cancels.** The term \(\mu S V_S\) appears on both sides. Remove it, and move everything to one side:
\[ \frac{\partial V}{\partial t} + \frac12\sigma^2 S^2\,\frac{\partial^2 V}{\partial S^2} + (r - q)\,S\,\frac{\partial V}{\partial S} - rV = 0 . \]
This is the Black-Scholes PDE. It holds for \(0 \le t < T\) and every \(S > 0\).

**Step 5: the payoff selects the option.** The PDE does not mention the strike or the option type. Those enter through the condition at expiration: \(V(S, T) = \max(S - K, 0)\) for a call, \(\max(K - S, 0)\) for a put. Every European option on ACME satisfies the same equation; they differ only in where they end.
:::

The same equation comes out if you hedge the option instead of replicating it. Hold one option and sell \(V_S\) shares: the \(dW_t\) terms cancel, so the hedged position is riskless over \(dt\), and no arbitrage forces a riskless position to earn exactly \(r\). If it earned more, you would borrow to hold it; less, and you would short it and lend. Either argument leaves the same PDE.

```figure flow
{ caption: 'The argument in five moves. Matching the random terms fixes the hedge at delta shares; matching the predictable terms gives the PDE, and the stock’s expected return μ cancels on the way.', alt: 'Flowchart: self-financing portfolio of shares and cash, Itô’s lemma for the option, match the dW terms to get delta, match the dt terms, mu cancels leaving the PDE.', steps: [{ label: 'Shares + cash', sub: 'self-financing' }, { label: 'Itô for V(S, t)', sub: 'drift and dW parts' }, { label: 'Match dW terms', sub: 'Δ = ∂V/∂S' }, { label: 'Match dt terms', sub: 'μ appears on both sides' }, { label: 'Black-Scholes PDE', sub: 'no μ left', tone: 'accent' }], perRow: 5 }
```

Step 4 is the continuous-time version of what the one-step model found: the price does not depend on the expected return. In the PDE the stock's drift appears as \(r - q\), the risk-neutral drift, even though nobody assumed risk neutrality. The PDE and the risk-neutral expectation are two descriptions of one object. The *Feynman-Kac theorem* makes this exact: the solution of this PDE with terminal payoff \(V(S, T)\) is \(V(S, t) = e^{-r(T-t)}E^Q[V(S_T, T)]\) with \(S\) drifting at \(r - q\) under \(Q\). So the formula derived by integration must satisfy the PDE. The next section checks that it does.

## Checking the formula against the PDE

:::example The December 100 call satisfies the PDE
Take the December 100 call at {{ pct(sig, 0) }} volatility, worth {{ usd(c.v, 4) }}. Estimate each derivative by repricing with Black-Scholes at nearby inputs: ACME a cent higher and lower for \(V_S\) and \(V_{SS}\), and a tiny change in time to expiration for \(V_t\).

| Term | What it is | Value per year |
|---|---|---|
| \(V_t\) | theta | {{ signedUsd(c.tTheta, 4) }} |
| \(\tfrac12\sigma^2 S^2 V_{SS}\) | gamma term, \(V_{SS}\) = {{ num(c.vss, 5) }} | {{ signedUsd(c.tGamma, 4) }} |
| \((r - q) S V_S\) | carry on the delta, \(V_S\) = {{ num(c.vs, 5) }} | {{ signedUsd(c.tDelta, 4) }} |
| \(-rV\) | financing the option's value | {{ signedUsd(c.tR, 4) }} |
| **Sum** | | **{{ signedUsd(c.res, 6) }}** |

The four terms cancel to within the rounding of the finite differences. The library's analytic Greeks agree with the estimates: theta {{ signedUsd(g.annual.theta, 4) }} a year, delta {{ num(g.delta, 5) }}, gamma {{ num(g.gamma, 5) }}.

The December 100 put, with the same inputs, leaves a sum of {{ signedUsd(p.res, 6) }}; the same equation, a different payoff. Repeating the call check at every whole-dollar price from $80 to $120, the largest leftover is {{ usd(maxRes, 6) }} a year.
:::

```figure compare
{ caption: `The four terms of the PDE for the December 100 call, in dollars per share per year. Theta (${signedUsd(c.tTheta)}) mostly offsets the gamma term (${signedUsd(c.tGamma)}); carry and financing make up the small rest, and the total is zero.`, alt: 'Four bars: a large negative theta, a large positive gamma term, a small positive carry term and a small negative financing term, summing to zero.', series: [{ name: 'PDE term', tone: 'accent' }], groups: [{ label: 'Theta', values: [c.tTheta] }, { label: 'Gamma term', values: [c.tGamma] }, { label: 'Carry (r − q)SΔ', values: [c.tDelta] }, { label: 'Financing −rV', values: [c.tR] }], fmt: 'usd', axisFmt: 'usd0' }
```

## Reading the PDE as a trader

Rearranged, the PDE is a budget for a delta-hedged option:
\[ \underbrace{\frac{\partial V}{\partial t} }_{\text{theta} } = -\,\underbrace{\tfrac12\sigma^2 S^2\,\Gamma}_{\text{gamma} } \;-\; \underbrace{(r - q)S\Delta - rV}_{\text{carry and financing} } . \]
Ignore the small carry terms, as the Figure above shows you nearly can for a short-dated option, and theta is minus the gamma term. Owning gamma means you profit when the stock moves, because your delta-hedge buys low and sells high; theta is what you pay each day for that. The price at which the two balance is set by \(\sigma\): a hedged option breaks even when the stock moves by about \(\sigma S\sqrt{dt}\) per interval. If the stock moves more than the implied volatility says, the long-gamma side wins; if less, the theta collector does. That trade-off, the [[gamma rent]], is the subject of [Delta hedging and gamma scalping](#advanced-05).

```figure line
{ caption: `Across ACME prices, the December 100 call's theta and the negative of its gamma term, both in dollars per day. They nearly coincide; at $100 theta is ${signedUsd(c.tTheta / 365, 4)} a day against a gamma term of ${usd(c.tGamma / 365, 4)}.`, alt: 'Two nearly overlapping curves dipping to a minimum near $100: daily theta and the negative of the daily gamma term.', x: { min: 80, max: 120, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'usd', label: 'Dollars per share per day' }, series: [{ name: 'Theta', tone: 'call', points: thetaDay }, { name: '−½σ²S²Γ', tone: 'ink', dash: true, points: gammaDay }] }
```

## Watching replication work

The Derivation assumes trading at every instant. Real hedges rebalance at intervals, so replication is close but not exact. To see how close, simulate ACME hourly for 30 days with a real-world expected return of 10% (any drift would do, since it cancels), start a portfolio with the call's price, {{ usd(bsC) }}, and rebalance it to delta shares every hour, financing the rest at 4% and collecting the 2% dividend yield on the shares.

```figure line
{ caption: `One simulated month. The self-financing portfolio, rebalanced hourly, tracks the December 100 call's value all the way. ACME ends at ${usd(endS)}; the call pays ${usd(Math.max(endS - 100, 0))} and the portfolio is worth ${usd(endRep)}.`, alt: 'Two nearly identical lines over 30 days: the Black-Scholes value of the call along a simulated path, and the value of the hourly-rebalanced replicating portfolio.', x: { min: 0, max: 30, fmt: 'num0', label: 'Day' }, y: { fmt: 'usd', label: 'Value per share', zero: true }, series: [{ name: 'December 100 call', tone: 'call', points: optLine }, { name: 'Replicating portfolio', tone: 'accent', dash: true, points: repLine }] }
```

How close depends on how often you rebalance. Across {{ int(nP) }} simulated paths, the standard deviation of the replication error at expiration (portfolio minus payoff, per contract) is {{ usd(sdW) }} with weekly rebalancing, {{ usd(sdD) }} daily and {{ usd(sdH) }} hourly. The error shrinks roughly with the square root of the number of rebalances: 24 times as many trades cut it by about a factor of five. In the limit the error vanishes, which is the PDE's world; in practice each rebalance pays a bid-ask spread, so desks choose a frequency that balances replication error against cost.

```figure compare
{ caption: `Replication error at expiration for one December 100 call contract, as a standard deviation across ${int(nP)} paths: ${usd(sdW)} weekly, ${usd(sdD)} daily, ${usd(sdH)} hourly. More frequent rebalancing approaches the PDE's perfect hedge.`, alt: 'Three bars of replication error falling from weekly to daily to hourly rebalancing.', series: [{ name: 'Standard deviation of error', tone: 'accent' }], groups: [{ label: 'Weekly', values: [sdW] }, { label: 'Daily', values: [sdD] }, { label: 'Hourly', values: [sdH] }], fmt: 'usd', axisFmt: 'usd0' }
```

The simulator below runs the same experiment with its own paths: an ATM call, hedged on the schedule you choose. Set realized volatility equal to implied and compare "Daily" with "4× a day": the spread of outcomes narrows. Then move realized volatility away from implied and watch the average P&L move with it, the gamma rent from the PDE showing up in dollars.

```tool hedge-sim
{ K: 100, dte: 30, iv: sig, realized: sig, hedge: 'daily', side: 'long', seed: 7 }
```

:::key
A self-financing portfolio of \(\Delta\) shares and cash replicates an option only if \(\Delta = \partial V/\partial S\) and \(V\) satisfies \(V_t + \tfrac12\sigma^2 S^2 V_{SS} + (r - q) S V_S - rV = 0\). The expected return cancels, so the PDE contains only the risk-neutral drift. The payoff at expiration selects the option, and the Black-Scholes formula is the solution for calls and puts. In Greek terms: theta \(+\, \tfrac12\sigma^2 S^2\Gamma +\) carry \(-\, rV = 0\), so theta is the rent paid for gamma.
:::

```quiz
- q: >-
    In the Derivation, what forces the replicating portfolio to hold exactly \(\partial V/\partial S\) shares?
  choices:
    - >-
      Matching the \(dW_t\) terms, so the portfolio carries the same random risk as the option
    - >-
      Matching the \(dt\) terms, so the portfolio earns the same drift
    - >-
      The requirement that the portfolio be self-financing
  answer: 0
  explain: >-
    The only random term in \(dX\) is \(\Delta\sigma S\,dW_t\) and in \(dV\) it is \(\sigma S V_S\,dW_t\); equating them gives \(\Delta = V_S\). Matching the \(dt\) terms comes afterwards and produces the PDE itself. Self-financing determines how \(X\) evolves but holds for any \(\Delta\).
- q: >-
    The December 100 call has a gamma term \(\tfrac12\sigma^2 S^2\Gamma\) of {{ usd(gammaRentDay, 4) }} per day. Ignoring carry and financing, what does the PDE say its theta is?
  choices:
    - >-
      About {{ signedUsd(-gammaRentDay, 4) }} per day
    - >-
      About {{ signedUsd(gammaRentDay, 4) }} per day
    - >-
      It cannot be known without the stock's expected return
  answer: 0
  explain: >-
    With carry and financing dropped, \(V_t = -\tfrac12\sigma^2 S^2\Gamma\) = {{ signedUsd(-gammaRentDay, 4) }} per day; the full theta, {{ signedUsd(c.tTheta / 365, 4) }}, differs only by the small carry terms. Theta of a long option is negative: it is the rent paid for owning gamma. The expected return cancelled out of the PDE, so it is never needed.
- q: >-
    A colleague says the Black-Scholes PDE only prices calls, because it was derived with a call in mind. What is right?
  choices:
    - >-
      They are right; puts need their own PDE
    - >-
      Every European payoff on ACME satisfies the same PDE; the payoff at expiration, the terminal condition, picks out which option you are pricing
    - >-
      The PDE prices nothing until a strike is added to it
  answer: 1
  explain: >-
    Nothing in the Derivation used the payoff until Step 5. The December 100 put leaves a residual of {{ signedUsd(p.res, 6) }} in the same equation. The strike enters only through \(V(S, T)\), so "adding a strike to the PDE" is the terminal condition, not a change to the equation.
- q: >-
    An option has gamma 0.04 per dollar with ACME at $100 and volatility 36%. Ignoring carry and financing, roughly what is its theta per day?
  choices:
    - >-
      {{ signedUsd(qTheta, 3) }}
    - >-
      {{ signedUsd(qTheta * 365, 2) }}
    - >-
      {{ signedUsd(-qTheta, 3) }}
  answer: 0
  explain: >-
    \(\tfrac12\sigma^2 S^2\Gamma\) = 0.5 × 0.36² × 100² × 0.04 = {{ usd(-qTheta * 365, 2) }} a year, or {{ usd(-qTheta, 3) }} a day, and theta is its negative: {{ signedUsd(qTheta, 3) }} a day. The annual figure is the same rent quoted per year, and a positive theta would mean being paid to own gamma, which the PDE rules out once carry is ignored.
```
