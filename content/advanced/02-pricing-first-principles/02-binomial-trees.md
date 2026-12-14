---
title: Binomial trees
summary: Build a Cox-Ross-Rubinstein tree from a volatility, price an option on it by backward induction, and see how the tree price converges to Black-Scholes as the number of steps grows.
builds_on: [advanced-02-one-step-replication, core-04-black-scholes, advanced-01]
---

```calc
const T = 30 / 365;
const sig = smileIV(ACME, 100, T);
const base = { S: 100, K: 100, T, r: RATE, q: ACME.q, sigma: sig, type: 'call' };
const bsP = bs.price(base);
const t2 = binomial.price({ ...base, steps: 2, keepTree: true });
const S2 = (i, j) => 100 * t2.u ** j * t2.d ** (i - j);
const dt2 = t2.dt;
const g2 = Math.exp((RATE - ACME.q) * dt2);
const disc2 = Math.exp(-RATE * dt2);
const vTop = t2.tree[2][2];
const vUp = disc2 * (t2.p * vTop + (1 - t2.p) * t2.tree[2][1]);
const vRoot = disc2 * (t2.p * t2.tree[1][1] + (1 - t2.p) * t2.tree[1][0]);
const hedge = (i, j) => Math.exp(-ACME.q * dt2) * (t2.tree[i + 1][j + 1] - t2.tree[i + 1][j]) / (S2(i + 1, j + 1) - S2(i + 1, j));
const d0 = hedge(0, 0), dUp = hedge(1, 1), dDn = hedge(1, 0);
const bond0 = vRoot - d0 * 100;
const t3 = binomial.price({ ...base, steps: 30, keepTree: true });
const pApprox = 0.5 + (RATE - ACME.q - sig * sig / 2) * Math.sqrt(t3.dt) / (2 * sig);
const pr = (n) => binomial.price({ ...base, steps: n }).price;
const conv = Array.from({ length: 99 }, (_, k) => [k + 2, pr(k + 2)]);
const p10 = pr(10), p11 = pr(11), p100 = pr(100), p101 = pr(101), p200 = pr(200), p1000 = pr(1000);
const avg = (p100 + p101) / 2;
const cents = (x) => (x - bsP) * 100;
// terminal distribution of a 30-step tree (one step per day) against the lognormal density
const N = 30;
const lnC = (n, k) => { let s = 0; for (let i = 1; i <= k; i++) s += Math.log((n - k + i) / i); return s; };
const nodeS = (j) => 100 * t3.u ** j * t3.d ** (N - j);
const nodeProb = (j) => Math.exp(lnC(N, j) + j * Math.log(t3.p) + (N - j) * Math.log(1 - t3.p));
const treeDens = Array.from({ length: N + 1 }, (_, j) => [nodeS(j), nodeProb(j) / (nodeS(j) * (t3.u - t3.d))]).filter((pt) => pt[0] > 78 && pt[0] < 125);
const lnDens = Array.from({ length: 95 }, (_, i) => 78 + i * 0.5).map((x) => [x, statistics.lognormalPdf(x, { S0: 100, mu: RATE - ACME.q, sigma: sig, T })]);
const treeSd = Math.sqrt(N * 4 * t3.p * (1 - t3.p)) * sig * Math.sqrt(t3.dt);
const treeMean = Array.from({ length: N + 1 }, (_, j) => nodeProb(j) * nodeS(j)).reduce((a, b) => a + b, 0);
const pathCount = 2 ** 30;
const nodes1000 = 1001 * 1002 / 2;
const nodes100pair = 101 * 102 / 2 + 102 * 103 / 2;
// quiz
const qVu = 9.2, qVd = 3.1;
const qNode = disc2 * (t2.p * qVu + (1 - t2.p) * qVd);
const pNoCarry = (1 - t2.d) / (t2.u - t2.d);
```

The one-step model priced an option exactly, but in a world where ACME could take only two values. Real stocks can end anywhere. The fix is to chain many one-step models together: split the 30 days into short steps, let the stock move up or down at each step, and price the option by running the one-step formula backwards from expiration. The result is a [[binomial tree]], the workhorse model for American options and discrete dividends, and the first concrete demonstration that Black-Scholes is what replication gives in the limit.

## Many small steps

