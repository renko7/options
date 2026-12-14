---
title: Estimating P&L with the Greeks
summary: Estimate a position's profit or loss from its Greeks, check it against a full reprice, and use the gamma–theta trade-off to find the move a position needs to break even.
---

```calc
const env = { r: RATE, q: ACME.q };
const row = chain(ACME, { dte: 30 }).rows.find((x) => x.strike === 100);
const c = row.call, p = row.put;
const strad = [{ kind: 'call', qty: 10, strike: 100, premium: c.theo, dte: 30, iv: c.iv }, { kind: 'put', qty: 10, strike: 100, premium: p.theo, dte: 30, iv: p.iv }];
const g = payoff.positionGreeks(strad, 100, 0, env);
const terms = (dS, dv) => ({ d: g.delta * dS, gm: 0.5 * g.gamma * dS * dS, th: g.theta, v: g.vega * dv });
const sm = terms(2, 1);
const smTot = sm.d + sm.gm + sm.th + sm.v;
const smFull = payoff.pnlAt(strad, 102, 1, { ...env, ivShift: 0.01 });
const bg = terms(12, 5);
const bgTot = bg.d + bg.gm + bg.th + bg.v;
const bgFull = payoff.pnlAt(strad, 112, 1, { ...env, ivShift: 0.05 });
const beMove = Math.sqrt(-2 * g.theta / g.gamma);
const dailySd = 100 * c.iv / Math.sqrt(365);
const tradingSd = 100 * c.iv / Math.sqrt(252);
const hedged = [...strad, { kind: 'stock', qty: -Math.round(g.delta), price: 100 }];
const hedgedPnl = (S) => payoff.pnlAt(hedged, S, 1, env);
const sG6 = Array.from({ length: 101 }, (_, i) => 88 + i * 0.32);
const estAt = (S) => g.delta * (S - 100) + 0.5 * g.gamma * (S - 100) ** 2 + g.theta + g.vega * 5;
const fullAt = (S) => payoff.pnlAt(strad, S, 1, { ...env, ivShift: 0.05 });
const hG6 = Array.from({ length: 81 }, (_, i) => 96 + i * 0.1);
const scalpSh = Math.round(g.gamma * 2), scalpPnl = scalpSh * 2;
```

The Greeks are most useful as a forecasting tool. Before the market opens, a trader wants to know: if the stock moves this much and volatility does that, what happens to my position? Pricing every leg again for every scenario is the exact answer. The Greeks give a fast approximation that also tells you *why* the position made or lost money.

## The Greek expansion

Put the four main Greeks together and the change in a position's value over a short time is approximately

\[ \text{P\&L} \approx \Delta\,dS + \tfrac12\,\Gamma\,dS^2 + \Theta\,dt + \text{vega}\,d\sigma \]

