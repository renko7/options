---
title: Bid, ask, mid and last
summary: Read the bid, ask, midpoint and last price correctly, measure the bid-ask spread as a percentage of the option's value, and count it as a real cost of every trade.
---

```calc
const q = chain(ACME, { dte: 30 });
const row = (k) => q.rows.find((r) => r.strike === k);
const m = (x) => usd(x, Math.abs(x * 100 - Math.round(x * 100)) < 1e-6 ? 2 : 3);
const spr = (o) => o.ask - o.bid;
const sprPct = (o) => (o.ask - o.bid) / o.mid;
const c105 = row(105).call;
const c115 = row(115).call;
const tbl = [70, 85, 95, 100, 105, 110, 115, 120, 125].map((k) => {
  const o = row(k).call;
  return `| $${k} | ${usd(o.bid)} | ${usd(o.ask)} | ${m(o.mid)} | ${usd(spr(o))} | ${pct(sprPct(o))} |`;
}).join('\n');
// an earlier trade in the 110 call, printed when ACME was at $101
const lastPx = Number(bs.price({ S: 101, K: 110, T: 30 / 365, r: RATE, q: ACME.q, sigma: smileIV(ACME, 110, 30 / 365), type: 'call' }).toFixed(2));
const c110 = row(110).call;
const last105 = Number(bs.price({ S: 101, K: 105, T: 30 / 365, r: RATE, q: ACME.q, sigma: smileIV(ACME, 105, 30 / 365), type: 'call' }).toFixed(2));
const n = 10;
const rt105 = spr(c105) * 100 * n;
const rt115 = spr(c115) * 100 * n;
const c100 = row(100).call;
const sk = [70, 75, 80, 85, 90, 95, 100, 105, 110, 115, 120];
```

On a stock like ACME the gap between what buyers pay and what sellers receive is usually a cent on a $100 share, so small that most stock traders never think about it. On options it is often the biggest cost you pay, bigger than commissions, and it varies enormously from one contract to the next. This Lesson is about seeing that cost before you trade.

## Four prices for one option

Every row of a chain shows several prices for the same contract. They mean different things.

- **[[Bid]]**: the highest price anyone is currently willing to pay. If you sell right now, at market, this is what you get.
- **[[Ask]]** (or *offer*): the lowest price anyone is currently willing to sell at. If you buy right now, this is what you pay.
- **[[Mid price]]** (the *mid* or *midpoint*): halfway between the bid and the ask. Nobody is quoting it; it is a reference point, the best simple estimate of what the option is worth right now.
- **[[Last price]]**: the price of the most recent trade, which may have happened seconds ago or yesterday.

