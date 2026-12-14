---
title: Risk-neutral pricing and martingales
summary: Price any European payoff as a discounted expectation under risk-neutral probabilities, recognize the martingales behind it, and check the rule against a tree and a Monte Carlo simulation.
builds_on: [advanced-02-binomial-trees, core-04-black-scholes, advanced-01]
---

```calc
const T = 30 / 365;
const sig = smileIV(ACME, 100, T);
const base = { S: 100, K: 100, T, r: RATE, q: ACME.q, sigma: sig, type: 'call' };
const t2 = binomial.price({ ...base, steps: 2, keepTree: true });
const disc2 = Math.exp(-RATE * 2 * t2.dt);
const Vuu = t2.tree[2][2], Vud = t2.tree[2][1], Vdd = t2.tree[2][0];
const pathSum = disc2 * (t2.p ** 2 * Vuu + 2 * t2.p * (1 - t2.p) * Vud + (1 - t2.p) ** 2 * Vdd);
const growStep = t2.p * t2.u + (1 - t2.p) * t2.d;
const growExact = Math.exp((RATE - ACME.q) * t2.dt);
// the expectation over the terminal nodes of a 500-step tree
const N = 500;
const tN = binomial.price({ ...base, steps: N, keepTree: true });
const lnC = (n, k) => { let s = 0; for (let i = 1; i <= k; i++) s += Math.log((n - k + i) / i); return s; };
let expSum = 0;
for (let j = 0; j <= N; j++) expSum += Math.exp(lnC(N, j) + j * Math.log(tN.p) + (N - j) * Math.log(1 - tN.p)) * Math.max(100 * tN.u ** j * tN.d ** (N - j) - 100, 0);
const expPrice = Math.exp(-RATE * T) * expSum;
const bsP = bs.price(base);
// Monte Carlo on the December 105 call
const K5 = 105;
const sig5 = smileIV(ACME, K5, T);
const bs105 = bs.price({ S: 100, K: K5, T, r: RATE, q: ACME.q, sigma: sig5, type: 'call' });
const nPaths = 100000;
const terms = sim.gbmTerminals({ S0: 100, mu: RATE - ACME.q, sigma: sig5, T, n: nPaths, seed: 1 });
const pays = terms.map((x) => Math.exp(-RATE * T) * Math.max(x - K5, 0));
const mc = statistics.mean(pays);
const se = statistics.stdev(pays) / Math.sqrt(nPaths);
const mcFwd = statistics.mean(terms);
const fwd = bs.forward({ S: 100, T, r: RATE, q: ACME.q });
const checkpoints = [500, 1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 30000, 40000, 50000, 60000, 70000, 80000, 90000, 100000];
let run = 0, k = 0;
const running = [];
pays.forEach((v, i) => { run += v; if (i + 1 === checkpoints[k]) { running.push([(i + 1) / 1000, run / (i + 1)]); k++; } });
const sdPay = statistics.stdev(pays);
const band = (sgn) => checkpoints.map((n) => [n / 1000, bs105 + sgn * 2 * sdPay / Math.sqrt(n)]);
// the real-world mistake
const muP = 0.10 - ACME.q;
const termsP = sim.gbmTerminals({ S0: 100, mu: muP, sigma: sig5, T, n: nPaths, seed: 1 });
const mcP = statistics.mean(termsP.map((x) => Math.exp(-RATE * T) * Math.max(x - K5, 0)));
// one year: densities under Q and P
const TL = 394 / 365;
const sigL = smileIV(ACME, 120, TL);
const dens = (mu) => Array.from({ length: 121 }, (_, i) => 40 + i * 1.25).map((x) => [x, statistics.lognormalPdf(x, { S0: 100, mu, sigma: sigL, T: TL })]);
const modeL = 100 * Math.exp((RATE - ACME.q - 1.5 * sigL * sigL) * TL);
const qITM = bs.probITM({ S: 100, K: 120, T: TL, r: RATE, q: ACME.q, sigma: sigL, type: 'call' });
const pITM = bs.probITM({ S: 100, K: 120, T: TL, r: 0.10, q: ACME.q, sigma: sigL, type: 'call' });
const fwdL = bs.forward({ S: 100, T: TL, r: RATE, q: ACME.q });
const fwdLP = 100 * Math.exp(muP * TL);
// martingale check by simulation: average discounted value of a dividend-reinvested share, weekly for 394 days
const nM = 2000, stepsM = 56;
const avgDisc = (mu) => {
  const acc = new Array(stepsM + 1).fill(0);
  for (let i = 0; i < nM; i++) {
    const path = sim.gbmPath({ S0: 100, mu, sigma: sigL, T: TL, steps: stepsM, seed: 1000 + i });
    path.forEach((x, k) => { acc[k] += Math.exp(-(RATE - ACME.q) * TL * k / stepsM) * x / nM; });
  }
  return acc.map((v, k) => [394 * k / stepsM, v]);
};
const mQ = avgDisc(RATE - ACME.q), mP = avgDisc(muP);
const endQ = mQ[stepsM][1], endP = mP[stepsM][1];
// quiz
const qDigital = Math.exp(-RATE * T) * bs.probITM({ S: 100, K: 105, T, r: RATE, q: ACME.q, sigma: sig5, type: 'call' });
```

