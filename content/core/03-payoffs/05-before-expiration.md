---
title: Before expiration
summary: Explain why an option position's value before expiration is a curve that differs from the expiration diagram, and estimate what you could close a position for on any day.
---

```calc
const q = chain(ACME, { dte: 30 });
const row = (k) => q.rows.find((r) => r.strike === k);
const c = row(100).call;
const legs = [{ kind: 'call', qty: 1, strike: 100, premium: c.ask, dte: 30, iv: c.iv }];
const env = { r: RATE, q: ACME.q };
const at = (s, d, x = {}) => payoff.pnlAt(legs, s, d, { ...env, ...x });
const prices = [90, 95, 100, 105, 110];
const days = [0, 10, 20, 30];
const head = '| Days passed (days left) | ' + prices.map((s) => `ACME $${s}`).join(' | ') + ' |';
const sep = '|---|' + prices.map(() => '---').join('|') + '|';
const body = days.map((d) => `| ${d} (${30 - d}) | ` + prices.map((s) => signedUsd(at(s, d), 0)).join(' | ') + ' |').join('\n');
const tbl = [head, sep, body].join('\n');
const p = row(95).put;
const sp = [{ kind: 'put', qty: -1, strike: 95, premium: p.bid, dte: 30, iv: p.iv }];
const spAt = (s, d) => payoff.pnlAt(sp, s, d, env);
const g = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
```

A payoff diagram shows what happens on expiration day. But you will close most positions before then, and on every day until expiration the market values your options at more than (or, for writers, differently from) their intrinsic value. The value before expiration is a smooth curve that sits on or above the hockey stick for a long option, and it sinks toward the hockey stick as time passes. Knowing roughly where that curve is tells you what you could close the position for today.

## The curve above the hockey stick