Divide the time to expiration \(T\) into \(N\) steps of length \(\Delta t = T/N\). At each step the stock is multiplied by \(u\) (up) or by \(d\) (down). Because an up move followed by a down move lands on the same price as a down move followed by an up move, the tree *recombines*: after \(i\) steps there are only \(i + 1\) possible prices, \(S\,u^j d^{\,i-j}\) for \(j\) = 0 to \(i\) up moves. A tree with \(N\) steps has \((N+1)(N+2)/2\) nodes, {{ int(nodes1000) }} for 1,000 steps. Without recombination, 30 steps alone would end in \(2^{30}\) = {{ int(pathCount) }} separate prices.

Each node with its two successors is a one-step model. So the value at every node is the discounted risk-neutral average of the two values one step later, and the value at expiration is the payoff. Starting from the payoffs and working back to today is called *backward induction*.

## Choosing u, d and p

The tree needs three numbers: \(u\), \(d\) and the risk-neutral probability \(p\). John Cox, Stephen Ross and Mark Rubinstein proposed in 1979 the choice that is still the standard (CRR). It also has to handle ACME's dividend yield, which the previous Lesson left out.

:::derivation The Cox-Ross-Rubinstein tree
**Assumptions.** The stock pays a continuous dividend yield \(q\), reinvested in more shares, so \(\Delta\) shares held for one step become \(\Delta e^{q\Delta t}\) shares. Rates, volatility \(\sigma\) and yield are constant; trading is free and continuous at each node.

**Step 1: the risk-neutral probability with a yield.** Hold \(\Delta\) shares and bond \(B\). Matching the option's values \(V_u\), \(V_d\) after one step:
\[ \Delta e^{q\Delta t} S u + B e^{r\Delta t} = V_u, \qquad \Delta e^{q\Delta t} S d + B e^{r\Delta t} = V_d . \]
Subtracting gives \(\Delta = e^{-q\Delta t}(V_u - V_d)/\bigl(S(u - d)\bigr)\). The portfolio costs \(\Delta S + B = (\Delta e^{q\Delta t})(S e^{-q\Delta t}) + B\) today, so the algebra of the one-step Derivation, with \(\Delta e^{q\Delta t}\) in the place of \(\Delta\), \(S e^{-q\Delta t}\) in the place of \(S\), and \(S u\), \(S d\) for \(S_u\), \(S_d\), then gives
\[ V = e^{-r\Delta t}\bigl[\,p\,V_u + (1 - p)\,V_d\,\bigr], \qquad p = \frac{e^{(r-q)\Delta t} - d}{u - d} . \]
Under \(p\) the expected stock price after one step is \(S\bigl(p u + (1-p) d\bigr) = S e^{(r-q)\Delta t}\): the price grows at \(r - q\), and with the dividend the holder earns \(r\) in total.

**Step 2: match the volatility.** Let \(X = \ln(S_{t+\Delta t}/S_t)\) be the one-step log return (the [[log return]] from Math Foundations). Choose
\[ u = e^{\sigma\sqrt{\Delta t} }, \qquad d = \frac{1}{u} = e^{-\sigma\sqrt{\Delta t} } , \]
so \(X\) is \(+\sigma\sqrt{\Delta t}\) with probability \(p\) and \(-\sigma\sqrt{\Delta t}\) with probability \(1 - p\). Its mean and variance are
\[ E[X] = (2p - 1)\,\sigma\sqrt{\Delta t}, \qquad \operatorname{Var}[X] = E[X^2] - E[X]^2 = \sigma^2\Delta t - (2p-1)^2\sigma^2\Delta t = 4p(1-p)\,\sigma^2\Delta t . \]

**Step 3: expand \(p\) for small \(\Delta t\).** Write \(h = \sqrt{\Delta t}\). To order \(h^2\), \(e^{(r-q)h^2} \approx 1 + (r-q)h^2\), \(u \approx 1 + \sigma h + \tfrac12\sigma^2 h^2\) and \(d \approx 1 - \sigma h + \tfrac12\sigma^2 h^2\). Then
\[ p \approx \frac{(r - q)h^2 + \sigma h - \tfrac12\sigma^2 h^2}{2\sigma h} = \frac12 + \frac{r - q - \tfrac12\sigma^2}{2\sigma}\,\sqrt{\Delta t} . \]