The binomial tree priced an option by working backwards one step at a time. There is a shorter way to say what it computed: the option's price is its expected payoff, averaged with the risk-neutral probabilities and discounted at the risk-free rate. This one-line rule, [[risk-neutral pricing]], is how desks price almost everything that has no closed-form formula, and in the [next Lesson](#advanced-02-black-scholes-derivation) it produces the Black-Scholes formula itself. This Lesson shows where the rule comes from, what it does and does not claim, and checks it two independent ways.

## From backward induction to an expectation

Write the two-step tree's answer out in full. Let \(V_{uu}\), \(V_{ud}\) and \(V_{dd}\) be the payoffs after two ups, one of each, and two downs, and \(\Delta t\) the step length. Backward induction gives the up node \(e^{-r\Delta t}[\,p V_{uu} + (1-p) V_{ud}\,]\) and the down node \(e^{-r\Delta t}[\,p V_{ud} + (1-p) V_{dd}\,]\). One more step back:
\[ V_0 = e^{-r\Delta t}\Bigl[\,p\,e^{-r\Delta t}\bigl(p V_{uu} + (1-p) V_{ud}\bigr) + (1-p)\,e^{-r\Delta t}\bigl(p V_{ud} + (1-p) V_{dd}\bigr)\Bigr] = e^{-2r\Delta t}\Bigl[\,p^2 V_{uu} + 2p(1-p)\,V_{ud} + (1-p)^2 V_{dd}\Bigr] . \]
The bracket is an expected value: each terminal payoff times the probability of reaching it, where the middle node can be reached by two paths (up-down and down-up). The same expansion for \(N\) steps, by induction, gives
\[ V_0 = e^{-rT} \sum_{j=0}^{N} \binom{N}{j} p^{j} (1-p)^{N-j}\, \text{payoff}\bigl(S\,u^{j} d^{\,N-j}\bigr) . \]
Backward induction and "discount the expected payoff" are the same calculation, arranged differently.

```figure stack
{ caption: `The weights in the two-step expectation: ${pct(t2.p ** 2, 1)} on two ups, ${pct(2 * t2.p * (1 - t2.p), 1)} on one of each (two paths) and ${pct((1 - t2.p) ** 2, 1)} on two downs. Only the top node pays, ${usd(Vuu)}, so the call is worth the discounted ${pct(t2.p ** 2, 1)} of ${usd(Vuu)}: ${usd(pathSum)}.`, alt: 'One stacked bar split into the risk-neutral probabilities of the three terminal nodes of the two-step tree.', fmt: 'pct1', labelWidth: 120, bars: [{ label: 'Terminal nodes', total: '100%', parts: [{ label: '2 ups', value: t2.p ** 2, tone: 'call' }, { label: '1 of each', value: 2 * t2.p * (1 - t2.p), tone: 'muted' }, { label: '2 downs', value: (1 - t2.p) ** 2, tone: 'put' }] }] }
```

