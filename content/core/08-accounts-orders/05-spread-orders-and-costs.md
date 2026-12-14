---
title: Spread orders, fills and the real cost of a trade
summary: Enter multi-leg trades as a single order at a net price, measure every fill against the mid, and add up the full round-trip cost of an options trade before you place it.
---

```calc
const q30 = chain(ACME, { dte: 30 });
const row = (k) => q30.rows.find((r) => r.strike === k);
const c100 = row(100).call;
const c105 = row(105).call;
const natural = c100.ask - c105.bid;
const midDebit = c100.mid - c105.mid;
const limit = Number((Math.ceil(midDebit * 100) / 100).toFixed(2));
const q99 = chain(ACME, { dte: 30, spot: 99 });
const c105at99 = q99.rows.find((r) => r.strike === 105).call;
const legged = c100.ask - c105at99.bid;
const legCost = (legged - limit) * 100;
const n = 10;
const spreadRT = (c100.ask - c100.bid) * 100 * n;
const comm = 0.65;
const fee = 0.05;
const commRT = comm * n * 2;
const feeRT = fee * n * 2;
const allIn = spreadRT + commRT + feeRT;
const premium = c100.mid * 100 * n;
const beMove = allIn / (c100.delta * 100 * n);
const midRT = commRT + feeRT;
const improve = 0.02;
const piFill = Number((c105.ask - improve).toFixed(2));
const piSlip = piFill - c105.mid;
const p90 = row(90).put, p95 = row(95).put, c110 = row(110).call;
const ba = (o) => (o.ask - o.bid) * 100;
const perLeg = (comm + fee) * 2; // open and close, per contract
const costSingle = [ba(c100), perLeg];
const costVert = [ba(c100) + ba(c105), perLeg * 2];
const costIC = [ba(p90) + ba(p95) + ba(c105) + ba(c110), perLeg * 4];
```

Two traders can make the same trade on the same day and end up with results that differ by several percent, purely because of how they entered it. This Lesson covers multi-leg orders, how to judge a fill, and every cost between your idea and your account statement.

## Spreads go in as one order

A spread has two or more legs, but you should almost never trade them separately. Brokers and exchanges accept a [[complex order]]: all the legs together, at a single net price (a net debit you pay or a net credit you receive). Either every leg fills at a combination that meets your net price, or nothing fills.

```figure exchange
{ caption: `One complex order for the December 100/105 call spread in the example below. Left box: you; right box: whoever fills the spread (a market maker or another customer, through the exchange). In one execution you receive the 100 call, hand over the 105 call, and pay a single net debit, at most your ${usd(limit)} limit, ${usd(limit * 100, 0)} per spread. Both legs fill together or neither does, so you are never left holding one leg.`, alt: `Exchange diagram. One order: you receive the December 100 call, deliver the December 105 call, and pay a net debit of at most ${usd(limit * 100, 0)}. Both legs fill or neither.`, left: 'You', leftSub: ['buy the spread'], right: 'Counterparty', rightSub: ['market maker or', 'another customer'], boxWidth: 110, rows: [{ label: '', stages: [{ title: `Buy 1 December 100/105 call spread, limit ${usd(limit)} debit`, flows: [{ dir: 'left', label: 'December 100 call (you buy)', kind: 'option' }, { dir: 'right', label: 'December 105 call (you sell)', kind: 'option' }, { dir: 'right', label: `net debit ≤ ${usd(limit * 100, 0)}`, kind: 'cash' }], foot: ['All legs at a net price that meets the limit, or nothing', `Natural ${usd(natural)}; mid ${usd(midDebit, 3)}`] }] }] }
```

:::example Entering the December 100/105 call spread
You want to buy the ACME December 100 call ({{ usd(c100.bid) }} by {{ usd(c100.ask) }}) and sell the December 105 call ({{ usd(c105.bid) }} by {{ usd(c105.ask) }}), a [[bull call spread]].

- **Natural price:** pay the ask on the 100 call and receive the bid on the 105: {{ usd(c100.ask) }} − {{ usd(c105.bid) }} = **{{ usd(natural) }}** debit. This is what two market orders would cost.
- **Mid price:** {{ usd(c100.mid) }} − {{ usd(c105.mid, 3) }} = **{{ usd(midDebit, 3) }}**.

