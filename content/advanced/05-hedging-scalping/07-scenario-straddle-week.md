---
title: A week of scalping a long straddle
summary: Run a delta-hedged long straddle through a gap, a quiet stretch and a change in implied volatility, choosing how to hedge and when to cut.
kind: scenario
builds_on: [advanced-05-gamma-rent, advanced-05-discrete-hedging, advanced-05-gamma-scalping]
---

```calc
const env = { r: RATE, q: ACME.q };
const row = chain(ACME, { dte: 30 }).rows.find((x) => x.strike === 100);
const iv = row.call.iv;
const legs = [{ kind: 'call', qty: 20, strike: 100, premium: row.call.theo, dte: 30, iv }, { kind: 'put', qty: 20, strike: 100, premium: row.put.theo, dte: 30, iv }];
const cost = payoff.netPremium(legs);
const g0 = payoff.positionGreeks(legs, 100, 0, env);
const h0 = -Math.round(g0.delta);
const be = iv * 100 / Math.sqrt(365), beT = iv * 100 / Math.sqrt(252);
// step 1: hedging plans, per trading day, with a cost of 5 cents a share
const c = 0.05;
const rentT = -g0.theta * 365 / 252;
const sdDay = (k) => Math.SQRT2 * rentT / Math.sqrt(k);
const costDay = (k) => c * g0.gamma * beT * Math.sqrt(2 / Math.PI) * Math.sqrt(k);
const edgeDay = rentT * (0.36 * 0.36 / (iv * iv) - 1);
const nBand = (beT / 1.5) ** 2, kBand = Math.round(nBand) + 1;
const unhedgedMove = Math.abs(g0.delta) * beT + 0.5 * g0.gamma * beT * beT;
// step 2: Thursday open, ACME gaps to $106 and implied volatility rises 4 points
const e1 = { ...env, ivShift: 0.04 };
const hedged0 = [...legs, { kind: 'stock', qty: h0, price: 100 }];
const gapPnl = payoff.pnlAt(hedged0, 106, 1, e1);
const g1 = payoff.positionGreeks(legs, 106, 1, e1);
const delta1 = g1.delta + h0;
const sell1 = Math.round(delta1);
const hedged1 = [...hedged0, { kind: 'stock', qty: -sell1, price: 106 }];
const halfHedged = [...hedged0, { kind: 'stock', qty: -Math.round(sell1 / 2), price: 106 }];
const back103 = payoff.pnlAt(hedged1, 103, 1.2, e1), back103wait = payoff.pnlAt(hedged0, 103, 1.2, e1), back103half = payoff.pnlAt(halfHedged, 103, 1.2, e1);
const closeAll1 = gapPnl;
const vegaGain = g0.vega * 4;
// step 3: quiet stretch to Tuesday's close (day 6), implied volatility eases to 33%
const closes = [106, 105.6, 106.1, 105.5];
const rvQuiet = statistics.realizedVolZeroMean(closes);
const e3 = { ...env, ivShift: 0.03 };
const tue = payoff.pnlAt(hedged1, 105.5, 6, e3);
const g3 = payoff.positionGreeks(legs, 105.5, 6, e3);
const delta3 = g3.delta + h0 - sell1;
const quietLoss = tue - gapPnl;
const rent3 = g3.theta;
const be3 = (iv + 0.03) * 105.5 / Math.sqrt(252);
// Wednesday: the investor day passes; ACME closes at $106.80 and implied volatility drops to 27%
const e4 = { ...env, ivShift: -0.03 };
const hedged3 = [...hedged1, { kind: 'stock', qty: -Math.round(delta3), price: 105.5 }];
const wed = payoff.pnlAt(hedged3, 106.8, 7, e4);
const wedHalf = (tue + wed) / 2;
const crush = wed - tue;
const g4 = payoff.positionGreeks(legs, 106.8, 7, e4);
```

You run a small volatility book. On Wednesday, November 18, ACME is at $100 and its December options trade at {{ pct(iv, 0) }} implied volatility. ACME holds an investor day next Wednesday, November 25, and you expect the stock to move more than 30% volatility implies over the coming week. Your book's rules: positions are delta-hedged, and each trade has a planned exit.