**Step 4: the moments in the limit.** Substituting, \(2p - 1 \approx (r - q - \tfrac12\sigma^2)\sqrt{\Delta t}/\sigma\), so
\[ E[X] \approx \bigl(r - q - \tfrac12\sigma^2\bigr)\Delta t, \qquad \operatorname{Var}[X] = \sigma^2\Delta t\,\bigl(1 - (2p-1)^2\bigr) \approx \sigma^2\Delta t - \bigl(r - q - \tfrac12\sigma^2\bigr)^2\Delta t^2 . \]
Over \(N = T/\Delta t\) independent steps the log return to expiration has mean \(\approx (r - q - \tfrac12\sigma^2)T\) and variance \(\approx \sigma^2 T\), with errors that shrink in proportion to \(\Delta t\). By the [[central limit theorem]], the sum of many small independent steps is normal. So as \(N \to \infty\), \(\ln S_T\) is normal with exactly the mean and variance of [[geometric Brownian motion]] growing at \(r - q\): the tree converges to the lognormal model that Black-Scholes assumes.
:::

:::example The CRR numbers for the December options
With \(\sigma\) = {{ pct(sig, 0) }}, \(r\) = 4%, \(q\) = 2% and one step per day (\(\Delta t = 1/365\), 30 steps):

- \(u = e^{0.30\sqrt{1/365} }\) = {{ num(t3.u, 6) }} and \(d = 1/u\) = {{ num(t3.d, 6) }}: about {{ pct(t3.u - 1, 2) }} up or {{ pct(1 - t3.d, 2) }} down each day.
- \(p = (e^{0.02/365} - d)/(u - d)\) = {{ num(t3.p, 6) }}. The small-step approximation \(\tfrac12 + (r - q - \tfrac12\sigma^2)\sqrt{\Delta t}/(2\sigma)\) gives {{ num(pApprox, 6) }}.

The pricing probability is slightly below one half: with \(r - q\) = 2% smaller than \(\tfrac12\sigma^2\) = {{ pct(sig * sig / 2, 1) }}, the expected log return is slightly negative even though the expected price grows.
:::

## Backward induction by hand

A two-step tree is small enough to do on paper. Split the December options' 30 days into two steps of 15 days, so \(u\) = {{ num(t2.u, 4) }}, \(d\) = {{ num(t2.d, 4) }} and \(p\) = {{ num(t2.p, 4) }}. ACME's possible prices are below.

```figure line
{ caption: `A two-step CRR tree for ACME over the 30 days to December expiration, at ${pct(sig, 0)} volatility: $100 today, ${usd(S2(1, 1))} or ${usd(S2(1, 0))} after 15 days, and three possible prices at expiration.`, alt: 'A recombining tree with one node on day 0, two on day 15 and three on day 30, each labelled with the ACME price.', x: { min: -5, max: 35, fmt: 'num0', label: 'Day' }, y: { fmt: 'usd0', label: 'ACME', min: 84, max: 118 }, series: [{ name: 'Tree', tone: 'muted', points: [[0, 100], [15, S2(1, 1)], [30, S2(2, 2)], [15, S2(1, 1)], [30, S2(2, 1)], [15, S2(1, 1)], [0, 100], [15, S2(1, 0)], [30, S2(2, 1)], [15, S2(1, 0)], [30, S2(2, 0)]] }], dots: [{ x: 0, y: 100, label: num(100, 2), tone: 'ink' }, { x: 15, y: S2(1, 1), label: num(S2(1, 1), 2), tone: 'ink', below: false }, { x: 15, y: S2(1, 0), label: num(S2(1, 0), 2), tone: 'ink', below: true }, { x: 30, y: S2(2, 2), label: num(S2(2, 2), 2), tone: 'ink', below: false }, { x: 30, y: S2(2, 0), label: num(S2(2, 0), 2), tone: 'ink', below: true }, { x: 30, y: S2(2, 1), label: num(S2(2, 1), 2), tone: 'ink', below: false, anchor: 'start' }], height: 270 }
```

:::example The December 100 call on a two-step tree
**At expiration** the call pays \(\max(S - 100, 0)\): {{ usd(vTop) }} at {{ usd(S2(2, 2)) }}, and nothing at $100.00 or {{ usd(S2(2, 0)) }}.

**After 15 days, up node** (ACME at {{ usd(S2(1, 1)) }}). One step of {{ num(dt2 * 365, 0) }} days discounts by \(e^{-0.04 \times 15/365}\) = {{ num(disc2, 6) }}:
\[ V = {{ num(disc2, 6) }} \times \bigl({{ num(t2.p, 4) }} \times {{ num(vTop, 4) }} + {{ num(1 - t2.p, 4) }} \times 0\bigr) = {{ num(vUp, 4) }} . \]

