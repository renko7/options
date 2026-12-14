---
title: Combining positions
summary: Add up the P&L of several legs at each stock price to get the payoff of any combination, and predict its shape from the slopes of its parts.
---

```calc
const q = chain(ACME, { dte: 30 });
const row = (k) => q.rows.find((r) => r.strike === k);
const stock = { kind: 'stock', qty: 100, price: 100 };
const put95 = { kind: 'put', qty: 1, strike: 95, premium: row(95).put.ask };
const pp = [stock, put95];
const pps = payoff.summary(pp);
const one = (leg, s) => payoff.pnlAtExpiry([leg], s);
const ppTbl = [80, 90, 95, 100, 110, 120].map((s) => `| $${s} | ${signedUsd(one(stock, s), 0)} | ${signedUsd(one(put95, s))} | **${signedUsd(payoff.pnlAtExpiry(pp, s))}** |`).join('\n');
const longC = { kind: 'call', qty: 1, strike: 100, premium: row(100).call.ask };
const shortC = { kind: 'call', qty: -1, strike: 110, premium: row(110).call.bid };
const bcs = [longC, shortC];
const bs_ = payoff.summary(bcs);
const bcTbl = [90, 100, 105, 110, 120].map((s) => `| $${s} | ${signedUsd(one(longC, s))} | ${signedUsd(one(shortC, s))} | **${signedUsd(payoff.pnlAtExpiry(bcs, s))}** |`).join('\n');
const shortP = { kind: 'put', qty: -1, strike: 100, premium: row(100).put.bid };
const syn = [longC, shortP];
const syns = payoff.summary(syn);
const g = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const legLine = (legs, a, b) => g(a, b).map((x) => [x, payoff.pnlAtExpiry(legs, x)]);
const c110s = [{ kind: 'call', qty: -1, strike: 110, premium: row(110).call.bid }];
const cover100 = [{ kind: 'call', qty: 1, strike: 100, premium: row(100).call.ask }, ...c110s];
const cover120 = [{ kind: 'call', qty: 1, strike: 120, premium: row(120).call.ask }, ...c110s];
const coverStock = [{ kind: 'stock', qty: 100, price: 100 }, ...c110s];
const jump = chain(ACME, { dte: 30, spot: 103 }).rows.find((r) => r.strike === 100).call;
const sharesAtBE = [{ kind: 'stock', qty: 100, price: syns.breakevens[0] }];
```

Real positions often have more than one part: shares plus an option, or two or more options together. Each part is a leg. The good news is that you never need a new formula for a combination. At expiration, the P&L of the whole position at any stock price is simply the sum of the P&L of each leg at that price. If you can draw one leg, you can draw anything.

## Adding legs, price by price

:::example Shares plus a put: the protective put
You own 100 ACME shares bought at $100 and buy one December 95 put at {{ usd(put95.premium) }} as insurance. Here is each leg's P&L at expiration, and the total:

| ACME at expiration | 100 shares | Long 95 put | Total |
|---|---|---|---|
{{ ppTbl }}

Below $95, each dollar the shares lose is made back by the put, so the total stops falling: the worst case is **{{ usd(pps.maxLoss) }}**, the $5 between $100 and the strike plus the {{ usd(put95.premium) }} premium, times 100. Above $95 the put is worthless and the total is just the shares minus the premium. Profit is unlimited, and the position breaks even at **{{ usd(pps.breakevens[0]) }}**, the purchase price plus the premium.
:::

```figure line
{ caption: `Add the two legs at every price and you get the total. Dashed black is the 100 shares bought at $100, orange the December 95 put bought at ${usd(put95.premium)}, teal their sum, all at expiration. The dots are rows of the table: at $85 the shares are ${signedUsd(one(stock, 85), 0)} and the put ${signedUsd(one(put95, 85), 0)}, so the total is ${signedUsd(payoff.pnlAtExpiry(pp, 85), 0)}, the same worst case as anywhere below $95. The total breaks even at ${usd(pps.breakevens[0])}.`, alt: 'Three lines: 100 shares, a long 95 put, and their sum, which is flat below $95 and rising above.', x: { min: 80, max: 120, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Total', tone: 'accent', points: legLine(pp, 80, 120) }, { name: '100 shares', tone: 'ink', dash: true, points: legLine([stock], 80, 120) }, { name: 'Long 95 put', tone: 'put', points: legLine([put95], 80, 120) }], marks: [{ x: 95, label: 'Strike $95' }], height: 360, dots: [{ x: 85, y: one(stock, 85), label: `Shares ${signedUsd(one(stock, 85), 0)}`, tone: 'ink', below: true, anchor: 'start' }, { x: 85, y: one(put95, 85), label: `Put ${signedUsd(one(put95, 85), 0)}`, tone: 'put', below: false, anchor: 'start' }, { x: 85, y: payoff.pnlAtExpiry(pp, 85), label: `Total ${signedUsd(payoff.pnlAtExpiry(pp, 85), 0)}`, tone: 'accent', below: false, anchor: 'start' }, { x: pps.breakevens[0], y: 0, label: `Break-even ${usd(pps.breakevens[0])}`, tone: 'accent', below: true, anchor: 'start', dy: 12 }] }
```


