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
const beWin = -bups.maxLoss / (bups.maxProfit - bups.maxLoss); // win rate at which wins and full losses cancel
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
const W100 = (105 - 100) * 100, k100 = 100 * 100, k95 = 95 * 100;
const valCS = (S) => 100 * (Math.max(S - 100, 0) - Math.max(S - 105, 0));
const valPS = (S) => 100 * (Math.max(100 - S, 0) - Math.max(105 - S, 0));
const d10 = payoff.pnlAt(bup, 100, 10, env), d10v = payoff.pnlAt(bup, 100, 10, { ...env, ivShift: 0.05 }), d10at96 = payoff.pnlAt(bup, 96, 10, env);
const nakedC = [{ kind: 'call', qty: -1, strike: 100, premium: c100.bid }];
const nps = payoff.summary(nakedP), ncs = payoff.summary(nakedC);
```

The [debit spreads](#core-10-debit-spreads) in the previous Lesson buy the more valuable option and sell the cheaper one. Turn that around, selling the more valuable option and buying a cheaper one further out of the money as protection, and you collect a premium instead of paying one. That is a [[credit spread]]. There are two: the [[bull put spread]] and the [[bear call spread]].

## The bull put spread

Sell a put, and buy a put at a lower strike in the same expiration. You keep the credit if ACME stays above the short strike. The long put caps the loss: unlike a [cash-secured put](#core-09-cash-secured-put), below the lower strike every dollar the short put loses, the long put gains back.

```figure line
{ caption: `Green is the 95/100 bull put spread at expiration; dashed orange is the 100 put sold on its own. Above $100 the naked put keeps ${usd(nps.maxProfit)} against the spread's ${usd(bups.maxProfit)} (the difference pays for the 95 put), and it breaks even a little lower, ${usd(nps.breakevens[0])} against ${usd(bups.breakevens[0])}. Below $95 the naked put keeps falling (${signedUsd(payoff.pnlAtExpiry(nakedP, 82), 0)} at $82) while the spread stops at ${signedUsd(bups.maxLoss)}.`, alt: 'Two P&L lines: a short 100 put falling without a floor as ACME drops, and the 95/100 bull put spread, which goes flat below $95.', height: 280, x: { min: 80, max: 110, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: '95/100 bull put spread', tone: 'accent', points: legLine(bup, 80, 110) }, { name: 'Short 100 put alone', tone: 'put', dash: true, points: legLine(nakedP, 80, 110) }], marks: [{ x: 95, label: 'Long put $95' }], dots: [{ x: 108, y: bups.maxProfit, tone: 'accent' }, { x: 108, y: nps.maxProfit, label: `Max: spread ${signedUsd(bups.maxProfit, 0)}, naked ${signedUsd(nps.maxProfit, 0)}`, tone: 'gain', below: false, anchor: 'end' }, { x: bups.breakevens[0], y: 0, label: `Break-evens ${usd(bups.breakevens[0])} / ${usd(nps.breakevens[0])}`, tone: 'accent', below: true, anchor: 'start' }, { x: 84, y: bups.maxLoss, label: `Max loss ${signedUsd(bups.maxLoss, 0)}`, tone: 'loss', below: false, anchor: 'start' }, { x: 82, y: payoff.pnlAtExpiry(nakedP, 82), label: `Naked put at $82: ${signedUsd(payoff.pnlAtExpiry(nakedP, 82), 0)}`, tone: 'put', below: true, anchor: 'start' }] }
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
{ caption: `You (left) and the market (right): the buyer of your 100 put and the seller of your 95 put, both cleared through the OCC. Today you collect ${usd(bupFill * 100)} net. At or above $100 on ${longDate(expiryDate(30))} both puts expire and you keep it. At or below $95 you are assigned on the 100 put and pay ${usd(k100, 0)} for 100 shares, then exercise the 95 put and sell them for ${usd(k95, 0)}: ${usd(k100 - k95, 0)} out, less the credit, ${signedUsd(bups.maxLoss)}, however far ACME has fallen.`, alt: `Exchange diagram between you and the market. Today: you receive a net credit of ${usd(bupFill * 100)}. At expiration above $100: nothing. Below $95: you pay ${usd(k100, 0)} and receive 100 shares on the short put, then deliver the shares and receive ${usd(k95, 0)} on the long put.`, left: 'You', right: 'Market', leftSub: ['short 100 put', 'long 95 put'], rightSub: ['other sides', 'via the OCC'], repeatTitles: true, boxWidth: 116, rows: [
  { label: 'Today', stages: [{ title: 'Nov 18: open the spread as one order', flows: [{ dir: 'left', label: `net credit ${usd(bupFill * 100, 0)} (100 put sold, 95 put bought)`, kind: 'cash' }], foot: [`You: ${signedUsd(bupFill * 100)} now; at most ${usd(-bups.maxLoss)} at risk`] }] },
  { label: '≥ $100', stages: [{ title: 'Expiry with ACME at or above $100', flows: [], note: 'both puts expire worthless', foot: [`You: keep the credit, ${signedUsd(bups.maxProfit)}`], footTone: 'gain' }] },
  { label: '≤ $95', stages: [{ title: 'Expiry with ACME at $90: assigned on the 100 put', flows: [{ dir: 'right', label: `${usd(k100, 0)} (the 100 strike)`, kind: 'cash' }, { dir: 'left', label: `100 ACME shares (worth ${usd(90 * 100, 0)})`, kind: 'shares' }], foot: [] }] },
  { label: '', stages: [{ title: 'Same day: your 95 put is exercised', flows: [{ dir: 'right', label: '100 ACME shares', kind: 'shares' }, { dir: 'left', label: `${usd(k95, 0)} (the 95 strike)`, kind: 'cash' }], foot: [`You: ${usd(k100 - k95, 0)} out, less the ${usd(bupFill * 100)} credit = ${signedUsd(bups.maxLoss)}, the most you can lose`], footTone: 'loss' }] }] }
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

