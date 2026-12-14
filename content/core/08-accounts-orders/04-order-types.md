---
title: Order types for options
summary: Choose between market, limit, stop and stop-limit orders and between day and good-til-canceled orders, and know why a market order on an option is almost always a mistake.
---

```calc
const q30 = chain(ACME, { dte: 30 });
const row = (k) => q30.rows.find((r) => r.strike === k);
const c100 = row(100).call;
const c120 = row(120).call;
const q2 = chain(ACME, { dte: 2 });
const c70 = q2.rows.find((r) => r.strike === 70).call;
const overMid120 = (c120.ask - c120.mid) / c120.mid;
const overMid70 = (c70.ask - c70.mid) * 100;
const n = 10;
const saved = (c100.ask - c100.mid) * 100 * n;
const step = Number((c100.mid + 0.05).toFixed(2));
const credit = row(95).put.bid - row(90).put.ask;
const target = Math.floor((credit / 2) * 100) / 100;
// Figures
const overPct = (o) => (o.ask - o.mid) / o.mid;
const width = 5;
const inc100 = c100.mid >= 3 ? 0.05 : 0.01;
const nextOffer = c100.ask + inc100;
const short = (iso) => longDate(iso).replace(', 2026', '').replace(', 2027', '');
const janExp = expiryDate(58);
const gtc60 = new Date(Date.parse(TODAY + 'T12:00:00Z') + 60 * 864e5).toISOString().slice(0, 10);
```

When you trade stock in a large company, the bid and ask are usually a penny apart and a market order costs you almost nothing extra. Options are different. Each stock has hundreds of option series, liquidity is spread across them, and the quotes are wider, sometimes much wider. The order type you choose decides how much of that spread you pay. This Lesson covers the basic order types and how professionals use them on options.

## Market orders

A [[market order]] says "fill me now at whatever price is available". It buys at the [[ask]] and sells at the [[bid]], and if your order is larger than the size quoted, the rest fills at the next price, which is worse.

```figure ladder
{ caption: `Where market orders fill on the December 100 call, quoted ${usd(c100.bid)} by ${usd(c100.ask)}. A market buy pays the ask, ${usd(c100.ask - c100.mid)} above the ${usd(c100.mid)} mid; a market sell receives the bid, the same distance below. If the order is bigger than the size shown at the ask, the rest fills at the next offer, ${usd(nextOffer)} or worse. The shaded zones are what each side gives up against the mid.`, alt: `A price line across the December 100 call quote: bid, mid, ask and the next offer above it. The zone from mid to ask is what a market buy pays above the mid; from bid to mid what a market sell gives up; above the ask, what an oversized market buy pays.`, min: c100.bid - 0.05, max: nextOffer + 0.05, fmt: 'usd', points: [{ x: c100.bid, label: 'Market sell fills: bid', tone: 'ink' }, { x: c100.mid, label: 'Mid', tone: 'accent' }, { x: c100.ask, label: 'Market buy fills: ask', tone: 'ink' }, { x: nextOffer, label: 'Next offer', tone: 'warn' }], zones: [{ from: c100.bid, to: c100.mid, label: 'Sell gives up', tone: 'loss' }, { from: c100.mid, to: c100.ask, label: 'Buy pays', tone: 'loss' }, { from: c100.ask, to: nextOffer, label: 'Beyond size', tone: 'warn' }] }
```

:::example What a market order costs
The ACME December 100 call is quoted {{ usd(c100.bid) }} bid, {{ usd(c100.ask) }} ask. A market order to buy fills at {{ usd(c100.ask) }}, {{ usd(c100.ask - c100.mid) }} above the [[mid price]] of {{ usd(c100.mid) }}. That is a few percent of the option's value: acceptable for a liquid at-the-money option, if you must trade instantly.

Further from the money it gets worse. The December 120 call is quoted {{ usd(c120.bid) }} bid, {{ usd(c120.ask) }} ask. A market buy fills at {{ usd(c120.ask) }}, {{ pct(overMid120, 0) }} above the {{ usd(c120.mid, 3) }} mid: you start the trade far behind.

Deep in-the-money options can have spreads of a dollar or more. The ACME November 20 70 call, two days from expiration, is quoted {{ usd(c70.bid) }} bid, {{ usd(c70.ask) }} ask. A market buy pays {{ usd(overMid70) }} per contract more than the mid.
:::

