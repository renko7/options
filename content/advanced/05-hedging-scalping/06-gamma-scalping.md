---
title: Gamma scalping in practice
summary: Run a long-gamma position by re-hedging around the stock's moves, choose a hedging rule for choppy and trending markets, and handle the short-gamma mirror, expiration-week gamma, pin risk and gaps.
builds_on: [advanced-05-gamma-rent, advanced-05-discrete-hedging, core-07-expiration-day]
---

```calc
const env = { r: RATE, q: ACME.q };
const row = chain(ACME, { dte: 30 }).rows.find((x) => x.strike === 100);
const iv = row.call.iv;
const n = 1000; // 10 straddles
const val = (S, d) => ['call', 'put'].reduce((a, type) => a + n * bs.price({ S, K: 100, T: (30 - d) / 365, r: RATE, q: ACME.q, sigma: iv, type }), 0);
const dlt = (S, d) => ['call', 'put'].reduce((a, type) => a + n * bs.greeks({ S, K: 100, T: (30 - d) / 365, r: RATE, q: ACME.q, sigma: iv, type }).delta, 0);
const gam = (S, d) => n * 2 * bs.greeks({ S, K: 100, T: (30 - d) / 365, r: RATE, q: ACME.q, sigma: iv, type: 'call' }).gamma;
// re-hedge whenever ACME has moved X dollars from the last hedge (X = 0: at every point)
const scalp = (path, X, sign = 1) => {
  const [d0, S0] = path[0];
  let sh = -Math.round(sign * dlt(S0, d0)), cash = -sign * val(S0, d0) - sh * S0, last = S0;
  const log = [{ d: d0, S: S0, trade: sh, sh }];
  for (let i = 1; i < path.length - 1; i++) {
    const [d, S] = path[i];
    if (Math.abs(S - last) >= X - 1e-9) { const tg = -Math.round(sign * dlt(S, d)); const tr = tg - sh; cash -= tr * S; sh = tg; last = S; log.push({ d, S, trade: tr, sh }); }
  }
  const [dE, SE] = path[path.length - 1];
  const stockPnl = cash + sign * val(S0, d0) + sh * SE;
  return { pnl: cash + sh * SE + sign * val(SE, dE), log, stockPnl, optPnl: sign * (val(SE, dE) - val(S0, d0)) };
};
const scalpPath = [100, 101.5, 100, 98.5, 100, 101.5, 103, 101.5, 100].map((S, i) => [i * 0.25, S]);
const L = scalp(scalpPath, 0), Sh = scalp(scalpPath, 0, -1);
const g0 = gam(100, 0);
const leg = 0.5 * g0 * 1.5 * 1.5;
const rent2 = val(100, 2) - val(100, 0);
const logRows = L.log.map((x) => `| ${x.d === 0 ? 'Start' : `Day ${num(x.d, 2)}`} | ${usd(x.S)} | ${x.trade < 0 ? `sell ${int(-x.trade)}` : `buy ${int(x.trade)}`} | ${int(x.sh)} |`).join('\n');
const place = [{ below: true, anchor: 'start' }, {}, { anchor: 'start' }, { below: true }, { anchor: 'end' }, { anchor: 'end' }, {}, { anchor: 'start' }];
const sells = L.log.slice(1).filter((x) => x.trade < 0), buys = L.log.filter((x) => x.trade > 0);
const avgSell = sells.reduce((a, x) => a - x.trade * x.S, 0) / sells.reduce((a, x) => a - x.trade, 0);
const avgBuy = buys.reduce((a, x) => a + x.trade * x.S, 0) / buys.reduce((a, x) => a + x.trade, 0);
// chop versus trend over one day, tight and loose hedging rules
const K = 48;
const chop = Array.from({ length: K + 1 }, (_, i) => [i / K, 100 + 1.2 * Math.sin(2 * Math.PI * 3 * i / K)]);
const trend = Array.from({ length: K + 1 }, (_, i) => [i / K, 100 + 4 * i / K]);
const cT = scalp(chop, 0.5).pnl, cL = scalp(chop, 2).pnl, tT = scalp(trend, 0.5).pnl, tL = scalp(trend, 2).pnl;
const theta1 = val(100, 1) - val(100, 0);
// expiration: deltas of 10 expiring straddles
const sdl = (S, hours) => ['call', 'put'].reduce((a, type) => a + n * bs.greeks({ S, K: 100, T: hours / 24 / 365, r: RATE, q: ACME.q, sigma: 0.30, type }).delta, 0);
const eGrid = Array.from({ length: 81 }, (_, i) => 98 + i * 0.05);
const gExp = 2 * n * bs.greeks({ S: 100, K: 100, T: 2 / 24 / 365, r: RATE, q: ACME.q, sigma: 0.30, type: 'call' }).gamma;
const swing = sdl(100.25, 2) - sdl(99.75, 2);
const wkd = 0.30 * 100 / Math.sqrt(252);
// gaps: 10 hedged straddles, ACME opens 8% lower
const legs = [{ kind: 'call', qty: 10, strike: 100, premium: row.call.theo, dte: 30, iv }, { kind: 'put', qty: 10, strike: 100, premium: row.put.theo, dte: 30, iv }];
const pg = payoff.positionGreeks(legs, 100, 0, env);
const hedgedLegs = [...legs, { kind: 'stock', qty: -Math.round(pg.delta), price: 100 }];
const gapFlat = payoff.pnlAt(hedgedLegs, 92, 1, env);
const gapVol = payoff.pnlAt(hedgedLegs, 92, 1, { ...env, ivShift: 0.05 });
const gapEst = 0.5 * pg.gamma * 64 + pg.theta;
const gap0 = payoff.pnlAt(hedgedLegs, 92, 0, env);
const gapGamma = 0.5 * pg.gamma * 64 - gap0, gapTime = gapFlat - gap0 - pg.theta;
const daysRent = gapFlat / -pg.theta;
const pgAfter = payoff.positionGreeks(legs, 92, 1, env);
const gapCurve = Array.from({ length: 49 }, (_, i) => -12 + i * 0.5).map((m) => [m / 100, payoff.pnlAt(hedgedLegs, 100 * (1 + m / 100), 1, env)]);
```