Enter one order: buy 1 December 100/105 call spread, limit {{ usd(limit) }} debit. If it does not fill, raise it in small steps toward the natural price. Complex orders often fill between the mid and the natural, because market makers can hedge the combined position more cheaply than the legs alone.
:::

```figure ladder
{ caption: `The December 100/105 call spread as one order: mid ${usd(midDebit, 3)}, your limit ${usd(limit)}, natural ${usd(natural)}. Complex orders often fill in the zone between the mid and the natural.`, alt: 'A price line for the call spread debit with the mid, the limit and the natural price marked, and the zone between mid and natural shaded.', min: midDebit - 0.15, max: natural + 0.1, fmt: 'usd', points: [{ x: midDebit, label: `Mid ${usd(midDebit, 3)}`, tone: 'accent', hideValue: true }, { x: limit, label: 'Your limit', tone: 'call' }, { x: natural, label: 'Natural', tone: 'warn' }], zones: [{ from: midDebit, to: natural, label: 'Fills often land here', tone: 'accent' }] }
```


Exchanges run separate books and auctions for complex orders, so your spread order can trade against another spread order or against the individual legs' quotes. Brokers display a net bid and ask for the spread; use it the same way as a single option's quote.

```figure flow
{ caption: `Where a spread order can find its other side. Your broker sends the whole spread to an exchange's complex order book; from there it can match another customer's spread, trade against the separate quotes of each leg when they add up to your net price, or be put to a short auction in which market makers bid for it. Each route fills both legs together at your net limit, ${usd(limit)} here, or better.`, alt: 'Flowchart: your spread order goes from your broker to the exchange complex order book, which can fill it three ways: against another spread order, against the individual leg quotes, or through an auction among market makers.', steps: [{ label: 'Your spread order', sub: `net limit ${usd(limit)} debit` }, { label: "Exchange's complex order book", tone: 'accent' }], branches: [{ label: 'Another spread order', sub: 'a customer wanting the opposite spread' }, { label: "The legs' own quotes", sub: 'if they add up to your net price' }, { label: 'Auction', sub: 'market makers bid to fill it, often inside the natural' }] }
```

## Legging and legging risk

[[Legging]] means entering the legs as separate orders, for example buying the call first and selling the other call later. Traders leg in hoping to get a better net price by timing each leg. The risk is that the market moves between the legs.

:::example Legging into the call spread goes wrong
You buy the December 100 call at {{ usd(c100.ask) }}, planning to sell the 105 call a few minutes later. Before you do, ACME drops to $99. The December 105 call is now bid only {{ usd(c105at99.bid) }}.

Selling it there completes the spread at a net debit of {{ usd(c100.ask) }} − {{ usd(c105at99.bid) }} = **{{ usd(legged) }}**, against the {{ usd(limit) }} you could have entered as one order: {{ usd(legCost) }} worse per spread. If ACME had risen instead, legging would have helped. That is the point: legging turns a spread trade into a short-term bet on direction, made with the wrong tool.
:::

```figure stack
{ caption: `One complex order at ${usd(limit)} against legging in when ACME slips to $99: the same spread costs ${usd(legged)}, ${usd(legCost, 0)} more per spread.`, alt: 'Two horizontal bars of net debit per spread: the single order at the limit, and the legged trade, which adds an extra cost.', fmt: 'usd0', labelWidth: 150, bars: [{ label: 'One order', parts: [{ label: 'Net debit', value: limit * 100, tone: 'call' }] }, { label: 'Legged, ACME to $99', parts: [{ label: 'Net debit', value: limit * 100, tone: 'call' }, { label: 'Legging cost', value: legCost, tone: 'loss' }], total: usd(legged * 100, 0) }] }
```


Legging is sometimes necessary: a broker that does not support a particular combination, or closing one leg of a spread that has become nearly worthless (buying back a short option at $0.05 to remove its risk, while keeping the long). When you leg, do the risk-reducing leg first: buy back the short before selling the long, never the other way round, so that at no moment do you hold an unprotected short option.

