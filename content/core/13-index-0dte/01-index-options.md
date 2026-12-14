---
title: Index options and cash settlement
summary: Explain what an index option is, calculate its cash settlement and notional value, and see how its size and European style change the way you trade it.
---

```calc
const q = chain(HBR, { dte: 30 });
const row = (k) => q.rows.find((r) => r.strike === k);
const c5000 = row(5000).call;
const p5000 = row(5000).put;
const p4950 = row(4950).put;
const p4850 = row(4850).put;
const notional = HBR.spot * HBR.multiplier;
const acmeNotional = ACME.spot * ACME.multiplier;
const callCost = c5000.ask * 100;
const settleUp = 5180;
const callPay = (settleUp - 5000) * 100;
const callPnl = callPay - callCost;
const debit = p5000.ask - p4950.bid;
const settleDown = 4930;
const spreadPay = (Math.min(5000 - settleDown, 50)) * 100;
const spreadPnl = spreadPay - debit * 100;
const perPoint = c5000.delta * 100;
const deltaNotional = c5000.delta * notional;
const otm = 5000 - 4850;
const nakedStd = 100 * (p4850.bid + 0.15 * 5000 - otm);
const nakedMin = 100 * (p4850.bid + 0.10 * 4850);
const nakedReq = Math.max(nakedStd, nakedMin);
const spreadLegs = [{ kind: 'put', qty: 1, strike: 5000, premium: p5000.ask, dte: 30, iv: p5000.iv }, { kind: 'put', qty: -1, strike: 4950, premium: p4950.bid, dte: 30, iv: p4950.iv }];
// Figures
const callLegs = [{ kind: 'call', qty: 1, strike: 5000, premium: c5000.ask, dte: 30, iv: c5000.iv }];
const euroPutExtr = (S) => bs.price({ S, K: 5000, T: 30 / 365, r: RATE, q: HBR.q, sigma: HBR.iv, type: 'put' }) - Math.max(5000 - S, 0);
const hGrid = Array.from({ length: 49 }, (_, i) => 4000 + i * 25);
const loss4000 = (4850 - 4000) * 100 - p4850.bid * 100;
const short = (iso) => longDate(iso).replace(', 2026', '');
const exp30 = expiryDate(30);
const nextBD = expiryDate(33);
const longLeg = (5000 - settleDown) * 100;
const shortLeg = (4950 - settleDown) * 100;
const a100 = chain(ACME, { dte: 30 }).rows.find((r) => r.strike === 100).call;
const T30 = 30 / 365;
const ivRow = [HBR.iv, ACME.iv];
const moveRow = [HBR.iv * Math.sqrt(T30), ACME.iv * Math.sqrt(T30)];
const costRow = [c5000.mid / HBR.spot, a100.mid / ACME.spot];
```

An ACME option is a claim on 100 shares of one company. An [[index option]] is a claim on the *level* of a stock index: a number calculated from the prices of many stocks, which nobody can deliver. So index options are settled in cash, they are usually European-style, and they are large. Those three facts shape everything about how they are traded. This Module uses the Fictional Index, the Harbor 100 (HBR), at 5,000.

## How an index option pays

An index option's strike is an index level, and its premium is quoted in index points. The [[index multiplier]], $100 for HBR, turns points into dollars: both the premium and the settlement are points × $100.

At expiration there is no stock to deliver. The exchange publishes an official [[settlement value]] for the index, calculated by the index provider, and every in-the-money option is settled by [[cash settlement]] through the OCC:

\[ \text{Call pays} = \max(\text{settlement value} - K,\ 0) \times \$100 \qquad \text{Put pays} = \max(K - \text{settlement value},\ 0) \times \$100 \]

```figure exchange
{ caption: `Cash settlement end to end, for the December 5,000 call in the example below: the holder pays ${usd(callCost, 0)} of premium today; at a 5,180 settlement the writer pays ${usd(callPay, 0)} in cash, and nothing else changes hands.`, alt: `Exchange diagram. Today the holder pays the writer ${usd(callCost, 0)} of premium. At expiration, with HBR settling at 5,180, the writer pays the holder ${usd(callPay, 0)} in cash; no shares move.`, left: 'Holder', right: 'Writer', leftSub: ['long the call'], rightSub: ['short the call'], rows: [{ label: 'Call', tone: 'call', stages: [{ title: 'Today: buy the call', flows: [{ dir: 'right', label: `premium ${usd(callCost, 0)}`, kind: 'cash' }] }, { title: 'Expiration: settles 5,180', flows: [{ dir: 'left', label: `${usd(callPay, 0)} cash`, kind: 'cash' }], foot: [`Holder: ${signedUsd(callPnl, 0)} after the premium`, `Writer: ${signedUsd(-callPnl, 0)}; no shares move`] }] }] }
```


