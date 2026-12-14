---
title: Reading and drawing a payoff diagram
summary: Draw the profit-and-loss diagram at expiration of any option position by hand, and read its break-even, best case and worst case off the picture.
---

```calc
const q = chain(ACME, { dte: 30 });
const row = (k) => q.rows.find((r) => r.strike === k);
const prem = row(105).call.ask;
const callLegs = [{ kind: 'call', qty: 1, strike: 105, premium: prem }];
const stockLegs = [{ kind: 'stock', qty: 100, price: 100 }];
const be = payoff.breakevens(callLegs)[0];
const pts = [90, 100, 105, 110, 120];
const tbl = pts.map((s) => `| $${s} | ${usd(Math.max(s - 105, 0) * 100)} | ${usd(-prem * 100)} | **${signedUsd(payoff.pnlAtExpiry(callLegs, s))}** | ${signedUsd(payoff.pnlAtExpiry(stockLegs, s), 0)} |`).join('\n');
const pp = row(95).put.ask;
const putLegs = [{ kind: 'put', qty: 1, strike: 95, premium: pp }];
const pbe = payoff.breakevens(putLegs)[0];
const ps = payoff.summary(putLegs);
const xsS = Array.from({ length: 81 }, (_, i) => 85 + i * 0.5);
const g = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const sl = (k, t, qty) => [{ kind: t, qty, strike: k, premium: t === 'call' ? (qty > 0 ? row(k).call.ask : row(k).call.bid) : (qty > 0 ? row(k).put.ask : row(k).put.bid) }];
const v115 = Math.max(115 - 105, 0) * 100;
const twoLegs = [{ kind: 'call', qty: 2, strike: 105, premium: prem }];
const spreadLegs = [{ kind: 'call', qty: 1, strike: 100, premium: row(100).call.ask }, { kind: 'call', qty: -1, strike: 110, premium: row(110).call.bid }];
```

Every options position, however complicated, can be summed up in one picture: how much you make or lose for every possible price of the stock on expiration day. That picture is the [[payoff diagram]]. Professionals sketch one before almost every trade, because it answers the three questions that matter most: where do I start making money, what is the most I can make, and what is the most I can lose?

This Module is built around these diagrams. This Lesson shows how to read one and how to draw one yourself, with nothing more than a few multiplications.

## The axes

- The **horizontal axis** is the price of the underlying at expiration. Every point on it is one possible outcome.
- The **vertical axis** is your [[profit and loss]] (P&L) on the whole position at that price, in dollars, after everything you paid or received to open it.
- The **zero line** separates profit (above) from loss (below). Where the P&L line crosses zero is a [[break-even]] price.

