---
title: The short call and the short put
summary: Work out the break-even, maximum profit and maximum loss of writing a call or a put, and tell defined-risk positions from undefined-risk ones before you take them on.
---

```calc
const T = 30 / 365;
const q = chain(ACME, { dte: 30 });
const row = (k) => q.rows.find((r) => r.strike === k);
const cb = row(105).call.bid;
const pb = row(95).put.bid;
const sc = [{ kind: 'call', qty: -1, strike: 105, premium: cb }];
const sp = [{ kind: 'put', qty: -1, strike: 95, premium: pb }];
const scs = payoff.summary(sc);
const sps = payoff.summary(sp);
const pBelow = (x) => bs.probITM({ S: 100, K: x, T, r: RATE, q: ACME.q, sigma: smileIV(ACME, x, T), type: 'put' });
const pAbove = (x) => bs.probITM({ S: 100, K: x, T, r: RATE, q: ACME.q, sigma: smileIV(ACME, x, T), type: 'call' });
const winPut = 1 - pBelow(sps.breakevens[0]);
const winCall = 1 - pAbove(scs.breakevens[0]);
const reqCall = Math.max(cb * 100 + 0.2 * 100 * 100 - (105 - 100) * 100, cb * 100 + 0.1 * 100 * 100);
const longC = [{ kind: 'call', qty: 1, strike: 105, premium: cb }];
const g = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const sharesAt95 = [{ kind: 'stock', qty: 100, price: 95 - pb }];
const md = (iso) => longDate(iso).replace(/, \d{4}$/, '');
const nCall = [{ kind: 'call', qty: -1, strike: 110, premium: row(110).call.bid }];
const cSpread = [{ kind: 'call', qty: 1, strike: 100, premium: row(100).call.ask }, { kind: 'call', qty: -1, strike: 110, premium: row(110).call.bid }];
const reqPut = Math.max(pb * 100 + 0.2 * 100 * 100 - (100 - 95) * 100, pb * 100 + 0.1 * 95 * 100);
const bsP = (S, K, type) => bs.price({ S, K, T, r: RATE, q: ACME.q, sigma: smileIV(ACME, K, T), type });
const reqP = (S) => { const v = pb * 100 + (bsP(S, 95, 'put') - bsP(100, 95, 'put')) * 100; return Math.max(v + 0.2 * S * 100 - Math.max(S - 95, 0) * 100, v + 0.1 * 95 * 100); };
const reqC = (S) => { const v = cb * 100 + (bsP(S, 105, 'call') - bsP(100, 105, 'call')) * 100; return Math.max(v + 0.2 * S * 100 - Math.max(105 - S, 0) * 100, v + 0.1 * S * 100); };
const reqPutA = 0.2 * 100 * 100 - (100 - 95) * 100, reqPutB = 0.1 * 95 * 100;
```

Every option you can buy, someone has written. The writer collects the premium up front and takes on the obligation. The payoff diagrams are exact mirror images of the long positions in the previous Lesson: flip the line upside down across the zero axis. What changes completely is how the position feels and where the danger lies. A writer wins often and small, and occasionally loses large.