```figure line
{ caption: `Blue is the 100/105 bear call spread at expiration; dashed blue is the 100 call sold on its own. At or below $100 the spread keeps ${usd(becs.maxProfit)} against ${usd(ncs.maxProfit)} for the naked call; they break even at ${usd(becs.breakevens[0])} and ${usd(ncs.breakevens[0])}. Above $105 the spread stops at ${signedUsd(becs.maxLoss)} while the naked call keeps losing $100 for every $1 (${signedUsd(payoff.pnlAtExpiry(nakedC, 118), 0)} at $118).`, alt: 'Two P&L lines: the bear call spread, flat at a gain below $100, falling between $100 and $105, flat at a loss above $105; and the short 100 call, which keeps falling as ACME rises.', height: 280, x: { min: 90, max: 120, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: '100/105 bear call spread', tone: 'call', points: legLine(bec, 90, 120) }, { name: 'Short 100 call alone', tone: 'call', dash: true, points: legLine(nakedC, 90, 120) }], marks: [{ x: 105, label: 'Long call $105' }], dots: [{ x: 92, y: becs.maxProfit, tone: 'call' }, { x: 92, y: ncs.maxProfit, label: `Max: spread ${signedUsd(becs.maxProfit, 0)}, naked ${signedUsd(ncs.maxProfit, 0)}`, tone: 'gain', below: false, anchor: 'start' }, { x: becs.breakevens[0], y: 0, label: `Break-evens ${usd(becs.breakevens[0])} / ${usd(ncs.breakevens[0])}`, tone: 'call', below: true, anchor: 'end' }, { x: 116, y: becs.maxLoss, label: `Max loss ${signedUsd(becs.maxLoss, 0)}`, tone: 'loss', below: false, anchor: 'end' }, { x: 118, y: payoff.pnlAtExpiry(nakedC, 118), label: `Naked call at $118: ${signedUsd(payoff.pnlAtExpiry(nakedC, 118), 0)}`, tone: 'call', below: true, anchor: 'end' }] }
```


