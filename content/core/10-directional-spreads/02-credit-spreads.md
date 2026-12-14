---
title: "Credit spreads: the bull put and the bear call"
summary: Build bull put and bear call spreads, compute their risk, and see why a credit spread and a debit spread on the same strikes are the same trade.
---

```calc
const env = { r: RATE, q: ACME.q };
const T = 30 / 365;
const dec = chain(ACME, { dte: 30 });
const R = (k) => dec.rows.find((r) => r.strike === k);
const fillD = (m) => Math.ceil((m + 0.02) * 20 - 1e-9) / 20;
const fillC = (m) => Math.floor((m - 0.02) * 20 + 1e-9) / 20;
// bull put 95/100: sell 100 put, buy 95 put
const p100 = R(100).put, p95 = R(95).put, p105 = R(105).put;
const bupMid = p100.mid - p95.mid, bupNat = p100.bid - p95.ask, bupFill = fillC(bupMid);
const bup = [
  { kind: 'put', qty: -1, strike: 100, premium: bupFill + p95.mid, dte: 30, iv: p100.iv },
  { kind: 'put', qty: 1, strike: 95, premium: p95.mid, dte: 30, iv: p95.iv },
];
const bups = payoff.summary(bup);
const gup = payoff.positionGreeks(bup, 100, 0, env);
// bear call 100/105: sell 100 call, buy 105 call
const c100 = R(100).call, c105 = R(105).call;
const bcMid = c100.mid - c105.mid, bcNat = c100.bid - c105.ask, bcFill = fillC(bcMid);
const bec = [
  { kind: 'call', qty: -1, strike: 100, premium: bcFill + c105.mid, dte: 30, iv: c100.iv },
  { kind: 'call', qty: 1, strike: 105, premium: c105.mid, dte: 30, iv: c105.iv },
];
const becs = payoff.summary(bec);
// parity: bull call 100/105 (debit) vs bull put 100/105 (credit)
const bullCallMid = c100.mid - c105.mid;
const bullPutMid = p105.mid - p100.mid;
const dfW = 5 * Math.exp(-RATE * T);
const bcD = fillD(bullCallMid);
const bpC = fillC(bullPutMid);
const bullCall = [
  { kind: 'call', qty: 1, strike: 100, premium: bcD + c105.mid, dte: 30, iv: c100.iv },
  { kind: 'call', qty: -1, strike: 105, premium: c105.mid, dte: 30, iv: c105.iv },
];
const bullPut = [
  { kind: 'put', qty: -1, strike: 105, premium: bpC + p100.mid, dte: 30, iv: p105.iv },
  { kind: 'put', qty: 1, strike: 100, premium: p100.mid, dte: 30, iv: p100.iv },
];
const s1 = payoff.summary(bullCall), s2 = payoff.summary(bullPut);
const g1 = payoff.positionGreeks(bullCall, 100, 0, env), g2 = payoff.positionGreeks(bullPut, 100, 0, env);
const gr = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const legLine = (legs, a, b) => gr(a, b).map((x) => [x, payoff.pnlAtExpiry(legs, x)]);
const nakedP = [{ kind: 'put', qty: -1, strike: 100, premium: p100.bid }];
const valCS = (S) => 100 * (Math.max(S - 100, 0) - Math.max(S - 105, 0));
const valPS = (S) => 100 * (Math.max(100 - S, 0) - Math.max(105 - S, 0));
const d10 = payoff.pnlAt(bup, 100, 10, env), d10v = payoff.pnlAt(bup, 100, 10, { ...env, ivShift: 0.05 }), d10at96 = payoff.pnlAt(bup, 96, 10, env);
```