```figure flow
{ caption: 'Closing a call spread one leg at a time: the order of the legs decides what you hold in between. Buy back the short call first and for a moment you hold only the long call, whose loss is limited to its value. Sell the long call first and for a moment you hold a naked short call, with no limit on the loss if the stock jumps, which your approval level may not even allow.', alt: 'Flowchart: closing a long call spread by legging. Right order: buy back the short call first, leaving only the long call. Wrong order: sell the long call first, leaving a naked short call.', steps: [{ label: 'Long 100 call, short 105 call', sub: 'closing one leg at a time' }], branches: [{ label: 'First: buy back the short 105', sub: 'in between you hold only the long call: risk limited', tone: 'accent' }, { label: 'First: sell the long 100', sub: 'in between you are naked short the 105: risk unlimited', tone: 'loss' }] }
```

## Fills, price improvement and slippage

A [[fill]] is an execution: the price and quantity you actually got. Judge every fill against the mid price at the moment you sent the order, not against the ask.

- **[[Slippage]]** is the difference between your fill and the mid (for a buy, fill minus mid; for a sell, mid minus fill). Paying the ask on the December 100 call is {{ usd(c100.ask - c100.mid) }} of slippage per share, {{ usd((c100.ask - c100.mid) * 100) }} per contract.
- **Price improvement** is a fill better than the quoted bid or ask. Many retail option orders are routed to market makers or to exchange auctions that can fill inside the quote, in penny increments. If you buy the December 105 call at {{ usd(piFill) }} with the quote at {{ usd(c105.bid) }} by {{ usd(c105.ask) }}, you received {{ usd(improve) }} of price improvement, but still paid {{ usd(piSlip, 3) }} above the {{ usd(c105.mid, 3) }} mid.

```figure ladder
{ caption: `Buying the December 105 call at ${usd(piFill)}: ${usd(improve)} better than the ${usd(c105.ask)} ask (price improvement), but ${usd(piSlip, 3)} above the ${usd(c105.mid, 3)} mid (slippage). The broker reports the first; your cost is the second.`, alt: 'A price line across the December 105 call quote with bid, mid, fill and ask marked; the gap from fill to ask is shaded as price improvement and the gap from mid to fill as slippage.', min: c105.bid - 0.03, max: c105.ask + 0.03, fmt: 'usd', points: [{ x: c105.bid, label: 'Bid', tone: 'muted' }, { x: c105.mid, label: `Mid ${usd(c105.mid, 3)}`, tone: 'accent', hideValue: true }, { x: piFill, label: 'Fill', tone: 'call' }, { x: c105.ask, label: 'Ask', tone: 'muted' }], zones: [{ from: c105.mid, to: piFill, label: 'Slippage', tone: 'loss' }, { from: piFill, to: c105.ask, label: 'Improvement', tone: 'gain' }] }
```


Brokers advertise price improvement. Slippage against the mid is the more honest measure: it tells you what you paid to trade. Keep a record of both for your own trades; it is the only way to know whether your order handling is good.

:::rule Execution quality and fees (as of 2026)
- Brokers must seek the best execution reasonably available for customer orders (FINRA Rule 5310), and publish quarterly reports on where they route customer orders, including any payment for order flow they receive from market makers (SEC Rule 606).
- Beyond the broker's commission, option trades carry small per-trade charges that brokers typically pass through: an Options Regulatory Fee charged by the options exchanges per contract, an OCC clearing fee per contract, and on sales the SEC's Section 31 transaction fee (a rate on the dollar value sold, reset by the SEC at least once a year) and FINRA's Trading Activity Fee. Each is usually a few cents or less per contract; the rates change, and your trade confirmation lists the amounts actually charged.
- Commissions are set by each broker: some charge per contract, some per order, some nothing on the commission line. Some charge fees for exercise and assignment.
:::

