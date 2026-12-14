---
title: Replication in one step
summary: Price an option in a one-step model by building it from shares and a loan, show that the price cannot depend on the chance of an up move, and find the risk-neutral probability that falls out.
builds_on: [core-04-put-call-parity, core-05-delta, advanced-01]
---

```calc
const T1 = 30 / 365;
const grow = Math.exp(RATE * T1);
const disc = 1 / grow;
const rep = binomial.replicateOneStep({ S: 100, Su: 110, Sd: 90, Vu: 10, Vd: 0, r: RATE, dt: T1 });
const repP = binomial.replicateOneStep({ S: 100, Su: 110, Sd: 90, Vu: 0, Vd: 10, r: RATE, dt: T1 });
const loan = -rep.bond;
const owe = loan * grow;
const fwd = 100 * grow;
const pRN = rep.riskNeutralUp;
const ev = (p) => disc * p * 10;
const quoteHi = 6, quoteLo = 4.5;
const edgeHi = quoteHi - rep.value, edgeLo = rep.value - quoteLo;
const parity = 100 - 100 * disc;
const hedged = [{ kind: 'call', qty: 1, strike: 100, premium: rep.value, dte: 30, iv: 0.30 }, { kind: 'stock', qty: -50, price: 100 }];
const hedgedPnl = payoff.pnlAtExpiry(hedged, 110);
const grid = Array.from({ length: 81 }, (_, i) => 80 + i * 0.5);
const q1 = binomial.replicateOneStep({ S: 100, Su: 120, Sd: 85, Vu: 20, Vd: 0, r: RATE, dt: T1 });
const pBad = (100 * grow - 101) / (110 - 101);
const bullPrice = ev(0.8), bearPrice = ev(0.2);
```

Every pricing model on an options desk, from a binomial tree to Black-Scholes, rests on one argument: if you can build an option's payoff out of things that already have prices, the option must cost what the ingredients cost. This Lesson makes that argument in the smallest possible world, where the stock can take only two values, and finds three results that carry through the rest of the Module. The option is copied with shares and a loan; the price does not depend on anyone's view of where the stock is going; and a "probability" appears that is not a forecast at all.

## A world with two outcomes

Start with a deliberately crude model of ACME. The stock is at $100 today. In 30 days, when the December options expire, it will be at either $110 or $90, and nothing else. You can borrow or lend at the 4% [[risk-free rate]], buy or sell any number of shares (fractions allowed), and trade without costs. To keep the first model clean, set ACME's dividend aside; the [binomial trees Lesson](#advanced-02-binomial-trees) adds a yield and [Discrete dividends](#advanced-02-discrete-dividends) puts back the real $0.50.

Take the December 100 [[call]]. In this world its payoff is easy: $10 if ACME goes to $110, nothing if it goes to $90. The question is what it should cost today.

```figure line
{ caption: 'The one-step model: ACME at $100 today goes to $110 or $90 in 30 days. The December 100 call pays $10 in the first case and nothing in the second.', alt: 'A tree with one node at $100 on day 0 branching to $110 and $90 on day 30, labelled with the call payoff in each.', x: { min: -4, max: 46, fmt: 'num0', label: 'Day' }, y: { fmt: 'usd0', label: 'ACME', min: 84, max: 116 }, series: [{ name: 'Tree', tone: 'muted', points: [[0, 100], [30, 110], [0, 100], [30, 90]] }], dots: [{ x: 0, y: 100, label: 'ACME $100', tone: 'ink' }, { x: 30, y: 110, label: 'ACME $110, call pays $10', tone: 'call', below: false }, { x: 30, y: 90, label: 'ACME $90, call pays $0', tone: 'muted', below: true }], height: 240 }
```

## Copying the call with shares and a loan

The call's payoff moves $10 when ACME moves $20. A position that holds half a share moves the same $10 over the same range. Half a share is worth $55 at $110 and $45 at $90, though, while the call is worth $10 and $0. The difference is exactly $45 in both outcomes, and a fixed amount owed in both outcomes is a loan. So hold half a share and borrow whatever amount grows to $45 by expiration.

:::example Building the December 100 call in the one-step model
Buy 0.5 shares of ACME for $50.00 and borrow {{ usd(loan, 4) }} at 4% for 30 days. The loan grows by a factor \(e^{0.04 \times 30/365}\) = {{ num(grow, 6) }} to exactly {{ usd(owe) }}.