The previous Lessons treated delta hedging as a calculation. A trader running a long-gamma position experiences it as a sequence of trades: sell some shares after a rally, buy them back after a dip, and watch whether those trades pay the day's theta. This is [[gamma scalping]]. This Lesson walks through the trading log, the choice of hedging rule, the short-gamma mirror, and the three situations where hedging gets hard: the last days before expiration, a stock pinned at a strike, and a gap.

## The scalping log

:::example Two busy days on 10 straddles
You own 10 ACME December 100 straddles at {{ pct(iv, 0) }}, gamma {{ num(g0, 1) }} shares per $1, delta-hedged at $100. Your rule: re-hedge to neutral each time ACME has moved $1.50 from your last hedge, close to the day's [[break-even move]]. Over the next two days ACME swings between $98.50 and $103:

| When | ACME | Hedge trade | Shares held after |
|---|---|---|---|
{{ logRows }}

Every sale is after a rise and every purchase after a fall. You sold {{ int(sells.reduce((a, x) => a - x.trade, 0)) }} shares at an average of {{ usd(avgSell) }} and bought {{ int(buys.reduce((a, x) => a + x.trade, 0)) }} at an average of {{ usd(avgBuy) }}. At the end, with ACME back at $100:

- the shares (all the hedge trades, marked at $100) made **{{ signedUsd(L.stockPnl) }}**;
- the straddles, two days older at the same price, lost **{{ usd(-L.optPnl) }}**: two days of rent;
- net: **{{ signedUsd(L.pnl) }}**.
:::

Each $1.50 leg earned about \(\tfrac12\Gamma\,(1.50)^2\) = {{ usd(leg) }} of gamma, and there were eight legs. The hedge trades are how that gamma becomes cash: without them, ACME finishing at $100 would leave the straddles worth exactly what time decay left of them, and the swings in between would have earned nothing.

