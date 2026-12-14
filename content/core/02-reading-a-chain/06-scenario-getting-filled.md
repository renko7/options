---
title: "Scenario: from chain to fill"
summary: Choose a contract from a real-looking chain, price and work the opening order, and close the position without giving away the spread.
kind: scenario
---

```calc
const q = chain(ACME, { dte: 30 });
const row = (k) => q.rows.find((r) => r.strike === k);
const m = (x) => usd(x, Math.abs(x * 100 - Math.round(x * 100)) < 1e-6 ? 2 : 3);
const spr = (o) => (o.ask - o.bid) / o.mid;
const c105 = row(105).call;
const c120 = row(120).call;
const w105 = chain(ACME, { dte: 9 }).rows.find((r) => r.strike === 105).call;
const j105 = chain(ACME, { dte: 58 }).rows.find((r) => r.strike === 105).call;
const n = 5;
const start = Math.floor(c105.mid * 100) / 100;
const fill = Number((start + 0.02).toFixed(2));
const moved = chain(ACME, { dte: 30, spot: 100.2 }).rows.find((r) => r.strike === 105).call;
// two weeks later
const ex = chain(ACME, { dte: 16, spot: 104 }).rows.find((r) => r.strike === 105).call;
const exitPx = Number((Math.ceil(ex.mid * 100) / 100 - 0.01).toFixed(2));
const lastPx = Number((ex.ask + 0.35).toFixed(2));
const pnl = (px) => (px - fill) * 100 * n;
const md = (iso) => longDate(iso).replace(/, \d{4}$/, '');
const legs = [{ kind: 'call', qty: n, strike: 105, premium: fill, dte: 30, iv: c105.iv }];
```

You know how to read every column of the chain. This Scenario puts it to work on one trade, from choosing the contract to closing it.

```figure timeline
{ caption: `Your view runs two to three weeks from today. The weekly expires on ${md(expiryDate(9))}, inside that window; the December and January monthlies, on ${md(expiryDate(30))} and ${md(expiryDate(58))}, outlast it.`, alt: `Timeline from ${md(TODAY)} to ${md(expiryDate(58))} with a bracket over the next three weeks for your view, and the ${md(expiryDate(9))}, ${md(expiryDate(30))} and ${md(expiryDate(58))} expirations marked.`, start: TODAY, end: expiryDate(58), spans: [{ from: TODAY, to: expiryDate(21), label: 'Your view: 2–3 weeks' }], events: [{ date: expiryDate(30), label: 'December expires', tone: 'accent' }, { date: TODAY, label: 'Today', tone: 'muted' }, { date: expiryDate(58), label: 'January expires', tone: 'accent' }, { date: expiryDate(9), label: 'Weekly expires', tone: 'warn' }] }
```