where \(dS\) is the move in the stock in dollars, \(dt\) the number of days that pass, and \(d\sigma\) the change in implied volatility in points. Use position Greeks (in shares and dollars, as in the [previous Lesson](#core-05-position-greeks)) and the result is in dollars for the whole position.

Each term answers one question: how much did direction earn (delta), how much did the size of the move earn (gamma), what did the day cost (theta), and what did the change in implied volatility do (vega). Splitting the day's result this way is called a **P&L explain**, and every options desk produces one daily.

:::example A long straddle, one day later
You buy 10 ACME December 100 [[straddles|straddle]]: 10 calls at {{ usd(c.theo) }} and 10 puts at {{ usd(p.theo) }}, with ACME at $100. The position Greeks are:

- delta {{ signed(g.delta, 1) }} shares
- gamma {{ signed(g.gamma, 2) }} shares per $1
- theta {{ signedUsd(g.theta) }} per day
- vega {{ signedUsd(g.vega) }} per vol point

The next day ACME is at $102 and implied volatility is up 1 point. The expansion:

| Term | Calculation | Dollars |
|---|---|---|
| Delta | {{ num(g.delta, 1) }} × 2 | {{ signedUsd(sm.d) }} |
| Gamma | ½ × {{ num(g.gamma, 2) }} × 2² | {{ signedUsd(sm.gm) }} |
| Theta | {{ num(g.theta, 2) }} × 1 day | {{ signedUsd(sm.th) }} |
| Vega | {{ num(g.vega, 2) }} × 1 point | {{ signedUsd(sm.v) }} |
| **Estimate** | | **{{ signedUsd(smTot) }}** |

Pricing every option again at $102, one day later, with volatility 1 point higher, gives **{{ signedUsd(smFull) }}**. The estimate is off by {{ usd(Math.abs(smTot - smFull)) }}, close enough to plan with, and it says where the money came from: mostly gamma and vega, with theta taking its daily cut.
:::

```figure flow
{ caption: `The Worked Example's P&L explain as a chain, for the 10 straddles over one day: each box is one Greek's term, with its calculation underneath. Gamma (${signedUsd(sm.gm, 0)}) and vega (${signedUsd(sm.v, 0)}) did most of the work, delta added ${signedUsd(sm.d, 0)} and theta cost ${usd(-sm.th, 0)}. The estimate, ${signedUsd(smTot, 0)}, is within ${usd(Math.abs(smTot - smFull), 0)} of the full reprice, ${signedUsd(smFull, 0)}.`, alt: `Flowchart: delta term ${signedUsd(sm.d, 0)}, gamma term ${signedUsd(sm.gm, 0)}, theta term ${signedUsd(sm.th, 0)}, vega term ${signedUsd(sm.v, 0)}, adding to an estimate of ${signedUsd(smTot, 0)} against a full reprice of ${signedUsd(smFull, 0)}.`, steps: [{ label: `Delta ${signedUsd(sm.d, 0)}`, sub: `${num(g.delta, 1)} × $2` }, { label: `Gamma ${signedUsd(sm.gm, 0)}`, sub: `½ × ${num(g.gamma, 1)} × 2²`, tone: 'gain' }, { label: `Theta ${signedUsd(sm.th, 0)}`, sub: `${num(g.theta, 1)} × 1 day`, tone: 'loss' }, { label: `Vega ${signedUsd(sm.v, 0)}`, sub: `${num(g.vega, 1)} × 1 point`, tone: 'gain' }, { label: `Estimate ${signedUsd(smTot, 0)}`, sub: `full reprice ${signedUsd(smFull, 0)}`, tone: 'accent' }], perRow: 5 }
```


## Where the estimate breaks

The expansion assumes the Greeks stay fixed across the move. They do not, and the bigger the move, the more they change.

Take the same straddle and a shock: ACME jumps to $112 in one day and implied volatility rises 5 points. The Greek estimate is {{ signedUsd(bgTot) }}; a full reprice gives {{ signedUsd(bgFull) }}. The estimate overstates the gain by {{ usd(bgTot - bgFull) }}. Over a $12 move, gamma itself fell as ACME moved away from the strike, and vega shrank as the options moved away from the money, so the fixed-Greek terms overcounted both. The corrections come from higher-order Greeks (how gamma changes with the stock, how vega changes with the stock and with volatility), covered in [Higher-order Greeks](#advanced-03).

```figure line
{ caption: `The 10 straddles' profit or loss the next day, with implied volatility 5 points higher, at each ACME price: green is a full reprice of every option, dashed black the Greek estimate (a parabola). They agree near $100 and drift apart on big moves; at $112 the estimate says ${signedUsd(bgTot, 0)}, the reprice ${signedUsd(bgFull, 0)}.`, alt: 'Two curves of next-day straddle P&L against ACME price: a dashed parabola from the Greeks and a solid repriced curve, close near $100 and separating far from it, with dots at $112.', x: { min: 88, max: 120, fmt: 'strike', label: 'ACME price next day' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Full reprice', tone: 'accent', points: sG6.map((s) => [s, fullAt(s)]) }, { name: 'Greek estimate', tone: 'ink', dash: true, points: sG6.map((s) => [s, estAt(s)]) }], dots: [{ x: 112, y: bgTot, label: `Estimate ${signedUsd(bgTot, 0)}`, anchor: 'end', below: false, dx: -6, dy: -4 }, { x: 112, y: bgFull, label: `Reprice ${signedUsd(bgFull, 0)}`, anchor: 'start', below: true }] }
```


The rule in practice: use the expansion for everyday moves and quick what-ifs. For stress tests (a 10% gap, an earnings move, a crash) reprice the position at the scenario's prices, as the position builder does.

```tool position-builder
{ title: 'Long 10 ACME December 100 straddles', legs: strad, range: [80, 120], daysPassed: 1, ivShift: 0.01 }
```

## The gamma–theta trade-off

Now strip out direction. Suppose the straddle is delta-hedged: you sell {{ int(Math.round(g.delta)) }} shares so the position delta is zero. Ignoring vega, one day's P&L is just

\[ \text{P\&L for one day} \approx \tfrac12\,\Gamma\,dS^2 + \Theta . \]

Theta is negative and certain; the gamma term is positive and depends on how far the stock moves, in either direction. So a long-gamma position loses on quiet days and wins on busy ones. Where is the line?

:::derivation The break-even move
Set the one-day P&L to zero and solve for \(dS\):

\[ \tfrac12\,\Gamma\,dS^2 + \Theta = 0 \quad\Longrightarrow\quad dS^2 = \frac{-2\,\Theta}{\Gamma} \quad\Longrightarrow\quad dS = \sqrt{\frac{-2\,\Theta}{\Gamma} } . \]

For the delta-hedged straddle, \(\Theta\) = {{ num(g.theta, 2) }} and \(\Gamma\) = {{ num(g.gamma, 2) }}, so

\[ dS = \sqrt{ \frac{2 \times {{ num(-g.theta, 2) }} }{ {{ num(g.gamma, 2) }} } } = {{ num(beMove, 2) }} . \]

A move of more than {{ usd(beMove) }} in a day, up or down, makes the long-gamma position money; a smaller move loses money.

Black-Scholes links the two Greeks. When the rate and dividend yield are small, its theta per year is close to \(-\tfrac12\sigma^2 S^2\,\Gamma\) (this comes from the model's equation, derived in [the Advanced Track](#advanced-02)). Per day that is \(\Theta \approx -\tfrac12\sigma^2 S^2\,\Gamma / 365\). Substitute it:

\[ dS = \sqrt{\frac{2 \times \tfrac12\sigma^2 S^2\,\Gamma / 365}{\Gamma} } = \sqrt{\frac{\sigma^2 S^2}{365} } = \frac{\sigma S}{\sqrt{365} } . \]

Gamma cancels. The break-even move is one day's standard deviation at the implied volatility.
:::

At {{ pct(c.iv, 0) }} implied volatility on a $100 stock, one day's standard deviation is \(30\% \times 100 / \sqrt{365}\) = {{ usd(dailySd) }}, within a fraction of a cent of the {{ usd(beMove) }} computed from the Greeks. That is per calendar day, the unit theta uses. The stock moves only on trading days, about 252 a year, and the weekend's theta has to be earned on them, so on a typical trading day the move needed is closer to \(\sigma S/\sqrt{252}\) = {{ usd(tradingSd) }}, the daily move from [Volatility, rates and dividends](#core-04).

```figure compare
{ caption: `Each bar is the daily move the delta-hedged straddle needs to break even, worked out three ways. From the straddle's theta and gamma: ${usd(beMove)}. One calendar day's standard deviation at ${pct(c.iv, 0)}: ${usd(dailySd)}. One trading day's, which is what the stock has to deliver on the days it trades: ${usd(tradingSd)}.`, alt: 'Bar chart of the break-even daily move computed from theta and gamma, from the calendar-day standard deviation, and from the trading-day standard deviation.', fmt: 'usd', axisFmt: 'usd', series: [{ name: 'Break-even move for the day', tone: 'accent' }], groups: [{ label: '√(−2Θ/Γ)', values: [beMove] }, { label: 'σS/√365', values: [dailySd] }, { label: 'σS/√252', values: [tradingSd] }] }
```


This is the most important idea in options trading, so state it plainly. **Buying options and hedging the delta is a bet that the stock will move more than its implied volatility says. Selling options and hedging is a bet that it will move less.** Theta is the price of gamma, and the implied volatility sets that price. Whether you profit depends on the volatility the stock actually delivers, which is called realized volatility and is the starting point of [Implied volatility](#core-06).

```figure ladder
{ caption: `The whole trade on one line. If ACME's realized volatility comes in above the ${pct(c.iv, 0)} implied in the option prices, hedged option buyers win; below it, hedged option sellers win.`, alt: 'Volatility ladder with implied volatility marked at 30%: the zone below labelled short gamma wins and the zone above labelled long gamma wins.', min: 0.15, max: 0.45, fmt: 'pct', points: [{ x: c.iv, label: 'Implied', tone: 'ink' }], zones: [{ to: c.iv, label: 'Realized lower: short gamma wins', tone: 's4' }, { from: c.iv, label: 'Realized higher: long gamma wins', tone: 'accent' }] }
```


:::example One day, three outcomes
The delta-hedged straddle (10 straddles, short {{ int(Math.round(g.delta)) }} shares) after one day, with implied volatility unchanged:

| ACME next day | P&L |
|---|---|
| $100.00 (no move) | {{ signedUsd(hedgedPnl(100)) }} |
| $101.00 | {{ signedUsd(hedgedPnl(101)) }} |
| $98.00 | {{ signedUsd(hedgedPnl(98)) }} |
| $103.00 | {{ signedUsd(hedgedPnl(103)) }} |

A $1 move is smaller than the break-even of {{ usd(beMove) }}, so it loses; $2 and $3 moves win, in either direction.
:::

```figure line
{ caption: `The green line is the one-day profit or loss of the 10 straddles hedged with ${int(Math.round(g.delta))} short shares, at each price ACME might reach tomorrow, implied volatility unchanged; the dotted lines mark the break-even move either side. The P&L is a U: below zero for moves smaller than ${usd(beMove)} either way (${signedUsd(hedgedPnl(100), 0)} with no move), above it for bigger ones (${signedUsd(hedgedPnl(103), 0)} at $103).`, alt: 'U-shaped curve of the hedged straddle one-day P&L against the next-day ACME price, below zero in a band around $100 and positive outside it, with dots at $98, $100, $101 and $103.', x: { min: 96, max: 104, fmt: 'strike', label: 'ACME price next day' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Hedged straddle', tone: 'accent', points: hG6.map((s) => [s, hedgedPnl(s)]) }], marks: [{ x: 100 - beMove, label: `−${usd(beMove)}` }, { x: 100 + beMove, label: `+${usd(beMove)}` }], dots: [{ x: 100, y: hedgedPnl(100), label: `$100: ${signedUsd(hedgedPnl(100), 0)}`, below: false }, { x: 101, y: hedgedPnl(101), label: `$101: ${signedUsd(hedgedPnl(101), 0)}`, anchor: 'start', below: true, dx: 46 }, { x: 98, y: hedgedPnl(98), label: `$98: ${signedUsd(hedgedPnl(98), 0)}`, anchor: 'end', below: true }, { x: 103, y: hedgedPnl(103), label: `$103: ${signedUsd(hedgedPnl(103), 0)}`, anchor: 'end', below: false }] }
```


:::practice Gamma scalping
Traders who are long gamma lock in those gains by re-hedging: when the stock rises, their delta grows and they sell shares; when it falls, they buy shares back. They are selling high and buying low by construction, and the profit from that trading is what pays the theta. Traders who are short gamma do the reverse and pay for it in hedging losses. [Delta hedging and gamma scalping](#advanced-05) simulates both.
:::

```figure flow
{ caption: `One round trip of the gamma scalper's loop, on the 10 hedged straddles (gamma ${num(g.gamma, 1)} shares per $1). ACME rises $2, so delta grows by about ${int(scalpSh)} shares and the trader sells ${int(scalpSh)} shares at $102. ACME falls back to $100, delta shrinks again, and the trader buys them back at $100. The ${usd(scalpPnl, 0)} from selling high and buying low is what pays the day's theta of ${usd(-g.theta, 0)}.`, alt: `Flowchart loop: ACME rises to $102, delta grows by ${int(scalpSh)} shares, sell ${int(scalpSh)} shares at $102; ACME falls to $100, delta shrinks, buy ${int(scalpSh)} back at $100; ${usd(scalpPnl, 0)} profit against ${usd(-g.theta, 0)} of theta.`, steps: [{ label: 'ACME rises to $102', tone: 'accent' }, { label: `Delta +${int(scalpSh)} shares`, sub: `gamma ${num(g.gamma, 1)} × $2` }, { label: `Sell ${int(scalpSh)} at $102`, sub: 'back to delta-neutral', tone: 'accent' }, { label: 'ACME falls to $100', tone: 'warn' }, { label: `Delta −${int(scalpSh)} shares`, sub: 'back where it started' }, { label: `Buy ${int(scalpSh)} at $100`, sub: `${usd(scalpPnl, 0)} profit vs ${usd(-g.theta, 0)} theta`, tone: 'gain' }], perRow: 3 }
```


:::key
For moderate moves, P&L ≈ \(\Delta\,dS + \tfrac12\Gamma\,dS^2 + \Theta\,dt + \text{vega}\,d\sigma\); for large moves, reprice instead. Gamma and theta are two sides of one trade: a delta-hedged long option breaks even when the stock moves about one day's standard deviation at the implied volatility, so long gamma bets on more movement than implied and short gamma on less.
:::

```quiz
- q: >-
    A position has delta +50 shares, gamma +20 shares per $1, theta −$40 a day and vega +$100 per point. Tomorrow the stock is up $1 and implied volatility is unchanged. What does the Greek expansion estimate?
  choices:
    - >-
      +$50
    - >-
      +$20
    - >-
      +$30
    - >-
      +$130
  answer: 1
  explain: >-
    Delta gives 50 × 1 = +$50, gamma ½ × 20 × 1² = +$10, theta −$40, vega 0. Total +$20. +$50 counts delta only, +$30 drops the ½ from the gamma term, and +$130 adds a vega gain that did not happen.
- q: >-
    A delta-hedged position has gamma +40 shares per $1 and theta −$80 a day. What daily move does it need to break even?
  choices:
    - >-
      $2.00
    - >-
      $4.00
    - >-
      $1.41
  answer: 0
  explain: >-
    \(dS = \sqrt{2 \times 80 / 40} = \sqrt{4} = 2\). A $2 move in either direction earns ½ × 40 × 4 = $80 of gamma, exactly paying the theta. $4.00 is \(2 \times 80 / 40\) without the square root; $1.41 is \(\sqrt{80/40}\), forgetting the factor of 2 from the ½ in the gamma term.
- q: >-
    You buy ACME options at 30% implied volatility and delta-hedge them every day. Over the next month ACME moves about as much each day as 20% volatility would imply. What is the most likely result?
  choices:
    - >-
      A profit, because you own options and long options have limited risk
    - >-
      A loss, because the stock moved less than the implied volatility you paid for
    - >-
      Break-even, because delta-hedging removes all risk
  answer: 1
  explain: >-
    A delta-hedged long option breaks even when daily moves match the implied volatility. Moves at 20% volatility are smaller, so the gamma earned does not cover the theta paid. Limited risk on the option itself is irrelevant once you hedge; and delta-hedging removes direction, not the bet on volatility, which is exactly what remains.
- q: >-
    Why does the Greek estimate overstate the straddle's gain after a $12 jump in ACME?
  choices:
    - >-
      Because theta was counted twice
    - >-
      Because gamma and vega fell during the move, while the estimate held them fixed
    - >-
      Because Greeks cannot be used for straddles
  answer: 1
  explain: >-
    The expansion uses today's Greeks for the whole move. As ACME ran from $100 to $112, the options moved away from the money and their gamma and vega shrank, so the gamma and vega terms overcounted: the estimate was {{ signedUsd(bgTot) }} against a reprice of {{ signedUsd(bgFull) }}. Straddles are handled exactly like any other position; the issue is only the size of the move.
```
