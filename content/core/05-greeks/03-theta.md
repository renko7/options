---
title: Theta
summary: Read theta as the daily cost of holding an option, see how it accelerates into expiration, and handle the weekend question.
---

```calc
const row = (dte, K) => chain(ACME, { dte }).rows.find((x) => x.strike === K);
const dtes = [121, 58, 30, 9, 2];
const c100 = row(30, 100).call;
const p100 = row(30, 100).put;
const env = { r: RATE, q: ACME.q };
const legs = [{ kind: 'put', qty: -5, strike: 100, premium: p100.theo, dte: 30, iv: p100.iv }];
const pg = payoff.positionGreeks(legs, 100, 0, env);
const wk = payoff.pnlAt(legs, 100, 7, env);
const drop3 = payoff.pnlAt(legs, 97, 0, env);
const deepPut = bs.greeks({ S: 100, K: 160, T: 1, r: RATE, q: 0, sigma: 0.30, type: 'put' });
const thetaPct2 = -row(2, 100).call.theta / row(2, 100).call.theo;
const thetaPct121 = -row(121, 100).call.theta / row(121, 100).call.theo;
const days30 = Array.from({ length: 30 }, (_, i) => i);
const kG3 = Array.from({ length: 81 }, (_, i) => 85 + i * 0.375);
const thK = (K, d) => bs.greeks({ S: 100, K, T: d / 365, r: RATE, q: ACME.q, sigma: smileIV(ACME, K, d / 365), type: 'call' }).theta;
const wkTheta = c100.theta * 100;
const full = payoff.pnlAt(legs, 100, 29.99, env);
const sG3 = Array.from({ length: 49 }, (_, i) => 94 + i * 0.25);
const tmr = (S) => payoff.pnlAt(legs, S, 1, env);
```

[[Theta]] is the change in an option's price when one day passes and nothing else changes: same stock price, same volatility, same rate. It is the Greek version of [[time decay]], which [Time value and decay](#core-04-time-value) introduced. Theta is negative for almost every option you own, because time value only shrinks, and positive for almost every option you have sold.

## Reading theta

This Course, like most brokers, quotes theta in dollars per share per **calendar day**. The ACME December 100 call, 30 days out, has a theta of {{ usd(c100.theta, 4) }}. If ACME and its volatility are unchanged tomorrow, the call should be worth about {{ usd(-c100.theta, 3) }} less: {{ usd(-c100.theta * 100) }} per contract. The December 100 put has a theta of {{ usd(p100.theta, 4) }}.

