---
title: Gamma rent and the break-even move
summary: Read theta as the rent on gamma, compute the daily move a hedged position needs in calendar and trading days, and see how rent and stakes change into expiration.
builds_on: [advanced-05-hedged-pnl, core-05-theta, core-05-greek-pnl]
---

```calc
const env = { r: RATE, q: ACME.q };
const row = chain(ACME, { dte: 30 }).rows.find((x) => x.strike === 100);
const iv = row.call.iv;
const strad = (dte, sig = iv, n = 10) => [
  { kind: 'call', qty: n, strike: 100, premium: bs.price({ S: 100, K: 100, T: dte / 365, r: RATE, q: ACME.q, sigma: sig, type: 'call' }), dte, iv: sig },
  { kind: 'put', qty: n, strike: 100, premium: bs.price({ S: 100, K: 100, T: dte / 365, r: RATE, q: ACME.q, sigma: sig, type: 'put' }), dte, iv: sig },
];
const legs = strad(30);
const g = payoff.positionGreeks(legs, 100, 0, env);
// theta split from the Black-Scholes equation, per day, for the whole position
const split = ['call', 'put'].reduce((a, type) => {
  const o = { S: 100, K: 100, T: 30 / 365, r: RATE, q: ACME.q, sigma: iv, type };
  const x = bs.greeks(o);
  const rent = -0.5 * iv * iv * 100 * 100 * x.gamma;
  const carry = -(RATE - ACME.q) * 100 * x.delta + RATE * x.price;
  return { rent: a.rent + 1000 * rent / 365, carry: a.carry + 1000 * carry / 365, theta: a.theta + 1000 * x.theta };
}, { rent: 0, carry: 0, theta: 0 });
const m$ = (x) => usd(x).replace('$', '\\$');
const halfGS2 = 0.5 * g.gamma * 100 * 100;
const perPct2 = halfGS2 * 0.0001;
const beFull = Math.sqrt(-2 * g.theta / g.gamma);
const beCal = iv * 100 / Math.sqrt(365);
const beTrd = iv * 100 / Math.sqrt(252);
const beWkd = iv * 100 * Math.sqrt(3 / 365);
const beHbr = HBR.iv * HBR.spot / Math.sqrt(252);
const rentTrd = halfGS2 * iv * iv / 252;
const hedged = (dte) => { const l = strad(dte, 0.30); const gg = payoff.positionGreeks(l, 100, 0, env); return { l: [...l, { kind: 'stock', qty: -gg.delta, price: 100 }], gg }; };
const byDte = [30, 9, 2].map((d) => {
  const { l, gg } = hedged(d);
  const be = Math.sqrt(-2 * gg.theta / gg.gamma);
  return { d, gamma: gg.gamma, theta: gg.theta, be, still: payoff.pnlAt(l, 100, 1, env), big: payoff.pnlAt(l, 100 + 2 * be, 1, env) };
});
const rentCurve = Array.from({ length: 59 }, (_, i) => 60 - i).map((d) => [d, -payoff.positionGreeks(strad(d, 0.30), 100, 0, env).theta]);
// 30 daily steps at 30% realized: which days beat the break-even?
const path = sim.gbmPath({ S0: 100, sigma: 0.30, T: 30 / 365, steps: 30, seed: 5 });
const run = sim.deltaHedge({ path, K: 100, T: 30 / 365, iv: 0.30, qty: 1000, hedgeEvery: 1 });
const days = run.records.slice(1).map((x, i) => {
  const move = Math.abs(path[i + 1] - path[i]);
  const be = 0.30 * path[i] / Math.sqrt(365);
  return { i: i + 1, move, be, pnl: x.pnl - run.records[i].pnl, win: move > be };
});
const wins = days.filter((x) => x.win), losses = days.filter((x) => !x.win);
const winSum = wins.reduce((a, x) => a + x.pnl, 0), lossSum = losses.reduce((a, x) => a + x.pnl, 0);
const pAbove = 2 * (1 - 0.8413447460685429);
```

