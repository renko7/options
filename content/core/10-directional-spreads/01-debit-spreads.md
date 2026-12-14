---
title: "Debit spreads: the bull call and the bear put"
summary: Build a bull call spread and a bear put spread, compute their max profit, max loss and break-even, and know how they behave before expiration.
---

```calc
const env = { r: RATE, q: ACME.q };
const exp = expiryDate(30);
const dec = chain(ACME, { dte: 30 });
const R = (k) => dec.rows.find((r) => r.strike === k);
const fillD = (m) => Math.ceil((m + 0.02) * 20 - 1e-9) / 20;
// bull call 100/105
const c100 = R(100).call, c105 = R(105).call;
const bcMid = c100.mid - c105.mid, bcNat = c100.ask - c105.bid, bcFill = fillD(bcMid);
const bc = [
  { kind: 'call', qty: 1, strike: 100, premium: bcFill + c105.mid, dte: 30, iv: c100.iv },
  { kind: 'call', qty: -1, strike: 105, premium: c105.mid, dte: 30, iv: c105.iv },
];
const bcs = payoff.summary(bc);
const lc = [{ kind: 'call', qty: 1, strike: 100, premium: c100.ask, dte: 30, iv: c100.iv }];
const lcs = payoff.summary(lc);
// bear put 100/95
const p100 = R(100).put, p95 = R(95).put;
const bpMid = p100.mid - p95.mid, bpNat = p100.ask - p95.bid, bpFill = fillD(bpMid);
const bp = [
  { kind: 'put', qty: 1, strike: 100, premium: bpFill + p95.mid, dte: 30, iv: p100.iv },
  { kind: 'put', qty: -1, strike: 95, premium: p95.mid, dte: 30, iv: p95.iv },
];
const bps = payoff.summary(bp);
const G = (S, d) => payoff.positionGreeks(bc, S, d, env);
const prices = [90, 95, 100, 102, 105, 110, 120];
const gr = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const legLine = (legs, a, b) => gr(a, b).map((x) => [x, payoff.pnlAtExpiry(legs, x)]);
const crossBC = 105 + (c100.ask - bcFill);
const d10at105 = payoff.pnlAt(bc, 105, 10, env), d10at110 = payoff.pnlAt(bc, 110, 10, env), d20at110 = payoff.pnlAt(bc, 110, 20, env);
const ladLo = Math.floor((bcMid - 0.2) * 20) / 20, ladHi = Math.ceil((bcNat + 0.15) * 20) / 20;
const lp = [{ kind: 'put', qty: 1, strike: 100, premium: p100.ask, dte: 30, iv: p100.iv }];
const lps = payoff.summary(lp);
const crossBP = 95 - (p100.ask - bpFill);
```