```scenario
setup: >-
  It is {{ longDate(TODAY) }} and ACME is at $100. You expect a rise over the next two to three weeks and want exposure to about 500 shares through calls. You have looked at three expirations: the November 27 weekly (9 days), the December monthly (30 days) and the January monthly (58 days).
steps:
  - prompt: >-
      Which contract do you choose? The quotes are: November 27 105 call {{ usd(w105.bid) }} / {{ usd(w105.ask) }}; December 105 call {{ usd(c105.bid) }} / {{ usd(c105.ask) }} (open interest {{ int(c105.oi) }}); December 120 call {{ usd(c120.bid) }} / {{ usd(c120.ask) }} (open interest {{ int(c120.oi) }}); January 105 call {{ usd(j105.bid) }} / {{ usd(j105.ask) }}.
    choices:
      - text: >-
          Five November 27 105 calls; they are the cheapest way to get the move
        grade: poor
        feedback: >-
          They are cheap because they expire in 9 days, well before the two to three weeks your view needs. ACME would have to rise more than $5 by next Friday for them to be worth anything at expiration. A correct view on the wrong timetable loses the whole premium.
      - text: >-
          Five December 105 calls
        grade: best
        feedback: >-
          The expiration covers your horizon with room to spare, the strike is near the money, the spread is {{ pct(spr(c105)) }} of the mid, and open interest is deep. This contract expresses the view and can be traded in and out at fair prices.
      - text: >-
          Five December 120 calls, for maximum leverage
        grade: poor
        feedback: >-
          The spread is {{ pct(spr(c120), 0) }} of the mid: buying at the ask and selling at the bid would cost more than the option is worth. With open interest of {{ int(c120.oi) }}, there may be nobody to sell to later. ACME also needs to rise more than 20% in a month for these to pay at expiration.
      - text: >-
          Five January 105 calls
        grade: acceptable
        feedback: >-
          A reasonable choice: more time, a liquid monthly series and a fair spread. You pay more, {{ usd(j105.ask * 100 * n) }} at the ask against {{ usd(c105.ask * 100 * n) }} for December, for four extra weeks your view does not strictly need. Some traders would choose it precisely for that cushion.
  - prompt: >-
      You choose five December 105 calls, bid {{ usd(c105.bid) }}, ask {{ usd(c105.ask) }}, mid {{ m(c105.mid) }}. How do you enter the order?
    choices:
      - text: >-
          A market order to buy 5
        grade: poor
        feedback: >-
          You will pay at least the ask, {{ usd(c105.ask) }}, and more if the quote moves before the order arrives. That hands over half the spread, {{ usd((c105.ask - c105.mid) * 100 * n) }} on five contracts, before the trade has started.
      - text: >-
          A limit order at {{ usd(start) }}, just under the mid, with a plan to step up a cent or two at a time to a maximum of {{ usd(c105.ask - 0.02) }}
        grade: best
        feedback: >-
          This is how to work an order. Start near the mid, move toward the ask in small steps with a pause between them, and stop at a maximum decided in advance. In a contract this liquid, a fill within a cent or two of the mid is common.
      - text: >-
          A limit order at the ask, {{ usd(c105.ask) }}
        grade: acceptable
        feedback: >-
          You will almost certainly be filled and you are protected from a sudden jump in the quote, so this is far better than a market order. But you give away {{ usd((c105.ask - c105.mid) * 100 * n) }} of spread that a little patience would usually save.
      - text: >-
          A limit order at $1.20, well under the bid, and wait
        grade: poor
        feedback: >-
          Nobody will sell at $1.20 while the bid is {{ usd(c105.bid) }} unless ACME falls, which is the opposite of what you expect. The order will most likely sit unfilled while the move you wanted happens without you.
  - prompt: >-
      Your order is resting at {{ usd(fill) }} after two steps, unfilled. ACME ticks up to $100.20, and the call is now bid {{ usd(moved.bid) }}, ask {{ usd(moved.ask) }}, mid {{ m(moved.mid) }}. Your maximum was {{ usd(c105.ask - 0.02) }}.
    choices:
      - text: >-
          Change to a market order before it runs away
        grade: poor
        feedback: >-
          A market order now fills at {{ usd(moved.ask) }} or worse, {{ usd((moved.ask - fill) * 100 * n) }} more than your resting price on five contracts. Chasing with market orders is how spreads are paid in full.
      - text: >-
          Re-anchor: the new mid is above your maximum, so decide deliberately whether the trade still makes sense at around {{ m(moved.mid) }}, and either reprice there or let it go
        grade: best
        feedback: >-
          The whole market for the option moved with the stock. Your old limit is now near the bid and unlikely to fill, and stepping up from it a cent at a time is pointless. Either the view justifies paying around the new mid, in which case you reprice there knowingly, or it does not, and you cancel.
      - text: >-
          Leave the order where it is
        grade: acceptable
        feedback: >-
          It costs nothing to wait, and if ACME slips back you may well be filled. But you are now bidding near the bid of a market that has moved away from you, so if ACME keeps rising you will miss the trade without having decided to.
  - prompt: >-
      As it happened, ACME dipped back to $100 a few minutes later and your order filled at {{ usd(fill) }}, so you are long five December 105 calls at that price. Two weeks later ACME is at $104, with 16 days left. The calls are bid {{ usd(ex.bid) }}, ask {{ usd(ex.ask) }}, mid {{ m(ex.mid) }}. The chain shows "last {{ usd(lastPx) }}" from a trade yesterday afternoon, when ACME was higher. You want to take the profit.
    choices:
      - text: >-
          Sell to close with a limit order at the last price, {{ usd(lastPx) }}
        grade: poor
        feedback: >-
          The last price is yesterday's trade, made when ACME was higher. It is above today's ask, so nobody will buy from you there. Price against the live bid and ask, not the last trade.
      - text: >-
          Sell to close with a limit at {{ usd(exitPx) }}, near the mid, stepping down toward the bid if needed
        grade: best
        feedback: >-
          Filled at {{ usd(exitPx) }}, you make ({{ usd(exitPx) }} − {{ usd(fill) }}) × 100 × 5 = {{ signedUsd(pnl(exitPx)) }}. Many traders work the entry carefully and then leave money on the table on the exit; working both saves the spread twice.
      - text: >-
          Sell to close at market
        grade: poor
        feedback: >-
          A market order names no price. In this quiet market it would probably fill at the bid, {{ usd(ex.bid) }}, for a profit of {{ signedUsd(pnl(ex.bid)) }}, already {{ usd(pnl(exitPx) - pnl(ex.bid)) }} less than a fill near the mid; if the quote moves or thins before the order arrives, it fills lower still. Even when you need out fast, a limit order to sell at the bid (or a tick through it) gets out just as fast without handing the market an unknown price.
wrap: >-
  Reading a chain is about turning a view into a specific contract and a fair price. Choose an expiration that fits your timetable, a strike near the money, and a contract with a tight spread and real open interest. Then trade only with limit orders: start near the mid, step in small increments, re-anchor when the stock moves, and treat the last price as history. The spread you save on the way in and on the way out is real money on every trade you make.
```