```figure compare
{ caption: `What a market buy pays above the mid, as a share of the option's value: ${pct(overPct(c100), 1)} for the December 100 call, ${pct(overPct(c120), 1)} for the far December 120 call. The deep November 70 call looks cheap at ${pct(overPct(c70), 1)}, but that is ${usd(overMid70, 0)} per contract.`, alt: 'Bars of the percentage paid above the mid by a market buy: small for the at-the-money December 100 call and the deep in-the-money November 70 call, very large for the December 120 call.', fmt: 'pct1', axisFmt: 'pct', series: [{ name: 'Market buy, above mid', tone: 'warn' }], groups: [{ label: 'Dec 100 call', values: [overPct(c100)] }, { label: 'Dec 120 call', values: [overPct(c120)] }, { label: 'Nov 20 70 call', values: [overPct(c70)] }] }
```


The displayed quote is also only valid for its displayed size and only at that instant. In a fast market, at the open, around news, or in thin series, quotes move or widen while your order travels, and a market order accepts whatever it meets. Some brokers convert option market orders into limit orders with a protective price band, but you should not rely on that.

:::warning Do not use market orders on options
A market order hands the price decision to whoever is quoting. On options, with wide and fast-moving quotes, that routinely costs far more than the commission. Use a limit order for every option trade. The rare exception is an emergency exit where getting out matters more than the price, and even then a limit at or through the bid or ask (a *marketable limit*) caps the damage.
:::

## Limit orders

A [[limit order]] sets the worst price you accept: a maximum to buy, a minimum to sell. It may fill at your price or better, partly, or not at all.

The standard way to trade an option is to start at or near the mid and move toward the far side of the quote in small steps.

:::example Working a limit order
You want to buy {{ int(n) }} ACME December 100 calls, quoted {{ usd(c100.bid) }} by {{ usd(c100.ask) }}.

1. Enter a limit to buy at the mid, {{ usd(c100.mid) }}. Wait a minute or two.
2. If not filled, raise it to {{ usd(step) }}. Wait again.
3. Decide in advance the most you will pay; for a quote this tight, usually no more than the ask.

If the first order fills at the mid, you have saved {{ usd(saved) }} against a market order on {{ int(n) }} contracts. Market makers often fill orders at or near the mid in liquid series, because the quoted spread is the most they want to earn, not the least.
:::

```figure ladder
{ caption: `Working the order inside the December 100 call's quote: start at the ${usd(c100.mid)} mid, step to ${usd(step)}, and stop at the ${usd(c100.ask)} ask. A fill at the mid saves ${usd(saved, 0)} on ${int(n)} contracts.`, alt: 'A price line from the bid to the ask of the December 100 call with the mid, the second limit price and the ask marked, and the zone where the order is worked shaded.', min: c100.bid - 0.05, max: c100.ask + 0.05, fmt: 'usd', points: [{ x: c100.bid, label: 'Bid', tone: 'muted' }, { x: c100.mid, label: '1. Mid', tone: 'accent' }, { x: step, label: '2.', tone: 'accent' }, { x: c100.ask, label: 'Ask: your limit', tone: 'call' }], zones: [{ from: c100.mid, to: c100.ask, label: 'Where you work the order', tone: 'accent' }] }
```


A partial fill is normal: you might buy 6 of 10 at your price. Decide whether you want the rest at a worse price or are content with 6. If the underlying moves while you wait, re-think the price; the mid you started from has moved too.

```figure flow
{ caption: `The three ways a limit order can end, using the order above: buy ${int(n)} December 100 calls with a limit at the ${usd(c100.mid)} mid. A full fill saves ${usd(saved, 0)} against a market order; a partial fill leaves a decision about the rest; no fill means stepping the limit up toward ${usd(c100.ask)}, or re-pricing if ACME has moved.`, alt: `Flowchart: a limit order to buy ${int(n)} calls at the mid leads to three outcomes: filled in full, saving ${usd(saved, 0)}; partly filled, for example 6 of 10; not filled, step the price or re-think it.`, steps: [{ label: `Limit: buy ${int(n)} at ${usd(c100.mid)}`, sub: 'the mid; wait a minute or two' }], branches: [{ label: `Filled: all ${int(n)}`, sub: `${usd(saved, 0)} better than a market order`, tone: 'accent' }, { label: 'Partly filled: 6 of 10', sub: 'take the rest higher, or stop at 6', tone: 'warn' }, { label: 'Not filled', sub: `step to ${usd(step)}; re-price if ACME moved`, tone: 'muted' }] }
```

:::rule Minimum price increments for options (as of 2026)
Exchanges set the price increments in which options can be quoted. Option classes in the Penny Interval Program quote in $0.01 increments below $3.00 and $0.05 at $3.00 and above, and a few of the most active ETF classes quote in $0.01 at every price. Classes outside the program quote in $0.05 below $3.00 and $0.10 at $3.00 and above. Your limit price must respect the increment or the order is rejected or rounded.
:::

```figure line
{ caption: `Price increments step up at $3.00. Blue is the Penny Interval Program; dashed is every other class. In the Penny Interval Program a limit can be set in $0.01 steps below $3.00 and $0.05 above; outside it, $0.05 below and $0.10 above. At ${usd(c100.mid)}, ACME's December 100 call (assuming ACME is in the program) moves in ${usd(inc100)} steps, which is why the order above steps from the mid to ${usd(step)}.`, alt: 'Two step lines of the minimum price increment against the option price: the Penny Program at one cent then five cents, other classes at five cents then ten cents, both stepping up at $3.00.', x: { min: 0, max: 6, fmt: 'usd', label: 'Option price' }, y: { fmt: 'usd', label: 'Minimum increment', min: 0, max: 0.12 }, series: [{ name: 'Penny Interval Program', tone: 'call', points: [[0, 0.01], [2.999, 0.01], [3, 0.05], [6, 0.05]] }, { name: 'Other classes', tone: 's3', dash: true, points: [[0, 0.05], [2.999, 0.05], [3, 0.10], [6, 0.10]] }], marks: [{ x: 3, label: '$3.00' }], dots: [{ x: c100.mid, y: inc100, label: `Dec 100 call: ${usd(inc100)} steps`, tone: 'call', anchor: 'start', below: true }] }
```


## Stop and stop-limit orders

A [[stop order]] sits inactive until a trigger price is reached, then becomes a market order. A *stop-limit* order becomes a limit order instead, so you control the price but may not get filled.

Stops are popular on stock to cap a loss. On options they are much less reliable:

- **What triggers them varies by broker.** Some trigger on the last trade, some on the bid (for sell stops) or the ask, some on the national best quote. An option may not trade for long stretches, or a single odd trade may print far from fair value.
- **Quotes widen momentarily.** At the open, around news, or when a market maker pulls its quote, the bid can drop sharply with no change in the stock. A sell stop triggers, becomes a market order, and sells into that bid.
- **Stop-limits may never fill.** If the option gaps through your limit, you keep the position you wanted to exit.

```figure flow
{ caption: 'How a sell stop on an option actually executes. The trigger depends on your broker (last trade, bid, or national best quote), and a thin or momentary quote can set it off. What happens next depends on the order type: a stop becomes a market order and sells at whatever bid is there; a stop-limit sells only at your limit or better, and may not sell at all.', alt: 'Flowchart: a sell stop at $2.50 is triggered by the last trade, the bid or the best quote depending on the broker. Two outcomes: a stop becomes a market order and sells at the bid, for example $2.40; a stop-limit at $2.40 sells only at $2.40 or better and may never fill.', steps: [{ label: 'Sell stop at $2.50', sub: 'inactive until triggered' }, { label: 'Trigger', sub: 'last trade, bid or best quote: broker-specific', tone: 'warn' }], branches: [{ label: 'Stop: becomes a market order', sub: 'sells at whatever bid is there, e.g. $2.40', tone: 'loss' }, { label: 'Stop-limit at $2.40', sub: 'sells at $2.40 or better, or not at all', tone: 'muted' }] }
```

:::example A stop that fires on a quote, not on the stock
You own an ACME December 100 call bought at {{ usd(c100.mid) }} and place a sell stop at $2.50. One morning at the open, with ACME unchanged, the quote briefly shows $2.40 bid, $3.80 ask while market makers update their quotes. If your broker triggers sell stops on the bid, the stop fires and sells at $2.40, more than a dollar below the option's fair value, and the quote returns to normal a minute later.
:::

```figure line
{ caption: `Blue is the call's bid, green its ask, minute by minute around the open; dashed is your $2.50 sell stop. The stop fires on a quote, not on a change in value. ACME is unchanged and the call is worth about ${usd(c100.mid)}, but for a minute at the open the bid drops to $2.40, under the $2.50 stop, and the call is sold there.`, alt: 'The December 100 call bid and ask over the first minutes of trading: the bid dips briefly below the $2.50 stop level at the open and recovers, with the stop fill marked.', x: { min: -3, max: 6, fmt: 'num0', label: 'Minutes from the open' }, y: { fmt: 'usd', label: 'Option quote', min: 2, max: 4.2 }, series: [{ name: 'Ask', tone: 's3', points: [[-3, c100.ask], [0, c100.ask], [0.2, 3.8], [1.2, 3.8], [1.6, c100.ask], [6, c100.ask]] }, { name: 'Bid', tone: 'call', points: [[-3, c100.bid], [0, c100.bid], [0.2, 2.4], [1.2, 2.4], [1.6, c100.bid], [6, c100.bid]] }, { name: 'Sell stop $2.50', tone: 'warn', dash: true, points: [[-3, 2.5], [6, 2.5]] }], dots: [{ x: 0.2, y: 2.4, label: 'Stop sells at $2.40', tone: 'warn', below: true, anchor: 'start' }] }
```


:::practice How professionals set exits on options
Traders usually base exits on the *underlying*, not the option's quote: "close the call if ACME trades below $96". Many brokers offer conditional orders that send an option order when the stock reaches a price; otherwise traders set an alert and act manually with a limit order. Either way the trigger is the stock's price, which is liquid and hard to push around, and the execution is a limit order.
:::

```figure flow
{ caption: 'The professional version of a stop: the trigger is the stock, which is liquid and hard to push around, and the exit is a limit order on the option.', alt: 'Flowchart: ACME trades below $96, which triggers a conditional order or an alert, which sends a limit order to sell the call.', steps: [{ label: 'ACME trades below $96', sub: 'the trigger is the stock', tone: 'accent' }, { label: 'Conditional order or alert' }, { label: 'Limit order to sell the call', sub: 'price you choose', tone: 'call' }], edges: ['triggers', 'sends'], perRow: 3 }
```


## Time in force: day and good-til-canceled

Every order also has a duration.

- A **day order** expires at the end of today's session if not filled. This is the default at most brokers.
- A [[good-til-canceled order]] (GTC) stays working across days until it fills, you cancel it, or the broker's maximum duration passes (brokers set limits such as 60, 90 or 180 days). It also ends when the option expires.

```figure timeline
{ caption: `How long each order works, for a January option (expiring ${short(janExp)}) bought or sold on ${short(TODAY)}. A day order dies at today's 4:00 p.m. close. A GTC order keeps working across the bracket: through ACME's earnings on ${short(ACME_EARNINGS)}, when a forgotten order can fill on news, until the option expires on ${short(janExp)}. A broker that caps GTC orders at 60 days would end it on ${short(gtc60)}, after expiration, so here expiration ends it first.`, alt: `Timeline from ${short(TODAY)} to ${short(janExp)}: a day order ends today; a GTC order spans to the January expiration, passing ACME's earnings date.`, start: TODAY, end: janExp, events: [{ date: TODAY, label: 'Day order ends at the close', tone: 'muted' }, { date: ACME_EARNINGS, label: 'Earnings: review GTC orders', tone: 'warn' }, { date: janExp, label: 'January expires: GTC ends', tone: 'accent' }], spans: [{ from: TODAY, to: janExp, label: 'GTC order keeps working' }] }
```


GTC orders are useful for profit targets: after selling the December 95/90 put spread for {{ usd(credit) }}, you might leave a GTC order to buy it back at {{ usd(target) }}, about half the credit. But they are easy to forget. A GTC buy order placed weeks ago can fill after news has changed the situation completely. Review open orders regularly, and especially after any earnings announcement or large move. Most options trade only during the regular session; orders entered outside it wait for the open.

```figure ladder
{ caption: `A GTC profit target on the 95/90 put spread sold for ${usd(credit)}: buying it back at ${usd(target)} keeps ${usd((credit - target) * 100, 0)} of the ${usd(credit * 100, 0)} credit. The spread can cost up to its $5.00 width to buy back.`, alt: 'A price line for buying back the put spread from $0 to its $5 width, with the GTC target and the original credit marked; below the credit the buyback is a profit, above it a loss.', min: -0.6, max: width + 0.8, fmt: 'usd', points: [{ x: target, label: 'GTC target', tone: 'gain' }, { x: credit, label: 'Credit received', tone: 'ink' }, { x: width, label: 'Most it costs', tone: 'loss' }], zones: [{ from: 0, to: credit, label: 'Profit', tone: 'gain' }, { from: credit, to: width, label: 'Loss', tone: 'loss' }] }
```


Use the chain below to compare spreads across strikes: the at-the-money options have the tightest quotes in dollars, and the far out-of-the-money ones have the widest relative to their value.

```tool chain
{ underlying: 'ACME', dte: 30, view: 'quote', highlight: [{ strike: 100, type: 'call' }, { strike: 120, type: 'call' }] }
```

:::key
Always trade options with limit orders: start near the mid and step toward the far side, and decide your worst price in advance. Market orders pay the full spread and more in fast or thin markets. Stops on option prices can fire on a momentary quote; base exits on the underlying's price and execute with a limit. Day orders expire tonight; good-til-canceled orders keep working until filled, canceled or expired, so review them.
:::

```quiz
- q: >-
    The ACME December 120 call is quoted {{ usd(c120.bid) }} by {{ usd(c120.ask) }}. You send a market order to buy one. Roughly how far above the mid do you pay?
  choices:
    - >-
      Nothing; market orders fill at the mid
    - >-
      {{ pct(overMid120, 0) }}
    - >-
      One cent
  answer: 1
  explain: >-
    A market buy fills at the ask, {{ usd(c120.ask) }}, against a mid of {{ usd(c120.mid, 3) }}: {{ pct(overMid120, 0) }} above fair value before the trade has started. Market orders never target the mid; that is what a limit order at the mid does. A one-cent cost applies to very liquid stock, not to cheap out-of-the-money options.