A long call is the simplest bullish trade, and the [[long call]] Lesson in [Payoffs at expiration](#core-03) showed its weakness: you pay for every possible rally, including the ones you do not expect. If you think ACME will rise to about $105 over the next month, the part of the call's price that pays for $120 or $130 is money spent on outcomes you do not believe in. A [[vertical spread]] sells that part back.

```figure stack
{ caption: `Split the December 100 call (mid ${usd(c100.mid)}) at $105. About ${usd(c100.mid - c105.mid)} pays for ACME's move from $100 to $105; the other ${usd(c105.mid)} pays for everything above $105, and is exactly what the 105 call sells for.`, alt: `One bar for the December 100 call split into the $100 to $105 band, ${usd(c100.mid - c105.mid)}, and the part above $105, ${usd(c105.mid)}.`, fmt: 'usd', labelWidth: 150, bars: [{ label: 'December 100 call', parts: [{ label: '$100 to $105', value: c100.mid - c105.mid, tone: 'call' }, { label: 'Above $105', value: c105.mid, tone: 'muted' }] }] }
```


## The bull call spread

A [[bull call spread]] is a long call plus a short call at a higher strike, in the same expiration. Both legs are calls, both expire together, and only the strikes differ: that is what "vertical" means (strikes are listed vertically on a chain). Because the call you buy costs more than the call you sell, you pay to open it, so it is a [[debit spread]]. The distance between the strikes is the [[spread width]].

Spreads are entered as one [[complex order]] at a net price, not leg by leg. The *natural* price pays the ask on the leg you buy and takes the bid on the leg you sell; the mid is halfway between. In this Module, fills are a limit order placed a little worse than the mid, rounded to a nickel, which is how a patient trader usually gets filled on a liquid spread.

```figure ladder
{ caption: `Three prices for the same spread: the mid ${usd(bcMid, 3)}, this Module's fill ${usd(bcFill)}, and the natural ${usd(bcNat)}, which pays both bid-ask spreads in full.`, alt: 'Price ladder of the 100/105 bull call spread: mid, fill a little above it, and natural price higher still.', min: ladLo, max: ladHi, fmt: 'usd3', points: [{ x: bcMid, label: 'Mid', tone: 'ink' }, { x: bcFill, label: 'Fill', tone: 'accent' }, { x: bcNat, label: 'Natural', tone: 'loss' }], zones: [{ from: bcFill, to: bcNat, label: 'Saved against the natural', tone: 'gain' }] }
```


:::example The December 100/105 bull call spread
ACME is at $100. In the December expiration ({{ longDate(exp) }}, 30 days):

- buy the 100 call (bid {{ usd(c100.bid) }}, ask {{ usd(c100.ask) }});
- sell the 105 call (bid {{ usd(c105.bid) }}, ask {{ usd(c105.ask) }}).

The natural price is {{ usd(bcNat) }}; the mid is {{ usd(bcMid, 3) }}. You are filled at **{{ usd(bcFill) }}**, a debit of {{ usd(bcFill * 100) }}.

At expiration:

- **ACME at or below $100**: both calls expire worthless. You lose the debit, {{ usd(-bcs.maxLoss) }}. That is the [[max loss]].
- **ACME at $105 or above**: the 100 call is worth $5 more than the 105 call, whatever the price. You collect the $5 width less the debit: ($5 − {{ usd(bcFill) }}) × 100 = {{ usd(bcs.maxProfit) }}, the [[max profit]].
- **In between**, the spread is worth ACME minus $100. You [[break even|break-even]] at $100 + {{ usd(bcFill) }} = **{{ usd(bcs.breakevens[0]) }}**.
:::

```figure line
{ caption: `The two legs and their sum, at expiration. Dashed blue is the long December 100 call, dashed purple the short December 105 call, solid green the spread. Above $105 the short call's loss cancels the long call's gain, so the spread stops at ${usd(bcs.maxProfit)}; below $100 both expire and you lose the ${usd(-bcs.maxLoss)} debit; in between it crosses zero at ${usd(bcs.breakevens[0])}.`, alt: 'Three lines: long 100 call, short 105 call and the spread, which is flat, rises between $100 and $105, then flat.', x: { min: 90, max: 115, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: '100/105 spread', tone: 'accent', points: legLine(bc, 90, 115) }, { name: 'Long 100 call', tone: 'call', dash: true, points: legLine([bc[0]], 90, 115) }, { name: 'Short 105 call', tone: 's4', dash: true, points: legLine([bc[1]], 90, 115) }], height: 340, marks: [{ x: bcs.breakevens[0], label: `Break-even ${usd(bcs.breakevens[0])}` }], dots: [{ x: 93, y: bcs.maxLoss, label: `Max loss ${usd(bcs.maxLoss, 0)}`, tone: 'loss', below: false, anchor: 'middle' }, { x: 112, y: bcs.maxProfit, label: `Max profit ${usd(bcs.maxProfit, 0)}`, tone: 'gain', below: true, anchor: 'middle' }] }
```


For any debit spread, with width \(W\) and debit \(D\):

\[ \text{max loss} = D, \qquad \text{max profit} = W - D, \qquad \text{break-even} = K_L \pm D \]

where \(K_L\) is the long strike, with \(+\) for a call spread and \(-\) for a put spread. The reward-to-risk ratio here is {{ usd(bcs.maxProfit) }} to {{ usd(-bcs.maxLoss) }}.

## What you gave up, and what you got

Compare the spread with buying the 100 call alone at its ask of {{ usd(c100.ask) }}:

| ACME at expiration | Long 100 call | 100/105 bull call spread |
|---|---|---|
{{ prices.map((S) => `| $${S} | ${usd(payoff.pnlAtExpiry(lc, S))} | ${usd(payoff.pnlAtExpiry(bc, S))} |`).join('\n') }}

The spread costs {{ usd((c100.ask - bcFill) * 100) }} less, loses less if ACME goes nowhere, breaks even {{ usd(lcs.breakevens[0] - bcs.breakevens[0]) }} sooner, and does better at every price up to {{ usd(105 + (c100.ask - bcFill)) }}. Above that, the long call keeps going and the spread does not. If your target really is about $105, the spread expresses it better and more cheaply. If you think ACME could double, it is the wrong trade.

```figure line
{ caption: `Green is the 100/105 bull call spread at expiration; blue is the 100 call bought alone at ${usd(c100.ask)}. At or below $100 the spread loses ${usd(-bcs.maxLoss)} against ${usd(-lcs.maxLoss)}; it breaks even at ${usd(bcs.breakevens[0])}, ${usd(lcs.breakevens[0] - bcs.breakevens[0])} sooner than the call's ${usd(lcs.breakevens[0])}. It stays ahead up to ${usd(crossBC)}; past that the call keeps rising and the spread stops at ${usd(bcs.maxProfit)}.`, alt: `Two P&L lines: the long 100 call and the 100/105 spread; the spread is higher until ${usd(crossBC)}, then the call is higher.`, height: 280, x: { min: 90, max: 120, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: '100/105 bull call spread', tone: 'accent', points: legLine(bc, 90, 120) }, { name: 'Long 100 call', tone: 'call', points: legLine(lc, 90, 120) }], dots: [{ x: 91, y: bcs.maxLoss, label: `Max loss ${signedUsd(bcs.maxLoss, 0)} / ${signedUsd(lcs.maxLoss, 0)}`, tone: 'accent', below: false, anchor: 'start' }, { x: 91, y: lcs.maxLoss, tone: 'call' }, { x: bcs.breakevens[0], y: 0, label: `Spread break-even ${usd(bcs.breakevens[0])}`, tone: 'accent', below: false, anchor: 'end' }, { x: lcs.breakevens[0], y: 0, label: `Call break-even ${usd(lcs.breakevens[0])}`, tone: 'call', below: true, anchor: 'start' }, { x: crossBC, y: payoff.pnlAtExpiry(lc, crossBC), label: `Max ${signedUsd(bcs.maxProfit, 0)}; lines cross at ${usd(crossBC)}`, tone: 'gain', below: false, anchor: 'end' }] }
```


## The bear put spread

The mirror image for a bearish view is the [[bear put spread]]: buy a put, sell a put at a lower strike, same expiration.

:::example The December 100/95 bear put spread
Buy the December 100 put (ask {{ usd(p100.ask) }}) and sell the December 95 put (bid {{ usd(p95.bid) }}). Natural {{ usd(bpNat) }}, mid {{ usd(bpMid, 3) }}, filled at **{{ usd(bpFill) }}**.

- Max loss: the debit, {{ usd(-bps.maxLoss) }}, if ACME finishes at or above $100.
- Max profit: ($5 − {{ usd(bpFill) }}) × 100 = {{ usd(bps.maxProfit) }}, if ACME finishes at or below $95.
- Break-even: $100 − {{ usd(bpFill) }} = {{ usd(bps.breakevens[0]) }}.
:::

```figure line
{ caption: `Orange is the 100/95 bear put spread at expiration; dashed orange is the 100 put bought alone at ${usd(p100.ask)}. Above $100 the spread loses ${usd(-bps.maxLoss)} against ${usd(-lps.maxLoss)} for the put; it breaks even at ${usd(bps.breakevens[0])} against ${usd(lps.breakevens[0])}, and makes ${usd(bps.maxProfit)} at or below $95. The lines cross at ${usd(crossBP)}; below that the put alone keeps gaining.`, alt: 'Two P&L lines: the bear put spread, flat at a profit below $95, falling between $95 and $100, flat at a loss above; and the long 100 put, which keeps rising as ACME falls.', height: 280, x: { min: 82, max: 108, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true, min: -900 }, series: [{ name: '100/95 bear put spread', tone: 'put', points: legLine(bp, 82, 108) }, { name: 'Long 100 put', tone: 'put', dash: true, points: legLine(lp, 82, 108) }], dots: [{ x: 107, y: bps.maxLoss, tone: 'put' }, { x: 107, y: lps.maxLoss, label: `Max loss: spread ${signedUsd(bps.maxLoss, 0)}, put ${signedUsd(lps.maxLoss, 0)}`, tone: 'put', below: true, anchor: 'end', dy: 5 }, { x: bps.breakevens[0], y: 0, label: `Spread break-even ${usd(bps.breakevens[0])}`, tone: 'put', below: false, anchor: 'start' }, { x: lps.breakevens[0], y: 0, label: `Put break-even ${usd(lps.breakevens[0])}`, tone: 'put', below: true, anchor: 'end' }, { x: crossBP, y: bps.maxProfit, label: `Max ${signedUsd(bps.maxProfit, 0)}; lines cross at ${usd(crossBP)}`, tone: 'gain', below: true, anchor: 'end' }] }
```


Notice the bear put spread costs a little less than the bull call spread, although both are $5 wide and start at the money. Two things cause that. ACME's [[forward price]] is slightly above $100, because the interest rate exceeds the dividend yield, so the market leans very slightly toward higher prices. And the [[volatility skew]] makes the 95 put you sell relatively expensive, which lowers the net debit.

```figure payoffs
{ caption: `The two debit spreads side by side, profit or loss at expiration from $88 to $112. Both are $5 wide and start at the money; the bear put costs ${usd(bpFill * 100)} against ${usd(bcFill * 100)} for the bull call, so it also pays a little more at its best, ${usd(bps.maxProfit)} against ${usd(bcs.maxProfit)}.`, alt: 'Two small payoff charts: the 100/105 bull call spread rising between $100 and $105, and the 100/95 bear put spread rising as ACME falls from $100 to $95.', cols: 2, panels: [
  { title: '100/105 bull call spread', tone: 'call', legs: bc, range: [88, 112], notes: [`Debit ${usd(bcFill * 100, 0)} (fill ${usd(bcFill)})`, `Break-even ${usd(bcs.breakevens[0])}`] },
  { title: '100/95 bear put spread', tone: 'put', legs: bp, range: [88, 112], notes: [`Debit ${usd(bpFill * 100, 0)} (fill ${usd(bpFill)})`, `Break-even ${usd(bps.breakevens[0])}`] }] }