```figure compare
{ caption: `The first decision's four contracts, five of each, in dollars. The blue bar is what five cost at the ask; the red bar is what an immediate round trip would lose to the spread. The weekly and the December 120 look cheap, but the weekly expires in 9 days, inside your 2-to-3-week view, and the 120's spread swallows ${pct((c120.ask - c120.bid) / c120.ask, 0)} of its price. The December and January 105 calls lose only a small slice of a larger cost.`, alt: `Paired bars for five contracts of each choice: cost at the ask and loss to the spread on a round trip, for the November 27 105 call, the December 105 call, the December 120 call and the January 105 call.`, fmt: 'usd0', axisFmt: 'usd0', series: [{ name: 'Five contracts at the ask', tone: 'call' }, { name: 'Lost to the spread on a round trip', tone: 'loss' }], groups: [{ label: 'Nov 27 105 (9 d)', o: w105 }, { label: 'Dec 105 (30 d)', o: c105 }, { label: 'Dec 120 (30 d)', o: c120 }, { label: 'Jan 105 (58 d)', o: j105 }].map((x) => ({ label: x.label, values: [x.o.ask * 100 * n, (x.o.ask - x.o.bid) * 100 * n] })) }
```

```figure flow
{ caption: `The second decision: four ways to enter the order for five December 105 calls, quoted ${usd(c105.bid)} / ${usd(c105.ask)} with a ${m(c105.mid)} mid. The box on the left is the quote; each box on the right is one order and what it costs on five contracts. A market order or a limit at the ask both pay at least ${usd(c105.ask * 100 * n)}, giving away ${usd((c105.ask - c105.mid) * 100 * n)} of spread; working a limit up from ${usd(start)} filled, in the end, at ${usd(fill)} for ${usd(fill * 100 * n)}; a $1.20 bid sits under the market and does not fill.`, alt: `Flowchart: the December 105 call quoted ${usd(c105.bid)} bid, ${usd(c105.ask)} ask forks into four orders: market, pays ${usd(c105.ask)} or more; limit at the ask, pays ${usd(c105.ask)}; limit worked up from ${usd(start)} to at most ${usd(c105.ask - 0.02)}, filled at ${usd(fill)}; limit at $1.20, no fill.`, steps: [{ label: 'Buy 5 Dec 105 calls', sub: `bid ${usd(c105.bid)} · mid ${m(c105.mid)} · ask ${usd(c105.ask)}` }], branches: [{ label: 'Market order', sub: `${usd(c105.ask)} or worse: ≥ ${usd(c105.ask * 100 * n, 0)}, ${usd((c105.ask - c105.mid) * 100 * n)} over the mid`, tone: 'warn', edge: 'poor' }, { label: `Limit at the ask, ${usd(c105.ask)}`, sub: `fills: ${usd(c105.ask * 100 * n, 0)}, ${usd((c105.ask - c105.mid) * 100 * n)} over the mid`, edge: 'acceptable' }, { label: `Limit ${usd(start)}, step up to ${usd(c105.ask - 0.02)}`, sub: `filled at ${usd(fill)}: ${usd(fill * 100 * n, 0)}`, tone: 'accent', edge: 'best' }, { label: 'Limit at $1.20', sub: `${usd(c105.bid - 1.20)} under the bid: no fill`, tone: 'muted', edge: 'poor' }] }
```