:::example The December 100 call as an expectation
On the two-step tree from the previous Lesson (\(p\) = {{ num(t2.p, 4) }}, payoffs {{ usd(Vuu) }}, {{ usd(Vud) }}, {{ usd(Vdd) }}):
\[ e^{-0.04 \times 30/365}\bigl[\,{{ num(t2.p, 4) }}^2 \times {{ num(Vuu, 4) }} + 2 \times {{ num(t2.p, 4) }} \times {{ num(1 - t2.p, 4) }} \times 0 + {{ num(1 - t2.p, 4) }}^2 \times 0\,\bigr] = {{ num(pathSum, 4) }} , \]
the same {{ usd(t2.price, 4) }} that backward induction gave. With 500 steps the sum over all 501 terminal nodes gives {{ usd(expPrice, 4) }}, against {{ usd(tN.price, 4) }} from backward induction on the same tree and {{ usd(bsP, 4) }} from Black-Scholes.
:::

## Two sets of probabilities

The probabilities in that sum are not anyone's forecast. Call the real-world probabilities, the ones that describe how ACME actually behaves, \(P\), and the risk-neutral ones \(Q\). Under \(P\) the stock earns whatever investors require for holding it: some expected return \(\mu\) above the risk-free rate. Under \(Q\) every asset, counting its dividends, earns exactly the risk-free rate. The rule is
\[ V_0 = e^{-rT}\,E^{Q}\bigl[\,\text{payoff at } T\,\bigr] , \]
where \(E^Q\) is an expectation computed with \(Q\) (the [[expected value]] of Math Foundations, with the risk-neutral weights).

\(Q\) is not a claim that investors are indifferent to risk. It is a bookkeeping device that the replication argument hands you: the one set of weights under which discounting at \(r\) reproduces the cost of replication. The real-world \(P\) still matters to anyone forecasting P&L; it just does not set prices of things that can be replicated.