```figure line
{ caption: `The two days of trading. Each dot is a hedge: shares sold after rises, bought after falls. The trades made ${signedUsd(L.stockPnl, 0)}, against ${usd(-L.optPnl, 0)} of decay on the straddles.`, alt: 'ACME price path over two days zigzagging between 98.50 and 103, with dots at each hedge labelled with the number of shares sold or bought.', x: { min: 0, max: 2, fmt: 'num', label: 'Days' }, y: { fmt: 'strike', label: 'ACME', min: 97.5, max: 104.5 }, series: [{ name: 'ACME', tone: 'ink', points: scalpPath }], dots: L.log.map((x, i) => ({ x: x.d, y: x.S, label: x.trade < 0 ? `sell ${int(-x.trade)}` : `buy ${int(x.trade)}`, tone: x.trade < 0 ? 's4' : 's3', ...place[i] })) }
```

```figure compare
{ caption: `Where the ${signedUsd(L.pnl, 0)} came from: the hedge trades earned ${signedUsd(L.stockPnl, 0)} and two days of decay on the straddles cost ${usd(-L.optPnl, 0)}.`, alt: 'Three bars: a positive bar for the share trades, a negative bar for the straddles, and the net.', series: [{ name: 'Long gamma', tone: 'accent' }], groups: [{ label: 'Hedge trades', values: [L.stockPnl] }, { label: 'Straddles', values: [L.optPnl] }, { label: 'Net', values: [L.pnl] }] }
```

## The hedging rule is a view on the path