:::rule Margin for credit spreads (as of 2026)
Under FINRA and Reg T rules, a credit spread in a margin account requires collateral equal to its maximum loss: the width times the multiplier, less the credit received at most brokers. The 95/100 bull put spread ties up {{ usd(-bups.maxLoss) }}, not the $10,000 a cash-secured 100 put would. Spreads require a higher options approval level than covered calls; brokers that allow spreads in IRAs require that level there too. See [Accounts and orders](#core-08).
:::

```figure compare
{ caption: `Collateral for a bullish bet at the 100 strike: the 95/100 bull put spread ties up ${usd(-bups.maxLoss)}, its maximum loss; the 100 put sold cash-secured ties up ${usd(k100, 0)}.`, alt: 'Two bars of collateral: a small one for the 95/100 bull put spread and a much larger one for a cash-secured 100 put.', series: [{ name: 'Collateral', tone: 'accent' }], groups: [{ label: '95/100 bull put spread', values: [-bups.maxLoss] }, { label: 'Cash-secured 100 put', values: [k100] }], fmt: 'usd0' }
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
{ caption: `The identity drawn. Blue is what the 100/105 call spread is worth at expiration, X; orange is what the 100/105 put spread is worth, X − W. At expiration the 100/105 call spread (long 100 call, short 105 call) is always worth exactly W = ${usd(W100, 0)} more than the 100/105 put spread (long 100 put, short 105 put), wherever ACME ends.`, alt: `Two parallel lines of value at expiration, both flat, rising between $100 and $105, then flat; the call spread line sits ${usd(W100, 0)} above the put spread line everywhere.`, x: { min: 90, max: 115, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true, label: 'Value at expiration' }, series: [{ name: 'Call spread value, X', tone: 'call', points: gr(90, 115).map((S) => [S, valCS(S)]) }, { name: 'Put spread value, X − W', tone: 'put', points: gr(90, 115).map((S) => [S, valPS(S)]) }], dots: [{ x: 95, y: valCS(95), label: `X = ${usd(valCS(95), 0)}`, tone: 'call', below: false, anchor: 'middle' }, { x: 95, y: valPS(95), label: `X − W = ${signedUsd(valPS(95), 0)}`, tone: 'put', below: false, anchor: 'middle' }] }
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

```figure payoffs
{ caption: `The table as two pictures, profit or loss at expiration from $92 to $113. The debit spread (left) and the credit spread (right) on the same 100 and 105 strikes have the same shape and the same numbers within a few dollars. Parity explains why: the call spread's mid debit, ${usd(bullCallMid, 3)}, plus the put spread's mid credit, ${usd(bullPutMid, 3)}, is ${usd(bullCallMid + bullPutMid, 3)}, within a cent of the $5 width discounted for 30 days, ${usd(dfW, 3)}.`, alt: 'Two small payoff charts with the same shape: the 100/105 bull call spread and the 100/105 bull put spread, each flat at a loss below $100, rising to $105, flat at a gain above.', cols: 2, panels: [
  { title: 'Bull call 100/105 (debit)', tone: 'call', legs: bullCall, range: [92, 113], notes: [`Pay ${usd(bcD * 100, 0)} today`, `Break-even ${usd(s1.breakevens[0])}`] },
  { title: 'Bull put 100/105 (credit)', tone: 'put', legs: bullPut, range: [92, 113], notes: [`Receive ${usd(bpC * 100, 0)}; post ${usd(-s2.maxLoss, 0)} collateral`, `Break-even ${usd(s2.breakevens[0])}`] }] }
```


So "debit spread versus credit spread" is not a choice between strategies. It is a choice between two ways of writing the same bet. A credit spread is not more likely to win than the debit spread on the same strikes; it is the same position. What does differ:

- **Which options are in the money.** In the bull put 100/105, the short 105 put is in the money from the start, so it carries [[early exercise]] risk (deep in-the-money American puts are sometimes exercised early). In the bull call 100/105, the short leg is the out-of-the-money 105 call.
- **Liquidity.** Out-of-the-money options usually have tighter markets and more open interest. Traders build the spread from whichever type is out of the money: calls for spreads above the stock price, puts for spreads below it.
- **Cash flow and interest.** The credit spread puts cash in your account, but the collateral is held against it, so there is little practical difference.

That is why traders talk about "selling a put spread" when the strikes are below the market (a bull put spread made of out-of-the-money puts) and "buying a call spread" when the strikes are above it. The choice of strikes is the real decision, and it is the subject of the [next Lesson](#core-10-choosing-strikes).

## Before expiration and the failure mode

Credit spreads collect most of their profit through time decay, slowly. Ten days into the 95/100 bull put spread, with ACME unchanged at $100, the position shows {{ usd(payoff.pnlAt(bup, 100, 10, env)) }}. If implied volatility rises 5 points with ACME unchanged, it shows {{ usd(payoff.pnlAt(bup, 100, 10, { ...env, ivShift: 0.05 })) }} instead. If ACME drops to $96 in those ten days, it shows {{ usd(payoff.pnlAt(bup, 96, 10, env)) }}.

```figure compare
{ caption: `The 95/100 bull put spread ten days in. Unchanged at $100 it shows ${signedUsd(d10)}; add 5 points of implied volatility and it shows ${signedUsd(d10v)}; a drop to $96 shows ${signedUsd(d10at96)}, against a maximum of ${signedUsd(bups.maxProfit)}.`, alt: 'Three bars of P&L ten days in: small gain unchanged, smaller with higher volatility, a loss after a drop to $96.', series: [{ name: 'P&L on day 10', tone: 'accent' }], groups: [{ label: 'ACME $100', values: [d10] }, { label: 'ACME $100, IV +5', values: [d10v] }, { label: 'ACME $96', values: [d10at96] }], fmt: 'signed' }
```


The failure mode is the reverse of the debit spread's: many small wins and an occasional full loss. A trader who sells credit spreads with a {{ usd(bups.maxProfit) }} target and a {{ usd(-bups.maxLoss) }} risk needs to win more than {{ pct(-bups.maxLoss / (bups.maxProfit - bups.maxLoss), 0) }} of the time just to break even. Judge credit spreads by that arithmetic, not by how often they win.

```figure stack
{ caption: `The break-even arithmetic over 100 trades of the 95/100 bull put spread. The top bar is what ${int(100 * beWin)} wins of ${usd(bups.maxProfit, 0)} each bring in; the bottom bar is what the other ${int(100 - 100 * beWin)} full losses of ${usd(-bups.maxLoss, 0)} each take away. The two bars are the same length, ${usd(100 * beWin * bups.maxProfit, 0)}: winning ${pct(beWin, 0)} of the time only breaks even.`, alt: `Two equal bars: ${int(100 * beWin)} wins at ${usd(bups.maxProfit, 0)} and ${int(100 - 100 * beWin)} losses at ${usd(-bups.maxLoss, 0)}, both ${usd(100 * beWin * bups.maxProfit, 0)}.`, withTool: true, fmt: 'usd0', labelWidth: 170, bars: [{ label: `${int(100 * beWin)} wins`, parts: [{ label: `${signedUsd(bups.maxProfit, 0)} each`, value: 100 * beWin * bups.maxProfit, tone: 'gain' }] }, { label: `${int(100 - 100 * beWin)} full losses`, parts: [{ label: `${signedUsd(bups.maxLoss, 0)} each`, value: -(100 - 100 * beWin) * bups.maxLoss, tone: 'loss' }] }] }
```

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