```figure line
{ caption: `Solid blue is the holder's P&L on one December 105 call sold at ${usd(cb)}, dashed blue the writer's, at expiration. The writer's line is the holder's turned upside down across zero: the holder can lose at most ${usd(cb * 100)} and gain without limit; the writer keeps at most ${usd(cb * 100)} and, at $120, is down ${usd(-payoff.pnlAtExpiry(sc, 120), 0)} where the holder is up the same.`, alt: 'Two mirror-image payoff lines for the December 105 call, long and short, reflected across zero.', x: { min: 90, max: 125, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Long the call (holder)', tone: 'call', points: g(90, 125).map((x) => [x, payoff.pnlAtExpiry(longC, x)]) }, { name: 'Short the call (writer)', tone: 'call', dash: true, points: g(90, 125).map((x) => [x, payoff.pnlAtExpiry(sc, x)]) }], dots: [{ x: 93, y: cb * 100, label: `Writer keeps ${signedUsd(cb * 100, 0)}`, tone: 'call', below: false, anchor: 'start' }, { x: 93, y: -cb * 100, label: `Holder's worst ${signedUsd(-cb * 100, 0)}`, tone: 'call', below: true, anchor: 'start' }, { x: 120, y: payoff.pnlAtExpiry(longC, 120), label: `Holder ${signedUsd(payoff.pnlAtExpiry(longC, 120), 0)}`, tone: 'call', below: false, anchor: 'end' }, { x: 120, y: payoff.pnlAtExpiry(sc, 120), label: `Writer ${signedUsd(payoff.pnlAtExpiry(sc, 120), 0)}`, tone: 'call', below: true, anchor: 'end' }] }
```


## The short call

Writing a call means selling to open: you receive the premium and must sell 100 shares at the strike if assigned. You profit if the stock stays below the strike, or rises only a little above it.

```figure exchange
{ caption: `Writing the December 105 call, from the writer's side. Each arrow is cash or shares changing hands with the holder. Today you receive the ${usd(cb * 100)} premium. If ACME ends at $110 and you are assigned, you must deliver 100 shares worth ${usd(110 * 100, 0)} and receive only the $105 strike, ${usd(105 * 100, 0)}: a ${usd((110 - 105) * 100, 0)} shortfall that leaves you ${signedUsd(payoff.pnlAtExpiry(sc, 110))} after the premium.`, alt: `Exchange diagram. Today the holder pays you ${usd(cb * 100)}. On assignment at $110 you deliver 100 shares worth ${usd(110 * 100)} and receive ${usd(105 * 100)}. Net ${signedUsd(payoff.pnlAtExpiry(sc, 110))}.`, left: 'Holder', right: 'You', leftSub: ['long 1 call', 'owns the right'], rightSub: ['short 1 call', 'the writer'], repeatTitles: true, rows: [{ stages: [
  { title: 'Today: sell to open', flows: [{ dir: 'right', label: `${usd(cb * 100)} premium`, kind: 'cash' }], foot: [`You: ${signedUsd(cb * 100)} kept if ACME ≤ $105`] } ] }, { stages: [
  { title: 'Assigned with ACME at $110', flows: [{ dir: 'right', label: `${usd(105 * 100, 0)} (strike)`, kind: 'cash' }, { dir: 'left', label: `100 shares, worth ${usd(110 * 100, 0)}`, kind: 'shares' }], foot: [`You: ${signedUsd(-(110 - 105) * 100, 0)} + ${usd(cb * 100)} = ${signedUsd(payoff.pnlAtExpiry(sc, 110))}`], footTone: 'loss' } ] }] }