The [Hedge frequency](#advanced-05-discrete-hedging) Lesson showed that, on average, the hedging rule changes only the noise, not the expected P&L. That holds when the stock's moves are independent from one interval to the next. Real intraday prices are not always like that. Some days the stock oscillates around a level (mean reversion, often around a strike with large [[open interest]]); other days it trends. The hedging rule decides which of those days you profit from.

- A **tight rule** re-hedges after small moves. In a choppy market it scalps every swing. In a trend it re-hedges over and over in the same direction, collecting small legs of gamma, and gives up the large gain the full move would have earned.
- A **loose rule** waits for a large move. In a trend it lets the delta run and captures most of \(\tfrac12\Gamma\,\delta S^2\) on the whole move. In chop it never trades, the swings come and go, and it earns nothing while paying the rent.

:::example One day, two paths, two rules
Take the same 10 straddles through two one-day paths. The choppy one swings $1.20 either side of $100 three times and closes at $100. The trending one rises steadily to $104. Hedge each with a tight rule (re-hedge every $0.50) and a loose one (every $2.00):

| | Tight ($0.50) | Loose ($2.00) |
|---|---|---|
| Choppy day | {{ signedUsd(cT) }} | {{ signedUsd(cL) }} |
| Trending day | {{ signedUsd(tT) }} | {{ signedUsd(tL) }} |

The day's rent is {{ usd(-theta1) }}. On the choppy day the loose rule never trades and simply pays it; the tight rule scalps the swings. On the trending day the tight rule turns a $4 move into eight $0.50 legs worth far less than one $4 move, while the loose rule keeps most of it.
:::

```figure compare
{ caption: `The best rule depends on the path. Tight hedging made ${signedUsd(cT, 0)} on the choppy day and ${signedUsd(tT, 0)} on the trending one; loose hedging made ${signedUsd(cL, 0)} and ${signedUsd(tL, 0)}.`, alt: 'Grouped bars for a choppy and a trending day: tight hedging wins on the choppy day, loose hedging wins on the trending day.', series: [{ name: 'Tight rule ($0.50)', tone: 's3' }, { name: 'Loose rule ($2.00)', tone: 's4' }], groups: [{ label: 'Choppy day', values: [cT, cL] }, { label: 'Trending day', values: [tT, tL] }] }
```

Experienced scalpers set the rule from what they expect of the stock's intraday behaviour, and many mix them: a band of about one break-even move, plus a forced re-hedge at the close so the overnight risk starts flat. The choice changes the P&L of a given day a lot, and the average over many days much less.

## The short-gamma mirror

A trader who *sold* the 10 straddles and hedges them follows the same rule and makes the opposite trades: buys after rises, sells after falls. Over the same two busy days the hedge trades lost {{ usd(-Sh.stockPnl) }}, the straddles' decay earned {{ usd(Sh.optPnl) }}, and the net was {{ signedUsd(Sh.pnl) }}, exactly the mirror of the long side.

The short-gamma trader's problem is that every hedge locks in a loss. Their natural response is to hedge less: in chop, a loose rule lets the swings cancel and keeps the theta. The cost of that habit arrives on trending days and on gaps, where an unhedged short-gamma position loses \(\tfrac12|\Gamma|\,\delta S^2\) on the whole move. Short-gamma books are run with explicit limits on how much delta they may carry between hedges for this reason.

:::warning Hedging a short-gamma position after a big move
After a sharp rally a short-gamma book is short delta and the hedge means buying at the high. It is tempting to wait for a pullback. That is a directional bet with a position that loses faster the further the stock goes. Waiting saves money on the days the stock reverses and can cost many days of theta on the days it does not; the rule exists so that the decision is not made under pressure.
:::

## Expiration week

At the money, gamma grows like \(1/\sqrt{T}\), so in the last days it becomes enormous. With two hours left, 10 at-the-money ACME straddles at 30% have a gamma of {{ num(gExp, 0) }} shares per $1: a move from $99.75 to $100.25 swings their delta by {{ int(swing) }} shares. A delta hedge on that position is stale within minutes, and each re-hedge is a large trade.

```figure line
{ caption: `Delta of 10 expiring ACME 100 straddles. With a day left it moves smoothly; with two hours left it swings by ${int(swing)} shares between $99.75 and $100.25.`, alt: 'Two S-shaped curves of position delta in shares against the ACME price from 98 to 102: a gentle one for one day left and a nearly vertical one for two hours left.', x: { min: 98, max: 102, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'num0', label: 'Delta, shares' }, series: [{ name: 'One day left', tone: 's4', points: eGrid.map((S) => [S, sdl(S, 24)]) }, { name: 'Two hours left', tone: 'accent', points: eGrid.map((S) => [S, sdl(S, 2)]) }], marks: [{ x: 100, label: 'Strike' }] }
```

Long-gamma traders like this: the rent per day is high, but so is the scalping, and on the last day a stock that wanders back and forth across the strike pays well. Short-gamma traders reduce size into the final days, because the dollars at stake on one move can exceed a month of the theta they collected.

## Pin risk

On the final afternoon the question changes from "how many shares?" to "will I own shares on Monday at all?" If ACME closes within a few cents of $100 on expiration Friday, nobody knows which options will be exercised: holders can decide until the cut-off, after the close, and after-hours news can move the stock. This is [[pin risk]], introduced in [Exercise, assignment and expiration](#core-07).

:::rule Exercise at expiration (as of 2026)
Under OCC Rule 805, expiring equity options in the money by $0.01 or more at the close are exercised automatically unless the holder instructs otherwise ([[exercise by exception]]). Under FINRA Rule 2360, holders may submit exercise or do-not-exercise instructions until 5:30 p.m. ET on expiration day (90 minutes after an early close); brokers may set earlier cut-offs. Writers learn of assignments the next business day.
:::

For a hedged position at a pinned strike, the hedge is wrong whichever way it goes. Suppose you are long 10 expiring 100 straddles, flat in delta, and ACME closes at $100.02. The calls are a penny in the money and are exercised automatically: you own 1,000 shares on Monday. Had ACME closed at $99.98, the puts would have been exercised instead and you would be short 1,000 shares. Either way the weekend's move, about {{ usd(wkd) }} per share for a one-standard-deviation trading day at 30%, now applies to 1,000 shares: {{ usd(1000 * wkd, 0) }} of risk that did not exist an hour earlier.

```figure flow
{ caption: `A flat hedge at a pinned strike becomes 1,000 shares long or short by Monday, worth about ${usd(1000 * wkd, 0)} for a one-standard-deviation day.`, alt: 'Flow: 10 straddles flat in delta at 3:55 pm; ACME closes at 100.02 or 99.98; calls or puts exercised; Monday long or short 1,000 shares.', steps: [{ label: 'Flat in delta at 3:55 p.m.', sub: '10 expiring straddles' }, { label: 'ACME closes at $100.02', sub: 'or $99.98', tone: 'warn' }, { label: 'Calls exercised', sub: 'or puts exercised' }, { label: 'Monday: long 1,000 shares', sub: 'or short 1,000', tone: 'loss' }], perRow: 4 }
```

The holder at least controls the decision until the cut-off; the writer does not. The usual practice for both is the same: close or roll positions with strikes near the stock price before the last half hour, rather than hedge them into the close. If you do hold through, decide in advance what you will do with each in-the-money long at each closing price, and size the weekend exposure as a stock position, because that is what it will be.

## Gaps

Delta hedging needs the stock to trade through the prices in between. A gap skips them: ACME closes at $100 and opens at $92 after news, and the hedge cannot be adjusted on the way. The whole move lands on the position at once, at the gamma and vega it had at the close.

:::example An 8% gap down
Your 10 straddles are hedged with {{ int(Math.round(pg.delta)) }} shares sold short at $100, theta {{ signedUsd(pg.theta) }} a day. ACME opens at $92 the next morning.

- With implied volatility unchanged, the position is up {{ usd(gapFlat) }}. The one-step estimate \(\tfrac12\Gamma\,\delta S^2 + \Theta\) = \(\tfrac12 \times {{ num(pg.gamma, 1) }} \times 8^2\) − {{ usd(-pg.theta) }} = {{ signedUsd(gapEst) }} overstates it by {{ usd(gapEst - gapFlat) }}. The overstatement comes from gamma shrinking as ACME moves away from the strike, which alone is worth {{ usd(gapGamma) }}; theta and carry, which the estimate takes at their values at $100, give back {{ usd(gapTime) }} of it once measured at $92. Reprice for moves this large.
- Implied volatility usually rises on a gap down. With it 5 points higher, the position is up {{ usd(gapVol) }}.
- That gain is about {{ num(daysRent, 0) }} days of the position's rent, earned overnight.

The short-gamma trader who sold the same straddles has the mirror: down {{ usd(gapFlat) }} at unchanged volatility and {{ usd(gapVol) }} with it 5 points higher, and nothing they could have done between the close and the open would have changed that.
:::

```figure line
{ caption: `The hedged long straddles one day later, against an overnight gap. An 8% gap down earns ${signedUsd(gapFlat, 0)}, about ${num(daysRent, 0)} days of rent; the short side loses the same.`, alt: 'U-shaped curve of hedged P&L against the overnight percentage gap from minus 12% to plus 12%, slightly negative at zero and rising steeply in both directions.', x: { min: -0.12, max: 0.12, fmt: 'pct', label: 'Overnight gap' }, y: { fmt: 'usd0', zero: true, label: 'P&L, long 10 straddles hedged' }, series: [{ name: 'Long, hedged', tone: 'accent', points: gapCurve }], dots: [{ x: -0.08, y: gapFlat, label: `−8%: ${signedUsd(gapFlat, 0)}`, tone: 'gain', anchor: 'start' }] }
```

After the gap the position is different. At $92 the straddles' gamma has fallen to {{ num(pgAfter.gamma, 1) }} shares per $1 from {{ num(pg.gamma, 1) }}, so both the rent and the scalping opportunity are smaller, and the position is now mostly a put. Gamma traders typically re-hedge at the open and then decide whether to keep the old strike or roll to a new at-the-money straddle, which restores the gamma at the cost of trading the options' bid-ask spread.

:::practice Stops do not protect a short-gamma hedge
A stop order on the hedge (buy shares if ACME trades above some level) is triggered only when ACME trades there. On a gap it fills at the opening price, beyond the stop, and the loss is the gap's. Short-gamma books control gap risk with size, with long options bought further out of the money as protection, and with limits on exposure into known events, not with stops.
:::

## Try it

The simulator starts on the short call, hedged daily, with implied and realized volatility equal: the 200 paths centre on zero, roughly half winners and half losers, because the rent collected and the gamma paid cancel on average. Raise realized volatility above implied and watch the losses widen, then compare the same settings on the long side.

```tool hedge-sim
{ K: 100, dte: 30, iv: 0.30, realized: 0.30, hedge: 'daily', side: 'short', seed: 3 }
```

:::key
Gamma scalping turns gamma into cash: a long-gamma hedger sells after rises and buys after falls, and those trades pay the theta when the stock moves more than its break-even. The hedging rule is a view on the path: tight rules win in chop, loose rules in trends. Short gamma is the mirror and loses on every re-hedge. Expiration week multiplies the stakes, a pinned strike turns a flat hedge into an unknown stock position, and a gap lands on the position at once, with no chance to hedge in between.
:::

```quiz
- q: >-
    You are long gamma and delta-neutral at $100. ACME rallies to $101.50 and your delta is now +137 shares. What does gamma scalping do, and why does it make money if ACME comes back?
  choices:
    - >-
      Buy 137 shares to add to the winner
    - >-
      Sell 137 shares at $101.50; if ACME returns to $100 you buy them back lower and the round trip earns about $1.50 × 137
    - >-
      Do nothing until expiration
  answer: 1
  explain: >-
    The hedge sells the delta the rally created, at the high. If ACME falls back, the delta reverses and the hedge buys at the low, locking in about \(\tfrac12\Gamma\,\delta S^2\) per leg. Buying would double the exposure and turn the position into a directional bet. Doing nothing leaves the gain on the table if ACME returns to $100.
- q: >-
    On a day when ACME trends steadily from $100 to $104, which hedging rule earns more for a long-gamma position?
  choices:
    - >-
      Re-hedging every $0.50
    - >-
      Re-hedging every $2.00
    - >-
      Both earn the same, since the rule only changes the noise
  answer: 1
  explain: >-
    In the example the loose rule made {{ signedUsd(tL) }} and the tight one {{ signedUsd(tT) }}. A tight rule splits the $4 move into small legs, each worth \(\tfrac12\Gamma (0.50)^2\), which together are much less than one large move's \(\tfrac12\Gamma\,\delta S^2\). "Only the noise" is true on average when moves are independent; on a given trending or choppy day the rule matters a great deal.
- q: >-
    It is 3:55 p.m. on expiration Friday. You are long 10 ACME 100 straddles, flat in delta, with ACME at $100.03. What is the risk if you hold through the close?
  choices:
    - >-
      None, because the position is delta-neutral
    - >-
      You could end up long or short 1,000 shares over the weekend, depending on where ACME closes and on exercise decisions
    - >-
      Only the premium you paid for the straddles
  answer: 1
  explain: >-
    At a pinned strike one leg or the other is exercised, so a flat position becomes 1,000 shares long (calls exercised) or short (puts exercised), with about {{ usd(1000 * wkd, 0) }} of risk for a one-standard-deviation day. Delta-neutral at 3:55 p.m. says nothing about Monday, and limited premium risk ends when the options turn into shares.
- q: >-
    You are short 10 delta-hedged ACME straddles. ACME gaps 8% lower overnight and implied volatility rises 5 points. What is your loss, roughly, and could more frequent hedging have reduced it?
  choices:
    - >-
      About {{ usd(gapVol, 0) }}; no, a gap gives no chance to re-hedge
    - >-
      About {{ usd(gapEst, 0) }}; yes, hedging every hour would have halved it
    - >-
      Nothing; the hedge covers it
  answer: 0
  explain: >-
    Repricing gives a loss of {{ usd(gapVol, 0) }} with the volatility rise. Hedging frequency reduces the noise from continuous trading, but between the close and the open there is no trading at all, so no hedging rule can touch a gap. {{ usd(gapEst, 0) }} is the fixed-gamma estimate at unchanged volatility: it leaves out the volatility rise, and hourly hedging during the previous day would not have changed it. The hedge was set for small moves and covers none of the gamma loss.
```
