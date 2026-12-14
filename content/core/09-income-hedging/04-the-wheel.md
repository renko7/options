---
title: The wheel, honestly
summary: Run the cycle of cash-secured puts and covered calls, and see why it is a short-volatility strategy whose real risk shows up in sharp declines.
---

```calc
const env = { r: RATE, q: ACME.q };
const dec = chain(ACME, { dte: 30 });
const p95 = dec.rows.find((r) => r.strike === 95).put;
const prem1 = p95.bid;
const csp = [{ kind: 'put', qty: -1, strike: 95, premium: prem1, dte: 30, iv: p95.iv }];
const eff = 95 - prem1;
const g1 = payoff.positionGreeks(csp, 100, 0, env);
// after a fall to $80: the next month's calls, 30 days out
const low = chain(ACME, { dte: 30, spot: 80 });
const lc = (k) => low.rows.find((r) => r.strike === k).call;
const c85 = lc(85), c90 = lc(90), c95 = lc(95);
const stockLoss80 = (80 - eff) * 100;
const phase2 = [{ kind: 'stock', qty: 100, price: 95 }, { kind: 'call', qty: -1, strike: 85, premium: c85.bid, dte: 30, iv: c85.iv }];
const g2 = payoff.positionGreeks(phase2, 80, 0, env);
const calledAt85 = prem1 * 100 + c85.bid * 100 + (85 - 95) * 100;
const holdAt95 = prem1 * 100 + c95.bid * 100;
// rally path
const rally = 115;
const gr = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const legLine = (legs, a, b) => gr(a, b).map((x) => [x, payoff.pnlAtExpiry(legs, x)]);
const stock100 = [{ kind: 'stock', qty: 100, price: 100 }];
const cyc = (k, c) => [{ kind: 'stock', qty: 100, price: 95 }, { kind: 'call', qty: -1, strike: k, premium: c.bid }];
const cycLine = (legs) => gr(70, 105).map((x) => [x, payoff.pnlAtExpiry(legs, x) + prem1 * 100]);
const quiet = Array.from({ length: 12 }, (_, m) => [m, m * prem1 * 100]);
const months = quiet.concat([[12, 11 * prem1 * 100 + stockLoss80]]);
const rallyLbl = usd(rally, 0);
const sh100 = (x) => (x - 100) * 100;
const calledAt90 = prem1 * 100 + c90.bid * 100 + (90 - 95) * 100;
```

[[The wheel]] is one of the most popular option strategies among individual traders. It is easy to describe, it produces income most months, and it can be presented as "getting paid to buy stocks you like, then getting paid to sell them." All of that is true. What the description leaves out is the shape of the risk, and this Lesson is about that.

## The cycle