```scenario
setup: >-
  You buy 20 ACME December 100 straddles at fair value, {{ usd(cost) }} in total, and sell {{ int(-h0) }} shares to make the position delta-neutral. The position's gamma is {{ num(g0.gamma, 1) }} shares per $1, its theta {{ signedUsd(g0.theta) }} per calendar day ({{ usd(rentT) }} per trading day, if all the rent is charged to trading days) and its vega {{ signedUsd(g0.vega) }} per volatility point. The break-even move is {{ usd(beT) }} per trading day. Your all-in cost of trading ACME shares is about {{ usd(c) }} a share.
steps:
  - prompt: >-
      Before the close you set the hedging plan for the week. If ACME realizes 36% instead of 30%, the position earns about {{ usd(edgeDay) }} per trading day on average. Which plan do you use?
    choices:
      - text: >-
          Re-hedge to neutral whenever ACME moves $1.50 from the last hedge, checked through the day, plus a re-hedge at every close.
        grade: best
        feedback: >-
          A band close to the calendar-day break-even move of {{ usd(be) }} trades when the hedge is actually stale, more often on a busy day and not at all on a quiet one. Against a daily standard deviation of {{ usd(beT) }}, a $1.50 band is crossed about {{ num(nBand, 1) }} times on an average day (on average the stock takes (band ÷ daily standard deviation)² days to move a band's width from the last hedge), so expect one or two re-hedges plus the close. A clock schedule of {{ int(kBand) }} hedges a day would leave about {{ usd(sdDay(kBand), 0) }} of daily hedging noise (one standard deviation) for about {{ usd(costDay(kBand), 0) }} in costs; as [Lesson 05](#advanced-05-discrete-hedging) showed, a band of the same cost beats that clock schedule, because it spends its trades where the hedge has gone stale. The close re-hedge means each night starts flat. It also keeps the position ready for the investor-day move without trading into every tick.
      - text: >-
          Hedge once a day, at the close.
        grade: acceptable
        feedback: >-
          Cheap, about {{ usd(costDay(1), 0) }} a day, and simple. But a single re-hedge leaves one day's worth of hedging noise, about {{ usd(sdDay(1), 0) }} a day, more than three times the {{ usd(edgeDay, 0) }} a day you expect to earn, and it misses intraday swings that a band would scalp.
      - text: >-
          Hedge every minute (390 times a day) to keep delta as close to zero as possible.
        grade: poor
        feedback: >-
          The noise falls to about {{ usd(sdDay(390), 0) }} a day, but the costs rise to about {{ usd(costDay(390), 0) }} a day, more than the whole {{ usd(edgeDay, 0) }} edge you expect, and a fixed clock trades even when nothing has happened. Costs grow with the square root of the number of rebalances; past a point each extra hedge costs more than the noise it removes.
      - text: >-
          Do not hedge. The straddle is already neutral and will profit from a big move either way.
        grade: poor
        feedback: >-
          The straddle is neutral only at $100. Its gamma of {{ num(g0.gamma, 0) }} shares per $1 means a one-break-even move already leaves you {{ int(g0.gamma * beT) }} shares long or short, and from then on the P&L is a directional bet on where ACME ends, not on how much it moves. Unhedged, the gamma you are paying {{ usd(-g0.theta) }} a day for is never turned into cash on swings that reverse.
  - prompt: >-
      Thursday morning ACME opens at $106 on unexpected news from a competitor, and implied volatility jumps to 34%. You could not hedge overnight. The position is up {{ signedUsd(gapPnl) }} and is now long {{ int(delta1) }} shares of delta. What do you do at the open?
    choices:
      - text: >-
          Sell {{ int(sell1) }} shares at the open to bring the position back to neutral.
        grade: best
        feedback: >-
          This turns the gap's gamma profit into cash and restores the bet you made: on movement, not direction. If ACME slips back to $103 by midday, the re-hedged position earns gamma on that move too and shows {{ signedUsd(back103) }}. About {{ usd(vegaGain, 0) }} of the gain came from the four-point rise in implied volatility, which the hedge does not touch; you still own that vega.
      - text: >-
          Wait. The news is good and ACME may run further; sell the delta higher.
        grade: poor
        feedback: >-
          Waiting turns a hedged volatility position into a directional bet on {{ int(delta1) }} shares. If ACME slips back to $103 by midday, the unhedged position shows {{ signedUsd(back103wait) }} instead of {{ signedUsd(back103) }}: the drift back costs you {{ usd(back103 - back103wait, 0) }} of the gap profit. Gaps are where long gamma earns its rent; the hedge is how you keep it.
      - text: >-
          Sell half of the delta now and the rest if ACME holds above $105.
        grade: acceptable
        feedback: >-
          A middle course that many traders use after a large gap, when the opening price may be noisy. It keeps a {{ int(delta1 - Math.round(sell1 / 2)) }}-share directional exposure meanwhile: back at $103 by midday you would show {{ signedUsd(back103half) }}, between the fully hedged {{ signedUsd(back103) }} and the unhedged {{ signedUsd(back103wait) }}.
      - text: >-
          Close the whole position: sell the straddles and buy back the shares.
        grade: acceptable
        feedback: >-
          This locks in {{ signedUsd(closeAll1) }} (before the options' bid-ask spread) and is a reasonable exit if the gap has already delivered more than you expected from the whole week. But your thesis was the investor day, and the position still has a gamma of {{ num(g1.gamma, 0) }} shares per $1 for it. Re-hedging keeps the trade alive while banking the gap.
  - prompt: >-
      You re-hedged at $106. ACME then goes quiet: it closes at {{ closes.slice(1).map((x) => usd(x)).join(', ') }} on Friday, Monday and Tuesday, all inside your band, and the closing deltas were small enough that you left the hedge as it was. That is {{ pct(rvQuiet, 0) }} realized volatility. Implied volatility has eased to 33%. Since the re-hedge the position has given back {{ usd(-quietLoss) }} and is up {{ signedUsd(tue) }} in total. Its theta is {{ signedUsd(rent3) }} a day and the trading-day break-even is now {{ usd(be3) }}. The investor day is tomorrow. What do you do before the close?
    choices:
      - text: >-
          Close the position: sell the straddles at 33% and buy back the shares.
        grade: best
        feedback: >-
          The trade has done its job. You bought volatility at 30%, the gap delivered the movement, and you can now sell the options at 33%, a price that already includes the investor-day move. Holding on would mean paying 33% for one more day of a stock realizing {{ pct(rvQuiet, 0) }}. Had you held, Wednesday's close at $106.80 with implied volatility falling to 27% after the event would have taken the position from {{ signedUsd(tue) }} to {{ signedUsd(wed) }}.
      - text: >-
          Sell half the straddles and keep half, hedged, through the investor day.
        grade: acceptable
        feedback: >-
          Reasonable if you still think the event is underpriced: you bank half the profit and keep a smaller bet. On Wednesday's outcome, a {{ usd(106.8 - 105.5) }} move and implied volatility down to 27%, the kept half lost; the whole position would have ended at about {{ signedUsd(wedHalf) }}, against {{ signedUsd(tue) }} for closing everything Tuesday.
      - text: >-
          Keep everything and hedge every 15 minutes to make up for the quiet days.
        grade: poor
        feedback: >-
          Hedging more often does not create gamma gains; it only samples the same small moves more finely, and adds costs. The quiet days lost money because ACME moved less than the volatility you paid for, and more trades cannot change that. Through Wednesday's event and the drop in implied volatility the position fell to {{ signedUsd(wed) }}.
      - text: >-
          Keep everything through the investor day; the event is why you bought.
        grade: poor
        feedback: >-
          The event was the reason to buy at 30%, not at 33%. By Tuesday the options price the event, and you are paying {{ usd(-rent3) }} a day, with {{ usd(g3.vega) }} of vega per point at risk, for a move the market now expects. Wednesday's modest move and the fall to 27% took the position from {{ signedUsd(tue) }} to {{ signedUsd(wed) }}, giving back {{ usd(-crush) }} in one day.
wrap: >-
  The week showed each part of the Module. The hedging plan decided how much noise and cost the position carried each day, a band of about one break-even move with a close re-hedge being the usual compromise. The gap paid weeks of rent overnight, and re-hedging at the open turned it into cash instead of a directional bet. The quiet stretch charged the rent with nothing to show for it, as most days do for a long-gamma position. And the change in implied volatility, up on the gap and down after the event, mattered as much as the stock's moves: the hedged P&L is realized against implied variance plus the vega on whatever implied volatility does. Knowing when the implied volatility you can sell at has caught up with your forecast is the exit signal.
```

The decisions above use the ideas from [Gamma rent and the break-even move](#advanced-05-gamma-rent), [Hedge frequency, hedging error and costs](#advanced-05-discrete-hedging) and [Gamma scalping in practice](#advanced-05-gamma-scalping). To see how much a single week's result depends on the path, run the simulator below with realized volatility above implied and press "New price path" several times.

```tool hedge-sim
{ K: 100, dte: 30, iv: 0.30, realized: 0.36, hedge: 'daily', side: 'long', seed: 17 }
```