```figure ladder
{ caption: `The December 105 call's quote on one line. You sell at the bid, ${usd(c105.bid)}, buy at the ask, ${usd(c105.ask)}, and the mid, ${m(c105.mid)}, sits halfway across the ${usd(spr(c105))} spread.`, alt: `Price line for the December 105 call: bid ${usd(c105.bid)}, mid ${m(c105.mid)}, ask ${usd(c105.ask)}, with the spread shaded between bid and ask.`, min: c105.bid - 0.06, max: c105.ask + 0.06, fmt: 'usd', points: [{ x: c105.bid, label: 'Bid', tone: 's4' }, { x: c105.mid, label: 'Mid', tone: 'muted', hideValue: true }, { x: c105.ask, label: 'Ask', tone: 'ink' }], zones: [{ from: c105.bid, to: c105.ask, label: `Spread ${usd(spr(c105))}`, tone: 'neutral' }] }
```


The gap between bid and ask is the [[bid-ask spread]]. The bids and asks on a listed option come mostly from market makers, firms that quote both sides all day and earn the spread in exchange for taking the other side of whatever customers want to do.

```figure exchange
{ caption: `Trading the December 105 call with a market maker, one contract. Each arrow is cash or the call changing hands. You buy at the ask and pay ${usd(c105.ask * 100)}; a minute later you sell straight back at the bid and get ${usd(c105.bid * 100)}. Nothing has moved, yet you are down ${usd(spr(c105) * 100)} and the market maker, who quoted both sides, is up the same amount before hedging costs: the spread is its pay for standing there.`, alt: `Exchange diagram: you pay the market maker ${usd(c105.ask * 100, 0)} and receive the call; then you hand back the call and receive ${usd(c105.bid * 100, 0)}.`, left: 'You', right: 'Mkt maker', leftSub: ['customer'], rightSub: ['quotes both', 'sides'], rows: [{ stages: [{ title: `You buy at the ask, ${usd(c105.ask)}`, flows: [{ dir: 'right', label: `${usd(c105.ask * 100)}`, kind: 'cash' }, { dir: 'left', label: '105 call', kind: 'option' }] }, { title: `You sell at the bid, ${usd(c105.bid)}`, flows: [{ dir: 'right', label: '105 call', kind: 'option' }, { dir: 'left', label: `${usd(c105.bid * 100)}`, kind: 'cash' }], foot: [`You: ${signedUsd(-spr(c105) * 100)} for the round trip`, `Market maker: ${signedUsd(spr(c105) * 100)} before hedging`], footTone: 'loss' }] }] }
```


:::rule Where the quote comes from (as of 2026)
The bid and ask your broker shows are normally the national best bid and offer: the best prices across all US options exchanges, which list the same OCC-cleared contracts. Under the industry's options order protection plan, an exchange generally may not execute an order at a price worse than a better price displayed on another exchange. Brokers owe customers best execution under FINRA rules, which means seeking the most favorable terms reasonably available, not just the displayed quote.
:::

```figure flow
{ caption: `How the quote on your screen is built and how your order is filled, for the December 105 call. Each box is one step: many exchanges list the same OCC-cleared call and each quotes its own bid and ask; the best of them form the national best bid and offer you see, ${usd(c105.bid)} / ${usd(c105.ask)}; your broker routes the order under its best-execution duty; and order protection stops it filling at a worse price than one displayed elsewhere.`, alt: `Flowchart: several exchanges quote the 105 call; the best bid ${usd(c105.bid)} and best offer ${usd(c105.ask)} form the national best bid and offer; your broker routes your order under best execution; it fills at the national best price or better.`, steps: [{ label: 'Many exchanges quote', sub: 'each its own bid and ask on the same call' }, { label: 'National best bid and offer', sub: `best bid ${usd(c105.bid)} · best ask ${usd(c105.ask)}`, tone: 'accent' }, { label: 'Your broker routes', sub: 'duty of best execution (FINRA)' }, { label: 'Your fill', sub: 'no worse than a better price shown elsewhere' }], perRow: 4 }
```

## The last price can mislead you

Volume in any single option can be thin, so the last trade is often stale. Never use it as the price of the option.

:::example A stale last price
Early in the morning, when ACME was at $101, someone bought the December 110 call at {{ usd(lastPx) }}. ACME has since slipped back to $100. The chain still shows "Last {{ usd(lastPx) }}" because nobody has traded the 110 call since.

The live market is bid {{ usd(c110.bid) }}, ask {{ usd(c110.ask) }}. A seller who expects {{ usd(lastPx) }} because that is the "price" is {{ usd(lastPx - c110.bid) }} a share, {{ usd((lastPx - c110.bid) * 100) }} a contract, away from any buyer. Only the bid and ask tell you what you can trade at now.
:::

```figure ladder
{ caption: `The December 110 call's stale last price, ${usd(lastPx)}, sits above the whole live market (${usd(c110.bid)} bid, ${usd(c110.ask)} ask). Nobody will pay it now: a seller expecting it is ${usd(lastPx - c110.bid)} a share, ${usd((lastPx - c110.bid) * 100)} a contract, above the best bid.`, alt: `Price line: bid ${usd(c110.bid)} and ask ${usd(c110.ask)} with the live market shaded between them, and the last trade ${usd(lastPx)} well to the right.`, min: c110.bid - 0.08, max: lastPx + 0.08, fmt: 'usd', points: [{ x: c110.bid, label: 'Bid', tone: 's4' }, { x: c110.ask, label: 'Ask', tone: 'ink' }, { x: lastPx, label: 'Last (stale)', tone: 'warn' }], zones: [{ from: c110.bid, to: c110.ask, label: 'Live market', tone: 'neutral' }] }
```


The same trap affects the "change" column, which compares the last price with yesterday's close: an option that has not traded today can show a large change, or none, that has nothing to do with where it is quoted.

## The spread is a cost

If you buy at the ask and immediately sell at the bid, you lose the spread. That round trip is the cost of getting in and out quickly, and you pay part of it on every trade you do not work patiently.

:::example The round-trip cost of ten contracts
ACME is at $100. You buy ten December 105 calls at the ask, {{ usd(c105.ask) }}, and a minute later change your mind and sell them at the bid, {{ usd(c105.bid) }}. Nothing has moved.

Your loss: ({{ usd(c105.ask) }} − {{ usd(c105.bid) }}) × 100 × 10 = **{{ usd(rt105) }}**.

Do the same with ten December 115 calls (bid {{ usd(c115.bid) }}, ask {{ usd(c115.ask) }}) and you lose {{ usd(rt115) }}. That is a smaller dollar figure, but you spent only {{ usd(c115.ask * 1000) }} to begin with, so you lost {{ pct(rt115 / (c115.ask * 1000), 0) }} of your money.

For comparison, buying and selling 1,000 ACME shares across a one-cent spread would cost {{ usd(0.01 * 1000) }}.
:::

```figure stack
{ caption: `What a pointless round trip of ten contracts leaves you. Each bar is the money paid at the ask; blue is what selling straight back at the bid returns, red is what the spread kept. Of ${usd(c105.ask * 1000, 0)} put into the 105 calls, ${usd(rt105, 0)} is lost to the spread; of ${usd(c115.ask * 1000, 0)} put into the 115 calls, ${usd(rt115, 0)} is, ${pct(rt115 / (c115.ask * 1000), 0)} of the money.`, alt: `Two bars. Ten 105 calls: ${usd(c105.ask * 1000, 0)} paid, of which ${usd(rt105, 0)} lost. Ten 115 calls: ${usd(c115.ask * 1000, 0)} paid, of which ${usd(rt115, 0)} lost.`, fmt: 'usd0', labelWidth: 130, bars: [{ label: 'Ten 105 calls', total: usd(c105.ask * 1000, 0), parts: [{ label: 'Back at the bid', value: c105.bid * 1000, tone: 'call' }, { label: 'Lost to spread', value: rt105, tone: 'loss' }] }, { label: 'Ten 115 calls', total: usd(c115.ask * 1000, 0), parts: [{ label: 'Back at the bid', value: c115.bid * 1000, tone: 'call' }, { label: 'Lost to spread', value: rt115, tone: 'loss' }] }] }
```


This is why the useful measure is the spread **as a percentage of the mid**:

\[ \text{spread \%} = \frac{\text{ask} - \text{bid} }{ \text{mid} } \]

It tells you how much of the option's value you give up by crossing the full spread. Here are the December ACME calls:

| Strike | Bid | Ask | Mid | Spread | Spread % of mid |
|---|---|---|---|---|---|
{{ tbl }}

```figure line
{ caption: `Spread as a share of the mid across the December calls. It stays in single digits from the 70 through the 105 strike (${pct(sprPct(row(100).call))} at 100), then climbs steeply: ${pct(sprPct(c115))} at 115 and ${pct(sprPct(row(120).call))} at 120. The 125 call has no bid at all.`, alt: 'Line chart of bid-ask spread as a percent of mid against strike from $70 to $120: low and flat for in-the-money strikes, rising sharply above $105.', x: { min: 70, max: 120, fmt: 'strike', label: 'Call strike (ACME at $100)' }, y: { fmt: 'pct', label: 'Spread % of mid', zero: true }, series: [{ name: 'December calls', tone: 'call', points: sk.map((k) => [k, sprPct(row(k).call)]) }], dots: [{ x: 100, y: sprPct(row(100).call), label: `100: ${pct(sprPct(row(100).call))}`, tone: 'call', below: false, anchor: 'end' }, { x: 115, y: sprPct(c115), label: `115: ${pct(sprPct(c115))}`, tone: 'call', below: false, anchor: 'end' }, { x: 120, y: sprPct(row(120).call), label: `120: ${pct(sprPct(row(120).call))}`, tone: 'call', below: false, anchor: 'end', dx: -10, dy: 14 }] }
```


Two patterns:

- **In dollars**, the deep in-the-money 70 call has the widest spread, {{ usd(spr(row(70).call)) }}. Expensive options carry more dollars of risk per contract, so market makers quote them wider.
- **In percent**, the cheap out-of-the-money options are far worse. The 100 call's spread is {{ pct(sprPct(row(100).call)) }} of its value; the 115 call's is {{ pct(sprPct(c115)) }}; the 125 call has no bid at all, so you could buy it but could not sell it back to anyone. Prices move in minimum increments (a cent for low-priced options in most active names), so a spread cannot shrink below a tick or two however cheap the option gets.

A useful rule of thumb: if the spread is more than a few percent of the mid, you need the option to move that much in your favor just to get back to even after a round trip.

```figure compare
{ caption: `The two patterns in one picture. Each bar is the spread in dollars per contract for one December call; under it is that spread as a share of the call's mid. The deep in-the-money 70 call has the widest spread in dollars, ${usd(spr(row(70).call) * 100)}, but it is only ${pct(sprPct(row(70).call))} of the option's value; the 115 call's ${usd(spr(c115) * 100)} is ${pct(sprPct(c115))}, and the 120 call's ${usd(spr(row(120).call) * 100)} is ${pct(sprPct(row(120).call))}.`, alt: 'Bar chart of the bid-ask spread per contract for the December 70, 85, 100, 115 and 120 calls, each labelled with the spread as a percentage of the mid: largest in dollars at 70, largest in percent at 120.', fmt: 'usd', axisFmt: 'usd0', series: [{ name: 'Spread per contract', tone: 'call' }], groups: [70, 85, 100, 115, 120].map((k) => ({ label: `${k} call · ${pct(sprPct(row(k).call), 0)}`, values: [spr(row(k).call) * 100] })), xLabel: 'December call · spread as a share of its mid' }
```

## Why some strikes are wide

A market maker who sells you an option takes on risk and usually hedges it with stock right away. Their spread pays for that risk and for the chance that you know something they do not. It widens when:

- **Little trades there.** Few buyers and sellers mean the market maker may hold the position a long time before laying it off. Strikes far from the money and expirations far in the future trade least.
- **The underlying itself is illiquid** or has a wide stock spread, which makes hedging costly.
- **Uncertainty is high**: right after the open, ahead of earnings, or during a fast market, quotes widen everywhere.
- **The option is expensive in dollars**, as with the deep in-the-money strikes.

```figure flow
{ caption: 'What the spread pays for. Each step costs the market maker something; whatever makes a step dearer (a thin strike, an illiquid stock, a fast market) shows up as a wider quote.', alt: 'Flowchart: market maker sells you an option, hedges it with stock, holds the remaining risk until someone takes the other side, and charges the spread to cover it.', steps: [{ label: 'Sells you the option', sub: 'takes the other side' }, { label: 'Hedges with stock', sub: 'pays the stock spread' }, { label: 'Holds the risk', sub: 'until it can lay it off' }, { label: 'Charges the spread', sub: 'to pay for all three', tone: 'accent' }], perRow: 4 }
```


All of this comes down to [[liquidity]]: how easily and cheaply you can trade a contract in reasonable size without moving its price. Tight spreads, steady volume and high open interest go together. [Choosing a contract and pricing the order](#core-02-choosing-and-ordering) turns this into a checklist.

:::warning Your position starts in the red
Brokers usually value your options at the mid (some use the last price). Buy at the ask and your account immediately shows a loss of about half the spread, before anything has moved. That is not a glitch; it is the cost you paid to trade, made visible. On wide-spread options it can be a large share of the premium.
:::

```figure ladder
{ caption: `Why the account shows a loss the moment you buy the December 100 call. The line is the call's price per share: you pay the ask, ${usd(c100.ask)}; the broker marks the position at the mid, ${m(c100.mid)}. The red band, half the ${usd(spr(c100))} spread, is the ${signedUsd((c100.mid - c100.ask) * 100)} per contract your account shows before anything has moved.`, alt: `Price line for the December 100 call: bid ${usd(c100.bid)}, mid ${m(c100.mid)} where the broker marks it, and ask ${usd(c100.ask)} where you bought, with the gap between mid and ask shaded as the immediate loss.`, withTool: true, min: c100.bid - 0.04, max: c100.ask + 0.04, fmt: 'usd', points: [{ x: c100.bid, label: 'Bid', tone: 's4' }, { x: c100.mid, label: `Broker's mark ${m(c100.mid)}`, tone: 'ink', hideValue: true }, { x: c100.ask, label: 'You paid', tone: 'call' }], zones: [{ from: c100.mid, to: c100.ask, label: `Shown at once: ${signedUsd((c100.mid - c100.ask) * 100)}`, tone: 'loss' }] }
```

```tool chain
{ underlying: 'ACME', dte: 30, view: 'quote', highlight: [{ strike: 105, type: 'call' }, { strike: 115, type: 'call' }] }
```

Use the chain above to compare spreads. Switch to the 2-day and 394-day expirations and see how the spreads change as a percentage of each option's price.

:::key
Buy at the ask, sell at the bid; the mid is a reference, and the last price is history. The bid-ask spread is a real cost on every trade, best measured as a percentage of the mid. Cheap, far out-of-the-money and rarely traded options carry the highest percentage spreads.
:::

```quiz
- q: >-
    The ACME December 105 call is bid {{ usd(c105.bid) }}, ask {{ usd(c105.ask) }}, last {{ usd(last105) }} (a trade from earlier, when ACME was at $101). You want to sell one immediately. What do you get?
  choices:
    - >-
      {{ usd(c105.ask * 100) }}
    - >-
      {{ usd(c105.bid * 100) }}
    - >-
      {{ usd(last105 * 100) }}
    - >-
      {{ usd(c105.mid * 100) }}
  answer: 1
  explain: >-
    A sale at market fills at the best bid, {{ usd(c105.bid) }}, or {{ usd(c105.bid * 100) }} per contract. The ask is what buyers pay. The last price is an old trade and guarantees nothing. The mid is a fair-value reference you might get with a patient limit order, but not with an immediate sale.