1. **Sell a [cash-secured put](#core-09-cash-secured-put)** below the current price. If it expires worthless, keep the premium and sell another.
2. **If assigned**, you now own 100 shares at the strike. Start selling [covered calls](#core-09-covered-call) against them, usually at or above your cost.
3. **If the shares are called away**, you are back to cash. Go to step 1.

```figure flow
{ caption: `The wheel's four stages, left to right, with this Lesson's first turn written under each: what you collect or pay there. If the put expires instead of being assigned, you stay in the first box and sell another; once the shares are called away, the last box sends you back to the first. At every stage you are short an option.`, alt: 'Flow: sell a cash-secured put; if assigned, own 100 shares at $95; sell covered calls; if called away, back to cash; repeat.', steps: [{ label: 'Sell a cash-secured put', sub: `Dec 95 put: +${usd(prem1 * 100, 0)}; if it expires, sell another`, tone: 'put' }, { label: 'Own 100 shares at the strike', sub: 'pay $9,500 from the set-aside cash', tone: 'ink' }, { label: 'Sell covered calls', sub: 'a premium each month until called', tone: 'call' }, { label: 'Back to cash', sub: 'receive strike × 100; start again', tone: 'accent' }], edges: ['assigned', 'then', 'called'], perRow: 4 }
```


Each step collects a premium. Because the previous two Lessons showed that a cash-secured put and a covered call on the same strike are the same position, you can see what the wheel really is: **a short put that you keep re-selling**, sometimes written as a put and sometimes as stock plus a call. At every moment you have positive [[theta]], negative [[vega]] and negative [[gamma]]. You are [[short premium]]: paid for time passing quietly, hurt by large moves and rising volatility.

```figure exchange
{ caption: `One full turn of the wheel in a sell-off (Path C in the next section), between you (left) and the buyers of your options (right). You collect ${usd(prem1 * 100)} for the put, are assigned at $95 when ACME is at $80, collect ${usd(c85.bid * 100)} for the 85 call, and are called away at $85 when ACME recovers. Two premiums in, ${usd((95 - 85) * 100, 0)} lost on the shares: ${signedUsd(calledAt85)} for the cycle.`, alt: `Exchange diagram, four stages. Put sold: premium ${usd(prem1 * 100)} in. Assigned with ACME at $80: 100 shares in, $9,500 out. 85 call sold: premium ${usd(c85.bid * 100)} in. Called away above $85: shares out, $8,500 in. Cycle total ${signedUsd(calledAt85)}.`, left: 'You', right: 'Option buyer', leftSub: ['wheel trader'], rightSub: ['holder of your', 'put, then call'], repeatTitles: true, boxWidth: 124, rows: [
  { label: 'Put', tone: 'put', stages: [{ title: 'Nov 18: sell the December 95 put', flows: [{ dir: 'left', label: `premium ${usd(prem1 * 100, 0)}`, kind: 'cash' }], foot: [`You: ${signedUsd(prem1 * 100, 0)} so far`] }] },
  { label: '', tone: 'put', stages: [{ title: 'Dec 18, ACME at $80: the put is assigned', flows: [{ dir: 'left', label: `100 ACME shares (worth ${usd(80 * 100, 0)})`, kind: 'shares' }, { dir: 'right', label: '$9,500 (the strike)', kind: 'cash' }], foot: [`You: own 100 at $95; ${signedUsd(stockLoss80, 0)} on paper with the premium`], footTone: 'loss' }] },
  { label: 'Call', tone: 'call', stages: [{ title: "Sell next month's 85 call", flows: [{ dir: 'left', label: `premium ${usd(c85.bid * 100, 0)}`, kind: 'cash' }], foot: [`You: ${usd((prem1 + c85.bid) * 100, 0)} of premium collected in all`] }] },
  { label: '', tone: 'call', stages: [{ title: 'ACME back above $85 at expiry: called away', flows: [{ dir: 'right', label: '100 ACME shares', kind: 'shares' }, { dir: 'left', label: '$8,500 (the strike)', kind: 'cash' }], foot: [`Cycle: ${usd((prem1 + c85.bid) * 100, 0)} premiums less ${usd((95 - 85) * 100, 0)} on the shares = ${signedUsd(calledAt85, 0)}`], footTone: 'loss' }] }] }
```


## Three paths for the same first trade

:::example Month one: sell the December 95 put
ACME is at $100. You sell the December 95 put at {{ usd(prem1) }} and set aside $9,500. Your position delta is {{ num(g1.delta, 0) }} shares, theta {{ signedUsd(g1.theta) }} a day, vega {{ signedUsd(g1.vega) }} per vol point.

**Path A: ACME drifts to $98.** The put expires worthless. You keep {{ usd(prem1 * 100) }} and sell another put. This is the path the strategy is built for, and it is the most common one.

**Path B: ACME rallies to ${{ int(rally) }}.** The put expires worthless and you keep {{ usd(prem1 * 100) }}. Someone who simply bought 100 shares at $100 made {{ usd((rally - 100) * 100) }}. The wheel never owned the stock, so it caught none of the rally. You can sell another put, now at a higher strike, buying in at a higher price.

**Path C: ACME falls to $80.** You are assigned and own 100 shares at $95, an effective price of {{ usd(eff) }}. Your shares are worth $8,000, so you are down {{ usd(-stockLoss80) }}. A buyer of the stock at $100 is down $2,000. The lower entry price and the premium together saved you {{ usd(stockLoss80 + 2000) }} of that; the rest of the fall is yours.
:::

```figure line
{ caption: `Orange is month one of the wheel (the short 95 put) at December expiration; dashed black is 100 shares bought at $100. Quiet ($98) and rally (${rallyLbl}) both earn the put's ${usd(prem1 * 100)}, while the shares lose $200 or make ${usd(sh100(rally), 0)}. The fall to $80 costs the put ${usd(-stockLoss80)}, only ${usd(stockLoss80 - sh100(80))} better than the shares. The put breaks even at ${usd(eff)}, the shares at $100.`, alt: 'Two P&L lines: the short 95 put, flat above $95 and falling below, and 100 shares, a straight line; dots mark the quiet, rally and crash outcomes on the put line.', x: { min: 68, max: 120, fmt: 'strike', label: 'ACME price at December expiration' }, y: { fmt: 'usd0', zero: true }, height: 280, series: [{ name: 'Wheel, month one (short 95 put)', tone: 'put', points: legLine(csp, 68, 120) }, { name: '100 shares bought at $100', tone: 'ink', dash: true, points: legLine(stock100, 68, 120) }], dots: [{ x: 98, y: prem1 * 100, label: `A, $98: ${signedUsd(prem1 * 100, 0)}`, tone: 'gain', below: false, anchor: 'end' }, { x: rally, y: prem1 * 100, label: `B, ${rallyLbl}: ${signedUsd(prem1 * 100, 0)}`, tone: 'gain', below: true, anchor: 'end' }, { x: 80, y: stockLoss80, label: `C, $80: ${signedUsd(stockLoss80, 0)}`, tone: 'loss', below: false, anchor: 'end' }, { x: eff, y: 0, label: `Break-even ${usd(eff)}`, tone: 'put', below: false, anchor: 'end' }] }
```


Path C is where the wheel's reputation is made or lost. You now have to sell covered calls on a stock trading $15 below your strike. Here is what the next month's calls pay with ACME at $80:

| Call sold (30 days) | Delta | Bid | If called away, total result of the cycle |
|---|---|---|---|
| 95 (your strike) | {{ num(c95.delta, 2) }} | {{ usd(c95.bid) }} | {{ usd(holdAt95) }} (only if ACME climbs back above $95) |
| 90 | {{ num(c90.delta, 2) }} | {{ usd(c90.bid) }} | {{ usd(prem1 * 100 + c90.bid * 100 + (90 - 95) * 100) }} |
| 85 | {{ num(c85.delta, 2) }} | {{ usd(c85.bid) }} | {{ usd(calledAt85) }} |

The call at your strike pays almost nothing, because it is far out of the money. A call close to the current price pays something, but if ACME recovers to $85 you are called away and lock in a loss. Many wheel traders follow a rule never to sell a call below their cost, and end up holding a falling stock while collecting a few cents a month. The strategy has quietly become "own the stock", with its full downside and a cap on the recovery.

```figure line
{ caption: `Each line is the result of the whole cycle (both premiums included) after assignment at $95, by where ACME ends next month; dashed black is holding the shares with no call. Each call caps the line at its strike: ${signedUsd(calledAt85, 0)} with the 85, ${signedUsd(calledAt90, 0)} with the 90, ${signedUsd(holdAt95, 0)} with the 95. The 95 keeps the road back to a gain, but pays only ${usd(c95.bid * 100)}.`, alt: 'Four lines of total cycle P&L from $70 to $105: no call, and short 85, 90 and 95 calls, each capped above its strike.', x: { min: 70, max: 105, fmt: 'strike', label: 'ACME price at the next expiration' }, y: { fmt: 'usd0', zero: true }, height: 370, series: [{ name: 'Short 85 call', tone: 'call', points: cycLine(cyc(85, c85)) }, { name: 'Short 90 call', tone: 's4', points: cycLine(cyc(90, c90)) }, { name: 'Short 95 call', tone: 'accent', points: cycLine(cyc(95, c95)) }, { name: 'No call', tone: 'ink', dash: true, points: cycLine([{ kind: 'stock', qty: 100, price: 95 }]) }], marks: [{ x: 80, label: 'ACME now $80' }], dots: [{ x: 97, y: calledAt85, label: `85 call: ${signedUsd(calledAt85, 0)}`, tone: 'call', below: true, anchor: 'start', dy: -15 }, { x: 90.5, y: calledAt90, label: `90 call: ${signedUsd(calledAt90, 0)}`, tone: 's4', below: true, anchor: 'start' }, { x: 98, y: holdAt95, label: `95 call: ${signedUsd(holdAt95, 0)}`, tone: 'accent', below: true, anchor: 'start' }] }
```


In a real sell-off, implied volatility usually rises, so these calls would pay somewhat more than the table shows. That is not a gift either: higher implied volatility means the market expects bigger moves, in both directions.

:::warning What a sharp decline does to the wheel
A wheel trader can collect premium for many months in a row, then give back a year of income in one fall. The premiums are small and capped; the loss in a crash is close to the stock's. The strategy's long record of winning months says nothing about the size of the losing ones.
:::

```figure line
{ caption: `The line is the wheel's running profit or loss, month by month, on one contract. An illustration with this Lesson's numbers: eleven quiet months at ${usd(prem1 * 100)} each build up ${usd(11 * prem1 * 100)}; one month like Path C takes ${usd(-stockLoss80)} of it back, leaving ${usd(11 * prem1 * 100 + stockLoss80)}.`, alt: 'Cumulative P&L rising steadily for eleven months, then dropping sharply in month twelve.', x: { min: 0, max: 12, fmt: 'num0', label: 'Month' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Cumulative wheel P&L', tone: 'accent', points: months }], dots: [{ x: 11, y: 11 * prem1 * 100, label: `After 11 months: ${usd(11 * prem1 * 100, 0)}`, tone: 'gain', below: false, anchor: 'end' }, { x: 12, y: 11 * prem1 * 100 + stockLoss80, label: `Month 12, ACME to $80: ${usd(11 * prem1 * 100 + stockLoss80, 0)}`, tone: 'loss', below: false, anchor: 'end', dx: -14 }] }
```


## Why the shape is what it is

Line the three paths up against a plain stock position:

| Path | Wheel | Stock bought at $100 |
|---|---|---|
| Quiet ($98) | {{ signedUsd(prem1 * 100) }} | {{ signedUsd(-200) }} |
| Rally (${{ int(rally) }}) | {{ signedUsd(prem1 * 100) }} | {{ signedUsd((rally - 100) * 100) }} |
| Crash ($80), still holding | {{ signedUsd(stockLoss80) }} | {{ signedUsd(-2000) }} |

The wheel wins small in quiet markets, gives up most of the upside in rallies, and keeps most of the downside in crashes. That is the payoff of a short put, repeated. Over time it does well when the stock moves less than the options' implied volatility predicted, and badly when the stock moves more. It is a bet on low realized volatility, not a bet on the stock going up.

```figure compare
{ caption: `The table as bars: green is the wheel, black is 100 shares bought at $100, each at December expiration. The wheel never makes more than ${signedUsd(prem1 * 100)} but loses ${signedUsd(stockLoss80)} in the crash; the stock runs from ${signedUsd(sh100(80))} to ${signedUsd(sh100(rally))}. The wheel gives up almost all of the rally and keeps most of the crash.`, alt: 'Grouped bars for quiet, rally and crash paths: the wheel earns a small premium in the first two and loses heavily in the crash; the stock loses a little, gains a lot, and loses more.', series: [{ name: 'Wheel', tone: 'accent' }, { name: 'Stock bought at $100', tone: 'ink' }], groups: [{ label: 'Quiet ($98)', values: [prem1 * 100, sh100(98)] }, { label: `Rally (${rallyLbl})`, values: [prem1 * 100, sh100(rally)] }, { label: 'Crash ($80)', values: [stockLoss80, sh100(80)] }], fmt: 'signed' }
```


None of this makes the wheel a bad strategy. Selling options has historically earned a premium, because implied volatility has tended to exceed the volatility that followed, and because many buyers pay up for protection. The point is to run it knowing what you are short.

## Running it like a professional

:::practice Rules that make the wheel survivable
- **Only wheel stocks you would hold through a 30–40% fall.** Path C is not a tail event; it is a regular part of the cycle.
- **Size by the assignment value, not the premium.** One ACME put commits $9,500. Ten puts commit $95,000, which is the real position size. See [Managing trades](#core-12).
- **Decide in advance what you do after assignment**: whether you will sell calls below your cost, and at what delta. Writing it down stops you from improvising in a falling market.
- **Watch the calendar.** Earnings announcements and ex-dividend dates change the odds of large moves and early assignment.
- **Compare with the alternative.** Over a full cycle, ask whether you would have done better simply owning the stock, or owning cash.
:::

The builder shows the position you hold in Path C: 100 shares at $95 with the 85 call sold against them, ACME at $80. Its delta is {{ num(g2.delta, 0) }} shares, so you remain mostly long a stock that has just fallen 20%.

```tool position-builder
{ title: 'After assignment: 100 ACME at $95, short the 85 call, ACME at $80', legs: phase2, spot: 80, range: [65, 100] }
```

:::key
The wheel is a short put that you keep re-selling, sometimes in the form of stock plus a covered call. It collects steady premium in quiet markets, misses most of every rally and absorbs most of every crash. It profits when the stock moves less than implied volatility predicted; judge it by its losing cycles, not its winning months.
:::

```quiz
- q: >-
    Which description of the wheel's risk is most accurate?
  choices:
    - >-
      Low risk, because you only buy stocks you like at a discount
    - >-
      The risk of a short put: small capped gains, most of the stock's downside
    - >-
      The risk of a long straddle: gains from large moves either way
  answer: 1
  explain: >-
    Every stage of the wheel is a short put or its equivalent, stock plus a short call. Gains are capped at the premiums; losses in a fall are close to the stock's. "Buying at a discount" describes the effective price, not the risk: after assignment you own the stock at that price however far it has fallen. A long straddle is the opposite, long-volatility position.
- q: >-
    You were assigned at $95 (effective price {{ usd(eff) }}) and ACME is now at $80. You sell the 85 call for {{ usd(c85.bid) }} and are later called away at $85. What is the total result of the cycle?
  choices:
    - >-
      {{ usd(calledAt85) }}
    - >-
      {{ usd(prem1 * 100 + c85.bid * 100) }}
    - >-
      {{ usd((85 - 80) * 100 + c85.bid * 100) }}
  answer: 0
  explain: >-
    You collected {{ usd(prem1 * 100) }} and {{ usd(c85.bid * 100) }} in premium, but sold at $85 shares you bought at $95, a $1,000 loss: {{ usd(calledAt85) }} in total. The tempting answer measures the gain from $80, but your shares cost $95, not $80.
- q: >-
    ACME rallies from $100 to ${{ int(rally) }} during the month you are short the 95 put. How does the wheel compare with owning 100 shares?
  choices:
    - >-
      The wheel earns {{ usd(prem1 * 100) }}; the shares earn {{ usd((rally - 100) * 100) }}
    - >-
      Both earn about the same, because the wheel is long the stock
    - >-
      The wheel loses money because the put moves against you
  answer: 0
  explain: >-
    A short put gains only its premium when the stock rises; it never participates in the rally. The put does not lose money in a rally, it simply expires worthless. The wheel's delta is positive, but much smaller than 100 shares, and it vanishes as the stock rises.
- q: >-
    In which market does the wheel do best over time?
  choices:
    - >-
      Strong, steady rallies
    - >-
      A stock that moves less than its options' implied volatility predicted
    - >-
      Sharp crashes followed by sharp recoveries
  answer: 1
  explain: >-
    The wheel is short volatility: it earns time decay and loses on large moves, so it does best when realized moves are smaller than the premiums priced in. Strong rallies leave it behind the stock, and sharp crashes are where it takes its largest losses, even if the stock later recovers.
```