**After 15 days, down node** (ACME at {{ usd(S2(1, 0)) }}). Both successors pay nothing, so the call is worth $0.00 there.

**Today:**
\[ V = {{ num(disc2, 6) }} \times \bigl({{ num(t2.p, 4) }} \times {{ num(vUp, 4) }} + {{ num(1 - t2.p, 4) }} \times 0\bigr) = {{ num(vRoot, 4) }} . \]

The two-step tree prices the call at **{{ usd(vRoot) }}**. Black-Scholes, with the same inputs, says {{ usd(bsP) }}. Two steps are far too few, but the method is complete.
:::

```figure line
{ caption: `Backward induction on the same tree: payoffs at expiration, then the discounted risk-neutral average at each earlier node, giving ${usd(vRoot)} today against ${usd(bsP)} from Black-Scholes.`, alt: 'The same two-step tree, each node labelled with the December 100 call value.', x: { min: -5, max: 35, fmt: 'num0', label: 'Day' }, y: { fmt: 'usd0', label: 'ACME', min: 84, max: 118 }, series: [{ name: 'Tree', tone: 'muted', points: [[0, 100], [15, S2(1, 1)], [30, S2(2, 2)], [15, S2(1, 1)], [30, S2(2, 1)], [15, S2(1, 1)], [0, 100], [15, S2(1, 0)], [30, S2(2, 1)], [15, S2(1, 0)], [30, S2(2, 0)]] }], dots: [{ x: 0, y: 100, label: usd(vRoot), tone: 'call' }, { x: 15, y: S2(1, 1), label: usd(vUp), tone: 'call', below: false }, { x: 15, y: S2(1, 0), label: usd(t2.tree[1][0]), tone: 'call', below: true }, { x: 30, y: S2(2, 2), label: usd(vTop), tone: 'call', below: false }, { x: 30, y: S2(2, 0), label: usd(t2.tree[2][0]), tone: 'call', below: true }, { x: 30, y: S2(2, 1), label: usd(t2.tree[2][1]), tone: 'call', below: false, anchor: 'start' }], height: 270 }
```

## The hedge changes at every node

Each node also says how to hedge. At the root, the replicating portfolio holds \(\Delta = e^{-q\Delta t}(V_u - V_d)/(S_u - S_d)\) = {{ num(d0, 4) }} shares, financed partly by borrowing {{ usd(-bond0, 4) }}. Fifteen days later the position must change: at the up node the replicating \(\Delta\) is {{ num(dUp, 4) }}, at the down node {{ num(dDn, 4) }}. In each case the trade is paid for entirely from the portfolio itself. At the up node, the portfolio built at the root is worth exactly {{ usd(vUp, 4) }} (that is what replication means), and {{ usd(vUp, 4) }} is exactly what the new hedge costs, so buying the extra shares is paid for with more borrowing; at the down node the portfolio is worth $0.00 and sells all its shares to repay the loan.

A strategy that, after it is set up, never needs cash added or taken out, so that every rebalance is paid for by the positions it already holds, is a [[self-financing portfolio]]. That is the property that makes replication over many steps work: if you had to top up the hedge along the way, its starting cost would not be the option's price. The same idea, with steps shrunk to zero, is the core of the [Black-Scholes PDE](#advanced-02-black-scholes-pde).

```figure flow
{ caption: `The self-financing hedge on the two-step tree: start with ${usd(vRoot)} and hold ${num(d0, 3)} shares; at day 15 rebalance to ${num(dUp, 3)} shares after a rise or to none after a fall, paid for from the portfolio itself.`, alt: 'Flowchart: set up the hedge today, rebalance on day 15 depending on the move, and end with the call payoff on day 30.', steps: [{ label: 'Today', sub: `${usd(vRoot)}: ${num(d0, 3)} shares, loan ${usd(-bond0)}` }, { label: 'Day 15', sub: `after a rise: ${num(dUp, 3)} shares, more borrowing; after a fall: sell all, repay` }, { label: 'Day 30', sub: 'portfolio equals call payoff', tone: 'accent' }], perRow: 3 }
```

## Convergence to Black-Scholes

With more steps the tree's grid of terminal prices gets finer and its terminal distribution approaches the lognormal. The tree price approaches the Black-Scholes price, but not smoothly.