Every delta-hedged long option position pays a bill each day and collects only on some days. The [previous Lesson](#advanced-05-hedged-pnl) wrote both sides into one formula. This Lesson looks at the bill: what it is, how large it is in dollars, how far the stock has to move to cover it, and how it changes as expiration gets close.

## Theta is rent on gamma

Rearrange the Black-Scholes equation from the previous Lesson to solve for [[theta]]:

\[ \Theta = -\tfrac12\,\sigma_i^2 S^2\,\Gamma \;-\; (r-q)\,S\,\Delta \;+\; rV . \]

The first term is the price of gamma. It is the only part that depends on volatility, and it is exactly the second half of the hedged-P&L formula, \(-\tfrac12\Gamma S^2\sigma_i^2\,\delta t\), charged per year. Call it the [[gamma rent]]: what a long-gamma position pays each day for the right to earn \(\tfrac12\Gamma\,\delta S^2\) from the moves. The other two terms are carry, the financing of the option and its hedge, and they are small for short-dated options at today's rates.

:::example The rent on 10 December straddles
Buy 10 ACME December 100 [[straddles|straddle]] at fair value, priced at {{ pct(iv, 0) }}. The position has gamma {{ num(g.gamma, 2) }} shares per $1 and theta {{ signedUsd(g.theta) }} per day. Split the theta with the equation above, per day for the whole position:

- gamma rent \(-\tfrac12\sigma_i^2S^2\Gamma/365\): {{ signedUsd(split.rent) }};
- carry \((-(r-q)S\Delta + rV)/365\): {{ signedUsd(split.carry) }};
- total: {{ signedUsd(split.theta) }}, the same as the library's theta of {{ signedUsd(g.theta) }}.

Nearly all of the theta is rent. The straddle buyer pays about {{ usd(-split.rent) }} a calendar day, every day, for gamma.
:::

```figure compare
{ caption: `The straddles' theta of ${signedUsd(g.theta)} a day is almost all gamma rent (${signedUsd(split.rent)}); carry adds only ${signedUsd(split.carry)}.`, alt: 'Three bars in dollars per day: total theta, gamma rent of almost the same size, and a tiny carry bar.', series: [{ name: 'Dollars per day', tone: 'accent' }], groups: [{ label: 'Theta', values: [split.theta] }, { label: 'Gamma rent', values: [split.rent] }, { label: 'Carry', values: [split.carry] }], fmt: 'usd', axisFmt: 'usd0' }
```

## The break-even move

The day's gamma income is \(\tfrac12\Gamma\,\delta S^2\). Set it equal to the rent and solve for the move:

\[ \tfrac12\,\Gamma\,\delta S^2 = \tfrac12\,\sigma_i^2 S^2\,\Gamma\,\delta t \quad\Longrightarrow\quad \delta S^2 = \sigma_i^2 S^2\,\delta t \quad\Longrightarrow\quad |\delta S| = \sigma_i\,S\,\sqrt{\delta t} . \]

Gamma cancels: the [[break-even move]] does not depend on the position at all, only on the implied volatility and the length of the period. It is one standard deviation of the stock's move over that period, at the implied volatility. The [Core gamma–theta Lesson](#core-05-greek-pnl) found the same number from the Greeks; here it comes straight out of the hedged-P&L formula, and the small carry term is all that separates the two.

The length of a "day" is the practical question.

- **Calendar day.** Theta in this Course is quoted per calendar day, \(\delta t = 1/365\). The break-even is \(\sigma_i S/\sqrt{365}\) = {{ usd(beCal) }} for ACME at {{ pct(iv, 0) }}. From the straddles' full theta and gamma, \(\sqrt{-2\Theta/\Gamma}\) = {{ usd(beFull) }}.
- **Trading day.** The stock moves only on about 252 days a year, but the rent is charged on all 365. If all of the year's variance arrives on trading days, each one has to carry \(\sigma_i^2/252\) and the break-even is \(\sigma_i S/\sqrt{252}\) = {{ usd(beTrd) }}.
- **Weekend.** A calendar-day model charges three days of rent from Friday's close to Monday's close, while the market is open for one. Under that model the move needed over the weekend is \(\sigma_i S\sqrt{3/365}\) = {{ usd(beWkd) }}.

For the Harbor 100 at 5,000 and {{ pct(HBR.iv, 0) }}, the trading-day break-even is \(0.18 \times 5{,}000/\sqrt{252}\) = {{ num(beHbr, 1) }} index points.

```figure ladder
{ caption: `ACME's break-even moves at ${pct(iv, 0)} implied: ${usd(beCal)} per calendar day, ${usd(beTrd)} per trading day, and ${usd(beWkd)} over a weekend charged as three calendar days.`, alt: 'Number line of dollar moves from 0 to 3 with points at the calendar-day, trading-day and weekend break-even moves.', min: 0, max: 3, fmt: 'usd', points: [{ x: beCal, label: 'Calendar day', tone: 's3' }, { x: beTrd, label: 'Trading day', tone: 'accent' }, { x: beWkd, label: 'Weekend', tone: 's4' }], zones: [{ from: 0, to: beCal, label: 'Rent not covered', tone: 'loss' }] }
```

:::practice Which clock desks use
Most desks do not leave the weekend to the calendar. They measure time in trading days, or give weekends and holidays a small weight (often 10% to 30% of a trading day) and known event days such as earnings an extra weight. The rent is then charged where the variance is expected, so the break-even on an ordinary trading day is close to \(\sigma_i S/\sqrt{252}\), {{ usd(beTrd) }} for ACME, and Monday carries no special bill. The [Core Theta Lesson](#core-05-theta) explains why the market already prices most of the weekend's decay before Friday's close.
:::

## Percent squared: a desk's way to say it

Traders rarely compute \(\tfrac12\Gamma S^2\) in their heads. They quote the gamma P&L for a 1% move, \(\tfrac12\Gamma S^2 \times 0.01^2\), and the rent in the same units. For the 10 straddles, a 1% move earns {{ usd(perPct2) }}. A day's move of \(m\) percent then earns \(m^2 \times\) {{ usd(perPct2) }}, and the calendar-day rent is \((\sigma_i\times 100)^2/365\) "percent squared" times that, {{ usd(perPct2 * (iv * 100) ** 2 / 365) }}. In this form the day's P&L reads

\[ \text{P\&L} \approx {{ m$(perPct2) }} \times \left(m^2 - m_{\text{be} }^2\right), \qquad m_{\text{be} } = \frac{\sigma_i \times 100}{\sqrt{365} } = {{ num(iv * 100 / Math.sqrt(365), 2) }} . \]

A 3% day pays \({{ m$(perPct2) }} \times (9 - {{ num((iv * 100) ** 2 / 365, 2) }})\) = {{ usd(perPct2 * (9 - (iv * 100) ** 2 / 365)) }}; a 0.5% day costs {{ usd(-perPct2 * (0.25 - (iv * 100) ** 2 / 365)) }}.

## Winning a third of the days

Because the break-even is one standard deviation, a stock that moves exactly as implied beats it only on the days when its move exceeds one standard deviation: about {{ pct(pAbove, 0) }} of days, for normally distributed moves. The other two-thirds lose a little. The position still breaks even on average because the winning days are large: the gamma income grows with the *square* of the move.

:::example A month that delivered exactly what was priced
Hedge 1,000 ACME calls bought at 30% daily, along a seeded path drawn at 30% volatility. Of the 30 days, {{ int(wins.length) }} moved more than the day's break-even and earned {{ signedUsd(winSum) }} between them; the other {{ int(losses.length) }} lost {{ usd(-lossSum) }}. The month ended at {{ signedUsd(run.pnl) }}.
:::

```figure line
{ caption: `Each day's absolute move against that day's break-even, σS/√365 at the morning's price (between ${usd(Math.min(...days.map((x) => x.be)))} and ${usd(Math.max(...days.map((x) => x.be)))}). Only ${int(wins.length)} of 30 days clear it, yet they earn ${usd(winSum, 0)} against ${usd(-lossSum, 0)} lost on the others.`, alt: 'Dots for the size of each of 30 daily moves, most below a dashed break-even line between about 1.40 and 1.60 dollars and a few well above it.', x: { min: 0, max: 31, fmt: 'num0', label: 'Day' }, y: { fmt: 'usd', zero: true, label: 'Size of the move' }, series: [{ name: 'Break-even move', tone: 'ink', dash: true, points: days.map((x) => [x.i, x.be]) }], dots: days.map((x) => ({ x: x.i, y: x.move, tone: x.win ? 'gain' : 'loss' })) }
```

This is what makes long gamma hard to hold. Most days the position loses, steadily. The profit comes in a few large days that cannot be scheduled. A trader who loses patience after a quiet week and sells the options gives up exactly the days that pay for the rest. Short gamma has the opposite texture: small gains most days, and occasional large losses.

```figure compare
{ caption: `The same month split by day type: ${int(wins.length)} winning days made ${signedUsd(winSum, 0)}, ${int(losses.length)} losing days cost ${usd(-lossSum, 0)}.`, alt: 'Two bars: a tall positive bar for the few days above break-even and a negative bar for the many days below.', series: [{ name: 'Hedged P&L', tone: 'accent' }], groups: [{ label: `${int(wins.length)} days above break-even`, values: [winSum] }, { label: `${int(losses.length)} days below`, values: [lossSum] }] }
```

## Rent into expiration

The break-even move depends only on implied volatility, but the rent and the stakes do not. At the money, gamma grows like \(1/\sqrt{T}\) as expiration approaches, and the rent grows with it. To isolate time, price 10 at-the-money ACME straddles at 30% with 30, 9 and 2 days left, delta-hedge them, and compare one day:

| Days left | Gamma (shares per $1) | Theta per day | Break-even move | P&L if ACME is unchanged | P&L on a move of twice the break-even |
|---|---|---|---|---|---|
{{ byDte.map((x) => `| ${x.d} | ${num(x.gamma, 1)} | ${signedUsd(x.theta)} | ${usd(x.be)} | ${signedUsd(x.still)} | ${signedUsd(x.big)} |`).join('\n') }}

The break-even barely moves. Everything else scales up: with 2 days left a quiet day costs {{ usd(-byDte[2].still) }} and a busy one pays {{ usd(byDte[2].big) }}, against {{ usd(-byDte[0].still) }} and {{ usd(byDte[0].big) }} with 30 days left. The bet is the same; the size is several times larger. (With 2 days left, one day is half the option's remaining life, so the one-day numbers include large changes in gamma itself; the pattern is what matters.)

```figure line
{ caption: `Daily rent on 10 at-the-money straddles at 30%, by days to expiration: ${usd(-byDte[0].theta)} with 30 days left, ${usd(-byDte[1].theta)} with 9, ${usd(-byDte[2].theta)} with 2.`, alt: 'Curve of daily theta in dollars against days to expiration, flat at 60 days and rising steeply over the last ten days.', x: { min: 60, max: 0, fmt: 'days', label: 'Days to expiration' }, y: { fmt: 'usd0', zero: true, label: 'Rent per day' }, series: [{ name: 'Rent per day', tone: 'accent', points: rentCurve }], dots: byDte.map((x) => ({ x: x.d, y: -x.theta, label: usd(-x.theta, 0), tone: 'ink', anchor: 'end' })) }
```

```figure compare
{ caption: `Same break-even, bigger stakes: one quiet day costs ${usd(-byDte[0].still, 0)} with 30 days left and ${usd(-byDte[2].still, 0)} with 2; a move of twice the break-even pays ${usd(byDte[0].big, 0)} and ${usd(byDte[2].big, 0)}.`, alt: 'Grouped bars for 30, 9 and 2 days left: a negative bar for an unchanged day and a positive bar for a large move, both growing toward expiration.', series: [{ name: 'ACME unchanged', tone: 's4' }, { name: 'Move of twice the break-even', tone: 's3' }], groups: byDte.map((x) => ({ label: `${x.d} days left`, values: [x.still, x.big] })), axisFmt: 'usd0' }
```

Expiration week is therefore where gamma traders make and lose the most per day. A long-gamma trader who expects a large move (an announcement, a known event) wants the shortest expiration that covers it; a short-gamma trader who sells short-dated options is collecting the largest rent per day in exchange for the largest daily risk. [Gamma scalping in practice](#advanced-05-gamma-scalping) covers what happens to both on the final days.

:::warning Rent is quoted per day, gains arrive per move
Comparing theta and gamma across expirations by eye misleads. A 2-day option's theta looks alarming and a 60-day option's looks harmless, but both are rent on gamma charged at the same implied volatility, and both break even on the same move. The question is never "is theta large?" but "will realized volatility beat the implied volatility I am paying?"
:::

## Try it

Use the pricer to watch rent and gamma move together. Start with the December 100 call and drag "Days to expiration" from 30 toward 1: theta and gamma both climb. Their ratio does not: work out \(\sqrt{-2\Theta/\Gamma}\) from the panel's theta and gamma and it stays near {{ usd(beCal) }} until the last day or two. Then raise implied volatility and watch the break-even rise in proportion.

```tool pricer
{ S: 100, K: 100, dte: 30, iv: 0.30, type: 'call' }
```

:::key
Theta is mostly gamma rent, \(\tfrac12\sigma_i^2S^2\Gamma\) per year, with a small carry term. A hedged long-gamma position breaks even when the move over a period equals one standard deviation at the implied volatility: \(\sigma_i S/\sqrt{365}\) per calendar day, \(\sigma_i S/\sqrt{252}\) per trading day. Most days fall short and lose a little; the few large days pay for them. Near expiration the break-even is unchanged but the rent and the stakes grow sharply.
:::

```quiz
- q: >-
    HBR is at 5,000 with implied volatility of 18%. A desk measures time in trading days. What daily move does a delta-hedged long HBR straddle need to break even?
  choices:
    - >-
      About {{ num(beHbr, 0) }} points
    - >-
      About {{ num(0.18 * 5000 / Math.sqrt(365), 0) }} points
    - >-
      About {{ num(0.18 * 5000 / 252, 1) }} points
  answer: 0
  explain: >-
    The break-even is one trading day's standard deviation at the implied volatility: \(0.18 \times 5{,}000/\sqrt{252}\) = {{ num(beHbr, 1) }}. Using \(\sqrt{365}\) gives the calendar-day version, {{ num(0.18 * 5000 / Math.sqrt(365), 1) }}, which understates what a trading day must deliver when weekends carry no variance. Dividing by 252 instead of its square root confuses volatility with variance: variance scales with time, volatility with its square root.
- q: >-
    A long straddle position, hedged daily, has \(\tfrac12\Gamma S^2 \times 0.01^2\) = $40 and is priced at 30% implied (calendar-day break-even about 1.57%). ACME moves 2% today. Roughly what does the position make?
  choices:
    - >-
      {{ usd(40 * 4) }}
    - >-
      {{ usd(40 * (4 - 900 / 365)) }}
    - >-
      {{ usd(40 * (2 - 30 / Math.sqrt(365))) }}
  answer: 1
  explain: >-
    In percent-squared units the day earns \(40 \times (2^2 - 1.57^2)\) = {{ usd(40 * (4 - 900 / 365)) }}. {{ usd(160) }} is the gamma income alone, before the rent of \(40 \times 1.57^2\). {{ usd(40 * (2 - 30 / Math.sqrt(365))) }} subtracts the break-even in percent rather than its square; the formula compares squared moves.
- q: >-
    Over a month, ACME's daily moves come in exactly as implied. A delta-hedged long straddle loses money on about two days in three. What happened over the month, most likely?
  choices:
    - >-
      A loss, since most days lost
    - >-
      Roughly break-even, because the minority of large days earn the square of their move
    - >-
      A profit, because long options gain from volatility
  answer: 1
  explain: >-
    With moves at the implied volatility, about {{ pct(pAbove, 0) }} of days beat one standard deviation. Those days pay in proportion to the squared move, so a few of them cover many small losses; on average the month is flat. Counting days instead of dollars gives "a loss". "A profit" forgets that the volatility was already paid for in the price.
- q: >-
    Which change makes a delta-hedged long at-the-money straddle's break-even daily move larger?
  choices:
    - >-
      Moving from 30 days to 2 days to expiration
    - >-
      A rise in implied volatility from 30% to 40%
    - >-
      Doubling the number of straddles
  answer: 1
  explain: >-
    The break-even \(\sigma_i S/\sqrt{365}\) depends only on implied volatility and the stock price, so 40% raises it by a third. Moving toward expiration raises the rent and the gamma together, leaving their ratio, and so the break-even, almost unchanged; that is the tempting answer because the rent itself does grow. Doubling the position doubles both sides too.
```