| | ACME goes to $110 | ACME goes to $90 |
|---|---|---|
| 0.5 shares worth | $55.00 | $45.00 |
| Loan repaid | −{{ usd(owe) }} | −{{ usd(owe) }} |
| **Portfolio** | **{{ usd(55 - owe) }}** | **{{ usd(45 - owe) }}** |
| December 100 call pays | $10.00 | $0.00 |

The portfolio pays what the call pays in both outcomes. It costs $50.00 of shares minus {{ usd(loan, 4) }} borrowed, a net {{ usd(rep.value, 4) }} today: {{ usd(rep.value * 100) }} per contract.
:::

Building a position out of other instruments so that it pays the same in every outcome is called [[replication]], and the portfolio is the *replicating portfolio*. The number of shares in it, 0.5, is the option's [[delta]] in this model: the change in the option's value divided by the change in the stock's.

```figure compare
{ caption: `In both outcomes the half share minus the ${usd(owe)} loan repayment equals the call's payoff: ${usd(10)} at $110 and ${usd(0)} at $90.`, alt: 'Grouped bars for ACME at $110 and $90: value of half a share, loan repayment, portfolio total, and call payoff; the last two match in each group.', series: [{ name: '0.5 shares', tone: 's4' }, { name: 'Loan repaid', tone: 'muted' }, { name: 'Portfolio', tone: 'accent' }, { name: 'Call pays', tone: 'call' }], groups: [{ label: 'ACME at $110', values: [55, -owe, 55 - owe, 10] }, { label: 'ACME at $90', values: [45, -owe, 45 - owe, 0] }], fmt: 'usd', axisFmt: 'usd0' }
```

The match holds only at the two prices the model allows. Across all prices the replicating portfolio is a straight line, half a share minus a fixed debt, while the call is a hockey stick. The two touch at $90 and $110 and nowhere else. That is the model's weakness, and the next Lesson removes it by letting the stock take more values.

```figure line
{ caption: `The replicating portfolio (0.5 shares minus ${usd(owe)} owed) is a straight line that meets the call's payoff exactly at $90 and $110, the only two prices the one-step model allows.`, alt: 'The call payoff at expiration, flat at zero then rising, and a straight line crossing it at $90 and $110.', x: { min: 80, max: 120, fmt: 'strike', label: 'ACME price in 30 days' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'December 100 call', tone: 'call', points: grid.map((s) => [s, Math.max(s - 100, 0)]) }, { name: 'Replicating portfolio', tone: 'accent', dash: true, points: grid.map((s) => [s, 0.5 * s - owe]) }], dots: [{ x: 90, y: 0, label: '$90', below: true, tone: 'ink' }, { x: 110, y: 10, label: '$110', below: false, tone: 'ink' }] }
```

## Why the price must be the replication cost

Suppose a market maker offers the December 100 call at $6.00 in this world. You sell it to them, and at the same time buy the replicating portfolio for {{ usd(rep.value, 4) }}. You collect {{ usd(edgeHi, 4) }} per share today, {{ usd(edgeHi * 100) }} per contract. At expiration the half share pays off the loan and covers whatever you owe on the call, in both outcomes, so nothing can go wrong. That is an [[arbitrage]]. If the call were offered at $4.50 instead, you would do the reverse: buy the call, sell 0.5 shares short and lend {{ usd(loan, 4) }}, collecting {{ usd(edgeLo, 4) }} per share today with nothing owed later.

```figure flow
{ caption: `The arbitrage against a $6.00 call: sell it, buy the replicating portfolio for ${usd(rep.value)}, keep ${usd(edgeHi)} per share today. At expiration the portfolio pays exactly what the call costs you, at $110 or $90.`, alt: 'Flowchart: sell the call for $6.00, buy half a share, borrow, keep the difference, then at expiration the portfolio settles the call and the loan.', steps: [{ label: 'Sell the call', sub: 'receive $6.00' }, { label: 'Buy 0.5 shares', sub: 'pay $50.00' }, { label: 'Borrow', sub: `receive ${usd(loan)}` }, { label: 'Keep today', sub: `${usd(edgeHi)} per share`, tone: 'gain' }, { label: 'At expiration', sub: 'shares repay the loan and the call, in both outcomes', tone: 'accent' }], perRow: 5 }
```

Pricing an option as the cost of the portfolio that replicates it, on the grounds that any other price hands someone an arbitrage, is [[no-arbitrage pricing]]. It needs no opinion about the stock. It needs only that the replicating portfolio exists and that its ingredients have prices.

The same steps work for any payoff in any one-step model. Here they are once in general.

:::derivation The one-step replication formula
**Assumptions.** One period of length \(\Delta t\) years. The stock is at \(S\) today and will be at \(S_u\) or \(S_d\) at the end, with \(S_d < S_u\). Money can be borrowed or lent at the continuously compounded rate \(r\), so \(B\) dollars today grow to \(B\,e^{r\Delta t}\). Shares can be bought or sold short in any quantity, with no costs and no dividend during the period. The option pays \(V_u\) if the stock ends at \(S_u\) and \(V_d\) if it ends at \(S_d\).

**The portfolio.** Hold \(\Delta\) shares and a bond position \(B\) (a negative \(B\) is a loan). It costs \(\Delta S + B\) today.

**Matching the payoff.** For it to pay what the option pays in both outcomes,
\[ \Delta S_u + B\,e^{r\Delta t} = V_u, \qquad \Delta S_d + B\,e^{r\Delta t} = V_d . \]

**Solve for \(\Delta\).** Subtract the second equation from the first; the bond terms cancel:
\[ \Delta\,(S_u - S_d) = V_u - V_d \quad\Longrightarrow\quad \Delta = \frac{V_u - V_d}{S_u - S_d} . \]

**Solve for \(B\).** From the first equation, \(B\,e^{r\Delta t} = V_u - \Delta S_u\). Substitute \(\Delta\) and put everything over \(S_u - S_d\):
\[ B\,e^{r\Delta t} = \frac{V_u (S_u - S_d) - (V_u - V_d) S_u}{S_u - S_d} = \frac{S_u V_d - S_d V_u}{S_u - S_d}, \qquad B = e^{-r\Delta t}\,\frac{S_u V_d - S_d V_u}{S_u - S_d} . \]

**The cost.** The option's value \(V\) is the portfolio's cost:
\[ V = \Delta S + B = \frac{(V_u - V_d)\,S + e^{-r\Delta t}(S_u V_d - S_d V_u)}{S_u - S_d} . \]
Take \(e^{-r\Delta t}\) outside by writing \(S = e^{-r\Delta t}\,S e^{r\Delta t}\), then collect the \(V_u\) terms and the \(V_d\) terms:
\[ V = e^{-r\Delta t}\,\frac{V_u\,(S e^{r\Delta t} - S_d) + V_d\,(S_u - S e^{r\Delta t})}{S_u - S_d} . \]

**Name the weights.** Define
\[ p = \frac{S e^{r\Delta t} - S_d}{S_u - S_d}, \qquad 1 - p = \frac{S_u - S e^{r\Delta t} }{S_u - S_d} . \]
The two fractions in \(V\) are exactly \(p\) and \(1 - p\), so
\[ V = e^{-r\Delta t}\,\bigl[\,p\,V_u + (1 - p)\,V_d\,\bigr] . \]
:::

The formula reads as an average of the two payoffs, weighted by \(p\) and \(1 - p\), discounted at the risk-free rate. Nothing in it refers to how likely the up move really is.

:::example Checking the formula on ACME
With \(S\) = $100, \(S_u\) = $110, \(S_d\) = $90, \(r\) = 4% and \(\Delta t = 30/365\):

- \(\Delta = (10 - 0)/(110 - 90)\) = {{ num(rep.shares, 2) }} shares, and \(B\) = {{ usd(rep.bond, 4) }}, as in the first Worked Example.
- \(p = (100 \times {{ num(grow, 6) }} - 90)/(110 - 90)\) = {{ num(pRN, 4) }}.
- \(V = {{ num(disc, 6) }} \times ({{ num(pRN, 4) }} \times 10 + {{ num(1 - pRN, 4) }} \times 0)\) = **{{ usd(rep.value, 4) }}**, the replication cost.

The December 100 put, which pays $0 at $110 and $10 at $90, comes out the same way: \(\Delta\) = {{ num(repP.shares, 2) }} (short half a share), \(B\) = {{ usd(repP.bond, 4) }} lent, value {{ usd(repP.value, 4) }}. The call minus the put is {{ usd(rep.value - repP.value, 4) }}, and [[put-call parity]] without a dividend says it must be \(S - K e^{-r\Delta t}\) = {{ usd(parity, 4) }}. The model agrees with parity, as any arbitrage-free model must.
:::

## The probability that is not a forecast

Two analysts look at the same one-step world. One thinks ACME goes up with probability 70%, the other 30%. If each priced the call as the expected payoff discounted at 4%, they would quote {{ usd(ev(0.7)) }} and {{ usd(ev(0.3)) }}. Both quotes are arbitraged by the trade above. The only price either can quote safely is {{ usd(rep.value) }}, and they agree on it despite opposite views, because replication never used the probability of an up move.

```figure compare
{ caption: `Discounting the expected payoff gives a different "price" for every view of the up-move probability, from ${usd(ev(0.3))} to ${usd(ev(0.7))}. The replication cost is ${usd(rep.value)} whatever the view.`, alt: 'Bars for up-move probabilities of 30%, 50% and 70%: discounted expected payoff rises with the probability; replication cost stays the same.', series: [{ name: 'Discounted expected payoff', tone: 's3' }, { name: 'Replication cost', tone: 'accent' }], groups: [0.3, 0.5, 0.7].map((p) => ({ label: `Up move ${pct(p, 0)} likely`, values: [ev(p), rep.value] })), fmt: 'usd', axisFmt: 'usd' }
```

The real-world probability affects how much the stock is expected to earn, and investors' expected return on the stock is built into today's $100 price. The option's price is pinned to the stock's price by replication, so whatever the market believes about ACME reaches the option through \(S\), not through a separate probability.

The weight \(p\) still behaves like a probability: it lies between 0 and 1 and the two weights add to 1. Look at what it does to the stock itself:
\[ p\,S_u + (1 - p)\,S_d = S_d + p\,(S_u - S_d) = S_d + (S e^{r\Delta t} - S_d) = S\,e^{r\Delta t} . \]
Under \(p\), the stock is expected to grow at exactly the risk-free rate, like a riskless bond. That is why \(p\) is called the [[risk-neutral probability]]: it is the probability that would price everything correctly in a world where investors demanded no reward for risk. It is a pricing weight, derived from \(S\), \(S_u\), \(S_d\) and \(r\), and it says nothing about what ACME will actually do.

```figure ladder
{ caption: `The risk-neutral probability is where the forward price, ${usd(fwd)}, sits between the two outcomes: ${usd(fwd - 90)} of the ${usd(20)} range above $90, so p = ${num(pRN, 4)}.`, alt: 'A price line from $88 to $112 with marks at $90, the forward price and $110; the segment from $90 to the forward is labelled p times the range.', min: 88, max: 112, fmt: 'usd', points: [{ x: 90, label: 'Down', tone: 'put' }, { x: fwd, label: 'Forward', tone: 'accent' }, { x: 110, label: 'Up', tone: 'call' }], zones: [{ from: 90, to: fwd, label: `${usd(fwd - 90)} = p × $20`, tone: 'neutral' }, { from: fwd, to: 110, label: `${usd(110 - fwd)} = (1 − p) × $20`, tone: 'neutral' }] }
```

The picture also shows the one condition the model needs. The forward price \(S e^{r\Delta t}\) must lie strictly between \(S_d\) and \(S_u\), so that \(0 < p < 1\). If even the down outcome beat the forward, borrowing to buy the stock would make money in both outcomes; if even the up outcome fell short of it, shorting the stock and lending the proceeds would. A model in which \(p\) falls outside 0 to 1 contains an arbitrage before any option is priced.

## The hedged position

Turn the replication around. If you own the call and sell 0.5 shares short against it, you hold the call minus its replicating shares, which is the loan with the sign flipped: a position worth exactly −{{ usd(owe) }} per share at expiration in both outcomes. That is a riskless position. Its P&L at expiration is fixed in advance at {{ signedUsd(hedgedPnl) }} per contract in either outcome, and that is exactly the interest the {{ usd(loan * 100) }} of cash the trade frees up earns over 30 days, so with the interest counted the position breaks even. Riskless positions earn the risk-free rate and nothing more, which is the no-arbitrage argument seen from the trader's side.

The builder below holds one December 100 call at {{ usd(rep.value) }} and 50 shares short. Read the P&L at $90 and at $110: the same. Then read it at $100, where the line is far from flat. In the one-step model that price cannot happen; in reality it can, which is why a real hedge has to be adjusted as the stock moves.

```tool position-builder
{ title: 'One December 100 call, hedged with 50 shares short', legs: [{ kind: 'call', qty: 1, strike: 100, premium: rep.value, dte: 30, iv: 0.30 }, { kind: 'stock', qty: -50, price: 100 }], range: [80, 120], showToday: false }
```

:::key
In a one-step model, \(\Delta = (V_u - V_d)/(S_u - S_d)\) shares plus a bond replicate any option, and no arbitrage forces its price to equal the replication cost, \(V = e^{-r\Delta t}[\,p V_u + (1 - p) V_d\,]\) with \(p = (S e^{r\Delta t} - S_d)/(S_u - S_d)\). The real-world probability of an up move never enters. \(p\) is the risk-neutral probability: the weight under which the stock grows at the risk-free rate.
:::

```quiz
- q: >-
    In a different one-step model ACME goes from $100 to either $120 or $85 in 30 days. How many shares replicate one December 100 call?
  choices:
    - >-
      {{ num(q1.shares, 3) }}
    - >-
      {{ num(0.5, 3) }}
    - >-
      {{ num(20 / 120, 3) }}
  answer: 0
  explain: >-
    \(\Delta = (V_u - V_d)/(S_u - S_d) = (20 - 0)/(120 - 85)\) = {{ num(q1.shares, 3) }}. The call's payoff changes by $20 while the stock's changes by $35, and the shares must change by the same $20. Half a share was right only for the $110/$90 model; dividing the up payoff by the up price ignores the down outcome.