```


## Greeks: a spread changes character as the stock moves

At entry, with ACME at $100, the bull call spread has a [[position delta]] of {{ num(G(100, 0).delta, 1) }} shares, theta of {{ signedUsd(G(100, 0).theta) }} a day and vega of {{ signedUsd(G(100, 0).vega) }} per vol point. It is mildly bullish and mildly long volatility. That changes as ACME moves:

| ACME | Delta (shares) | Theta ($/day) | Vega ($/vol pt) |
|---|---|---|---|
{{ [95, 100, 105, 110].map((S) => `| $${S} | ${num(G(S, 0).delta, 1)} | ${signedUsd(G(S, 0).theta)} | ${signedUsd(G(S, 0).vega)} |`).join('\n') }}

Below the middle of the strikes the spread behaves like the long call it contains: time decay hurts and higher volatility helps. Above the middle it behaves like the short call: time decay helps, and higher volatility hurts, because more volatility raises the chance ACME falls back below $105. A debit spread is not simply "long premium"; which side dominates depends on where the stock is.

```figure line
{ caption: `The bull call spread's theta (green, dollars a day) and vega (purple, dollars per vol point) across ACME prices today. Both cross zero near the middle of the strikes, $102.50: below it the spread loses ${usd(-G(100, 0).theta)} a day to decay at $100, above it it earns ${usd(G(110, 0).theta)} a day at $110.`, alt: 'Two curves against ACME price: theta negative below about $102.50 and positive above; vega positive below and negative above.', x: { min: 90, max: 115, fmt: 'strike', label: 'ACME price today' }, y: { fmt: 'usd', zero: true, label: 'Dollars' }, series: [{ name: 'Theta ($ per day)', tone: 'accent', points: gr(90, 115).map((S) => [S, G(S, 0).theta]) }, { name: 'Vega ($ per vol point)', tone: 's4', points: gr(90, 115).map((S) => [S, G(S, 0).vega]) }], marks: [{ x: 102.5, label: 'Midpoint $102.50' }], dots: [{ x: 100, y: G(100, 0).theta, label: `$100: ${usd(G(100, 0).theta)} a day`, tone: 'accent', below: false, anchor: 'end' }, { x: 110, y: G(110, 0).theta, label: `$110: ${usd(G(110, 0).theta)} a day`, tone: 'accent', below: false, anchor: 'middle' }] }
```


## Before expiration: spreads are slow

Because the short call offsets most of the long call's moves, the spread's value changes slowly until late in its life. If ACME jumps to $105 ten days in, the spread shows {{ usd(payoff.pnlAt(bc, 105, 10, env)) }}, not {{ usd(bcs.maxProfit) }}; at $110 it shows {{ usd(payoff.pnlAt(bc, 110, 10, env)) }}. Twenty days in, at $110, it shows {{ usd(payoff.pnlAt(bc, 110, 20, env)) }}. The full width is only reached at expiration, or with the stock far beyond the short strike. Traders who need a fast payoff on a fast move prefer the outright call.

```figure line
{ caption: `The spread's profit or loss day by day with ACME held still: purple at $110, green at $105. It fills in slowly. At $105 it shows ${usd(d10at105)} on day 10 and reaches ${usd(bcs.maxProfit)} only at expiration; at $110 it shows ${usd(d10at110)} on day 10 and ${usd(d20at110)} on day 20.`, alt: 'Two curves of spread P&L against days passed, for ACME held at $105 and at $110, both rising to the maximum at day 30.', x: { min: 0, max: 30, fmt: 'num0', label: 'Days since opening the spread' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'ACME held at $110', tone: 's4', points: gr(0, 30).map((d) => [d, payoff.pnlAt(bc, 110, d, env)]) }, { name: 'ACME held at $105', tone: 'accent', points: gr(0, 30).map((d) => [d, payoff.pnlAt(bc, 105, d, env)]) }], dots: [{ x: 10, y: d10at105, label: `Day 10 at $105: ${usd(d10at105, 0)}`, tone: 'accent', below: true, anchor: 'start' }, { x: 10, y: d10at110, label: `Day 10 at $110: ${usd(d10at110, 0)}`, tone: 's4', below: false, anchor: 'end' }, { x: 20, y: d20at110, label: `Day 20: ${usd(d20at110, 0)}`, tone: 's4', below: false, anchor: 'end' }] }
```


The typical failure is not a crash but disappointment: ACME drifts to $101 and the spread is worth only $1 at expiration, a loss of {{ usd(-payoff.pnlAtExpiry(bc, 101)) }}. A debit spread needs the move, and needs it by expiration.

```tool position-builder
{ title: 'December 100/105 bull call spread', legs: bc, range: [88, 115] }
```

:::key
A debit spread buys one option and sells a further out-of-the-money option in the same expiration. Max loss is the debit, max profit is the width minus the debit, and break-even is the long strike plus (calls) or minus (puts) the debit. It is cheaper than the outright option and better at every price up to somewhat beyond the short strike, but its gain is capped and it reaches full value only near expiration.
:::

```quiz
- q: >-
    You buy the December 100/110 bull call spread for $3.00. What are its max profit, max loss and break-even?
  choices:
    - >-
      Max profit {{ usd((10 - 3) * 100) }}, max loss {{ usd(300) }}, break-even {{ usd(100 + 3) }}
    - >-
      Max profit {{ usd(10 * 100) }}, max loss {{ usd(300) }}, break-even {{ usd(100 + 3) }}
    - >-
      Max profit {{ usd((10 - 3) * 100) }}, max loss {{ usd(300) }}, break-even {{ usd(110 - 3) }}
  answer: 0
  explain: >-
    The width is $10, so max profit is ($10 − $3) × 100 = {{ usd((10 - 3) * 100) }}, max loss is the {{ usd(300) }} debit, and break-even is the long strike plus the debit, {{ usd(100 + 3) }}. {{ usd(10 * 100) }} forgets to subtract the debit; {{ usd(110 - 3) }} subtracts the debit from the short strike; a debit spread's break-even is measured from the long strike, the one you paid for.