:::example An HBR call held to expiration
HBR is at 5,000. The HBR December 5,000 call (30 days) is offered at {{ num(c5000.ask) }} points. One contract costs {{ num(c5000.ask) }} × $100 = **{{ usd(callCost) }}**.

At expiration HBR's settlement value is 5,180. The call is 180 points in the money and the account is credited 180 × $100 = {{ usd(callPay) }}. Your profit is {{ usd(callPnl) }}. Nothing else happens: no shares arrive, no cash is needed to "exercise", and the position is gone.

If the settlement value is 5,000 or below, the call expires and you lose the {{ usd(callCost) }} premium.
:::

```figure payoff
{ caption: `The HBR December 5,000 call at expiration: lose the ${usd(callCost, 0)} premium at or below 5,000, gain $100 per point above the break-even. A 5,180 settlement pays ${usd(callPay, 0)} for a profit of ${usd(callPnl, 0)}.`, alt: 'Expiration P&L of one HBR December 5,000 call: flat loss of the premium up to 5,000, then rising, with the 5,180 settlement marked.', underlying: 'HBR', legs: callLegs, range: [4800, 5250], dots: [{ x: settleUp, y: callPnl, label: `Settles 5,180: ${signedUsd(callPnl, 0)}`, tone: 'gain', anchor: 'end', below: false }] }
```


:::example A put spread settled in cash
Buy the HBR December 5,000 put at {{ num(p5000.ask) }} and sell the December 4,950 put at {{ num(p4950.bid) }}, a net debit of {{ num(debit) }} points, {{ usd(debit * 100) }}.

HBR settles at 4,930. The 5,000 put pays 70 points and the short 4,950 put costs you 20, so the spread pays 50 points, its full width: {{ usd(spreadPay) }}. Your profit is {{ usd(spreadPnl) }}.

Both legs settle in cash on the same number, so there is never a stock position left over and no question of one leg being assigned without the other. That is a real advantage over the same spread on ACME.
:::

```figure payoff
{ caption: `The HBR December 5,000/4,950 put spread at expiration, bought for ${num(debit)} points. The line is its profit or loss: the ${usd(debit * 100, 0)} debit lost at or above 5,000, rising $100 a point below that, and capped at the 50-point width below 4,950. A 4,930 settlement pays the full ${usd(spreadPay, 0)}, ${signedUsd(spreadPnl, 0)} after the debit.`, alt: `Expiration P&L of the HBR 5,000/4,950 put spread: flat loss of the debit above 5,000, rising to a flat gain of ${usd(spreadPnl, 0)} below 4,950, with the 4,930 settlement marked.`, underlying: 'HBR', legs: spreadLegs, range: [4880, 5070], ymin: -4200, ymax: 4200, dots: [{ x: settleDown, y: spreadPnl, label: `Settles 4,930: ${signedUsd(spreadPnl, 0)}`, tone: 'gain', anchor: 'start', below: false }, { x: 5005, y: -debit * 100, label: `5,000 or above: ${signedUsd(-debit * 100, 0)}`, tone: 'loss', anchor: 'start', below: true }] }
```