```figure flow
{ caption: `Where a single-option order goes after you press send. Your broker must seek best execution and reports its routing every quarter. The order can rest on an exchange's book at your limit; go to a price-improvement auction, where market makers can fill it inside the quote in pennies (the ${usd(piFill)} fill on the December 105 call above); or go to a market maker that may pay the broker for the order flow, a payment the broker's quarterly report discloses.`, alt: 'Flowchart: you send a limit order; the broker routes it under its best-execution duty. Three destinations: an exchange order book, where it rests at your limit; a price-improvement auction, where it can fill inside the quote; a market maker that may pay for the order flow, disclosed in the broker report.', steps: [{ label: 'You send a limit order' }, { label: 'Broker routes it', sub: 'best-execution duty; quarterly routing report', tone: 'accent' }], branches: [{ label: 'Exchange order book', sub: 'rests at your limit until matched' }, { label: 'Price-improvement auction', sub: `may fill inside the quote, e.g. ${usd(piFill)}`, tone: 'accent' }, { label: 'Market maker', sub: 'may pay the broker for the order flow', tone: 'warn' }] }
```

## The real cost of a round trip

Add it all up before trading. A round trip means opening and later closing the position.

:::example Ten December 100 calls, in and out
You buy {{ int(n) }} ACME December 100 calls and later sell them. Assume the quote is unchanged at {{ usd(c100.bid) }} by {{ usd(c100.ask) }}, so you can see the costs on their own. For illustration, assume {{ usd(comm) }} commission per contract and {{ usd(fee) }} per contract of pass-through fees, on each side; check your broker's actual schedule.

With market orders (buy at the ask, sell at the bid):

| Cost | Amount |
|---|---|
| Bid-ask spread, both ways | {{ usd(spreadRT) }} |
| Commissions, {{ int(n * 2) }} contracts | {{ usd(commRT) }} |
| Fees, {{ int(n * 2) }} contracts | {{ usd(feeRT) }} |
| **Total** | **{{ usd(allIn) }}** |

That is {{ pct(allIn / premium) }} of the {{ usd(premium) }} position. With a delta of about {{ num(c100.delta) }}, ACME has to rise about {{ usd(beMove) }} just to pay for the round trip.

If both orders fill at the mid, the total falls to {{ usd(midRT) }}. The spread, not the commission, is the cost that matters, and order handling is the only way to cut it.
:::

```figure stack
{ caption: `The round trip on ${int(n)} December 100 calls: ${usd(allIn, 0)} with market orders, of which ${usd(spreadRT, 0)} is the bid-ask spread; filled at the mid, only the ${usd(midRT, 0)} of commissions and fees remains.`, alt: 'Two horizontal bars of round-trip cost: market orders, dominated by the bid-ask spread with small commissions and fees, and mid fills, with commissions and fees only.', fmt: 'usd0', labelWidth: 130, bars: [{ label: 'Market orders', parts: [{ label: 'Bid-ask spread', value: spreadRT, tone: 'accent' }, { label: 'Commissions', value: commRT, tone: 'warn' }, { label: 'Fees', value: feeRT, tone: 'muted' }] }, { label: 'Fills at the mid', parts: [{ label: 'Commissions', value: commRT, tone: 'warn' }, { label: 'Fees', value: feeRT, tone: 'muted' }] }] }
```


A spread doubles the legs, so it doubles commissions and crosses two bid-ask spreads each way. An iron condor has four legs, so a round trip is eight option executions. This is why multi-leg strategies on illiquid options can cost more to trade than they can reasonably earn, and why traders prefer to let spreads expire worthless, when that is safe, rather than pay to close them.