Before expiration, an option is worth its intrinsic value plus its extrinsic value, as [Intrinsic and extrinsic value](#core-01-intrinsic-and-extrinsic) showed. The expiration diagram draws only the intrinsic part. The extrinsic part lifts the line into a curve:

- **Far below the strike** (for a call), the curve hugs the flat part of the hockey stick: an option far out of the money has little extrinsic value.
- **Near the strike**, the gap is largest, because that is where extrinsic value peaks.
- **Far above the strike**, the curve rejoins the rising part: deep in the money, the option is almost all intrinsic value.

As expiration approaches, extrinsic value drains away and the curve flattens onto the hockey stick. On expiration day they are the same line.

```figure line
{ caption: `The December 100 call bought at ${usd(c.ask)}, P&L if closed at fair value on four days, with volatility unchanged. Purple is today, light green day 10, blue day 20 and dark green day 30, expiration; the figure in the legend is each curve's value at $100, marked by the dots. Each curve sits lower than the last, and on day 30 it is the hockey stick itself. The gap is widest near the strike: at $100 the position shows ${signedUsd(at(100, 0), 0)} today and ${signedUsd(at(100, 20), 0)} on day 20, against ${signedUsd(at(100, 30), 0)} at expiration; far from the strike, at $85 and $115, the curves almost touch.`, alt: 'Four P&L curves for the call at 0, 10, 20 and 30 days passed, sinking onto the expiration line.', x: { min: 85, max: 115, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'usd0', zero: true }, series: [{ name: `Today ${signedUsd(at(100, 0), 0)}`, tone: 's4', points: g(85, 115).map((x) => [x, at(x, 0)]) }, { name: `Day 10 ${signedUsd(at(100, 10), 0)}`, tone: 's3', points: g(85, 115).map((x) => [x, at(x, 10)]) }, { name: `Day 20 ${signedUsd(at(100, 20), 0)}`, tone: 'call', points: g(85, 115).map((x) => [x, at(x, 20)]) }, { name: `Day 30 ${signedUsd(at(100, 30), 0)}`, tone: 'accent', points: g(85, 115).map((x) => [x, at(x, 30)]) }], height: 300, dots: [0, 10, 20, 30].map((d, i) => ({ x: 100, y: at(100, d), tone: ['s4', 's3', 'call', 'accent'][i] })) }
```


:::example The December 100 call, day by day
You buy one December 100 call at the ask, {{ usd(c.ask) }}. Here is your P&L if you closed the position at the option's fair value on different days and at different ACME prices, with implied volatility unchanged:

{{ tbl }}

Read down the columns:

- At $100, unchanged, the position loses value every day: {{ signedUsd(at(100, 10), 0) }} after 10 days, {{ signedUsd(at(100, 20), 0) }} after 20, and the full {{ signedUsd(at(100, 30), 0) }} at expiration. That is time decay.
- At $110 you are well in profit on every day, and less so as time passes ({{ signedUsd(at(110, 0), 0) }} if it happened today, {{ signedUsd(at(110, 30), 0) }} at expiration), because the extrinsic value on top of the $10 of intrinsic value shrinks.
- At $95, today, the call is still worth a good deal and the loss is only {{ usd(-at(95, 0), 0) }}. Leave it there for the whole month and the loss is total.

```figure compare
{ caption: `The three columns of the table the bullets read, day by day. Each group is a day; the bars are the P&L of the December 100 call if ACME is at $95 (orange), $100 (purple) or $110 (green) that day. At $100 the loss grows faster as expiration approaches: ${signedUsd(at(100, 10), 0)}, ${signedUsd(at(100, 20), 0)}, then ${signedUsd(at(100, 30), 0)}. At $110 the profit shrinks from ${signedUsd(at(110, 0), 0)} to ${signedUsd(at(110, 30), 0)}. At $95 a small loss today becomes a total one.`, alt: 'Grouped bars of the call P&L at ACME $95, $100 and $110 after 0, 10, 20 and 30 days: the $95 and $100 bars grow more negative, the $110 bars shrink but stay positive.', series: [{ name: 'ACME $95', tone: 'put' }, { name: 'ACME $100', tone: 's4' }, { name: 'ACME $110', tone: 'accent' }], groups: [0, 10, 20, 30].map((d) => ({ label: d ? `Day ${d} (${30 - d} left)` : 'Today (30 left)', values: [at(95, d), at(100, d), at(110, d)] })) }
```


Look at the first row, at $100. Even with nothing changed, the position shows {{ signedUsd(at(100, 0), 0) }} the moment you buy it. That is the difference between the {{ usd(c.ask) }} ask you paid and the option's fair value of {{ usd(c.theo) }}: half the bid-ask spread, from [Bid, ask, mid and last](#core-02-bid-ask-and-spread).
:::

```figure ladder
{ caption: `You buy at the ask, ${usd(c.ask)}, but the option is worth about ${usd(c.theo)}: half the spread is lost the moment the trade fills.`, alt: 'Price ladder for the call quote: bid, fair value and ask, with the gap between fair value and ask shaded as an immediate loss.', min: c.bid - 0.1, max: c.ask + 0.1, fmt: 'usd', points: [{ x: c.bid, label: 'Bid', tone: 'muted' }, { x: c.theo, label: 'Fair value', tone: 'ink' }, { x: c.ask, label: 'You pay the ask', tone: 'call' }], zones: [{ from: c.theo, to: c.ask, label: 'Lost at entry', tone: 'loss' }] }
```


## What moves the curve

Three things shift the curve, and each gets its own Module later:

- **The stock price** moves you along the curve. Its slope at any point is the option's delta: shallow far out of the money, steep in the money. [The Greeks in practice](#core-05) builds on this.
- **Time** lowers the curve toward the hockey stick, slowly at first and fastest in the last weeks. That rate is theta.
- **Implied volatility** raises or lowers the whole curve at once. If the market starts pricing more movement, every option gets more extrinsic value. With ACME unchanged at $100 and implied volatility five points higher, your call would show {{ signedUsd(at(100, 0, { ivShift: 0.05 }), 0) }} today instead of {{ signedUsd(at(100, 0), 0) }}. [Implied volatility](#core-06) explains why this happens and why it can also go sharply the other way.

```figure line
{ caption: `Implied volatility moves the whole curve at once. Each line is the December 100 call's P&L today: green with implied volatility five points higher, purple unchanged, red five points lower; the dashed line is expiration, which does not move. The legend gives each line's value at $100, marked by the dots: with ACME still at $100 the position shows ${signedUsd(at(100, 0, { ivShift: 0.05 }), 0)} at +5 points, ${signedUsd(at(100, 0), 0)} unchanged and ${signedUsd(at(100, 0, { ivShift: -0.05 }), 0)} at −5.`, alt: 'Three P&L curves for the call today at implied volatility minus five, unchanged and plus five points, above a fixed expiration line.', x: { min: 85, max: 115, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'usd0', zero: true }, series: [{ name: `+5 vol: ${signedUsd(at(100, 0, { ivShift: 0.05 }), 0)}`, tone: 'gain', points: g(85, 115).map((x) => [x, at(x, 0, { ivShift: 0.05 })]) }, { name: `Unchanged: ${signedUsd(at(100, 0), 0)}`, tone: 's4', points: g(85, 115).map((x) => [x, at(x, 0)]) }, { name: `−5 vol: ${signedUsd(at(100, 0, { ivShift: -0.05 }), 0)}`, tone: 'loss', points: g(85, 115).map((x) => [x, at(x, 0, { ivShift: -0.05 })]) }, { name: 'At expiration', tone: 'accent', dash: true, points: g(85, 115).map((x) => [x, at(x, 30)]) }], height: 300, dots: [{ x: 100, y: at(100, 0, { ivShift: 0.05 }), tone: 'gain' }, { x: 100, y: at(100, 0), tone: 's4' }, { x: 100, y: at(100, 0, { ivShift: -0.05 }), tone: 'loss' }] }
```


For a long option, the curve before expiration always sits at or above the expiration line, because extrinsic value is never negative for the holder of an American option. For a short option it is the mirror image: the curve sits at or below the expiration line, and the writer's profit grows as time passes and the curve rises to meet the hockey stick.

:::example The short December 95 put over time
You sell the December 95 put at {{ usd(p.bid) }}. If ACME stays at $100, your P&L is {{ signedUsd(spAt(100, 0), 0) }} today (half the spread again, since you sold at the bid), {{ signedUsd(spAt(100, 15), 0) }} after 15 days and {{ signedUsd(spAt(100, 30), 0) }} at expiration. The writer is paid for waiting, a little at a time.

If ACME drops to $92 tomorrow, the put's P&L is {{ signedUsd(spAt(92, 1), 0) }}, much worse than the expiration diagram's {{ signedUsd(spAt(92, 30), 0) }} at the same price, because the put now has both intrinsic value and plenty of extrinsic value left. A writer feels a sharp move immediately, before time has had a chance to help.
:::

```figure compare
{ caption: `The first paragraph of the example: the short December 95 put sold at ${usd(p.bid)}, P&L if closed at fair value with ACME parked at $100. Each bar is one day. It starts slightly negative, ${signedUsd(spAt(100, 0), 0)}, because you sold at the bid; then time pays the writer, ${signedUsd(spAt(100, 15), 0)} after 15 days and the full ${signedUsd(spAt(100, 30), 0)} at expiration.`, alt: `Bar chart of the short put P&L with ACME at $100: today ${signedUsd(spAt(100, 0))}, after 15 days ${signedUsd(spAt(100, 15))}, at expiration ${signedUsd(spAt(100, 30))}.`, series: [{ name: 'Short December 95 put, ACME at $100', tone: 'put' }], groups: [[0, 'Today'], [15, 'Day 15'], [30, 'Expiration']].map(([d, l]) => ({ label: l, values: [spAt(100, d)] })) }
```

```figure line
{ caption: `The second paragraph: green is the short December 95 put's P&L at expiration, dashed red its P&L tomorrow, if closed at fair value. Tomorrow's curve sits below the expiration line everywhere, most near the strike: if ACME drops to $92 tomorrow the position shows ${signedUsd(spAt(92, 1), 0)}, against ${signedUsd(spAt(92, 30), 0)} on the expiration diagram at the same price.`, alt: 'Two P&L curves for the short 95 put: tomorrow, below, and at expiration.', x: { min: 80, max: 110, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'At expiration', tone: 'accent', points: g(80, 110).map((x) => [x, spAt(x, 30)]) }, { name: 'Tomorrow', tone: 'loss', dash: true, points: g(80, 110).map((x) => [x, spAt(x, 1)]) }], marks: [{ x: 92, label: 'ACME drops to $92' }], height: 300, dots: [{ x: 92, y: spAt(92, 30), label: `Expiration ${signedUsd(spAt(92, 30), 0)}`, tone: 'accent', below: false, anchor: 'end' }, { x: 92, y: spAt(92, 1), label: `Tomorrow ${signedUsd(spAt(92, 1), 0)}`, tone: 'loss', below: true, anchor: 'start' }] }
```


:::warning Do not manage a position with the expiration diagram alone
The expiration diagram tells you where you end up if you hold to the last day. It does not tell you what the position is worth now. A long option that looks "safe until the break-even" is losing value every day the stock does not move, and a short option that looks "fine until the strike" can show a large loss well before the strike is reached. Check the current value, not just the hockey stick.
:::

## Try it

The builder below shows the December 100 call with both lines: solid for expiration, dashed for the chosen day. Drag "Days passed" from 0 to 30 and watch the dashed curve sink onto the solid one. Then move the "Implied vol change" slider up and down and watch the whole dashed curve rise and fall while the solid line stays put.

```tool position-builder
{ title: 'Long one ACME December 100 call', legs: [{ kind: 'call', qty: 1, strike: 100, premium: c.ask, dte: 30, iv: c.iv }], range: [85, 115], daysPassed: 0, showToday: true }
```

:::key
Before expiration, an option position's value is a smooth curve: above the hockey stick for long options, below it for short ones, with the gap (extrinsic value) largest near the strike. Time pulls the curve onto the expiration line; the stock price moves you along it; implied volatility lifts or lowers it. Close or manage positions using the curve, not just the expiration diagram.
:::

```quiz
- q: >-
    Ten days after you buy the December 100 call at {{ usd(c.ask) }}, ACME is still at $100. Roughly what is your P&L if you close at fair value?
  choices:
    - >-
      $0, since the stock has not moved
    - >-
      About {{ signedUsd(at(100, 10), 0) }}
    - >-
      {{ signedUsd(-c.ask * 100) }}, the whole premium
  answer: 1
  explain: >-
    The call has lost part of its extrinsic value to time decay, plus the half-spread you paid on entry, so it shows about {{ signedUsd(at(100, 10), 0) }}. It is not zero, because an option is a wasting asset; and it is not yet the full premium, because there are still 20 days of extrinsic value left. The total loss happens only at expiration.