That combination, the protective put, turns open-ended stock risk into a defined maximum loss. It gets a full Lesson in [Income and hedging strategies](#core-09).

## Predicting the shape from slopes

Rather than computing a whole table, you can sketch the shape first using the slope rules from [Reading and drawing a payoff diagram](#core-03-payoff-diagrams). In each region between strikes, the slope of the total is the sum of the slopes of the legs.

For the protective put:

- **Below $95**: shares +$100 per $1, long put −$100 per $1. Total: **0**. Flat.
- **Above $95**: shares +$100, put 0. Total: **+$100**. Rising like the stock.

Then you need just one number to pin the line in place, such as the P&L at the strike, and the picture is complete.

```figure ladder
{ caption: 'The slope rule for the protective put as zones on ACME\'s price line. In the grey zone, below the $95 put strike, the shares\' +$100 per $1 and the put\'s −$100 cancel, so the total is flat; in the teal zone, above it, only the shares count and the total rises $100 per $1. Add the legs\' slopes in each region and the shape follows before you compute any P&L.', alt: 'Price ladder split at $95: total slope 0 below, plus $100 per dollar above.', min: 80, max: 115, points: [{ x: 95, label: 'Put strike', tone: 'put' }], zones: [{ to: 95, label: 'Shares +100, put −100: slope 0', tone: 'neutral' }, { from: 95, label: 'Shares +100, put 0: slope +100', tone: 'accent' }] }
```


:::example Two calls: the bull call spread
You buy the December 100 call at {{ usd(longC.premium) }} and sell the December 110 call at {{ usd(shortC.premium) }}. You pay {{ usd(longC.premium) }} and collect {{ usd(shortC.premium) }}, a net cost of **{{ usd(bs_.netPremium) }}**.

Slopes first:

- below $100: neither call is in the money, slope **0**;
- between $100 and $110: the long call adds +$100, slope **+$100**;
- above $110: +$100 from the long call, −$100 from the short call, slope **0**.

So the shape is flat, rising, flat. Now the numbers:

| ACME at expiration | Long 100 call | Short 110 call | Total |
|---|---|---|---|
{{ bcTbl }}

Maximum loss is the net cost, **{{ usd(-bs_.maxLoss) }}**, at or below $100. Maximum profit is the $10 between the strikes less the net cost, times 100: **{{ usd(bs_.maxProfit) }}**, at or above $110. Break-even is **{{ usd(bs_.breakevens[0]) }}**, the lower strike plus the net cost.
:::

```figure line
{ caption: `The bull call spread as two legs and their sum, at expiration. Dashed blue is the long 100 call, dashed purple the short 110 call, teal the total. Below $100 the total is the net cost, ${signedUsd(bs_.maxLoss, 0)}; it breaks even at ${usd(bs_.breakevens[0])}; above $110 the short call's loss cancels the long call's gain, so the total goes flat at ${signedUsd(bs_.maxProfit, 0)}.`, alt: 'Three lines: long 100 call, short 110 call and their sum, which is flat, rising between the strikes, then flat.', x: { min: 90, max: 125, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Total', tone: 'accent', points: legLine(bcs, 90, 125) }, { name: 'Long 100 call', tone: 'call', dash: true, points: legLine([longC], 90, 125) }, { name: 'Short 110 call', tone: 's4', dash: true, points: legLine([shortC], 90, 125) }], height: 340, dots: [{ x: 93, y: bs_.maxLoss, label: `Max loss ${signedUsd(bs_.maxLoss, 0)}`, tone: 'accent', below: true, anchor: 'start' }, { x: bs_.breakevens[0], y: 0, label: `Break-even ${usd(bs_.breakevens[0])}`, tone: 'accent', below: true, anchor: 'start' }, { x: 121, y: bs_.maxProfit, label: `Max profit ${signedUsd(bs_.maxProfit, 0)}`, tone: 'accent', below: true, anchor: 'end' }] }
```


Compared with the 100 call alone, selling the 110 call cut the cost from {{ usd(longC.premium * 100) }} to {{ usd(bs_.netPremium) }} and moved the break-even from {{ usd(100 + longC.premium) }} down to {{ usd(bs_.breakevens[0]) }}. The price was giving up everything above $110. This is a vertical spread, the subject of [Directional spreads](#core-10), and the short call in it is not naked: the long 100 call covers it at every price.

```figure line
{ caption: `Blue is the December 100 call alone, teal the 100/110 spread, P&L at expiration. Selling the 110 call lowers the worst case from ${signedUsd(-longC.premium * 100, 0)} to ${signedUsd(bs_.maxLoss, 0)} and the break-even from ${usd(100 + longC.premium)} to ${usd(bs_.breakevens[0])}, in exchange for every dollar above $110: at $120 the call alone makes ${signedUsd(one(longC, 120), 0)}, the spread still ${signedUsd(bs_.maxProfit, 0)}.`, alt: 'Two payoff lines: the 100 call alone and the 100/110 spread; the spread loses less below and earns less above $110.', x: { min: 90, max: 125, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'December 100 call alone', tone: 'call', points: legLine([longC], 90, 125) }, { name: '100/110 bull call spread', tone: 'accent', points: legLine(bcs, 90, 125) }], height: 300, dots: [{ x: 100 + longC.premium, y: 0, label: `Call BE ${usd(100 + longC.premium)}`, tone: 'call', below: true, anchor: 'start' }, { x: bs_.breakevens[0], y: 0, label: `Spread BE ${usd(bs_.breakevens[0])}`, tone: 'accent', below: false, anchor: 'end' }, { x: 120, y: one(longC, 120), label: `Call ${signedUsd(one(longC, 120), 0)}`, tone: 'call', below: false, anchor: 'end' }, { x: 120, y: bs_.maxProfit, label: `Spread ${signedUsd(bs_.maxProfit, 0)}`, tone: 'accent', below: true, anchor: 'end' }] }
```


## A surprising combination

:::example Long a call, short a put, same strike
Buy the December 100 call at {{ usd(longC.premium) }} and sell the December 100 put at {{ usd(shortP.premium) }}. Net cost: {{ usd(syns.netPremium) }}.

Slopes: below $100, the short put contributes +$100 and the call nothing; above $100, the long call contributes +$100 and the put nothing. The slope is **+$100 everywhere**, a straight line with no kink, exactly like 100 shares of stock.

The line crosses zero at **{{ usd(syns.breakevens[0]) }}**. At $110 it makes {{ signedUsd(payoff.pnlAtExpiry(syn, 110)) }}; at $90 it loses {{ usd(-payoff.pnlAtExpiry(syn, 90)) }}. It behaves like owning 100 shares bought at {{ usd(syns.breakevens[0]) }}, for a small net premium instead of {{ usd(10000) }}.
:::

```figure line
{ caption: `Teal is the synthetic (long December 100 call plus short December 100 put), dashed black 100 shares bought at ${usd(syns.breakevens[0])}, at expiration. They are the same line, drawn on top of each other: zero at ${usd(syns.breakevens[0])}, ${signedUsd(payoff.pnlAtExpiry(syn, 110), 0)} at $110, ${signedUsd(payoff.pnlAtExpiry(syn, 90), 0)} at $90.`, alt: 'Two identical straight lines: the synthetic long stock and 100 shares.', x: { min: 85, max: 115, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Long 100 call + short 100 put', tone: 'accent', points: legLine(syn, 85, 115) }, { name: `100 shares at ${usd(syns.breakevens[0])}`, tone: 'ink', dash: true, points: legLine(sharesAtBE, 85, 115) }], dots: [{ x: syns.breakevens[0], y: 0, label: `Break-even ${usd(syns.breakevens[0])}`, tone: 'accent', below: true, anchor: 'start' }, { x: 110, y: payoff.pnlAtExpiry(syn, 110), label: `ACME $110: ${signedUsd(payoff.pnlAtExpiry(syn, 110), 0)}`, tone: 'gain', below: false, anchor: 'end' }, { x: 90, y: payoff.pnlAtExpiry(syn, 90), label: `ACME $90: ${signedUsd(payoff.pnlAtExpiry(syn, 90), 0)}`, tone: 'loss', below: true, anchor: 'start' }] }
```


That is a synthetic long stock, a [[synthetic position]]. The fact that a call, a put and the stock can be combined to replicate each other is called [[put-call parity]], and it is the backbone of option pricing; [What drives an option's price](#core-04) explains it. The synthetic is not free stock: the short put still carries all the downside risk of owning shares, and it needs margin.

```figure flow
{ caption: `Put-call parity in one line, with the December options. Each box is a position with its premium and its slope: the call you own pays ${usd(longC.premium * 100)} and adds +$100 per $1 above $100; the put you have written collects ${usd(shortP.premium * 100)} and adds +$100 per $1 below $100. Together they cost a net ${usd(syns.netPremium)} and gain $100 per $1 everywhere, like 100 shares bought at ${usd(syns.breakevens[0])}.`, alt: `Flow: long 100 call (pay ${usd(longC.premium * 100)}) plus short 100 put (collect ${usd(shortP.premium * 100)}) equals synthetic long 100 shares at ${usd(syns.breakevens[0])}.`, steps: [{ label: 'Long 100 call', sub: `pay ${usd(longC.premium * 100)}; +$100/$1 above $100`, tone: 'call' }, { label: 'Short 100 put', sub: `collect ${usd(shortP.premium * 100)}; +$100/$1 below $100`, tone: 'put' }, { label: 'Synthetic long 100 shares', sub: `net ${usd(syns.netPremium)}; +$100/$1 everywhere`, tone: 'accent' }], edges: ['plus', 'equals'], perRow: 3 }
```


## Rules for combinations

- **P&L adds, at every price.** Value each leg at expiration, subtract or add its premium, multiply by its quantity and 100, and sum.
- **Premiums net.** Pay for some legs, collect for others; the net is a debit (you pay) or a credit (you receive). Your maximum profit and loss both include it.
- **Slopes add.** Sum each leg's slope region by region to get the shape before you compute anything.
- **Short legs can be covered by long ones.** A short call's unlimited risk is capped by owning the shares or by a long call that expires no earlier: at a lower strike the long call covers it completely, at a higher strike it limits the loss to the gap between the strikes. Check every short leg: a short option not covered by shares or a long option makes the position undefined risk, and if any region slopes downward without limit, its loss has no ceiling at all.

```figure payoffs
{ caption: `The last rule as four pictures: one short December 110 call, sold at ${usd(shortC.premium)}, with and without cover, P&L at expiration from $90 to $130. Alone it is naked, with no floor. A long 100 call covers it completely (the bull call spread). A long 120 call covers it only above $120, so the loss stops at the $10 gap between the strikes less the net credit. 100 shares cover it completely too: that is the covered call.`, alt: 'Four small payoff charts: naked short 110 call falling without limit; 100/110 call spread with a capped loss and gain; short 110 plus long 120 call with a loss capped at the strike gap; 100 shares plus a short 110 call, capped above $110.', cols: 2, panels: [
  { title: 'Short 110 call alone: naked', tone: 'call', legs: c110s, range: [90, 130], openBottom: true, notes: ['Nothing covers it: undefined risk'] },
  { title: '+ long 100 call: covered', tone: 'accent', legs: cover100, range: [90, 130], notes: ['Lower strike: covered at every price'] },
  { title: '+ long 120 call: loss limited', tone: 'call', legs: cover120, range: [90, 130], notes: [`Higher strike: worst ${signedUsd(payoff.extremes(cover120).maxLoss, 0)} above $120`] },
  { title: '+ 100 shares: covered call', tone: 'ink', legs: coverStock, range: [90, 130], notes: ['Shares deliver if assigned'] } ] }
```

:::practice Trade combinations as one order
Legs that belong together should be entered as a single multi-leg order with a net limit price. Entering them one at a time ("legging in") exposes you to the stock moving between fills, and can leave you holding a naked short leg if the second order never fills. [Accounts and orders](#core-08) shows how complex orders work.
:::

```figure flow
{ caption: `Legging into the 100/110 spread, short leg first. The first two boxes are what happens; the two on the right are the possible endings. Between your fills ACME jumps to $103, and the December 100 call you still need now asks ${usd(jump.ask)} instead of ${usd(longC.premium)}: either you pay ${usd((jump.ask - longC.premium) * 100)} more for the spread, or your order never fills and you are left holding a naked short call.`, alt: `Flowchart: sell the 110 call for ${usd(shortC.premium * 100)}; ACME jumps to $103; then either pay ${usd(jump.ask)} for the 100 call, ${usd((jump.ask - longC.premium) * 100)} more than planned, or never get filled and hold a naked short call.`, steps: [{ label: 'Sell the 110 call first', sub: `collect ${usd(shortC.premium * 100)}` }, { label: 'ACME jumps to $103', sub: 'before the second order fills', tone: 'warn' }], branches: [{ label: `Pay up: 100 call now ${usd(jump.ask)}`, sub: `the spread costs ${usd((jump.ask - longC.premium) * 100)} more`, tone: 'loss' }, { label: 'Never fills', sub: 'left holding a naked short call', tone: 'warn' }] }
```


## Try it

The builder below holds the 100/110 bull call spread. Change the short strike to 105 or 115 and watch the trade-off between the cost and the maximum profit. Then delete the short call and add a short put at 100 to recreate the synthetic stock.

```tool position-builder
{ title: 'ACME December 100/110 bull call spread', legs: [{ kind: 'call', qty: 1, strike: 100, premium: longC.premium, dte: 30, iv: row(100).call.iv }, { kind: 'call', qty: -1, strike: 110, premium: shortC.premium, dte: 30, iv: row(110).call.iv }], range: [85, 125], showToday: false }
```

:::key
The P&L of a combination at expiration is the sum of its legs' P&L at each price, and the slope of its diagram in each region is the sum of the legs' slopes. Sketch the shape from slopes, then pin it with one or two computed values. Check every short leg for cover: an uncovered short option means undefined risk, and a region that slopes down without limit means unlimited loss.
:::

```quiz
- q: >-
    You own 100 ACME shares at $100 and the protective December 95 put bought at {{ usd(put95.premium) }}. What is the total P&L if ACME finishes at $85?
  choices:
    - >-
      {{ signedUsd(-1500) }}
    - >-
      {{ signedUsd(payoff.pnlAtExpiry(pp, 85)) }}
    - >-
      {{ signedUsd(-put95.premium * 100) }}
  answer: 1
  explain: >-
    The shares lose $1,500, and the put is worth $95 − $85 = $10 a share, $1,000, against its {{ usd(put95.premium * 100) }} cost, a gain of {{ usd(one(put95, 85)) }}. Together: {{ signedUsd(payoff.pnlAtExpiry(pp, 85)) }}, the same as at any price below $95. −$1,500 ignores the put; losing only the premium would mean the put also covered the $5 between $100 and $95, which it does not.
- q: >-
    A position is long one 100 call and short two 110 calls. What is the slope of its P&L above $110?
  choices:
    - >-
      +$100 per $1
    - >-
      $0 per $1
    - >-
      −$100 per $1
  answer: 2
  explain: >-
    Above $110: +$100 from the long call and 2 × −$100 from the short calls, −$100 in total. The line falls without limit as ACME rises, so the position has undefined risk: one of the short calls is uncovered. $0 would be the result with only one short call.
- q: >-
    You buy the December 100 call at {{ usd(longC.premium) }} and sell the December 110 call at {{ usd(shortC.premium) }}. What is the maximum profit at expiration?
  choices:
    - >-
      {{ usd(1000) }}
    - >-
      {{ usd(bs_.maxProfit) }}
    - >-
      Unlimited
  answer: 1
  explain: >-
    At or above $110 the spread is worth the $10 between the strikes, {{ usd(1000) }}, and you paid a net {{ usd(bs_.netPremium) }}, so the most you make is {{ usd(bs_.maxProfit) }}. Above $110 the short call's losses cancel the long call's gains, so profit is not unlimited.
- q: >-
    Which combination behaves at expiration like 100 shares of ACME?
  choices:
    - >-
      Long the 100 call and long the 100 put
    - >-
      Long the 100 call and short the 100 put
    - >-
      Short the 100 call and long the 100 put
  answer: 1
  explain: >-
    Long call plus short put has a slope of +$100 on both sides of the strike, a straight line like stock, crossing zero near $100 plus the small net premium. Long call plus long put gains as ACME moves away from the strike in either direction, a V shape: that is a [[straddle]], which profits from a big move either way. Short call plus long put is the mirror image, a synthetic short stock.
```