- q: >-
    You hold the December 100/105 bull call spread bought for {{ usd(bcFill) }}. Ten days in, ACME is at $105. Why is your position worth less than the {{ usd(bcs.maxProfit) }} max profit?
  choices:
    - >-
      Because the short 105 call still has time value that offsets part of the long call's gain
    - >-
      Because the max profit is only paid if ACME is above $110
    - >-
      Because spreads lose money when volatility falls
  answer: 0
  explain: >-
    At expiration the spread is worth the full $5 width above $105, but with 20 days left both calls still carry time value, and the 105 call you are short is worth a lot more than nothing. The position shows {{ usd(payoff.pnlAt(bc, 105, 10, env)) }}. Max profit needs ACME at or above $105 at expiration, not $110. With ACME at $105 the spread's vega is negative, so a fall in volatility would actually help.
- q: >-
    ACME is at $100. Which statement about the 100/105 bull call spread's Greeks is correct?
  choices:
    - >-
      Its vega is positive at $100 and negative at $110
    - >-
      Its vega is always positive, because it is a debit spread
    - >-
      Its theta is always negative, because you paid to open it
  answer: 0
  explain: >-
    Near the long strike the long call dominates (vega {{ signedUsd(G(100, 0).vega) }}); beyond the short strike the short call dominates (vega {{ signedUsd(G(110, 0).vega) }}), and theta turns positive there too. Paying a debit does not fix the sign of the Greeks.
- q: >-
    You expect ACME to fall to about $95 by December expiration. Which trade fits best?
  choices:
    - >-
      The December 100/95 bear put spread for {{ usd(bpFill) }}
    - >-
      The December 100/105 bull call spread for {{ usd(bcFill) }}
    - >-
      The December 95 put alone
  answer: 0
  explain: >-
    The bear put spread pays its maximum, {{ usd(bps.maxProfit) }}, at exactly your target of $95 or below, for a {{ usd(bpFill * 100) }} risk. The 95 put alone would be worth nothing at $95. The bull call spread is a bullish trade.
```