```figure compare
{ caption: `The round-trip cost of one lot of each structure with market orders, at this Lesson's December quotes and the assumed ${usd(comm)} commission and ${usd(fee)} fee per contract each way. Teal is the bid-ask spread paid opening at the asks and closing at the bids; grey is commissions and fees. One December 100 call: ${usd(costSingle[0] + costSingle[1], 0)}; the 100/105 call spread: ${usd(costVert[0] + costVert[1], 0)}; a 90/95/105/110 iron condor, eight executions: ${usd(costIC[0] + costIC[1], 0)}.`, alt: 'Grouped bars of round-trip cost for one call, one call spread and one iron condor: the bid-ask part and the commission part both grow with the number of legs.', fmt: 'usd', axisFmt: 'usd0', series: [{ name: 'Bid-ask, both ways', tone: 'accent' }, { name: 'Commissions and fees', tone: 'muted' }], groups: [{ label: 'One call (2 executions)', values: costSingle }, { label: 'Call spread (4)', values: costVert }, { label: 'Iron condor (8)', values: costIC }] }
```

The chain below highlights the two legs of the December 100/105 call spread. Read the bid and ask of each and work out the natural and mid prices yourself.

```tool chain
{ underlying: 'ACME', dte: 30, view: 'quote', highlight: [{ strike: 100, type: 'call' }, { strike: 105, type: 'call' }] }
```

:::key
Enter spreads as one complex order at a net limit price, starting near the mid; legging adds directional risk, and if you must leg, close the short leg first. Measure fills as slippage against the mid. A round trip's real cost is the bid-ask spread both ways plus commissions and small pass-through fees per contract; on most trades the spread is the largest part, so limit orders near the mid save more than any commission discount.
:::

```quiz
- q: >-
    The December 100 call is {{ usd(c100.bid) }} by {{ usd(c100.ask) }} and the December 105 call is {{ usd(c105.bid) }} by {{ usd(c105.ask) }}. What is the natural debit for the 100/105 call spread?
  choices:
    - >-
      {{ usd(natural) }}
    - >-
      {{ usd(midDebit, 3) }}
    - >-
      {{ usd(c100.ask - c105.ask) }}
  answer: 0
  explain: >-
    The natural price crosses both spreads: pay the ask on the call you buy ({{ usd(c100.ask) }}) and receive the bid on the call you sell ({{ usd(c105.bid) }}), a {{ usd(natural) }} debit. {{ usd(midDebit, 3) }} is the mid, where you would start your limit order. Using the ask on the leg you sell assumes you receive more than anyone is bidding.
- q: >-
    You buy the December 100 call at {{ usd(c100.ask) }} and plan to sell the 105 call next. ACME drops to $99 and the 105 call is bid {{ usd(c105at99.bid) }}. What has legging cost you compared with a single order at {{ usd(limit) }}?
  choices:
    - >-
      Nothing; the spread is the same
    - >-
      {{ usd(legCost) }} per spread
    - >-
      {{ usd(c105.bid * 100) }} per spread
  answer: 1
  explain: >-
    Completing now gives a net debit of {{ usd(legged) }}, {{ usd(legCost) }} worse per spread than the single order. The strikes are the same, but the price is not: the move between the legs is a directional bet you did not intend. {{ usd(c105.bid * 100) }} is the 105 call's original bid value, not the cost of legging.
- q: >-
    You buy the December 105 call at {{ usd(piFill) }} while it is quoted {{ usd(c105.bid) }} by {{ usd(c105.ask) }}. Your confirmation says you received price improvement. What was your slippage against the mid?
  choices:
    - >-
      None, because you were price-improved
    - >-
      {{ usd(piSlip, 3) }} per share
    - >-
      {{ usd(improve) }} per share
  answer: 1
  explain: >-
    Price improvement is measured against the ask: {{ usd(improve) }} better. Slippage is measured against the mid of {{ usd(c105.mid, 3) }}, and you still paid {{ usd(piSlip, 3) }} above it. Price improvement and zero slippage are not the same thing.
- q: >-
    In the round-trip example, which part of the {{ usd(allIn) }} total could you most reduce?
  choices:
    - >-
      The commissions, by switching brokers
    - >-
      The {{ usd(spreadRT) }} paid crossing the bid-ask spread, by using limit orders near the mid
    - >-
      The regulatory fees, by trading fewer contracts at a time
  answer: 1
  explain: >-
    The bid-ask spread is {{ usd(spreadRT) }} of the {{ usd(allIn) }}; filling at or near the mid both ways cuts the total to about {{ usd(midRT) }}. Commissions here total {{ usd(commRT) }}, so even a free broker saves far less. Regulatory fees are charged per contract and do not shrink by splitting orders.
```