- q: >-
    You want to buy ten ACME December 100 calls quoted {{ usd(c100.bid) }} by {{ usd(c100.ask) }}. What is the usual professional approach?
  choices:
    - >-
      A market order, to be sure of a fill
    - >-
      A limit order at {{ usd(c100.mid) }}, then step up toward {{ usd(c100.ask) }} if it does not fill
    - >-
      A limit order at {{ usd(c100.bid) }} and wait all day
  answer: 1
  explain: >-
    Starting at the mid often gets filled in liquid series and saves up to {{ usd(saved) }} on ten contracts; stepping up in small increments gets you filled without paying the full spread. A market order pays the ask or worse. Bidding at the bid can work, but you are now just another bidder, and the market may move away while you wait.
- q: >-
    You own an ACME call and want to exit if ACME falls below $96. Which is most reliable?
  choices:
    - >-
      A sell stop on the option at a price you estimate for ACME at $96
    - >-
      A conditional order (or alert) triggered by ACME trading below $96, executed with a limit order on the call
    - >-
      A good-til-canceled market order
  answer: 1
  explain: >-
    The stock's price is liquid and is what you actually care about; triggering on it avoids stops fired by a momentary wide option quote. A stop on the option's own price can trigger with the stock unchanged and then sells at market. A GTC market order would execute immediately, not on a condition.
- q: >-
    Three weeks ago you placed a GTC order to sell to close your ACME puts at $4.00. Since then ACME has announced an unexpected acquisition and the situation has changed. What should you do?
  choices:
    - >-
      Nothing; GTC orders cancel themselves after news
    - >-
      Review the order and cancel or change it if your plan has changed
    - >-
      Convert it to a market order to get out faster
  answer: 1
  explain: >-
    GTC orders keep working until filled, cancelled, expired or past the broker's maximum duration; news does not cancel them. An old order can fill at a price that made sense weeks ago and no longer does. Converting to a market order adds a second problem: paying the spread.
```