```

:::example Short one ACME December 105 call
ACME is at $100. You sell one December 105 call at the bid, {{ usd(cb) }}, and receive {{ usd(cb * 100) }}.

- **Max profit**: the premium, **{{ usd(scs.maxProfit) }}**, kept in full if ACME finishes at or below $105.
- **Break-even**: strike + premium = **{{ usd(scs.breakevens[0]) }}**.
- **Max loss**: **unlimited** in principle. Above the break-even you lose $100 for every $1 ACME rises, with no ceiling.

At $110 you lose {{ usd(-payoff.pnlAtExpiry(sc, 110)) }}. If ACME jumps to $130 on a takeover bid, you lose {{ usd(-payoff.pnlAtExpiry(sc, 130)) }}, about {{ num(-payoff.pnlAtExpiry(sc, 130) / (cb * 100), 0) }} times what you collected.
:::

```figure payoff
{ caption: `The short December 105 call sold at ${usd(cb)}: the line is the writer's P&L at expiration. It keeps ${usd(cb * 100)} at or below $105, breaks even at ${usd(scs.breakevens[0])}, and loses $100 for every $1 above that: ${signedUsd(payoff.pnlAtExpiry(sc, 110), 0)} at $110 and ${signedUsd(payoff.pnlAtExpiry(sc, 130), 0)} if a takeover bid lifts ACME to $130.`, alt: 'Payoff of a short ACME December 105 call: small flat gain below $105, falling without limit above the break-even.', legs: sc, range: [90, 135], spot: false, marks: [{ x: 130, label: 'Takeover bid $130' }], dots: [{ x: 94, y: cb * 100, label: `Max profit ${signedUsd(cb * 100, 0)}`, tone: 'gain', below: true, anchor: 'start' }, { x: 110, y: payoff.pnlAtExpiry(sc, 110), label: `ACME $110: ${signedUsd(payoff.pnlAtExpiry(sc, 110), 0)}`, tone: 'loss', below: false, anchor: 'start' }, { x: 130, y: payoff.pnlAtExpiry(sc, 130), label: `${signedUsd(payoff.pnlAtExpiry(sc, 130), 0)}`, tone: 'loss', below: true, anchor: 'end' }] }
```


For a short call with strike \(K\) sold for \(c\): max profit \(100c\), break-even \(K + c\), max loss unlimited.

These numbers are for expiration, but ACME options are American-style, so a writer can be assigned on any business day before then, most often when the option is deep in the money or, for a call, just before an ex-dividend date. [Exercise, assignment and expiration](#core-07) covers when that happens.

```figure timeline
{ caption: 'A short ACME option can be assigned on any business day until expiration, not only at the end. For a short call the riskiest day is the one before an ex-dividend date.', alt: 'Timeline from today to the December expiration with the ex-dividend date marked; the whole span is labelled as assignable.', start: TODAY, end: expiryDate(30), events: [{ date: TODAY, label: 'Sell the option' }, { date: ACME_EX_DIVIDEND, label: 'Ex-dividend: call assignment risk', tone: 'put' }, { date: expiryDate(30), label: 'Expiration', tone: 'call' }], spans: [{ from: TODAY, to: expiryDate(30), label: 'Can be assigned any business day' }] }
```


## The short put

Writing a put means you must buy 100 shares at the strike if assigned. You profit if the stock stays above the strike, or falls only a little below it.

```figure exchange
{ caption: `Writing the December 95 put, from the writer's side. Each arrow is cash or shares changing hands with the holder. Today you receive the ${usd(pb * 100)} premium. If ACME ends at $85 and you are assigned, you must pay the $95 strike, ${usd(95 * 100, 0)}, for 100 shares worth only ${usd(85 * 100, 0)}: a ${usd((95 - 85) * 100, 0)} loss on the shares, ${signedUsd(payoff.pnlAtExpiry(sp, 85))} after the premium.`, alt: `Exchange diagram. Today the holder pays you ${usd(pb * 100)}. On assignment at $85 you pay ${usd(95 * 100)} and receive 100 shares worth ${usd(85 * 100)}. Net ${signedUsd(payoff.pnlAtExpiry(sp, 85))}.`, left: 'Holder', right: 'You', leftSub: ['long 1 put', 'owns the right'], rightSub: ['short 1 put', 'the writer'], repeatTitles: true, rows: [{ stages: [
  { title: 'Today: sell to open', flows: [{ dir: 'right', label: `${usd(pb * 100)} premium`, kind: 'cash' }], foot: [`You: ${signedUsd(pb * 100)} kept if ACME ≥ $95`] } ] }, { stages: [
  { title: 'Assigned with ACME at $85', flows: [{ dir: 'right', label: `100 shares, worth ${usd(85 * 100, 0)}`, kind: 'shares' }, { dir: 'left', label: `${usd(95 * 100, 0)} (strike)`, kind: 'cash' }], foot: [`You: ${signedUsd(-(95 - 85) * 100, 0)} + ${usd(pb * 100)} = ${signedUsd(payoff.pnlAtExpiry(sp, 85))}`], footTone: 'loss' } ] }] }