```figure ladder
{ caption: `The third decision on a price line. Your limit sits at ${usd(fill)} and your maximum at ${usd(c105.ask - 0.02)}. After ACME ticks to $100.20 the shaded band is the new quote, ${usd(moved.bid)} bid to ${usd(moved.ask)} ask: your order is now down at its bid, and the new mid, ${m(moved.mid)}, is above your maximum. That is the moment to decide, not to chase.`, alt: `Price line: your limit ${usd(fill)}, your maximum ${usd(c105.ask - 0.02)}, and the new quote from ${usd(moved.bid)} to ${usd(moved.ask)} with its mid ${m(moved.mid)} above the maximum.`, min: moved.bid - 0.03, max: moved.ask + 0.03, fmt: 'usd', points: [{ x: moved.bid, label: 'New bid', tone: 's4' }, { x: fill, label: 'Limit', tone: 'accent' }, { x: c105.ask - 0.02, label: 'Max', tone: 'warn' }, { x: moved.mid, label: 'New mid', tone: 'ink' }, { x: moved.ask, label: 'New ask', tone: 'ink' }], zones: [{ from: moved.bid, to: moved.ask, label: 'Quote after ACME ticks to $100.20', tone: 'neutral' }] }
```

```figure payoff
{ caption: `The last decision on the position's chart. Solid is the P&L of the five December 105 calls bought at ${usd(fill)} if held to expiration; dashed is their P&L with 16 days left, if sold at fair value. With ACME at $104, selling near the mid at ${usd(exitPx)} makes ${signedUsd(pnl(exitPx), 0)}, close to the dashed curve. Dumping them at the ${usd(ex.bid)} bid would make ${signedUsd(pnl(ex.bid), 0)}, ${usd(pnl(exitPx) - pnl(ex.bid), 0)} less; the stale ${usd(lastPx)} last price is not on offer at all.`, alt: `Payoff of five long December 105 calls at expiration and with 16 days left, with the two exits at ACME $104 marked.`, legs, range: [98, 110], today: 14, todayLabel: '16 days left', spot: 104, breakevens: false, dots: [{ x: 104, y: pnl(exitPx), label: `Sold at ${usd(exitPx)}: ${signedUsd(pnl(exitPx), 0)}`, tone: 'gain', below: false, anchor: 'end' }, { x: 104, y: pnl(ex.bid), label: `At the bid ${usd(ex.bid)}: ${signedUsd(pnl(ex.bid), 0)}`, tone: 'warn', below: true, anchor: 'start', dx: 6 }] }
```