The two differ slightly because theta also contains carry. A call holder will pay the strike at expiration; as that payment gets closer its present value rises, so the call loses a little extra each day. A put holder will *receive* the strike, which works the other way and offsets part of the decay. Dividends push slightly in the opposite direction to rates. For short-dated options the carry part is small. For a deep in-the-money put it can win: a one-year 160-strike put on a stock with no dividend, with the stock at $100, has a *positive* theta of {{ usd(deepPut.theta, 4) }} as a European option, because the strike it will collect gets closer every day. (American puts that deep are usually exercised instead, see [Exercise, assignment and expiration](#core-07).)

```figure compare
{ caption: `Each bar is one option's theta per contract per day: what one day passing does to it with nothing else changing. The December 100 call loses ${usd(-c100.theta * 100)} a day and the put a little less, ${usd(-p100.theta * 100)}, because carry works in the put's favour. For the deep in-the-money one-year European 160 put, carry wins outright: theta is ${signedUsd(deepPut.theta * 100)} a day.`, alt: 'Bar chart of theta per contract: the December 100 call and put both negative, the call slightly more so, and a one-year deep in-the-money European put slightly positive.', fmt: 'usd', axisFmt: 'usd0', series: [{ name: 'Theta per contract per day', tone: 'accent' }], groups: [{ label: 'December 100 call', values: [c100.theta * 100] }, { label: 'December 100 put', values: [p100.theta * 100] }, { label: '1-year 160 put (European)', values: [deepPut.theta * 100] }] }
```


:::example Selling five puts and waiting a week
You sell 5 ACME December 100 puts at {{ usd(p100.theo) }} each. Your position theta is the per-share theta times −5 contracts times 100: {{ signedUsd(pg.theta) }} a day. That is what you expect to earn per day if ACME and its volatility do not move.

A week later ACME is still at $100 and nothing else has changed. The puts have 23 days left and you are up {{ usd(wk) }}, a little more than 7 × {{ usd(pg.theta) }} = {{ usd(7 * pg.theta) }}, because theta grows each day as expiration gets closer.

The same position has a delta of {{ signed(pg.delta, 0) }} shares and a gamma of {{ num(pg.gamma, 1) }}. Theta is what you are paid for carrying that risk, not a separate gift.
:::

```figure line
{ caption: `Orange is the profit on the five short December 100 puts with ACME parked at $100, day by day; dashed black is today's theta, ${usd(pg.theta)} a day, carried forward unchanged. The profit curve bends upward, ahead of the straight ${usd(pg.theta)}-a-day line: ${usd(wk)} after 7 days, then faster as expiration nears.`, alt: 'Line chart of the short put position P&L against days passed, curving upward above a dashed straight line of constant theta.', x: { min: 0, max: 30, fmt: 'num0', label: 'Days since the sale (ACME unchanged)' }, y: { fmt: 'usd0', label: 'P&L, five contracts', zero: true }, series: [{ name: 'Short 5 puts', tone: 'put', points: days30.concat([30]).map((d) => [d, payoff.pnlAt(legs, 100, d, env)]) }, { name: `Today's theta × days`, tone: 'ink', dash: true, points: [[0, 0], [30, 30 * pg.theta]] }], dots: [{ x: 7, y: wk, label: `Day 7: ${signedUsd(wk, 0)}`, anchor: 'start', below: true }, { x: 30, y: full, tone: 'gain', label: `Expiration: the whole ${usd(full, 0)} premium`, anchor: 'end', below: false }] }
```


## Theta accelerates into expiration

Here are the at-the-money 100 call's price and theta at each expiration, from the chain:

| Days left | 100 call | Theta per day | Theta as % of price |
|---|---|---|---|
{{ dtes.map((d) => `| ${d} | ${usd(row(d, 100).call.theo)} | ${usd(row(d, 100).call.theta, 4)} | ${pct(-row(d, 100).call.theta / row(d, 100).call.theo, 1)} |`).join('\n') }}

The dollar decay per day rises steadily as expiration approaches, and the percentage rises much faster. With 121 days left the call loses {{ pct(thetaPct121, 1) }} of its value a day; with 2 days left it loses {{ pct(thetaPct2, 0) }} a day. This is the square-root-of-time curve from Module 4 measured one day at a time.

```figure compare
{ caption: `Each bar is the at-the-money 100 call's daily theta divided by its price, at one expiration: ${pct(thetaPct121, 1)} a day with 121 days left, ${pct(-row(30, 100).call.theta / row(30, 100).call.theo, 1)} at 30 days, ${pct(thetaPct2, 0)} with 2 days left.`, alt: 'Bar chart of theta as a percentage of price for the at-the-money call at 121, 58, 30, 9 and 2 days, rising sharply at the end.', fmt: 'pct1', axisFmt: 'pct', series: [{ name: 'Daily decay as % of price', tone: 'call' }], groups: dtes.map((d) => ({ label: `${d} days`, values: [-row(d, 100).call.theta / row(d, 100).call.theo] })) }
```


Away from the money the picture is different. Here is theta for an in-the-money, an at-the-money and an out-of-the-money call:

| Days left | 90 call | 100 call | 110 call |
|---|---|---|---|
{{ dtes.map((d) => `| ${d} | ${usd(row(d, 90).call.theta, 4)} | ${usd(row(d, 100).call.theta, 4)} | ${usd(row(d, 110).call.theta, 4)} |`).join('\n') }}

```figure line
{ caption: `Theta of 30-day (blue), 9-day (green) and 2-day (black) ACME calls at each strike, with ACME at $100. With 30 days left it is a broad, shallow dip; with 2 days left it is a deep spike at the 100 strike (${usd(row(2, 100).call.theta)} a day), while the 90 and 110 calls barely decay at all.`, alt: 'Three curves of call theta against strike: a shallow dip at 30 days, deeper at 9 days, and a sharp narrow spike at the 100 strike at 2 days.', x: { min: 85, max: 115, fmt: 'strike', label: 'Strike (ACME at $100)' }, y: { fmt: 'usd', label: 'Theta per share per day' }, series: [{ name: '30 days', tone: 'call', points: kG3.map((k) => [k, thK(k, 30)]) }, { name: '9 days', tone: 's3', points: kG3.map((k) => [k, thK(k, 9)]) }, { name: '2 days', tone: 'ink', points: kG3.map((k) => [k, thK(k, 2)]) }], marks: [{ x: 100, label: `100 strike: ${usd(thK(100, 30))} at 30 days, ${usd(thK(100, 9))} at 9, ${usd(thK(100, 2))} at 2` }], dots: [{ x: 100, y: thK(100, 30), tone: 'call' }, { x: 100, y: thK(100, 9), tone: 's3' }, { x: 100, y: thK(100, 2), tone: 'ink' }] }
```


The at-the-money option's theta keeps climbing to the end. The in-the-money and out-of-the-money options' thetas peak and then *shrink*, because in the last days they have little time value left to lose: the 110 call is nearly worthless and the 90 call is nearly pure intrinsic value. So "theta accelerates near expiration" is true at the money and false away from it. The further an option is from the money, the earlier its theta peaks: weeks or even months before expiration.

```tool greeks-explorer
{ greek: 'theta', type: 'call', K: 100, iv: 0.30, x: 'dte' }
```

## The weekend question

A Black-Scholes model counting calendar days says a Friday-to-Monday weekend costs three days of theta. But the market is closed for two of them, and the stock cannot move while it is closed. Does an option seller really collect three days of decay over a weekend?

Mostly, no, at least not for free. Traders know the weekend is coming, and option prices adjust ahead of it. In practice:

- Many professional models measure time in **trading days**, or give weekend days and holidays a small weight, so the decay is spread across the trading days instead of landing on Monday.
- Market makers lower their quoted volatility through Friday, which lowers prices the same way time decay would. By Friday's close, most of the weekend's decay is already in the price.

```figure compare
{ caption: `Grey bars are a calendar-day model, green a trading-day model, each showing the decay it books on each trading day of one week. One week of decay on a December 100 call contract, ${usd(-wkTheta * 7)} in total, assigned two ways. A calendar-day model books three days of it on Monday; a trading-day model spreads the same total evenly, ${usd(-wkTheta * 7 / 5)} a session.`, alt: 'Grouped bar chart of daily decay from Tuesday to Monday: the calendar-day model has a large Monday bar, the trading-day model equal bars each day.', fmt: 'usd', axisFmt: 'usd0', series: [{ name: 'Calendar-day model', tone: 'muted' }, { name: 'Trading-day model', tone: 'accent' }], groups: ['Tue', 'Wed', 'Thu', 'Fri', 'Mon'].map((d) => ({ label: d, values: [d === 'Mon' ? -wkTheta * 3 : -wkTheta, -wkTheta * 7 / 5] })) }
```


So selling an option at Friday's close and buying it back on Monday's open does not, on average, capture three days of theta, and it leaves you exposed to weekend news with the market shut. The theta on your screen is a useful measure of daily cost. Expect the decay to show up spread across the week, not on a calendar.

:::practice How professionals use theta
Traders look at the theta of their whole book each morning: it is the cost (or income) of standing still for a day. They never look at it alone. A large positive theta always comes with negative gamma, because both come from having sold options. Knowing how much you collect per day only matters next to knowing how big a move would wipe it out, which is the gamma–theta trade-off in [Estimating P&L with the Greeks](#core-05-greek-pnl).
:::

:::warning Theta is not income
A short option position with positive theta "earns" that amount only on days when nothing else happens. One ordinary move can cost a week of theta. The five short puts above collect {{ usd(pg.theta) }} a day; a sudden $3 drop in ACME would cost {{ usd(-drop3) }}, about {{ num(-drop3 / pg.theta, 0) }} days of theta.
:::

```figure line
{ caption: `The five short December 100 puts' profit or loss at each ACME price: dashed orange if a day passes first, solid orange if ACME jumps right now; the two lines lie almost on top of each other, because one day's theta is small. If ACME is unchanged after a day, the position collects its theta, ${signedUsd(tmr(100))}. The curve falls steeply as ACME drops: a sudden move to $97 shows ${signedUsd(drop3, 0)}, about ${num(-drop3 / pg.theta, 0)} days of theta gone in one move.`, alt: 'Line chart of the short put position P&L against ACME price, now and after one day: a small gain at $100 after a day, falling steeply as ACME falls.', x: { min: 94, max: 106, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'usd0', label: 'P&L, five short puts', zero: true }, series: [{ name: 'ACME jumps now', tone: 'put', points: sG3.map((x) => [x, payoff.pnlAt(legs, x, 0, env)]) }, { name: 'After one day', tone: 'put', dash: true, points: sG3.map((x) => [x, tmr(x)]) }], dots: [{ x: 100, y: tmr(100), tone: 'gain', label: `Quiet day: ${signedUsd(tmr(100), 0)}`, anchor: 'start', below: true }, { x: 97, y: drop3, tone: 'loss', label: `ACME −$3 now: ${signedUsd(drop3, 0)}`, anchor: 'start', below: true }] }
```


:::key
Theta is the change in an option's price per calendar day with everything else fixed: negative for long options, positive for short ones. At-the-money theta grows steadily into expiration and as a share of price it explodes; away-from-the-money theta peaks earlier, the earlier the further from the money. Weekend decay is mostly priced in before Monday, so it is not a free three days.
:::

```quiz
- q: >-
    You own 3 ACME December 100 calls with a theta of {{ usd(c100.theta, 4) }}. If nothing else changes, how much do they lose overnight?
  choices:
    - >-
      {{ usd(-c100.theta, 3) }}
    - >-
      {{ usd(-c100.theta * 300) }}
    - >-
      {{ usd(-c100.theta * 3) }}
  answer: 1
  explain: >-
    Theta is per share per day. Three contracts cover 300 shares, so the loss is {{ usd(-c100.theta, 4) }} × 300 = {{ usd(-c100.theta * 300) }}. {{ usd(-c100.theta * 3) }} forgets the contract multiplier, and {{ usd(-c100.theta, 3) }} forgets both the multiplier and the number of contracts.
- q: >-
    Which ACME call loses the largest *percentage* of its value per day?
  choices:
    - >-
      The 121-day 100 call
    - >-
      The 30-day 100 call
    - >-
      The 2-day 100 call
  answer: 2
  explain: >-
    At the money, theta as a share of price rises sharply into expiration: about {{ pct(thetaPct2, 0) }} a day at 2 days against {{ pct(thetaPct121, 1) }} at 121 days. The 121-day call has the largest price, and its theta in dollars is not tiny, which makes it tempting, but it gives up only a small slice of that price each day.
- q: >-
    With 2 days left, ACME at $100, which option has the smallest theta in dollars?
  choices:
    - >-
      The 100 call
    - >-
      The 110 call
    - >-
      They are about the same, because theta accelerates for every option near expiration
  answer: 1
  explain: >-
    The 110 call has almost no value left to lose, so its theta is practically zero, while the 100 call's is {{ usd(row(2, 100).call.theta, 4) }}. Acceleration into expiration is an at-the-money effect; out-of-the-money options do most of their decaying earlier.
- q: >-
    It is Friday afternoon. You plan to sell an at-the-money ACME option at the close and buy it back Monday morning to "collect three days of theta." What is the main flaw?
  choices:
    - >-
      Theta does not apply to weekends at all
    - >-
      Prices already reflect most of the weekend's decay by Friday's close, and you carry weekend news risk with the market closed
    - >-
      Theta is only paid on expiration day
  answer: 1
  explain: >-
    Market makers anticipate the weekend by lowering their volatilities through Friday or by counting time in trading days, so Friday's closing price already includes most of the decay. What is left is not free: a short at-the-money option over a weekend is short gamma, with no chance to adjust until Monday. Time does pass over a weekend, so "does not apply" goes too far.
```