```

:::example Short one ACME December 95 put
You sell one December 95 put at the bid, {{ usd(pb) }}, and receive {{ usd(pb * 100) }}.

- **Max profit**: **{{ usd(sps.maxProfit) }}**, kept if ACME finishes at or above $95.
- **Break-even**: strike − premium = **{{ usd(sps.breakevens[0]) }}**.
- **Max loss**: **{{ usd(-sps.maxLoss) }}**, if ACME goes to zero: you pay {{ usd(95 * 100, 0) }} for worthless shares, less the premium.

A fall to $85 costs {{ usd(-payoff.pnlAtExpiry(sp, 85)) }}. A collapse to $70 after bad news costs {{ usd(-payoff.pnlAtExpiry(sp, 70)) }}, about {{ num(-payoff.pnlAtExpiry(sp, 70) / (pb * 100), 0) }} times the premium.
:::

```figure payoff
{ caption: `The short December 95 put sold at ${usd(pb)}: the line is the writer's P&L at expiration. It keeps ${usd(pb * 100)} at or above $95 and breaks even at ${usd(sps.breakevens[0])}; below that it loses $100 per $1, ${signedUsd(payoff.pnlAtExpiry(sp, 85), 0)} at $85 and ${signedUsd(payoff.pnlAtExpiry(sp, 70), 0)} on a collapse to $70.`, alt: 'Payoff of a short ACME December 95 put: small flat gain above $95, falling steeply below the break-even.', legs: sp, range: [60, 110], spot: false, ymax: 900, marks: [{ x: 70, label: 'Collapse to $70' }], dots: [{ x: 70, y: payoff.pnlAtExpiry(sp, 70), label: `${signedUsd(payoff.pnlAtExpiry(sp, 70), 0)}`, tone: 'loss', below: true, anchor: 'start' }, { x: 85, y: payoff.pnlAtExpiry(sp, 85), label: `ACME $85: ${signedUsd(payoff.pnlAtExpiry(sp, 85), 0)}`, tone: 'loss', below: true, anchor: 'start' }, { x: 106, y: pb * 100, label: `Max profit ${signedUsd(pb * 100, 0)}`, tone: 'gain', below: false, anchor: 'end' }] }
```


For a short put with strike \(K\) sold for \(p\): max profit \(100p\), break-even \(K - p\), max loss \(100(K - p)\).

A short put has the same shape of risk as owning the stock below the strike, with the upside capped at the premium. That is why many investors write puts on stocks they would be happy to own at the strike; [Income and hedging strategies](#core-09) develops this as the cash-secured put.

```figure line
{ caption: `Orange is the short December 95 put, dashed black 100 shares bought at ${usd(95 - pb)} (the strike less the premium), both at expiration. Below $95 the two lines are one: both lose ${usd(10 * 100, 0)} more for every $10 ACME falls, ${signedUsd(payoff.pnlAtExpiry(sp, 85), 0)} at $85. Above $95 the shares keep gaining, ${signedUsd(payoff.pnlAtExpiry(sharesAt95, 110), 0)} at $110, while the put stops at its ${signedUsd(pb * 100, 0)} premium.`, alt: 'Short put payoff and long stock payoff overlapping below $95 and diverging above it.', x: { min: 75, max: 115, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Short December 95 put', tone: 'put', points: g(75, 115).map((x) => [x, payoff.pnlAtExpiry(sp, x)]) }, { name: `100 shares bought at ${usd(95 - pb)}`, tone: 'ink', dash: true, points: g(75, 115).map((x) => [x, payoff.pnlAtExpiry(sharesAt95, x)]) }], marks: [{ x: 95, label: 'Strike $95' }], dots: [{ x: 85, y: payoff.pnlAtExpiry(sp, 85), label: `Both at $85: ${signedUsd(payoff.pnlAtExpiry(sp, 85), 0)}`, tone: 'put', below: false, anchor: 'end' }, { x: 110, y: payoff.pnlAtExpiry(sharesAt95, 110), label: `Shares ${signedUsd(payoff.pnlAtExpiry(sharesAt95, 110), 0)}`, tone: 'ink', below: false, anchor: 'end' }, { x: 110, y: pb * 100, label: `Put stops at ${signedUsd(pb * 100, 0)}`, tone: 'put', below: true, anchor: 'end' }] }
```


## Winning often, losing big

The market-implied chance that ACME finishes above the short put's break-even of {{ usd(sps.breakevens[0]) }} is about {{ pct(winPut, 0) }}; for the short call, the chance of finishing below {{ usd(scs.breakevens[0]) }} is about {{ pct(winCall, 0) }}. Most of the time, writers of out-of-the-money options keep money.

```figure stack
{ caption: `How often the market expects each writer to keep money. Each bar is one short option; green is the market-implied chance that ACME finishes on the writer's side of the break-even, red the chance it does not. About ${pct(winPut, 0)} for the short 95 put (ACME above ${usd(sps.breakevens[0])}) and ${pct(winCall, 0)} for the short 105 call (ACME below ${usd(scs.breakevens[0])}). Risk-neutral odds, not a forecast.`, alt: `Two stacked bars: short December 95 put, ${pct(winPut, 0)} keeps money and ${pct(1 - winPut, 0)} loses; short December 105 call, ${pct(winCall, 0)} keeps money and ${pct(1 - winCall, 0)} loses.`, fmt: 'pct', labelWidth: 170, bars: [{ label: 'Short December 95 put', total: '', parts: [{ label: 'Keeps money', value: winPut, tone: 'gain' }, { label: 'Loses', value: 1 - winPut, tone: 'loss' }] }, { label: 'Short December 105 call', total: '', parts: [{ label: 'Keeps money', value: winCall, tone: 'gain' }, { label: 'Loses', value: 1 - winCall, tone: 'loss' }] }] }
```

That high win rate is exactly what makes writing dangerous to do carelessly. The gains are capped at a small premium; the losses, when they come, are many times larger and tend to arrive suddenly, through earnings surprises, takeovers or market crashes, often as overnight gaps that give no chance to get out at the break-even. A writer who collects {{ usd(pb * 100) }} a month for a year can give all of it back, and more, in one bad month.

```figure compare
{ caption: `The writer's trade-off in four outcomes for the short December 95 put sold at ${usd(pb)}: each bar is the P&L at expiration if ACME ends at that price, with the size of the move under it. The usual case keeps ${signedUsd(pb * 100, 0)}; a ${pct(10 / 100, 0)} fall costs ${signedUsd(payoff.pnlAtExpiry(sp, 90), 0)}, a ${pct(20 / 100, 0)} gap ${signedUsd(payoff.pnlAtExpiry(sp, 80), 0)} and a ${pct(30 / 100, 0)} gap ${signedUsd(payoff.pnlAtExpiry(sp, 70), 0)}, ${num(-payoff.pnlAtExpiry(sp, 70) / (pb * 100), 0)} times the premium.`, alt: 'Bar chart of short put P&L at ACME 100, 90, 80 and 70: one small gain and three growing losses.', series: [{ name: 'Short December 95 put', tone: 'put' }], groups: [100, 90, 80, 70].map((x) => ({ label: `ACME $${x} (${x === 100 ? 'unchanged' : pct((x - 100) / 100, 0)})`, values: [payoff.pnlAtExpiry(sp, x)] })) }
```


:::warning Size short options by the loss, not the premium
Before writing an option, look at the loss at a realistic bad outcome (a 20% or 30% gap), not at the premium you will collect. If that loss would be unacceptable, the position is too big, however likely it is to expire worthless.
:::

## Naked, defined and undefined risk

A short option that is not offset by another position is a [[naked option]] (or *uncovered*). A short call is "covered" if you own the shares you would have to deliver, which turns it into a covered call; a short put is "cash-secured" if you hold the cash to buy the shares. Both are covered in [Income and hedging strategies](#core-09).

Traders sort positions into two kinds:

- **[[Defined risk]]**: the maximum loss is capped by options you own, so it is known when you open the trade and small relative to the stock exposure. Every long option is defined risk, and so is any combination in which every short option is protected by a long one, such as the spreads in [Directional spreads](#core-10).
- **[[Undefined risk]]**: no option you own caps the loss. A naked short call is the classic example: its loss has no ceiling at all. A naked short put is undefined risk too. Its worst case is finite, the strike minus the premium, {{ usd(-sps.maxLoss) }} for the December 95 put, but that is about {{ num(-sps.maxLoss / (pb * 100), 0) }} times the premium you collect and about {{ num(-sps.maxLoss / reqPut, 0) }} times the minimum margin below, and nothing in the position limits it.

```figure payoffs
{ caption: `Defined and undefined risk as four pictures, P&L at expiration from $70 to $130. Top row: the two naked short options, undefined risk, whose losses nothing you own caps (the call's has no floor at all; the put's stops only at ${signedUsd(sps.maxLoss, 0)} with ACME at zero). Bottom row: a long call and a 100/110 call spread, defined risk, where options you own cap the loss at the price paid.`, alt: 'Four small payoff charts: naked short 105 call, loss falling without limit; naked short 95 put, loss growing as ACME falls; long 105 call, loss capped at the premium; 100/110 call spread, loss and gain both capped.', cols: 2, panels: [
  { title: 'Naked short 105 call: undefined', tone: 'call', legs: sc, range: [70, 130], openBottom: true, notes: [`Collect ${usd(cb * 100, 0)}; loss has no limit`] },
  { title: 'Naked short 95 put: undefined', tone: 'put', legs: sp, range: [70, 130], notes: [`Collect ${usd(pb * 100, 0)}; worst ${signedUsd(sps.maxLoss, 0)} at $0`] },
  { title: 'Long 105 call: defined', tone: 'call', legs: longC, range: [70, 130], openTop: true, notes: [`Pay ${usd(cb * 100, 0)}; that is the most you lose`] },
  { title: '100/110 call spread: defined', tone: 'call', legs: cSpread, range: [70, 130], notes: [`Pay ${usd(payoff.netPremium(cSpread), 0)}; worst ${signedUsd(payoff.extremes(cSpread).maxLoss, 0)}, best ${signedUsd(payoff.extremes(cSpread).maxProfit, 0)}`, 'The long 100 call covers the short 110'] } ] }
```

```figure compare
{ caption: `Why a naked short put counts as undefined risk, in three dollar amounts for the short December 95 put: the premium you collect, ${usd(pb * 100)}; the minimum margin the broker holds, about ${usd(reqPut, 0)}; and the worst case, ${usd(-sps.maxLoss, 0)} if ACME goes to zero. The margin covers only a fraction of what you can lose.`, alt: 'Three bars for the short December 95 put: premium received, minimum margin and worst-case loss, each much larger than the last.', fmt: 'usd0', series: [{ name: 'Short December 95 put', tone: 'put' }], groups: [{ label: 'Premium received', values: [pb * 100] }, { label: 'Minimum margin', values: [reqPut] }, { label: 'Worst-case loss', values: [-sps.maxLoss] }] }
```


Brokers treat the two very differently.

:::rule Writing uncovered options (as of 2026)
Under FINRA Rule 2360, a broker must approve each customer's account before it can trade options, and most brokers use tiered approval levels. Writing uncovered (naked) options, especially calls, generally requires the highest level and a margin account, and the broker must give the customer a special written statement describing the risks of uncovered writing. Uncovered short options carry margin requirements. The standard exchange and FINRA minimum for an uncovered equity option is the premium received plus 20% of the underlying's value, minus any out-of-the-money amount, but not less than the premium plus 10% of the underlying's value (for calls) or of the strike (for puts). Brokers often require more, and can raise requirements or close positions without notice when the market moves.
:::

```figure stack
{ caption: `The Rule Note's minimum for the short December 95 put, worked out. Each bar is one leg of the formula, orange the premium in both, and the larger bar applies. Top: the premium, ${usd(pb * 100)}, plus 20% of the ${usd(100 * 100, 0)} of stock (${usd(0.2 * 100 * 100, 0)}) minus the ${usd((100 - 95) * 100, 0)} the put is out of the money (teal). Bottom: the floor, the premium plus 10% of the $95 strike × 100 (${usd(reqPutB, 0)}, grey). The requirement is the larger, about ${usd(reqPut, 0)}.`, alt: `Two stacked bars. Formula: premium ${usd(pb * 100)} plus ${usd(reqPutA)}, total ${usd(pb * 100 + reqPutA)}. Floor: premium plus ${usd(reqPutB)}, total ${usd(pb * 100 + reqPutB)}.`, fmt: 'usd0', labelWidth: 170, bars: [{ label: 'Premium + 20% − OTM', parts: [{ label: 'Premium', value: pb * 100, tone: 'put' }, { label: `20% of stock − ${usd((100 - 95) * 100, 0)} OTM`, value: reqPutA, tone: 'accent' }] }, { label: 'Floor: premium + 10%', parts: [{ label: 'Premium', value: pb * 100, tone: 'put' }, { label: '10% of strike', value: reqPutB, tone: 'muted' }] }] }
```

Under that minimum formula, writing the December 95 put would tie up about {{ usd(reqPut, 0) }}, and the December 105 call about {{ usd(reqCall, 0) }}. Both requirements rise as the stock moves against you, which can force you to add cash or close at the worst moment. [Accounts and orders](#core-08) covers margin in detail.

```figure line
{ caption: `How the minimum margin moves with ACME, under the Rule Note's formula. Orange is the requirement on the short December 95 put, blue on the short December 105 call, if ACME were at each price today (the option's own price moving with it). With ACME at $100 they are about ${usd(reqPut, 0)} and ${usd(reqCall, 0)}. A fall to $90 lifts the put's to ${usd(reqP(90), 0)}; a rise to $110 lifts the call's to ${usd(reqC(110), 0)}. Each grows on the side where the position is losing.`, alt: `Two lines of minimum margin against ACME's price from $85 to $115: the short put's rising as ACME falls, from ${usd(reqPut, 0)} at $100 to ${usd(reqP(90), 0)} at $90; the short call's rising as ACME rises, from ${usd(reqCall, 0)} at $100 to ${usd(reqC(110), 0)} at $110.`, x: { min: 85, max: 115, fmt: 'strike', label: 'ACME price today' }, y: { fmt: 'usd0', label: 'Minimum margin', zero: true }, series: [{ name: 'Short December 95 put', tone: 'put', points: g(85, 115).map((x) => [x, reqP(x)]) }, { name: 'Short December 105 call', tone: 'call', points: g(85, 115).map((x) => [x, reqC(x)]) }], dots: [{ x: 100, y: (reqPut + reqCall) / 2, label: `At $100 today: put ${usd(reqPut, 0)}, call ${usd(reqCall, 0)}`, tone: 'ink', below: true, anchor: 'middle', dy: 31 }, { x: 90, y: reqP(90), label: `Put at $90: ${usd(reqP(90), 0)}`, tone: 'put', below: false, anchor: 'start' }, { x: 110, y: reqC(110), label: `Call at $110: ${usd(reqC(110), 0)}`, tone: 'call', below: false, anchor: 'end' }] }
```

## Try it

The builder below shows the short December 95 put. Read the max profit, max loss and break-even from the summary. Then flip the quantity to +1 and watch the diagram turn upside down into the long put; or change the leg to a call and see the loss on the right side become unlimited.

```tool position-builder
{ title: 'Short one ACME December 95 put', legs: [{ kind: 'put', qty: -1, strike: 95, premium: pb, dte: 30, iv: row(95).put.iv }], range: [65, 125], showToday: false }
```

:::key
A writer's diagram is the holder's turned upside down: maximum profit is the premium, the break-even is the strike plus (call) or minus (put) the premium, and the loss beyond it grows $100 per $1. Naked short options are undefined risk: a naked short call's loss is unlimited, and a naked short put's is finite but many times the premium. Writers win often and lose big, so size by the bad case, not the premium.
:::

```quiz
- q: >-
    You sell one ACME December 105 call at {{ usd(cb) }}. ACME finishes at $108. What is your P&L?
  choices:
    - >-
      {{ signedUsd(cb * 100) }}
    - >-
      {{ signedUsd(payoff.pnlAtExpiry(sc, 108)) }}
    - >-
      {{ signedUsd(-300) }}
  answer: 1
  explain: >-
    The call is $3 in the money, so it costs you $300 to settle (deliver shares worth $108 at $105), offset by the {{ usd(cb * 100) }} you collected: {{ signedUsd(payoff.pnlAtExpiry(sc, 108)) }}. Keeping the full premium needs ACME at or below $105. −$300 forgets the premium you received.
- q: >-
    Which of these positions has unlimited risk?
  choices:
    - >-
      Long one December 100 put
    - >-
      Short one December 95 put
    - >-
      Short one December 105 call with no shares owned
    - >-
      Long one December 105 call
  answer: 2
  explain: >-
    A naked short call obliges you to deliver shares at $105 however high ACME goes, so the loss has no ceiling. The naked short put is also undefined risk, because no option you own caps it, but its loss is finite: at most {{ usd(-sps.maxLoss) }}, because ACME cannot fall below zero. Long options can lose only their premium.
- q: >-
    You sell one ACME December 95 put at {{ usd(pb) }}. Where is your break-even at expiration?
  choices:
    - >-
      {{ usd(95 + pb) }}
    - >-
      {{ usd(sps.breakevens[0]) }}
    - >-
      $95.00
  answer: 1
  explain: >-
    Below $95 you lose $100 for every $1 ACME falls, and the {{ usd(pb * 100) }} premium covers the first {{ usd(pb) }} of that: break-even is $95 − {{ usd(pb) }} = {{ usd(sps.breakevens[0]) }}. Adding the premium is the call writer's formula. At $95 itself you still keep the whole premium.
- q: >-
    A trader has sold out-of-the-money puts every month for a year and kept the premium each time. What does that record tell you about the strategy's risk?
  choices:
    - >-
      Very little: the strategy is designed to win often, and its losses are rare but large
    - >-
      The strategy is safe, because it has never lost
    - >-
      The trader has found options that are always overpriced
  answer: 0
  explain: >-
    A short out-of-the-money put is expected to expire worthless most months; that is how it is built. The risk is in the rare month when the stock gaps far below the strike, which can wipe out a year of premiums at once. A run of wins is what this strategy looks like right up until the loss, so it says little about whether the risk is well sized.
```