```figure line
{ caption: `The tree price of the December 100 call against the number of steps. It zigzags around the Black-Scholes value of ${usd(bsP)}, above it for odd step counts and below for even ones, and the zigzag shrinks as the steps grow: ${usd(p10, 3)} at 10 steps, ${usd(p100, 3)} at 100.`, alt: 'A zigzag line of tree prices from 2 to 100 steps converging on a horizontal Black-Scholes line.', x: { min: 2, max: 100, fmt: 'num0', label: 'Steps in the tree' }, y: { fmt: 'usd', label: 'Call value' }, series: [{ name: 'Binomial tree', tone: 'call', points: conv }, { name: 'Black-Scholes', tone: 'ink', dash: true, points: [[2, bsP], [100, bsP]] }] }
```

The zigzag comes from the strike. With an even number of steps the tree has a terminal node exactly at $100, the strike, where the payoff's kink sits on a node; with an odd number the strike falls halfway between two nodes. How the kink lines up with the grid alternates as \(N\) changes, and so does the sign of the error. The error itself shrinks roughly in proportion to \(1/N\): doubling the steps from 100 to 200 cuts it from {{ num(cents(p100), 2) }} cents to {{ num(cents(p200), 2) }} cents.

:::example How close the tree gets
For the December 100 call, Black-Scholes gives {{ usd(bsP, 4) }}. The tree gives:

| Steps | Tree price | Error |
|---|---|---|
| 10 | {{ usd(p10, 4) }} | {{ signed(cents(p10), 2) }}¢ |
| 11 | {{ usd(p11, 4) }} | {{ signed(cents(p11), 2) }}¢ |
| 100 | {{ usd(p100, 4) }} | {{ signed(cents(p100), 2) }}¢ |
| 101 | {{ usd(p101, 4) }} | {{ signed(cents(p101), 2) }}¢ |
| average of 100 and 101 | {{ usd(avg, 4) }} | {{ signed(cents(avg), 3) }}¢ |
| 1,000 | {{ usd(p1000, 4) }} | {{ signed(cents(p1000), 2) }}¢ |

At 1,000 steps the tree is within a tenth of a cent of the formula. Averaging two neighbouring step counts cancels most of the zigzag for about {{ pct(nodes100pair / nodes1000, 0) }} of the work: the 100- and 101-step trees have {{ int(nodes100pair) }} nodes between them, against {{ int(nodes1000) }} for one tree of 1,000 steps.
:::

```figure compare
{ caption: `Tree error against Black-Scholes, in cents per share. Neighbouring step counts err in opposite directions, so averaging 100 and 101 steps (${signed(cents(avg), 3)}¢) beats either alone and even beats 1,000 steps (${signed(cents(p1000), 2)}¢).`, alt: 'Bars of tree error in cents for 10, 11, 100 and 101 steps, the average of 100 and 101, and 1,000 steps.', series: [{ name: 'Error (cents)', tone: 'accent' }], groups: [['10', p10], ['11', p11], ['100', p100], ['101', p101], ['Avg 100/101', avg], ['1,000', p1000]].map(([l, v]) => ({ label: l, values: [cents(v)] })), fmt: 'num', axisFmt: 'num' }
```