- q: >-
    An option is bid $0.40, ask $0.50. What is its spread as a percentage of the mid?
  choices:
    - >-
      {{ pct(0.10 / 0.50) }}
    - >-
      {{ pct(0.10 / 0.45) }}
    - >-
      {{ pct(0.10 / 0.40) }}
    - >-
      {{ pct(0.10) }}
  answer: 1
  explain: >-
    The mid is ($0.40 + $0.50) / 2 = $0.45 and the spread is $0.10, so the spread is $0.10 / $0.45 = {{ pct(0.10 / 0.45) }} of the mid. Dividing by the ask or the bid gives a different, less standard figure. {{ pct(0.10) }} confuses the spread in dollars with a percentage.
- q: >-
    Which December ACME call has the largest spread as a percentage of its mid?
  choices:
    - >-
      The 70 call, with a {{ usd(spr(row(70).call)) }} spread
    - >-
      The 100 call
    - >-
      The 120 call
  answer: 2
  explain: >-
    The 120 call's spread is {{ usd(spr(row(120).call)) }} on a mid of {{ m(row(120).call.mid) }}, {{ pct(sprPct(row(120).call), 0) }}. The 70 call has the biggest spread in dollars, but on a {{ m(row(70).call.mid) }} option that is only {{ pct(sprPct(row(70).call)) }}. Cheap out-of-the-money options cannot be quoted tighter than a tick or two, so their percentage spreads are the largest.
- q: >-
    You buy one December 100 call at the ask, {{ usd(row(100).call.ask) }}. A second later your broker shows the position at {{ signedUsd((row(100).call.mid - row(100).call.ask) * 100) }}. What happened?
  choices:
    - >-
      ACME fell
    - >-
      The broker marks the position at the mid, and you paid half the spread above it
    - >-
      You were charged a fee equal to the spread
  answer: 1
  explain: >-
    You paid {{ usd(row(100).call.ask) }}; the broker values the call at the mid, {{ m(row(100).call.mid) }}. The difference, half the {{ usd(spr(row(100).call)) }} spread, times 100, is the {{ usd((row(100).call.ask - row(100).call.mid) * 100) }} shown. Nothing moved and no fee was charged; it is the cost of buying at the ask, made visible.
```