```figure line
{ caption: `ACME a year out (394 days) under the two sets of probabilities, at ${pct(sigL, 1)} volatility. The risk-neutral distribution's mean is the forward, ${usd(fwdL)}, though its peak is lower, near ${usd(modeL, 0)}, because the lognormal leans right; a real-world one with a 10% expected return has its mean higher, at ${usd(fwdLP)}. The chance of finishing above $120 is ${pct(qITM, 1)} under the first and ${pct(pITM, 1)} under the second.`, alt: 'Two lognormal density curves for ACME in 394 days; the real-world curve is shifted to the right of the risk-neutral one. A vertical mark at $120.', x: { min: 40, max: 190, fmt: 'strike', label: 'ACME price on Dec 17, 2027' }, y: { fmt: 'pct1', label: 'Probability per $1', zero: true }, series: [{ name: 'Risk-neutral (Q)', tone: 'accent', points: dens(RATE - ACME.q) }, { name: 'Real-world, 10% return (P)', tone: 's3', dash: true, points: dens(muP) }], marks: [{ x: 120, label: 'Strike $120' }] }
```

## Martingales

A [[martingale]] is a random process whose best forecast of any future value, given everything known now, is its value now. Written with \(E_t\) for an expectation using the information available at time \(t\):
\[ E_t\bigl[X_{t+s}\bigr] = X_t \quad \text{for every } s \ge 0 . \]
A fair coin-toss game, where your winnings go up or down a dollar with equal odds, is a martingale: your expected wealth after any number of tosses is what you have now. A martingale has no drift. It can wander, but it does not trend.

Under \(Q\), the right things are martingales. Take a share of ACME with its dividends reinvested: one share today becomes \(e^{q t}\) shares by time \(t\), worth \(e^{qt} S_t\). Discount that at the risk-free rate and you get \(e^{-rt}\,e^{qt} S_t = e^{-(r-q)t}S_t\). In the tree, one step forward from any node:
\[ E^Q_t\bigl[e^{-(r-q)(t+\Delta t)}S_{t+\Delta t}\bigr] = e^{-(r-q)(t+\Delta t)}\,S_t\,\bigl(p u + (1-p) d\bigr) = e^{-(r-q)(t+\Delta t)}\,S_t\,e^{(r-q)\Delta t} = e^{-(r-q)t}\,S_t , \]
using \(p u + (1-p) d = e^{(r-q)\Delta t}\), the definition of \(p\). The discounted value of the dividend-reinvested share is a martingale. So is the discounted option price: backward induction says \(V_t = e^{-r\Delta t}E^Q_t[V_{t+\Delta t}]\), which is the same as \(e^{-rt}V_t = E^Q_t[\,e^{-r(t+\Delta t)}V_{t+\Delta t}\,]\).

:::example Checking the martingale property on the tree
On the two-step December tree, \(p u + (1-p) d\) = {{ num(t2.p, 4) }} × {{ num(t2.u, 6) }} + {{ num(1 - t2.p, 4) }} × {{ num(t2.d, 6) }} = {{ num(growStep, 8) }}, and \(e^{(r-q)\Delta t} = e^{0.02 \times 15/365}\) = {{ num(growExact, 8) }}. In the 100,000-path simulation used below, ACME's average December price is {{ usd(mcFwd, 3) }}, against a forward of {{ usd(fwd, 3) }}: under \(Q\) the stock is expected to reach its forward and no further.
:::

```figure line
{ caption: `The average, across ${int(nM)} simulated paths, of a dividend-reinvested ACME share discounted at the risk-free rate, week by week for 394 days. Under the risk-neutral drift it stays near $100, apart from simulation noise (ending at ${usd(endQ)}): a martingale. Under a 10% real-world return it drifts up, to ${usd(endP)}.`, alt: 'Two lines over 394 days: a flat line near $100 for the risk-neutral average, and a rising line for the real-world average.', x: { min: 0, max: 394, fmt: 'num0', label: 'Days from today' }, y: { fmt: 'usd', label: 'Average discounted value' }, series: [{ name: 'Risk-neutral (Q)', tone: 'accent', points: mQ }, { name: 'Real-world, 10% return (P)', tone: 's3', dash: true, points: mP }] }
```

This is the general statement behind every result in the Module, known as the *fundamental theorem of asset pricing*. It is stated here without proof, which needs measure theory beyond this Course. A market has no arbitrage if and only if there is a set of probabilities \(Q\) under which the discounted value of every traded asset, dividends reinvested, is a martingale. If, in addition, every payoff can be replicated (the market is *complete*), that \(Q\) is unique. The one-step model showed both halves in miniature: \(0 < p < 1\) exactly when there was no arbitrage, and replication pinned \(p\) down to one number.

```figure flow
{ caption: `Risk-neutral pricing in four moves. The real world enters only through today's price and the volatility; the stock's expected return is replaced by the risk-free rate before anything is averaged.`, alt: 'Flowchart: model the stock under Q with drift r minus q, generate terminal prices, average the payoff, discount at r.', steps: [{ label: 'Model the stock under Q', sub: 'drift r − q, volatility σ' }, { label: 'Generate terminal prices', sub: 'tree, integral or simulation' }, { label: 'Average the payoff', sub: 'E^Q[payoff]' }, { label: 'Discount at r', sub: 'multiply by e^(−rT)', tone: 'accent' }], perRow: 4 }
```

## The continuous version

As the tree's steps shrink, its stock price converges to [[geometric Brownian motion]]. Restating the result from [Math Foundations](#advanced-01): if \(dS = \mu S\,dt + \sigma S\,dW_t\), where \(W_t\) is a [[Brownian motion]], then
\[ S_T = S_0 \exp\Bigl(\bigl(\mu - \tfrac12\sigma^2\bigr)T + \sigma W_T\Bigr), \qquad W_T \sim \text{Normal}(0, T), \]
so \(\ln S_T\) is normal and \(S_T\) is lognormal, with \(E[S_T] = S_0 e^{\mu T}\) because \(E[e^{\sigma W_T}] = e^{\sigma^2 T/2}\).

Moving from \(P\) to \(Q\) changes exactly one thing: the drift \(\mu\) becomes \(r - q\). The volatility stays the same. (The theorem that licenses this, Girsanov's theorem, says changing the probabilities can shift a Brownian motion's drift but never its volatility.) Under \(Q\):
\[ S_T = S_0 \exp\Bigl(\bigl(r - q - \tfrac12\sigma^2\bigr)T + \sigma\sqrt{T}\,Z\Bigr), \qquad Z \sim \text{Normal}(0, 1), \]
and \(E^Q[S_T] = S_0 e^{(r-q)T}\), the forward price. That is why the forward, not today's price, is the centre of every option model, and why traders who expect a stock to rally do not get to price calls higher for it.

## Pricing by simulation

The rule also gives a brute-force method that works for any payoff, however complicated: simulate many terminal prices under \(Q\), compute the payoff on each, average, and discount. This is *Monte Carlo* pricing.

:::example Monte Carlo price of the December 105 call
Draw {{ int(nPaths) }} values of \(Z\), turn each into a December price \(S_T = 100\,e^{(0.04 - 0.02 - \frac12\sigma^2)T + \sigma\sqrt{T}Z}\) with \(\sigma\) = {{ pct(sig5, 2) }} (the chain's volatility for the 105 strike) and \(T = 30/365\), and average \(e^{-rT}\max(S_T - 105, 0)\).

- Monte Carlo price: **{{ usd(mc, 4) }}**.
- Its standard error (the standard deviation of the discounted payoffs, {{ usd(sdPay, 3) }}, divided by \(\sqrt{ {{ int(nPaths) }} }\)): {{ usd(se, 4) }}.
- Black-Scholes: {{ usd(bs105, 4) }}, which is {{ num(Math.abs(mc - bs105) / se, 1) }} standard errors from the simulated value.

Simulation error falls only as \(1/\sqrt{n}\): to halve it you need four times as many paths. That is why desks use formulas or trees wherever they exist and keep Monte Carlo for payoffs that depend on a whole path.
:::

```figure line
{ caption: `The running Monte Carlo estimate of the December 105 call as paths are added, against the Black-Scholes value of ${usd(bs105)}. The dashed lines are two standard errors either side; the estimate settles inside them, at ${usd(mc, 3)} after ${int(nPaths)} paths.`, alt: 'A wiggly line of the running Monte Carlo average converging toward a flat Black-Scholes line, inside a narrowing funnel of two-standard-error bands.', x: { min: 0, max: 100, fmt: 'num0', label: 'Paths simulated (thousands)' }, y: { fmt: 'usd', label: 'Call value' }, series: [{ name: 'Monte Carlo estimate', tone: 'call', points: running }, { name: 'Black-Scholes', tone: 'ink', points: [[0, bs105], [100, bs105]] }, { name: '±2 standard errors', tone: 'muted', dash: true, points: band(1).concat(band(-1).reverse()) }] }
```

The same simulation with the wrong probabilities shows why \(Q\) matters. Grow ACME at a real-world 10% expected return instead of at \(r - q\), and the discounted average payoff of the 105 call comes out at {{ usd(mcP, 4) }}, {{ usd(mcP - bs105, 3) }} above the replication cost. A desk that quoted that number would be selling calls to the market at a price that someone could replicate for less, or, if it bought at it, overpaying by the same amount.

```figure compare
{ caption: `Three estimates of the December 105 call: Black-Scholes ${usd(bs105, 3)}, Monte Carlo under the risk-neutral drift ${usd(mc, 3)}, and Monte Carlo under a 10% real-world return ${usd(mcP, 3)}, which overprices it.`, alt: 'Three bars: Black-Scholes and risk-neutral Monte Carlo nearly equal, real-world Monte Carlo noticeably higher.', series: [{ name: 'December 105 call', tone: 'call' }], groups: [{ label: 'Black-Scholes', values: [bs105] }, { label: 'Monte Carlo under Q', values: [mc] }, { label: 'Monte Carlo under P (10%)', values: [mcP] }], fmt: 'usd', axisFmt: 'usd' }
```

Over 30 days the gap is modest because a month of drift is small next to a month of volatility; over a year it would be large. Either way, the risk-neutral price is the only one that cannot be arbitraged.

:::warning Risk-neutral probabilities are not forecasts
A broker's "probability of finishing in the money" is a risk-neutral number like \(N(d_2)\). It answers "what probability makes this price consistent with replication", not "how likely is this". For the 394-day 120 call above, the risk-neutral {{ pct(qITM, 1) }} sits well below the {{ pct(pITM, 1) }} you get if you believe ACME returns 10% a year. Use \(Q\) to price; use your own \(P\), carefully, to size and forecast.
:::

The pricer below has sliders for every input that sets an option's price. Look for the one that is missing: there is no slider for ACME's expected return, because under risk-neutral pricing there is nothing for it to do.

```tool pricer
{ S: 100, K: 105, dte: 30, iv: sig5, r: RATE, q: ACME.q, type: 'call' }
```

:::key
An option's price is its discounted expected payoff under the risk-neutral probabilities \(Q\): \(V_0 = e^{-rT}E^Q[\text{payoff}]\). Under \(Q\) the discounted value of every traded asset, dividends reinvested, is a martingale, so the stock is expected to reach its forward and no further. Moving from real-world to risk-neutral probabilities changes the drift to \(r - q\) and leaves the volatility alone. Backward induction in a tree and Monte Carlo simulation are two ways of computing the same expectation.
:::

```quiz
- q: >-
    A contract pays $1 if ACME finishes above $105 at December expiration and nothing otherwise. In a Black-Scholes model with a flat {{ pct(sig5, 2) }} volatility, the risk-neutral probability of finishing above $105 is {{ pct(qDigital * Math.exp(RATE * T), 2) }}. What is the contract worth today?
  choices:
    - >-
      {{ usd(qDigital, 4) }}
    - >-
      {{ usd(qDigital * Math.exp(RATE * T), 4) }}
    - >-
      It cannot be priced without the real-world probability
  answer: 0
  explain: >-
    Risk-neutral pricing: \(e^{-rT}\) × {{ num(qDigital * Math.exp(RATE * T), 4) }} × $1 = {{ usd(qDigital, 4) }}. The undiscounted {{ usd(qDigital * Math.exp(RATE * T), 4) }} is what the contract is expected to pay under \(Q\) in December, not what it is worth today. The real-world probability is not needed: the payoff can be replicated, so its price follows from \(Q\).