The reason the tree converges is visible in its terminal distribution. With one step per day, the 30-step tree's 31 terminal prices carry binomial probabilities, \(\binom{N}{j} p^j (1-p)^{N-j}\) for \(j\) up moves. Spread each node's probability over the gap to its neighbours and it traces the lognormal density from [Math Foundations](#advanced-01) almost exactly. The tree's log return to expiration has a standard deviation of {{ pct(treeSd, 3) }}, against \(\sigma\sqrt{T}\) = {{ pct(sig * Math.sqrt(T), 3) }} for the lognormal, and its expected price is exactly the forward, {{ usd(treeMean, 4) }}.

```figure line
{ caption: `The 30-step tree's terminal probabilities, spread over the gaps between nodes, against the lognormal density of ACME's December price. Already at one step per day the two nearly coincide.`, alt: 'A dashed line through the binomial node densities lying on top of a smooth lognormal density curve centred near $100.', x: { min: 78, max: 124, fmt: 'strike', label: 'ACME price at December expiration' }, y: { fmt: 'pct1', label: 'Probability per $1', zero: true }, series: [{ name: 'Lognormal', tone: 'ink', points: lnDens }, { name: '30-step tree', tone: 'call', dash: true, points: treeDens }] }
```

## What desks use trees for

For a European option on a stock with a constant yield, nobody needs a tree: the formula is exact and instant. Trees earn their place where the formula has no answer. At any node the tree can compare holding the option with exercising it, which prices American options; and it can drop the stock by a cash dividend on the right date, which prices discrete dividends. Both are later Lessons in this Module. Production systems use a few hundred steps, often with refinements: averaging neighbouring step counts as above, or replacing the last step with the Black-Scholes formula to smooth the kink at the strike.

The pricer below is the Black-Scholes formula the tree converges to. Set it to the December 100 call to see the {{ usd(bsP) }} target, then raise the volatility: \(u\) and \(d\) spread apart, both the tree and the formula rise, and the same convergence applies at every volatility.

```tool pricer
{ S: 100, K: 100, dte: 30, iv: sig, r: RATE, q: ACME.q, type: 'call' }
```

:::key
A CRR tree uses \(u = e^{\sigma\sqrt{\Delta t} }\), \(d = 1/u\) and \(p = (e^{(r-q)\Delta t} - d)/(u - d)\), which match the lognormal model's mean and variance as \(\Delta t \to 0\). Price by backward induction: each node is the discounted risk-neutral average of the next two. The hedge at each node is self-financing. The tree price converges to Black-Scholes with an error roughly proportional to \(1/N\) that alternates in sign between odd and even step counts.
:::

```quiz
- q: >-
    On the two-step December tree, \(u\) = {{ num(t2.u, 4) }} and \(d\) = {{ num(t2.d, 4) }}. A colleague computes \(p = (1 - d)/(u - d)\) = {{ num(pNoCarry, 4) }}. What is the right value and what did they leave out?
  choices:
    - >-
      {{ num(t2.p, 4) }}; they left out the growth factor \(e^{(r-q)\Delta t}\) = {{ num(g2, 6) }}
    - >-
      {{ num(0.5, 4) }}; CRR trees always use one half
    - >-
      {{ num(pNoCarry, 4) }} is right; carry only matters for long-dated options
  answer: 0
  explain: >-
    The risk-neutral probability makes the stock grow at \(r - q\): \(p = (e^{(r-q)\Delta t} - d)/(u - d)\) = {{ num(t2.p, 4) }}. Using 1 in place of \(e^{(r-q)\Delta t}\) prices as if the rate equalled the yield. One half is only the limit as the steps shrink, and the carry term matters at every maturity, it just matters more at long ones.
- q: >-
    At a node of the two-step December tree, the call is worth {{ usd(qVu) }} after an up move and {{ usd(qVd) }} after a down move. What is it worth at the node?
  choices:
    - >-
      {{ usd(qNode) }}
    - >-
      {{ usd((qVu + qVd) / 2) }}
    - >-
      {{ usd(qVu) }}
  answer: 0
  explain: >-
    Discount the risk-neutral average over one 15-day step: {{ num(disc2, 6) }} × ({{ num(t2.p, 4) }} × {{ num(qVu, 2) }} + {{ num(1 - t2.p, 4) }} × {{ num(qVd, 2) }}) = {{ usd(qNode) }}. A plain average ignores both the risk-neutral weights and the discounting, and taking the up value alone prices the call as if a rise were certain.
- q: >-
    Why does the tree price of the December 100 call jump above and below Black-Scholes as the number of steps goes from even to odd?
  choices:
    - >-
      Rounding errors build up with more steps
    - >-
      The strike sits exactly on a terminal node for even step counts and between nodes for odd ones, so the payoff's kink is sampled differently
    - >-
      The risk-neutral probability alternates between above and below one half
  answer: 1
  explain: >-
    With \(d = 1/u\) and an even number of steps, one terminal node lands exactly on $100; with an odd number, $100 falls between two nodes. The kinked payoff is approximated differently in the two cases, so the error flips sign. Rounding is negligible at these sizes, and \(p\) stays slightly below one half for every step count (it is {{ num(t3.p, 4) }} at 30 steps); it does not alternate.
- q: >-
    The 100-step tree misprices the December 100 call by {{ num(cents(p100), 2) }} cents. Roughly what error should you expect at 200 steps?
  choices:
    - >-
      About {{ num(cents(p100) / 4, 2) }} cents
    - >-
      About {{ num(cents(p100) / 2, 2) }} cents
    - >-
      About the same; the error is set by the strike
  answer: 1
  explain: >-
    The CRR error shrinks roughly in proportion to \(1/N\), so doubling the steps halves it: the 200-step tree errs by {{ num(cents(p200), 2) }} cents. A quarter would be a \(1/N^2\) method, which CRR is not. The strike's position causes the zigzag, but its size still shrinks as the grid gets finer.
```