- q: >-
    For a long call, where is the gap between the value before expiration and the expiration line largest?
  choices:
    - >-
      Far below the strike
    - >-
      Near the strike
    - >-
      Far above the strike
  answer: 1
  explain: >-
    The gap is the option's extrinsic value, which peaks at the money. Far below the strike the option is nearly worthless either way, and far above it is almost all intrinsic value, so in both places the curve hugs the expiration line.
- q: >-
    You sold the December 95 put at {{ usd(p.bid) }}. The day after, ACME drops to $92. Why is your loss larger than the expiration diagram shows at $92?
  choices:
    - >-
      Because the diagram is wrong
    - >-
      Because the put still has a lot of extrinsic value with 29 days left, so buying it back costs more than its $3 of intrinsic value
    - >-
      Because you will be assigned immediately
  answer: 1
  explain: >-
    The expiration diagram values the put at intrinsic only, $3. With 29 days left the put also carries extrinsic value, so closing it costs more and the loss today, {{ signedUsd(spAt(92, 1), 0) }}, is bigger than the {{ signedUsd(spAt(92, 30), 0) }} at expiration. Assignment is possible but unlikely while the put has that much time value: a holder would rather sell it.
- q: >-
    Implied volatility on ACME options rises five points overnight with the stock unchanged. What happens to the value of your long December 100 call?
  choices:
    - >-
      Nothing; only the stock price matters
    - >-
      It rises, because higher implied volatility adds extrinsic value
    - >-
      It falls, because higher volatility means more risk
  answer: 1
  explain: >-
    Higher implied volatility means the market prices more potential movement, and more potential movement is worth more to an option holder, whose loss is capped. Your P&L would go from about {{ signedUsd(at(100, 0), 0) }} to {{ signedUsd(at(100, 0, { ivShift: 0.05 }), 0) }}. The expiration diagram does not change at all, which is why it cannot show this.
```