The [debit spreads](#core-10-debit-spreads) in the previous Lesson buy the more valuable option and sell the cheaper one. Turn that around, selling the more valuable option and buying a cheaper one further out of the money as protection, and you collect a premium instead of paying one. That is a [[credit spread]]. There are two: the [[bull put spread]] and the [[bear call spread]].

## The bull put spread

Sell a put, and buy a put at a lower strike in the same expiration. You keep the credit if ACME stays above the short strike. The long put caps the loss: unlike a [cash-secured put](#core-09-cash-secured-put), below the lower strike every dollar the short put loses, the long put gains back.

```figure line
{ caption: `The bull put spread against the 100 put sold on its own. Above $95 the naked put earns ${usd(payoff.pnlAtExpiry(nakedP, 110) - payoff.pnlAtExpiry(bup, 110))} more, the cost of the 95 put; below $95 it keeps falling (${signedUsd(payoff.pnlAtExpiry(nakedP, 80))} at $80) while the spread stops at ${signedUsd(bups.maxLoss)}.`, alt: 'Two P&L lines: a short 100 put falling without a floor as ACME drops, and the 95/100 bull put spread, which goes flat below $95.', x: { min: 80, max: 110, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: '95/100 bull put spread', tone: 'accent', points: legLine(bup, 80, 110) }, { name: 'Short 100 put alone', tone: 'put', dash: true, points: legLine(nakedP, 80, 110) }], marks: [{ x: 95, label: 'Long put $95' }] }
```


:::example The December 95/100 bull put spread
ACME is at $100. Sell the December 100 put (bid {{ usd(p100.bid) }}) and buy the December 95 put (ask {{ usd(p95.ask) }}). The natural credit is {{ usd(bupNat) }}, the mid {{ usd(bupMid, 3) }}; you are filled at a credit of **{{ usd(bupFill) }}**, receiving {{ usd(bupFill * 100) }}.

At expiration:

- **ACME at or above $100**: both puts expire worthless. You keep the credit, {{ usd(bups.maxProfit) }}, the max profit.
- **ACME at or below $95**: the short 100 put costs you exactly $5 more than the long 95 put pays. You lose the width less the credit: ($5 − {{ usd(bupFill) }}) × 100 = {{ usd(-bups.maxLoss) }}.
- **Break-even**: the short strike minus the credit, $100 − {{ usd(bupFill) }} = **{{ usd(bups.breakevens[0]) }}**.

At entry the position has a delta of {{ num(gup.delta, 1) }} shares, theta {{ signedUsd(gup.theta) }} a day and vega {{ signedUsd(gup.vega) }} per vol point: bullish, paid by time, hurt by rising volatility.
:::

```figure exchange
{ caption: `Who owes what. Today you collect ${usd(bupFill * 100)} net. If ACME ends at or below $95, you are assigned on the 100 put and pay ${usd(10000, 0)} for 100 shares, then exercise the 95 put and sell them for ${usd(9500, 0)}: $500 out, less the credit, ${usd(-bups.maxLoss)}.`, alt: `Exchange diagram between you and the market. Today: you receive a net credit of ${usd(bupFill * 100)}. At expiration below $95: you pay $10,000 and receive 100 shares on the short put, then deliver the shares and receive $9,500 on the long put.`, left: 'You', right: 'Market', rows: [{ stages: [{ title: 'Today: open the spread', flows: [{ dir: 'left', label: `net credit ${usd(bupFill * 100, 0)}`, kind: 'cash' }, { dir: 'right', label: 'short 100 put', kind: 'option' }, { dir: 'left', label: 'long 95 put', kind: 'option' }] }, { title: 'If ACME ≤ $95 at expiry', flows: [{ dir: 'right', label: '$10,000 (100 put)', kind: 'cash' }, { dir: 'left', label: '100 ACME shares', kind: 'shares' }, { dir: 'right', label: '100 ACME shares', kind: 'shares' }, { dir: 'left', label: '$9,500 (95 put)', kind: 'cash' }] }] }] }
```


For any credit spread with width \(W\) and credit \(C\):

\[ \text{max profit} = C, \qquad \text{max loss} = W - C, \qquad \text{break-even} = K_S \mp C \]

where \(K_S\) is the short strike: minus the credit for a put spread, plus for a call spread.

## The bear call spread

The bearish version sells a call and buys a higher-strike call.

:::example The December 100/105 bear call spread
Sell the December 100 call (bid {{ usd(c100.bid) }}) and buy the December 105 call (ask {{ usd(c105.ask) }}). Natural {{ usd(bcNat) }}, mid {{ usd(bcMid, 3) }}, filled at a credit of **{{ usd(bcFill) }}**.

- Max profit: the credit, {{ usd(becs.maxProfit) }}, if ACME finishes at or below $100.
- Max loss: ($5 − {{ usd(bcFill) }}) × 100 = {{ usd(-becs.maxLoss) }}, if ACME finishes at or above $105.
- Break-even: $100 + {{ usd(bcFill) }} = {{ usd(becs.breakevens[0]) }}.
:::

```figure payoff
{ caption: `The December 100/105 bear call spread keeps the ${usd(becs.maxProfit)} credit at or below $100, loses ${usd(-becs.maxLoss)} at or above $105, and breaks even at ${usd(becs.breakevens[0])}.`, alt: 'P&L of the bear call spread at expiration: flat at a gain below $100, falling between $100 and $105, flat at a loss above $105.', legs: bec, range: [90, 115], dots: [{ x: 94, y: becs.maxProfit, label: `At or below $100: ${signedUsd(becs.maxProfit, 0)}`, tone: 'gain', below: true, anchor: 'middle' }, { x: 110, y: becs.maxLoss, label: `At or above $105: ${signedUsd(becs.maxLoss, 0)}`, tone: 'loss', below: false, anchor: 'middle' }] }
```


:::rule Margin for credit spreads (as of 2026)
Under FINRA and Reg T rules, a credit spread in a margin account requires collateral equal to its maximum loss: the width times the multiplier, less the credit received at most brokers. The 95/100 bull put spread ties up {{ usd(-bups.maxLoss) }}, not the $10,000 a cash-secured 100 put would. Spreads require a higher options approval level than covered calls; brokers that allow spreads in IRAs require that level there too. See [Accounts and orders](#core-08).
:::

```figure compare
{ caption: `Collateral for a bullish bet at the 100 strike: the 95/100 bull put spread ties up ${usd(-bups.maxLoss)}, its maximum loss; the 100 put sold cash-secured ties up ${usd(10000, 0)}.`, alt: 'Two bars of collateral: a small one for the 95/100 bull put spread and a much larger one for a cash-secured 100 put.', series: [{ name: 'Collateral', tone: 'accent' }], groups: [{ label: '95/100 bull put spread', values: [-bups.maxLoss] }, { label: 'Cash-secured 100 put', values: [10000] }], fmt: 'usd0' }
```


## The same strikes, the same trade

Here is the most useful fact about verticals. A bull call spread and a bull put spread **on the same two strikes** have the same payoff.

:::derivation Why a call spread and a put spread on the same strikes are equivalent
Take strikes \(K_1 < K_2\). At expiration, for any stock price \(S\):

\[ \max(S - K_1, 0) - \max(K_1 - S, 0) = S - K_1 \]

because exactly one of the two terms is nonzero (or both are zero at \(S = K_1\)). The same holds for \(K_2\). Subtract the second identity from the first:

\[ \big[ C_{K_1} - C_{K_2} \big] - \big[ P_{K_1} - P_{K_2} \big] = (S - K_1) - (S - K_2) = K_2 - K_1 \]

Write \(X\) for the bull call spread's value at expiration, \(C_{K_1} - C_{K_2}\). The bull put spread is long the \(K_1\) put and short the \(K_2\) put, so its value at expiration is \(P_{K_1} - P_{K_2}\), which by the identity is always \(X - W\), where \(W = K_2 - K_1\).

A bull call spread bought for a debit \(D\) ends with P&L \(X - D\). A bull put spread sold for a credit \(C\) ends with \((X - W) + C\). These are equal at every stock price exactly when \(D + C = W\). Before expiration, the fixed amount \(W\) is worth its present value, so today's prices must satisfy

\[ D + C = W e^{-rT} \]

or an [[arbitrage]] exists. This is [[put-call parity]] applied to each strike and subtracted; dividends cancel because both strikes see the same ones.
:::

```figure line
{ caption: 'The identity drawn: at expiration the 100/105 call spread (long 100 call, short 105 call) is always worth exactly $500 more than the 100/105 put spread (long 100 put, short 105 put), wherever ACME ends.', alt: 'Two parallel lines of value at expiration, both flat, rising between $100 and $105, then flat; the call spread line sits $500 above the put spread line everywhere.', x: { min: 90, max: 115, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true, label: 'Value at expiration' }, series: [{ name: 'Call spread value, X', tone: 'call', points: gr(90, 115).map((S) => [S, valCS(S)]) }, { name: 'Put spread value, X − W', tone: 'put', points: gr(90, 115).map((S) => [S, valPS(S)]) }], dots: [{ x: 95, y: valCS(95), label: 'X = $0', tone: 'call', below: false, anchor: 'middle' }, { x: 95, y: valPS(95), label: 'X − W = −$500', tone: 'put', below: true, anchor: 'middle' }] }
```


:::example The 100/105 bull call spread against the 100/105 bull put spread
At the mids, the December 100/105 bull call spread costs {{ usd(bullCallMid, 3) }} and the 100/105 bull put spread (sell the 105 put, buy the 100 put) brings in {{ usd(bullPutMid, 3) }}. Their sum is {{ usd(bullCallMid + bullPutMid, 3) }}; the $5 width discounted at 4% for 30 days is {{ usd(dfW, 3) }}.

Filled a little worse than the mid, the call spread costs {{ usd(bcD) }} and the put spread collects {{ usd(bpC) }}:

| | Bull call 100/105 (debit) | Bull put 100/105 (credit) |
|---|---|---|
| Cash at entry | pay {{ usd(bcD * 100) }} | receive {{ usd(bpC * 100) }} |
| Max profit | {{ usd(s1.maxProfit) }} | {{ usd(s2.maxProfit) }} |
| Max loss | {{ usd(-s1.maxLoss) }} | {{ usd(-s2.maxLoss) }} |
| Break-even | {{ usd(s1.breakevens[0]) }} | {{ usd(s2.breakevens[0]) }} |
| Delta / theta / vega at $100 | {{ num(g1.delta, 1) }} / {{ signedUsd(g1.theta) }} / {{ signedUsd(g1.vega) }} | {{ num(g2.delta, 1) }} / {{ signedUsd(g2.theta) }} / {{ signedUsd(g2.vega) }} |

Same payoff, same Greeks. One collects cash and posts collateral equal to its max loss; the other pays cash equal to its max loss. Either way, {{ usd(-s1.maxLoss) }} is at risk.
:::

```figure stack
{ caption: `Parity in one bar: the call spread's mid debit, ${usd(bullCallMid, 3)}, plus the put spread's mid credit, ${usd(bullPutMid, 3)}, add up to ${usd(bullCallMid + bullPutMid, 3)}, the $5 width discounted for 30 days (${usd(dfW, 3)}).`, alt: 'One bar split into the bull call spread debit and the bull put spread credit, totalling the discounted $5 width.', fmt: 'usd', labelWidth: 140, bars: [{ label: '100/105, at mids', parts: [{ label: 'Call spread debit', value: bullCallMid, tone: 'call' }, { label: 'Put spread credit', value: bullPutMid, tone: 'put' }], total: usd(dfW, 3) }] }
```


So "debit spread versus credit spread" is not a choice between strategies. It is a choice between two ways of writing the same bet. A credit spread is not more likely to win than the debit spread on the same strikes; it is the same position. What does differ:

- **Which options are in the money.** In the bull put 100/105, the short 105 put is in the money from the start, so it carries [[early exercise]] risk (deep in-the-money American puts are sometimes exercised early). In the bull call 100/105, the short leg is the out-of-the-money 105 call.
- **Liquidity.** Out-of-the-money options usually have tighter markets and more open interest. Traders build the spread from whichever type is out of the money: calls for spreads above the stock price, puts for spreads below it.
- **Cash flow and interest.** The credit spread puts cash in your account, but the collateral is held against it, so there is little practical difference.

That is why traders talk about "selling a put spread" when the strikes are below the market (a bull put spread made of out-of-the-money puts) and "buying a call spread" when the strikes are above it. The choice of strikes is the real decision, and it is the subject of the [next Lesson](#core-10-choosing-strikes).

```figure ladder
{ caption: 'The habit in one line: for strikes below the stock, build the spread from out-of-the-money puts ("sell a put spread"); for strikes above it, from out-of-the-money calls ("buy a call spread"). Either way the short leg starts out of the money.', alt: 'Price ladder with ACME at $100: the zone below is labelled put spreads from out-of-the-money puts, the zone above call spreads from out-of-the-money calls.', min: 85, max: 115, points: [{ x: 100, label: 'ACME', tone: 'ink' }], zones: [{ to: 100, label: 'Strikes below: use puts', tone: 'put' }, { from: 100, label: 'Strikes above: use calls', tone: 'call' }] }
```


## Before expiration and the failure mode

Credit spreads collect most of their profit through time decay, slowly. Ten days into the 95/100 bull put spread, with ACME unchanged at $100, the position shows {{ usd(payoff.pnlAt(bup, 100, 10, env)) }}. If implied volatility rises 5 points with ACME unchanged, it shows {{ usd(payoff.pnlAt(bup, 100, 10, { ...env, ivShift: 0.05 })) }} instead. If ACME drops to $96 in those ten days, it shows {{ usd(payoff.pnlAt(bup, 96, 10, env)) }}.

```figure compare
{ caption: `The 95/100 bull put spread ten days in. Unchanged at $100 it shows ${signedUsd(d10)}; add 5 points of implied volatility and it shows ${signedUsd(d10v)}; a drop to $96 shows ${signedUsd(d10at96)}, against a maximum of ${signedUsd(bups.maxProfit)}.`, alt: 'Three bars of P&L ten days in: small gain unchanged, smaller with higher volatility, a loss after a drop to $96.', series: [{ name: 'P&L on day 10', tone: 'accent' }], groups: [{ label: 'ACME $100', values: [d10] }, { label: 'ACME $100, IV +5', values: [d10v] }, { label: 'ACME $96', values: [d10at96] }], fmt: 'signed' }
```


The failure mode is the reverse of the debit spread's: many small wins and an occasional full loss. A trader who sells credit spreads with a {{ usd(bups.maxProfit) }} target and a {{ usd(-bups.maxLoss) }} risk needs to win more than {{ pct(-bups.maxLoss / (bups.maxProfit - bups.maxLoss), 0) }} of the time just to break even. Judge credit spreads by that arithmetic, not by how often they win.

```tool position-builder
{ title: 'December 95/100 bull put spread', legs: bup, range: [88, 110] }
```

:::key
A credit spread sells the more valuable option and buys a cheaper one further out as protection. Max profit is the credit, max loss is the width minus the credit, and break-even is the short strike minus (puts) or plus (calls) the credit. By put-call parity, a bull put spread and a bull call spread on the same strikes are the same trade: the debit plus the credit equals the width, discounted.
:::

```quiz
- q: >-
    You sell the December 95/100 bull put spread for {{ usd(bupFill) }}. ACME finishes at $97. What is your P&L?
  choices:
    - >-
      {{ usd(payoff.pnlAtExpiry(bup, 97)) }}
    - >-
      {{ usd(bups.maxProfit) }}
    - >-
      {{ usd(bups.maxLoss) }}
  answer: 0
  explain: >-
    The short 100 put is $3 in the money and the long 95 put is worthless, so you owe $300 against the {{ usd(bupFill * 100) }} credit: {{ usd(payoff.pnlAtExpiry(bup, 97)) }}. You keep the full credit only above $100, and lose the maximum only at or below $95.
- q: >-
    The December 100/105 bull call spread trades at {{ usd(bullCallMid, 3) }} at the mid. Roughly what should the December 100/105 bull put spread bring in at the mid?
  choices:
    - >-
      About {{ usd(dfW - bullCallMid, 2) }}
    - >-
      About {{ usd(bullCallMid, 2) }}, the same as the call spread
    - >-
      About $5.00
  answer: 0
  explain: >-
    The call spread's debit plus the put spread's credit must equal the width discounted to today, {{ usd(dfW, 3) }}. So the put spread should bring in about {{ usd(dfW, 3) }} − {{ usd(bullCallMid, 3) }} = {{ usd(dfW - bullCallMid, 2) }}. If the put spread were priced like the call spread, at about {{ usd(bullCallMid, 2) }}, you could buy the call spread and also buy the put spread (the 100/105 bear put) for well under the width; together they pay exactly $5 at expiration wherever ACME ends, a riskless profit.
- q: >-
    Which statement about a credit spread and a debit spread on the same two strikes and expiration is true?
  choices:
    - >-
      The credit spread has a higher probability of profit
    - >-
      They have the same payoff and Greeks; they differ in cash flow, which legs are in the money and early-exercise risk
    - >-
      The debit spread has unlimited upside
  answer: 1
  explain: >-
    Put-call parity makes them the same position: same max profit, max loss, break-even and Greeks. The probability of profit is the same because the break-even is the same. What differs is practical: one pays cash and one posts collateral, and the in-the-money short leg of one of them can be exercised early.
- q: >-
    You sell a credit spread that can make {{ usd(bups.maxProfit) }} and lose {{ usd(-bups.maxLoss) }}. Ignoring partial outcomes, how often must it win just to break even?
  choices:
    - >-
      More than {{ pct(-bups.maxLoss / (bups.maxProfit - bups.maxLoss), 0) }} of the time
    - >-
      More than 50% of the time
    - >-
      More than {{ pct(bups.maxProfit / (bups.maxProfit - bups.maxLoss), 0) }} of the time
  answer: 0
  explain: >-
    With win W and loss L, break-even needs p × W = (1 − p) × L, so p = L / (W + L) = {{ usd(-bups.maxLoss) }} / {{ usd(bups.maxProfit - bups.maxLoss) }} = {{ pct(-bups.maxLoss / (bups.maxProfit - bups.maxLoss), 0) }}. 50% would be right only if the win and loss were equal; {{ pct(bups.maxProfit / (bups.maxProfit - bups.maxLoss), 0) }} swaps the two.
```