```figure payoff
{ caption: `The three answers on one picture, for one ACME December 105 call bought at ${usd(prem)}. The horizontal axis is ACME's price at expiration, the vertical axis your P&L in dollars, and the line your P&L at each price; green shading is profit, red loss. The flat part is the most you can lose, ${usd(prem * 100)}; the dot on the zero line is the break-even, ${usd(be)}; the line still rising at the right edge means the gain has no cap (already ${signedUsd(payoff.pnlAtExpiry(callLegs, 125), 0)} at $125).`, alt: `Payoff diagram of one long ACME December 105 call: flat at a loss of ${usd(prem * 100)} up to $105, then rising $100 per dollar, crossing zero at ${usd(be)}, and at ${usd(payoff.pnlAtExpiry(callLegs, 125))} at $125.`, legs: callLegs, range: [85, 125], ymin: -700, dots: [{ x: 88, y: -prem * 100, label: `Most you can lose: ${signedUsd(-prem * 100, 0)}`, tone: 'loss', below: true, anchor: 'start' }, { x: 123, y: payoff.pnlAtExpiry(callLegs, 123), label: `No cap: ${signedUsd(payoff.pnlAtExpiry(callLegs, 123), 0)} at $123 and rising`, tone: 'gain', below: false, anchor: 'end' }] }
```


Strictly, a *payoff* is what the position is worth at expiration, and P&L is payoff minus what it cost. Most traders, platforms and this Course draw P&L, because that is the number you care about, and still call the picture a payoff diagram.

```figure line
{ caption: `Payoff and P&L for the same December 105 call, per contract. Dashed blue is the payoff, what the call is worth at expiration; solid blue is the P&L, that payoff minus the ${usd(prem * 100)} you paid. The P&L line is the payoff line moved down by the premium at every price: at $115 the call is worth ${usd(v115, 0)} and the P&L is ${signedUsd(payoff.pnlAtExpiry(callLegs, 115), 0)}; at $95 it is worth nothing and the P&L is ${signedUsd(payoff.pnlAtExpiry(callLegs, 95), 0)}.`, alt: `Two lines for one December 105 call at expiration: its value, zero up to $105 and then rising, and its P&L, the same shape ${usd(prem * 100)} lower. At $115 the value is ${usd(v115, 0)} and the P&L ${signedUsd(payoff.pnlAtExpiry(callLegs, 115))}.`, x: { min: 90, max: 120, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Payoff: worth at expiration', tone: 'call', dash: true, points: g(90, 120).map((x) => [x, Math.max(x - 105, 0) * 100]) }, { name: 'P&L: payoff minus premium', tone: 'call', points: g(90, 120).map((x) => [x, payoff.pnlAtExpiry(callLegs, x)]) }], marks: [{ x: 105, label: 'Strike $105' }], dots: [{ x: 115, y: v115, label: `Payoff ${usd(v115, 0)}`, tone: 'call', below: false, anchor: 'end' }, { x: 115, y: payoff.pnlAtExpiry(callLegs, 115), label: `P&L ${signedUsd(payoff.pnlAtExpiry(callLegs, 115), 0)}`, tone: 'call', below: true, anchor: 'start' }, { x: 95, y: payoff.pnlAtExpiry(callLegs, 95), label: `P&L ${signedUsd(payoff.pnlAtExpiry(callLegs, 95), 0)}`, tone: 'call', below: true, anchor: 'middle' }] }
```

## The simplest diagram: owning the stock

If you buy 100 ACME shares at $100, your P&L at any price \(S\) is \((S - 100) \times 100\). That is a straight line through $100 with a slope of $100 per dollar: at $110 you make {{ usd(payoff.pnlAtExpiry(stockLegs, 110), 0) }}, at $90 you lose {{ usd(-payoff.pnlAtExpiry(stockLegs, 90), 0) }}. There is no kink and no cap in either direction (down to zero, where the loss is the full {{ usd(10000, 0) }}).

```figure payoff
{ caption: `Owning 100 shares bought at $100 is a straight line through the break-even at $100: $100 gained or lost for every $1 ACME moves, with no kink. At $110 you make ${signedUsd(payoff.pnlAtExpiry(stockLegs, 110), 0)}; at $90 you lose ${usd(-payoff.pnlAtExpiry(stockLegs, 90), 0)}.`, alt: `Payoff diagram of 100 ACME shares bought at $100: a straight line crossing zero at $100, with $110 at ${signedUsd(payoff.pnlAtExpiry(stockLegs, 110), 0)} and $90 at ${signedUsd(payoff.pnlAtExpiry(stockLegs, 90), 0)} marked.`, legs: stockLegs, range: [80, 120], spot: false, dots: [{ x: 110, y: payoff.pnlAtExpiry(stockLegs, 110), label: `ACME $110: ${signedUsd(payoff.pnlAtExpiry(stockLegs, 110), 0)}`, tone: 'gain', below: true, anchor: 'start' }, { x: 90, y: payoff.pnlAtExpiry(stockLegs, 90), label: `ACME $90: ${signedUsd(payoff.pnlAtExpiry(stockLegs, 90), 0)}`, tone: 'loss', below: false, anchor: 'end' }] }
```


Options bend that line. An option's value at expiration is its intrinsic value, and intrinsic value is zero on one side of the strike and grows dollar for dollar on the other. So every option contributes a line with one kink, at its strike. That kink is the whole point.

```figure line
{ caption: `The blue line is what a 105 call is worth per share at expiration, its intrinsic value, before subtracting what you paid. It is worth nothing anywhere below $105 (${usd(Math.max(95 - 105, 0), 0)} at $95) and $1 more for every $1 above it (${usd(Math.max(115 - 105, 0), 0)} at $115). Every option line has this one kink, at its strike.`, alt: 'Line chart of a 105 call value at expiration: zero up to $105, then rising one for one.', x: { min: 85, max: 125, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', label: 'Call value per share', zero: true }, series: [{ name: '105 call value', tone: 'call', points: xsS.map((x) => [x, Math.max(x - 105, 0)]) }], marks: [{ x: 105, label: 'Strike $105' }], dots: [{ x: 95, y: Math.max(95 - 105, 0), label: `ACME $95: worth ${usd(Math.max(95 - 105, 0), 0)}`, tone: 'call', below: false, anchor: 'middle' }, { x: 115, y: Math.max(115 - 105, 0), label: `ACME $115: worth ${usd(Math.max(115 - 105, 0), 0)}`, tone: 'call', below: true, anchor: 'start' }] }
```


## Drawing a long call, step by step

:::example The ACME December 105 call at {{ usd(prem) }}
You buy one December 105 call at the ask, {{ usd(prem) }}, paying {{ usd(prem * 100) }}.

**Step 1: mark the strike.** The only kink is at $105.

**Step 2: compute P&L at a few prices**: one below the strike, the strike itself, and a couple above. At each, the call is worth its intrinsic value, \(\max(S - 105, 0) \times 100\), and you subtract the {{ usd(prem * 100) }} you paid.

| ACME at expiration | Call worth | Premium paid | P&L | 100 shares, for comparison |
|---|---|---|---|---|
{{ tbl }}

**Step 3: join the points with straight lines.** Below $105 the line is flat at {{ signedUsd(-prem * 100) }}: the call is worthless however far ACME falls. Above $105 it rises $100 for every $1 ACME rises, parallel to the stock line.

**Step 4: find the break-even.** The rising part crosses zero where the call's value equals the premium: \(105 + {{ num(prem) }} = {{ num(be) }}\). Above **{{ usd(be) }}** you profit.

**Step 5: read the extremes.** The worst case is the flat part, a loss of {{ usd(prem * 100) }}. The best case is unlimited, because the line keeps rising.
:::

```figure line
{ caption: `The table drawn out. Blue is the P&L of the December 105 call bought at ${usd(prem)}, dashed black the comparison column, 100 shares bought at $100. Each dot is a row of the table: the call is flat at ${signedUsd(-prem * 100, 0)} up to the $105 strike, breaks even at ${usd(be)} and then rises parallel to the shares, ${signedUsd(payoff.pnlAtExpiry(callLegs, 110), 0)} at $110 and ${signedUsd(payoff.pnlAtExpiry(callLegs, 120), 0)} at $120. The shares lose ${usd(-payoff.pnlAtExpiry(stockLegs, 90), 0)} at $90 but make ${signedUsd(payoff.pnlAtExpiry(stockLegs, 120), 0)} at $120.`, alt: `Two P&L lines at expiration from $88 to $128: the call flat at ${signedUsd(-prem * 100)} to $105, then rising; 100 shares a straight line through $100. Dots at the table's prices.`, height: 380, x: { min: 88, max: 128, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true, min: -1800 }, series: [{ name: 'One December 105 call', tone: 'call', points: g(88, 128).map((x) => [x, payoff.pnlAtExpiry(callLegs, x)]) }, { name: '100 shares at $100', tone: 'ink', dash: true, points: g(88, 128).map((x) => [x, payoff.pnlAtExpiry(stockLegs, x)]) }], marks: [{ x: 105, label: 'Strike $105' }], dots: [{ x: 88.5, y: payoff.pnlAtExpiry(callLegs, 88.5), label: `Call ${signedUsd(-prem * 100, 0)}`, tone: 'call', below: true, anchor: 'start', dy: -4 }, { x: be, y: 0, label: `Break-even ${usd(be)}`, tone: 'ink', below: true, anchor: 'start' }, { x: 110, y: payoff.pnlAtExpiry(callLegs, 110), label: `${signedUsd(payoff.pnlAtExpiry(callLegs, 110), 0)}`, tone: 'call', below: false, anchor: 'end' }, { x: 120, y: payoff.pnlAtExpiry(callLegs, 120), label: `Call ${signedUsd(payoff.pnlAtExpiry(callLegs, 120), 0)}`, tone: 'call', below: true, anchor: 'start' }, { x: 90, y: payoff.pnlAtExpiry(stockLegs, 90), label: `Shares ${signedUsd(payoff.pnlAtExpiry(stockLegs, 90), 0)}`, tone: 'ink', below: true, anchor: 'start' }, { x: 120, y: payoff.pnlAtExpiry(stockLegs, 120), label: `Shares ${signedUsd(payoff.pnlAtExpiry(stockLegs, 120), 0)}`, tone: 'ink', below: false, anchor: 'end' }] }
```

```figure ladder
{ caption: `The same call as zones on a price line: below the strike you lose all ${usd(prem * 100)}, between the strike and the break-even you lose part of it, above ${usd(be)} you profit.`, alt: `Price ladder for the December 105 call: full loss below $105, partial loss from $105 to ${usd(be)}, profit above.`, min: 95, max: 115, points: [{ x: 100, label: 'ACME today', tone: 'muted' }, { x: 105, label: 'Strike', tone: 'call' }, { x: be, label: 'Break-even', tone: 'ink' }], zones: [{ to: 105, label: 'Lose the premium', tone: 'loss' }, { from: 105, to: be, label: 'Lose part', tone: 'warn' }, { from: be, label: 'Profit', tone: 'gain' }] }
```


That is the "hockey stick" shape you will see constantly: flat, then a kink at the strike, then a straight slope.

## The rules that make any diagram easy

These hold for every position made of options and stock, at expiration:

1. **Lines are straight between strikes.** Intrinsic value is linear except at the strike, so the P&L of any combination can only bend at a strike. Compute the P&L at each strike, then at one price below the lowest strike and one above the highest, and connect the dots.
2. **Slopes come from the legs.** Above its strike, each long call adds +$100 of slope per $1 move (per contract); each short call adds −$100. Below its strike, each long put adds −$100 (it gains as the stock falls) and each short put adds +$100. Each share adds +$1. Elsewhere an option adds nothing.
3. **Quantities scale everything.** Two contracts double every P&L number on the vertical axis but leave the break-even where it is.
4. **The ends tell you the risk.** If the line still slopes upward on the far right, profit is unlimited; if it slopes downward there, loss is unlimited. On the far left the stock can only fall to zero, so losses there are always finite.

```figure payoffs
{ caption: 'Rule 2 as four pictures: one contract of each basic leg on the December 100 strike, P&L at expiration from $85 to $115. Each panel is one leg; its notes give the slope on each side of the strike. A long call adds +$100 per $1 above the strike and nothing below; a short call is the reverse sign; a long put adds −$100 per $1 below the strike (it gains as ACME falls); a short put adds +$100 below. Add these slopes region by region and you have the shape of any combination.', alt: 'Four small payoff charts on the 100 strike: long call rising above $100, short call falling above $100, long put rising as ACME falls below $100, short put falling below $100.', cols: 2, panels: [
  { title: 'Long call', tone: 'call', legs: sl(100, 'call', 1), range: [85, 115], openTop: true, notes: ['Below $100: slope 0', 'Above $100: +$100 per $1'] },
  { title: 'Short call', tone: 'call', legs: sl(100, 'call', -1), range: [85, 115], openBottom: true, notes: ['Below $100: slope 0', 'Above $100: −$100 per $1'] },
  { title: 'Long put', tone: 'put', legs: sl(100, 'put', 1), range: [85, 115], notes: ['Below $100: −$100 per $1 (gains as ACME falls)', 'Above $100: slope 0'] },
  { title: 'Short put', tone: 'put', legs: sl(100, 'put', -1), range: [85, 115], notes: ['Below $100: +$100 per $1 (loses as ACME falls)', 'Above $100: slope 0'] } ] }
```

```figure payoff
{ caption: `Rule 1 in action: long the December 100 call at ${usd(spreadLegs[0].premium)} and short the 110 call at ${usd(spreadLegs[1].premium)}. The line bends only at the two strikes: flat at ${signedUsd(payoff.extremes(spreadLegs).maxLoss, 0)} below $100, rising $100 per dollar between the strikes, and flat again at ${signedUsd(payoff.extremes(spreadLegs).maxProfit, 0)} above $110.`, alt: 'Payoff diagram of a 100/110 call spread: flat loss below $100, rising between $100 and $110, flat profit above $110.', legs: spreadLegs, range: [85, 125], ymin: -650, ymax: 1000, marks: [{ x: 110, label: 'Strike $110' }], dots: [{ x: 100, y: payoff.extremes(spreadLegs).maxLoss, label: `Bends at $100: ${signedUsd(payoff.extremes(spreadLegs).maxLoss, 0)}`, tone: 'loss', below: true, anchor: 'end' }, { x: 110, y: payoff.extremes(spreadLegs).maxProfit, label: `Bends at $110: ${signedUsd(payoff.extremes(spreadLegs).maxProfit, 0)}`, tone: 'gain', below: false, anchor: 'start' }] }
```


```figure line
{ caption: `Rule 3: solid blue is the P&L of one December 105 call bought at ${usd(prem)}, dashed blue of two. Every dollar figure doubles: the worst case goes from ${signedUsd(-prem * 100, 0)} to ${signedUsd(-prem * 200, 0)}, and at $115 from ${signedUsd(payoff.pnlAtExpiry(callLegs, 115), 0)} to ${signedUsd(payoff.pnlAtExpiry(twoLegs, 115), 0)}. The break-even does not move: both lines cross zero at ${usd(be)}.`, alt: `Two P&L lines at expiration for one and two December 105 calls: the two-contract line is twice as far from zero everywhere, and both cross zero at ${usd(be)}.`, x: { min: 95, max: 118, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true, min: -800 }, series: [{ name: 'One December 105 call', tone: 'call', points: g(95, 118).map((x) => [x, payoff.pnlAtExpiry(callLegs, x)]) }, { name: 'Two December 105 calls', tone: 'call', dash: true, points: g(95, 118).map((x) => [x, payoff.pnlAtExpiry(twoLegs, x)]) }], dots: [{ x: 97, y: -prem * 100, label: `One: ${signedUsd(-prem * 100, 0)}`, tone: 'call', below: false, anchor: 'start' }, { x: 97, y: -prem * 200, label: `Two: ${signedUsd(-prem * 200, 0)}`, tone: 'call', below: true, anchor: 'start' }, { x: be, y: 0, label: `Both break even at ${usd(be)}`, tone: 'ink', below: false, anchor: 'end', dx: -6 }, { x: 115, y: payoff.pnlAtExpiry(callLegs, 115), label: `One: ${signedUsd(payoff.pnlAtExpiry(callLegs, 115), 0)}`, tone: 'call', below: true, anchor: 'start' }, { x: 115, y: payoff.pnlAtExpiry(twoLegs, 115), label: `Two: ${signedUsd(payoff.pnlAtExpiry(twoLegs, 115), 0)}`, tone: 'call', below: false, anchor: 'end' }] }
```

:::example Drawing a long put
You buy one December 95 put at {{ usd(pp) }}, paying {{ usd(pp * 100) }}.

- At or above $95 the put expires worthless: P&L {{ signedUsd(payoff.pnlAtExpiry(putLegs, 100)) }}, flat.
- Below $95 the line slopes *down to the right*, or equivalently rises $100 for every $1 ACME falls. At $85 the put is worth {{ usd(1000) }} and the P&L is {{ signedUsd(payoff.pnlAtExpiry(putLegs, 85)) }}.
- It crosses zero at \(95 - {{ num(pp) }} = {{ num(pbe) }}\): below **{{ usd(pbe) }}** you profit.
- The best case is ACME at zero: {{ usd(ps.maxProfit) }}. The worst case is the flat part, {{ usd(-ps.maxLoss) }}.
:::

```figure payoff
{ caption: `The December 95 put drawn from the example. The line is your P&L at expiration: flat at ${signedUsd(-pp * 100, 0)} from $95 up (the worst case), crossing zero at the ${usd(pbe)} break-even, and rising $100 for every $1 ACME falls below that, to ${signedUsd(payoff.pnlAtExpiry(putLegs, 85), 0)} at $85. The zones are the call's turned around: the profit is on the left.`, alt: `Payoff of one long ACME December 95 put: flat loss of ${usd(pp * 100)} above $95, break-even ${usd(pbe)}, ${signedUsd(payoff.pnlAtExpiry(putLegs, 85))} at $85.`, legs: putLegs, range: [80, 110], ymin: -650, dots: [{ x: 85, y: payoff.pnlAtExpiry(putLegs, 85), label: `ACME $85: ${signedUsd(payoff.pnlAtExpiry(putLegs, 85), 0)}`, tone: 'gain', below: false, anchor: 'start' }, { x: 109, y: -pp * 100, label: `$95 and up: ${signedUsd(-pp * 100, 0)}`, tone: 'loss', below: true, anchor: 'end' }] }
```


## Try it

The position builder below draws the December 105 call. The solid line is the P&L at expiration. Move the ACME price slider to read off the P&L at any price, and check the break-even against the one computed above. [A later Lesson](#core-03-before-expiration) adds the value before expiration to the same chart. Then change the strike, switch the leg to a put, or add a second leg, and predict the shape before you look.

```tool position-builder
{ title: 'Long one ACME December 105 call', legs: [{ kind: 'call', qty: 1, strike: 105, premium: prem, dte: 30, iv: row(105).call.iv }], range: [85, 125], showToday: false }
```

:::warning A diagram is only as good as its premium
The diagram depends on what you actually paid. If you buy at the ask instead of the mid, the whole line shifts down by the difference and the break-even moves away from you. Always draw with the price you will really get, and remember the diagram shows expiration only: before then the position is worth something different.
:::

```figure ladder
{ caption: `The warning on the December 105 call, zoomed to a few cents of ACME's price at expiration around the break-even. Grey is where the call would break even if you bought it at the ${usd(row(105).call.mid, 3)} mid; blue is where it breaks even at the ${usd(prem)} ask you actually pay. Paying the ask moves the whole P&L line ${usd((prem - row(105).call.mid) * 100)} lower per contract, so ACME has to finish ${usd(prem - row(105).call.mid, 3)} higher before you profit.`, alt: `Price line around the break-even: break-even ${usd(105 + row(105).call.mid, 3)} if bought at the mid and ${usd(be, 3)} at the ask, with the gap between them shaded.`, min: 105 + row(105).call.mid - 0.04, max: be + 0.04, fmt: 'usd3', points: [{ x: 105 + row(105).call.mid, label: 'Break-even at the mid', tone: 'muted' }, { x: be, label: 'Break-even at the ask', tone: 'call' }], zones: [{ from: 105 + row(105).call.mid, to: be, label: `${usd(prem - row(105).call.mid, 3)} more rise needed`, tone: 'warn' }] }
```

:::key
A payoff diagram plots your profit or loss at expiration against the stock price. Option P&L lines are straight except for a kink at each strike, so you can draw any position by computing P&L at the strikes and one point beyond them on each side. Read off the break-even where the line crosses zero, and the best and worst cases from the flat parts and the far ends.
:::

```quiz
- q: >-
    You buy one ACME December 105 call at {{ usd(prem) }}. What is your P&L if ACME is at $108 at expiration?
  choices:
    - >-
      {{ signedUsd(300) }}
    - >-
      {{ signedUsd(payoff.pnlAtExpiry(callLegs, 108)) }}
    - >-
      {{ signedUsd(-prem * 100) }}
    - >-
      {{ signedUsd(800) }}
  answer: 1
  explain: >-
    The call is worth $108 − $105 = $3 a share, $300 a contract, and you paid {{ usd(prem * 100) }}, so the P&L is {{ signedUsd(payoff.pnlAtExpiry(callLegs, 108)) }}. {{ signedUsd(300) }} is the call's value, forgetting the premium; {{ signedUsd(800) }} measures the gain from $100 as if you owned the stock.
- q: >-
    A position contains only options with strikes at 95, 100 and 110. Where can its expiration P&L line change slope?
  choices:
    - >-
      Anywhere; option lines are curved
    - >-
      Only at 95, 100 and 110
    - >-
      Only at the break-even
  answer: 1
  explain: >-
    At expiration each option is worth its intrinsic value, which is linear except at its strike, so the combined line can bend only at the strikes. Option values before expiration are curved, which is the tempting confusion. The break-even is simply where a straight segment crosses zero; nothing bends there.
- q: >-
    You hold two long calls and one short call (all on ACME, 100 shares each), and ACME is above every strike. What is the slope of the P&L line there?
  choices:
    - >-
      +$300 per $1
    - >-
      +$100 per $1
    - >-
      $0 per $1
  answer: 1
  explain: >-
    Above its strike each long call adds +$100 per $1 and each short call −$100: 2 × $100 − $100 = +$100. The line keeps rising, so profit is unlimited. +$300 counts the short call as if it were long; $0 would need equal numbers of long and short calls.
- q: >-
    You buy one ACME December 95 put at {{ usd(pp) }}. Where is the break-even at expiration?
  choices:
    - >-
      {{ usd(95 + pp) }}
    - >-
      {{ usd(pbe) }}
    - >-
      $95.00
  answer: 1
  explain: >-
    A put gains as the stock falls, so ACME must finish below the strike by enough to repay the premium: $95 − {{ usd(pp) }} = {{ usd(pbe) }}. Adding the premium to the strike is the call formula. At $95 the put is worth nothing and you have lost the whole premium.
```