```figure exchange
{ caption: `How the 4,930 settlement is paid, leg by leg, through the OCC. Top: on your long 5,000 put, a writer pays you 70 points × $100, ${usd(longLeg, 0)}. Bottom: on your short 4,950 put, you pay its holder 20 points × $100, ${usd(shortLeg, 0)}. Both legs settle in cash on the same number, so you net ${usd(spreadPay, 0)}, the spread's full width, and no stock or unmatched leg is left over.`, alt: `Exchange diagram with two rows. Long 5,000 put: the writer pays you ${usd(longLeg, 0)}. Short 4,950 put: you pay the holder ${usd(shortLeg, 0)}. Net ${usd(spreadPay, 0)}.`, left: 'You', leftSub: ['own the spread'], right: 'Writer', rightSub: ['of the 5,000 put'], repeatTitles: true, rows: [{ label: '', stages: [{ title: 'Long 5,000 put: 70 points in the money', flows: [{ dir: 'left', label: `${usd(longLeg, 0)} cash`, kind: 'cash' }], foot: ['You receive 70 × $100'] }] }, { label: '', stages: [{ title: 'Short 4,950 put: 20 points in the money', right: 'Holder', rightSub: ['of the 4,950 put'], flows: [{ dir: 'right', label: `${usd(shortLeg, 0)} cash`, kind: 'cash' }], foot: [`You pay 20 × $100; net ${usd(spreadPay, 0)} in, ${signedUsd(spreadPnl, 0)} after the debit`], footTone: 'gain' }] }] }
```


:::rule Index option settlement (as of 2026)
- Index options listed in the US, such as SPX and XSP, are settled in cash through the OCC. The settlement amount is the difference between the settlement value and the strike, times the multiplier; it is credited or debited on the next business day.
- Expiring index options that are in the money by $0.01 or more are exercised automatically under the OCC's exercise-by-exception procedure, as for equity options.
- Most US index options, including SPX and XSP, are European-style. A few are American-style (S&P 100 options under the symbol OEX are an example), so check each product's specifications.
:::

```figure timeline
{ caption: `The settlement calendar for the HBR December 5,000 call bought today. ${short(TODAY)}: you pay the ${usd(callCost, 0)} premium. ${short(exp30)}: expiration; the official settlement value is set, and an option in the money by $0.01 or more is exercised automatically. ${short(nextBD)}: the next business day, when the cash (${usd(callPay, 0)} at a 5,180 settlement) is credited to the holder and debited from the writer.`, alt: `Timeline from ${short(TODAY)} to ${short(nextBD)}: premium paid today, settlement value set at expiration, cash credited the next business day.`, start: TODAY, end: nextBD, events: [{ date: TODAY, label: `Buy the call: ${usd(callCost, 0)}` }, { date: exp30, label: 'Expiration: settlement value set', tone: 'accent' }, { date: nextBD, label: 'Cash settles', tone: 'ink' }] }
```

## What index options are used for

Index options let you trade the market as a whole in one position. The main uses:

- **Hedging a diversified portfolio.** An investor holding many stocks can buy index puts to protect the whole portfolio at once, instead of buying a put on each holding. The hedge pays when the market falls, though not for a stock that falls on its own news.
- **Views on the market rather than a company.** A trader who expects the market to rise, fall or stay in a range can express it without the earnings, takeover and other single-company risks that come with stock options.
- **Volatility trading.** Index options are the main way to trade expectations of market-wide volatility, which [Implied volatility](#core-06) introduced and the Advanced Track develops.

Because one index option covers hundreds of stocks, index implied volatility is usually lower than the implied volatility of most of the individual stocks in it: their separate moves partly cancel out. That is why HBR's options are priced at {{ pct(HBR.iv, 0) }} volatility while ACME's are at {{ pct(ACME.iv, 0) }}.

```figure compare
{ caption: `The index against one of its stocks, 30 days out. Teal is HBR, purple is ACME. Implied volatility: ${pct(HBR.iv, 0)} against ${pct(ACME.iv, 0)}. The one-standard-deviation move it implies over the month: ${pct(moveRow[0])} of the level against ${pct(moveRow[1])}. And so the at-the-money 30-day call costs ${pct(costRow[0])} of the index against ${pct(costRow[1])} of the stock: index options are cheaper for their size because the components' separate moves partly cancel.`, alt: 'Grouped bars for HBR and ACME: implied volatility, the implied one-month move, and the at-the-money call price as a share of the underlying; HBR is lower on all three.', fmt: 'pct1', axisFmt: 'pct', series: [{ name: 'HBR (index)', tone: 'accent' }, { name: 'ACME (one stock)', tone: 's4' }], groups: [{ label: 'Implied volatility', values: ivRow }, { label: 'Implied 1-month move', values: moveRow }, { label: 'ATM 30-day call, % of price', values: costRow }] }
```

## European style: no early assignment

Because SPX-style index options are European, they can be exercised only at expiration. A writer of an HBR put cannot be assigned early, however deep in the money it goes. That removes the two early-assignment problems of [Exercise, assignment and expiration](#core-07): there is no [[dividend risk]] on short calls, and no early exercise of deep in-the-money puts. You know, on the day you open a short index option, that the only settlement date is expiration.

```figure timeline
{ caption: `What a writer can face between today and December expiration, short an ACME option against short an HBR option. The bracket: a short ACME option (American) can be assigned on any business day, and most likely the night before ACME's ${short(ACME_EX_DIVIDEND)} ex-dividend date if it is an in-the-money call. A short HBR option (European) has one settlement date, ${short(exp30)}, and nothing can happen before it.`, alt: `Timeline from ${short(TODAY)} to ${short(exp30)}: a bracket marking when an ACME option can be assigned, ACME's ex-dividend date as a peak risk for in-the-money calls, and expiration as the only settlement date for HBR.`, start: TODAY, end: exp30, events: [{ date: TODAY, label: 'Write ACME and HBR options' }, { date: ACME_EX_DIVIDEND, label: 'ACME ex-dividend: no HBR equivalent', tone: 'warn' }, { date: exp30, label: 'HBR: only settlement date', tone: 'accent' }], spans: [{ from: TODAY, to: exp30, label: 'ACME (American): assignable any business day' }] }
```

The trade-off is that a European option can be worth *less* than its intrinsic value before expiration (a deep in-the-money put, when interest rates are positive, for example), and you cannot fix that by exercising. You can only sell it.

```figure line
{ caption: `The line is the HBR December 5,000 put's value above intrinsic, in points, at each index level with 30 days left. Near the money it carries time value, ${num(euroPutExtr(5000), 1)} points at the strike; deep in the money it is worth less than intrinsic (${num(euroPutExtr(4200), 1)} points at 4,200), because the holder must wait for the cash and cannot exercise early.`, alt: 'Put value minus intrinsic value against HBR level: positive near 5,000, falling below zero deep in the money.', x: { min: 4000, max: 5200, fmt: 'index', label: 'HBR level (30 days to expiration)' }, y: { fmt: 'num0', label: 'Above intrinsic (points)', zero: true, min: -40 }, series: [{ name: 'December 5,000 put', tone: 'put', points: hGrid.map((x) => [x, euroPutExtr(x)]) }], marks: [{ x: 5000, label: 'Strike 5,000' }], dots: [{ x: 4200, y: euroPutExtr(4200), label: `4,200: ${num(euroPutExtr(4200), 1)} pts`, tone: 'put', anchor: 'start', below: true }, { x: 5000, y: euroPutExtr(5000), label: `At the money: ${num(euroPutExtr(5000), 1)} pts`, tone: 'put', anchor: 'end', below: false, dx: -8 }] }
```


## Notional value: index options are big

The [[notional value]] of an option is the value of what it controls: the underlying price times the multiplier.

:::example How big is one HBR contract?
- One HBR contract controls 5,000 × $100 = **{{ usd(notional) }}** of index.
- One ACME contract controls $100 × 100 = {{ usd(acmeNotional) }} of stock.

One HBR option has the same exposure to its index as {{ int(notional / acmeNotional) }} ACME contracts have to ACME. The at-the-money December call's delta is about {{ num(c5000.delta) }}, so it moves about {{ usd(perPoint) }} for each one-point move in HBR, like holding roughly {{ usd(deltaNotional, 0) }} of the index.
:::

```figure compare
{ caption: `One HBR contract controls ${usd(notional, 0)} of index; the at-the-money December call, with a delta of ${num(c5000.delta)}, moves like ${usd(deltaNotional, 0)} of it, ${usd(perPoint, 0)} per index point; one ACME contract controls ${usd(acmeNotional, 0)} of stock, ${int(notional / acmeNotional)} times less than HBR.`, alt: 'Two bars of notional value: one HBR contract, very large, and one ACME contract, tiny by comparison.', fmt: 'usd0', series: [{ name: 'Notional value of one contract', tone: 'accent' }], groups: [{ label: 'One HBR option', values: [notional] }, { label: 'HBR call, delta-equivalent', values: [deltaNotional] }, { label: 'One ACME option', values: [acmeNotional] }] }
```


Size matters most for writers. The margin formula for a naked broad-based index option uses 15% of the index value, rather than the 20% used for stocks (see [Accounts and orders](#core-08)):

- Selling one HBR December 4,850 put at {{ num(p4850.bid) }}: 100 × ({{ num(p4850.bid) }} + 15% × 5,000 − {{ int(otm) }}) = **{{ usd(nakedReq) }}** of margin, against {{ usd(p4850.bid * 100) }} of premium.

A single naked HBR put needs more margin than many Learners' whole accounts, and a fall in the index to 4,000 would cost (4,850 − 4,000) × $100 = {{ usd((4850 - 4000) * 100) }} minus the premium. That is why most individual traders who use index options trade them as spreads, or trade the smaller versions compared in the [next Lesson](#core-13-spx-spy-xsp).

```figure compare
{ caption: `One naked HBR December 4,850 put: ${usd(p4850.bid * 100, 0)} of premium, ${usd(nakedReq, 0)} of margin, and a ${usd(loss4000, 0)} loss if HBR falls to 4,000.`, alt: 'Three bars for one naked HBR 4,850 put: the small premium, the much larger margin requirement, and the far larger loss at an index level of 4,000.', fmt: 'usd0', series: [{ name: 'One naked HBR 4,850 put', tone: 'put' }], groups: [{ label: 'Premium received', values: [p4850.bid * 100] }, { label: 'Margin requirement', values: [nakedReq] }, { label: 'Loss if HBR falls to 4,000', values: [loss4000] }] }
```


The position builder holds the 5,000/4,950 put spread. Move HBR below 4,950 to see the payoff flatten at the spread's width, and drag Days passed to see how its value changes before expiration.

```tool position-builder
{ title: 'HBR December 5,000/4,950 put spread', underlying: 'HBR', spot: 5000, legs: spreadLegs, range: [4800, 5200] }
```

:::key
An index option is a claim on an index level, settled in cash: the in-the-money points times the $100 multiplier, calculated from an official settlement value. Most, like SPX and HBR, are European, so writers cannot be assigned early and dividend risk disappears. They are large: one HBR contract has a notional value of {{ usd(notional) }}, which is why naked index options carry large margin and are usually traded as spreads.
:::

```quiz
- q: >-
    You hold one HBR 4,950 put. HBR's settlement value at expiration is 4,912.50. What happens?
  choices:
    - >-
      You must deliver 100 units of the index
    - >-
      Your account is credited {{ usd((4950 - 4912.5) * 100) }}
    - >-
      Your account is credited {{ usd(4950 - 4912.5) }}
    - >-
      Nothing, because European options are never exercised
  answer: 1
  explain: >-
    The put is 37.5 points in the money and each point is worth $100: {{ usd((4950 - 4912.5) * 100) }}, paid in cash. There is nothing to deliver for an index. Forgetting the multiplier gives {{ usd(4950 - 4912.5) }}. European options are exercised, automatically, at expiration; they just cannot be exercised before it.