- q: >-
    In the $110/$90 model, a bullish analyst puts the chance of an up move at 80% and a bearish one at 20%. What price should each quote for the December 100 call?
  choices:
    - >-
      {{ usd(bullPrice) }} and {{ usd(bearPrice) }}
    - >-
      Both {{ usd(rep.value) }}
    - >-
      Both {{ usd(ev(0.5)) }}, splitting the difference
  answer: 1
  explain: >-
    The call can be built from 0.5 shares and a {{ usd(loan) }} loan for {{ usd(rep.value) }}, whatever anyone believes. Quote {{ usd(bullPrice) }} and the market sells you calls while buying the replicating portfolio; quote {{ usd(bearPrice) }} and it does the reverse. A 50% weight is not special either: the pricing weight is the risk-neutral {{ num(pRN, 4) }}.
- q: >-
    In the $110/$90 model, someone offers to sell you the December 100 call for $4.50. What locks in a riskless profit?
  choices:
    - >-
      Buy the call, sell 0.5 shares short and lend {{ usd(loan) }}
    - >-
      Buy the call and hold it to expiration
    - >-
      Buy the call, buy 0.5 shares and borrow {{ usd(loan) }}
  answer: 0
  explain: >-
    The call is {{ usd(edgeLo) }} cheaper than the portfolio that replicates it, so buy the call and sell that portfolio: short 0.5 shares (receive $50.00) and lend {{ usd(loan) }}. You keep {{ usd(edgeLo) }} per share today; at expiration the call plus the loan repayment buy back the half share in both outcomes. Holding the call alone is a bet, not an arbitrage, and buying shares as well doubles the bet instead of hedging it.
- q: >-
    A colleague's one-step model has ACME going from $100 to either $110 or $101 in 30 days, with a 4% rate. What is wrong with it?
  choices:
    - >-
      Nothing; the up move is just larger than the down move
    - >-
      The risk-neutral probability comes out at {{ num(pBad, 3) }}, so the model contains an arbitrage
    - >-
      The call cannot be replicated because its payoff is zero in one outcome
  answer: 1
  explain: >-
    The forward price is {{ usd(fwd) }}, below even the down outcome of $101, so \(p = ({{ num(fwd, 3) }} - 101)/(110 - 101)\) = {{ num(pBad, 3) }}, outside 0 to 1. Borrowing $100 to buy a share then makes money in both outcomes: you owe {{ usd(fwd) }} and hold at least $101. Unequal moves are fine on their own, and a zero payoff in one state is replicated like any other.
```