- q: >-
    Under the risk-neutral probabilities, which of these is a martingale?
  choices:
    - >-
      ACME's share price \(S_t\)
    - >-
      \(e^{-(r-q)t}S_t\), the discounted value of a share with its dividends reinvested
    - >-
      \(e^{-rt}S_t\), the discounted share price without the dividends
  answer: 1
  explain: >-
    Under \(Q\) the share price grows at \(r - q\) on average, so \(S_t\) itself drifts upward and is not a martingale. A share with dividends reinvested is worth \(e^{qt}S_t\), which grows at \(r\); discounting at \(r\) removes that growth exactly. Discounting the bare price at \(r\) over-corrects, leaving a downward drift of \(q\).
- q: >-
    A colleague prices the December 105 call by simulating ACME with its expected real-world return of 10% and discounting the average payoff at 4%. The result is {{ usd(mcP, 2) }}. What is wrong?
  choices:
    - >-
      Nothing; a higher expected return should make a call worth more
    - >-
      The drift must be the risk-neutral \(r - q\), which gives about {{ usd(bs105, 2) }}; at {{ usd(mcP, 2) }} the call can be replicated for less than its price
    - >-
      The discount rate should be 10% to match the drift, which would cancel the error exactly
  answer: 1
  explain: >-
    Risk-neutral pricing changes the drift to \(r - q\) and discounts at \(r\); then the simulation reproduces the {{ usd(bs105, 2) }} replication cost. The expected return already lives in today's share price. Discounting at 10% does not fix it either: the right discount rate for an option's payoff under \(P\) is neither \(r\) nor \(\mu\), and it changes with the strike and the stock price.
- q: >-
    A Monte Carlo price with 100,000 paths has a standard error of {{ usd(se, 4) }}. Roughly how many paths do you need to bring it down to {{ usd(se / 2, 4) }}?
  choices:
    - >-
      200,000
    - >-
      400,000
    - >-
      1,000,000
  answer: 1
  explain: >-
    The standard error is the payoff's standard deviation divided by \(\sqrt{n}\), so halving it needs \(n\) four times larger: 400,000 paths. Doubling the paths only cuts the error by a factor of \(\sqrt{2}\), to about {{ usd(se / Math.sqrt(2), 4) }}; ten times the paths cuts it by \(\sqrt{10}\), more than needed.
```