- q: >-
    What is the notional value of one HBR option with HBR at 5,000?
  choices:
    - >-
      {{ usd(5000) }}
    - >-
      {{ usd(notional) }}
    - >-
      The premium times 100
  answer: 1
  explain: >-
    Notional value is the index level times the multiplier: 5,000 × $100 = {{ usd(notional) }}. {{ usd(5000) }} forgets the multiplier. The premium times 100 is the option's cost, not the amount of index it controls.
- q: >-
    You are short an HBR December 5,050 call that is deep in the money one week before expiration. Can you be assigned tonight?
  choices:
    - >-
      Yes, like any short option
    - >-
      No; HBR options are European-style and can be exercised only at expiration
    - >-
      Only if HBR pays a dividend tomorrow
  answer: 1
  explain: >-
    European-style options cannot be exercised before expiration, so no early assignment is possible, dividends or not. That is a key difference from ACME and other stock or ETF options, which are American-style and can be assigned any business day.
- q: >-
    Why do most individual traders use HBR-type index options in spreads rather than selling them naked?
  choices:
    - >-
      Naked index options are not allowed
    - >-
      A single naked contract needs margin of about {{ usd(nakedReq) }} and carries losses sized to a {{ usd(notional) }} notional
    - >-
      Spreads on index options are taxed differently
  answer: 1
  explain: >-
    Naked index options are allowed at the highest approval levels, but each one controls {{ usd(notional) }} of index and needs roughly {{ usd(nakedReq) }} of margin, so even one can be too large for a typical account. A spread caps both the margin and the loss at its width. Tax treatment depends on the product, not on whether it is a spread.
```
