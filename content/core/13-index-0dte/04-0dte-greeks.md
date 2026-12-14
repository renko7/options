---
title: "0DTE: the Greeks on the last day"
summary: Measure time in hours to see what gamma and theta do to an option on its expiration day, and why same-day options behave unlike anything else on the chain.
---

```calc
const hrs = (h) => h / 24 / 365;
const g = (S, K, T, type) => bs.greeks({ S, K, T, r: RATE, q: HBR.q, sigma: smileIV(HBR, K, T), type });
const T0 = hrs(6.5);
const T7 = 7 / 365;
const iv0 = smileIV(HBR, 5000, T0);
const iv7 = smileIV(HBR, 5000, T7);
const a0 = g(5000, 5000, T0, 'call');
const a7 = g(5000, 5000, T7, 'call');
const perHour = (x) => x.annual.theta / 365 / 24;
const a3 = g(5000, 5000, hrs(3), 'call');
const a1 = g(5000, 5000, hrs(1), 'call');
const up0 = g(5025, 5000, T0, 'call');
const up7 = g(5025, 5000, T7, 'call');
const em0 = 5000 * iv0 * Math.sqrt(T0);
const em7 = 5000 * iv7 * Math.sqrt(T7);
const gammaRatio = a0.gamma / a7.gamma;
const tradingT = bs.price({ S: 5000, K: 5000, T: 1 / 252, r: RATE, q: HBR.q, sigma: iv0, type: 'call' });
// Figures
const sGrid = Array.from({ length: 41 }, (_, i) => 4900 + i * 5);
const hGrid = Array.from({ length: 66 }, (_, i) => 6.5 - i * 0.1).filter((h) => h > 0.02);
const vGrid = Array.from({ length: 41 }, (_, i) => 4950 + i * 2.5);
const weekDays = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20'];
```

For most of an option's life, the Greeks change slowly enough that "delta about one half, losing a few dollars a day" is a useful description for a day or a week. On the last day, that stops being true. The same at-the-money option that barely moved a week ago can go from a coin flip to a certainty in a few points of the index, and lose a large part of its value in an hour. This Lesson measures that, using time in hours.

## Measuring time in hours

The pricing formulas use time in years. For an option with a week left, \( T = 7/365 \). For an option on its last day, with the 6.5-hour session ahead of it, a natural choice is to count those hours as calendar time:

\[ T = \frac{6.5}{24 \times 365} \approx {{ num(T0, 6) }} \text{ years.} \]

That is about {{ num(T7 / T0, 0) }} times shorter than a week. Because an option's time value scales roughly with \( \sqrt{T} \), and gamma with \( 1/\sqrt{T} \), the last day magnifies both.

## Gamma: delta becomes a switch

:::example HBR at-the-money call: one week left versus the last morning
HBR is at 5,000. Compare the 5,000 call with 7 days left and on the morning of its expiration day, 6.5 hours before the close. The chain's implied volatility is {{ pct(iv7) }} for the week and {{ pct(iv0) }} for the last day.

| | 7 days left | 6.5 hours left |
|---|---|---|
| Price (points) | {{ num(a7.price) }} | {{ num(a0.price) }} |
| Delta | {{ num(a7.delta) }} | {{ num(a0.delta) }} |
| Gamma (delta per point) | {{ num(a7.gamma, 4) }} | {{ num(a0.gamma, 4) }} |
| Delta if HBR rises 25 points to 5,025 | {{ num(up7.delta) }} | {{ num(up0.delta) }} |
| Expected one-standard-deviation move to expiration | about {{ num(em7, 0) }} points | about {{ num(em0, 0) }} points |

Gamma is about {{ num(gammaRatio, 0) }} times larger on the last morning. A 25-point move, half a percent, barely changes the weekly option's delta, but takes the same-day option from a coin flip to about {{ num(up0.delta) }}: nearly the full exposure of the index. In dollars, the same-day call went from {{ usd(a0.price * 100) }} to {{ usd(up0.price * 100) }} on that move; the weekly call from {{ usd(a7.price * 100) }} to {{ usd(up7.price * 100) }}.
:::

```figure line
{ caption: `The table's dollar outcome, drawn. Blue is the value of one HBR 5,000 call with 6.5 hours left; dashed green is the same call with 7 days left, each against where HBR stands. A 25-point rise from 5,000 to 5,025 takes the same-day call from ${usd(a0.price * 100, 0)} to ${usd(up0.price * 100, 0)}, ${num(up0.price / a0.price, 1)} times its value; the weekly call goes from ${usd(a7.price * 100, 0)} to ${usd(up7.price * 100, 0)}, ${num(up7.price / a7.price, 1)} times.`, alt: `Value of the HBR 5,000 call against index level for 6.5 hours and 7 days left: the same-day curve is near zero below 4,975 and climbs steeply; the weekly curve is higher and gentler. Values at 5,000 and 5,025 are marked on both.`, x: { min: 4950, max: 5050, fmt: 'index', label: 'HBR level' }, y: { fmt: 'usd0', label: 'Call value, one contract', min: 0 }, series: [{ name: '6.5 hours left', tone: 'call', points: vGrid.map((x) => [x, g(x, 5000, T0, 'call').price * 100]) }, { name: '7 days left', tone: 's3', dash: true, points: vGrid.map((x) => [x, g(x, 5000, T7, 'call').price * 100]) }], dots: [{ x: 5000, y: a0.price * 100, label: usd(a0.price * 100, 0), tone: 'call', anchor: 'end', below: false }, { x: 5025, y: up0.price * 100, label: usd(up0.price * 100, 0), tone: 'call', anchor: 'start', below: true }, { x: 5000, y: a7.price * 100, label: usd(a7.price * 100, 0), tone: 's3', anchor: 'end', below: false }, { x: 5025, y: up7.price * 100, label: usd(up7.price * 100, 0), tone: 's3', anchor: 'end', below: false }] }
```

```figure line
{ caption: `Delta of the HBR 5,000 call across HBR levels. Blue is the same-day call (6.5 hours left), dashed green the weekly. With 7 days left it changes gently; with 6.5 hours left it climbs from near 0 to near 1 within about ±50 points of the strike. At 5,025 the same-day call's delta is ${num(up0.delta)}, the weekly's ${num(up7.delta)}.`, alt: 'Delta of the HBR 5,000 call against index level for 7 days and 6.5 hours to expiration: the same-day curve is a steep S-shape around 5,000, the weekly curve much flatter.', x: { min: 4900, max: 5100, fmt: 'index', label: 'HBR level' }, y: { fmt: 'num', label: 'Delta', min: 0, max: 1 }, series: [{ name: '6.5 hours left', tone: 'call', points: sGrid.map((x) => [x, g(x, 5000, T0, 'call').delta]) }, { name: '7 days left', tone: 's3', dash: true, points: sGrid.map((x) => [x, g(x, 5000, T7, 'call').delta]) }], dots: [{ x: 5025, y: up0.delta, label: `5,025: ${num(up0.delta)}`, tone: 'call', anchor: 'end', below: false }, { x: 5025, y: up7.delta, label: `5,025: ${num(up7.delta)}`, tone: 's3', anchor: 'start', below: true }] }
```


That is what traders mean when they say [[0DTE]] options have "explosive gamma". Near the strike, a same-day option behaves like a switch: small index moves flip it between nearly worthless and nearly all intrinsic value. For a holder that is cheap, fast leverage. For a writer it means the position's delta can change sign and size within minutes, so a hedge set at 10:00 can be wrong by 10:15.

Move the sliders below. Set Expiration 1 to 1 day and compare the gamma curve with the 7- and 30-day curves: the same strike, but a far taller and narrower spike. The tool's shortest setting is one day; the last hours of an expiration day are more extreme still.

```tool greeks-explorer
{ greek: 'gamma', type: 'call', K: 5000, S: 5000, iv: iv0, q: HBR.q, dtes: [1, 7, 30] }
```

## Theta: decay by the hour

A per-day theta is meaningless for an option that has less than a day to live. Measure it per hour instead.

:::example How the at-the-money call decays through its last day
If HBR stays exactly at 5,000, the 5,000 call is worth:

- {{ num(a0.price) }} points at the open (6.5 hours left), decaying at about {{ num(-perHour(a0)) }} points an hour;
- {{ num(a3.price) }} points with 3 hours left, decaying at about {{ num(-perHour(a3)) }} points an hour;
- {{ num(a1.price) }} points with 1 hour left, decaying at about {{ num(-perHour(a1)) }} points an hour;
- zero at the close.

Its "theta per day" at the open is {{ num(a0.theta) }} points, more than the whole option is worth: the per-day number assumes a full day of decay the option does not have. The weekly call's theta, by comparison, is {{ num(a7.theta) }} points a day, about {{ num(-perHour(a7)) }} an hour.
:::

```figure line
{ caption: `The line is the value, in index points, of the at-the-money 5,000 call through its last session with HBR pinned at 5,000; each dot gives the value and the hourly decay at that moment. ${num(a0.price)} points at the open, losing ${num(-perHour(a0))} an hour; ${num(a3.price)} with 3 hours left, losing ${num(-perHour(a3))}; ${num(a1.price)} with 1 hour left, losing ${num(-perHour(a1))}; zero at the close. The weekly call, by comparison, loses ${num(-perHour(a7))} an hour.`, alt: 'Value of the at-the-money call against hours left, from 6.5 at the open down to zero at the close: a curve that falls faster near the end, with the open, 3-hour and 1-hour values marked.', x: { min: 6.5, max: 0, fmt: 'num0', label: 'Hours left in the session' }, y: { fmt: 'num', label: 'Call value (points)', min: 0 }, series: [{ name: 'HBR 5,000 call', tone: 'call', points: hGrid.map((h) => [h, g(5000, 5000, hrs(h), 'call').price]).concat([[0, 0]]) }], dots: [{ x: 6.5, y: a0.price, label: `Open: ${num(a0.price)}, −${num(-perHour(a0))}/h`, tone: 'call', anchor: 'start', below: false }, { x: 3, y: a3.price, label: `3 h: ${num(a3.price)}, −${num(-perHour(a3))}/h`, tone: 'call', anchor: 'start', below: false }, { x: 1, y: a1.price, label: `1 h: ${num(a1.price)}, −${num(-perHour(a1))}/h`, tone: 'call', anchor: 'end', below: true }] }
```


The decay accelerates as the close approaches, because theta for an at-the-money option grows like \( 1/\sqrt{T} \). For a buyer, every hour without a move costs more than the hour before. For a seller, the last hours pay the most, in exchange for carrying the largest gamma.


## Vega: small on the last day

Vega scales with \( \sqrt{T} \), so it shrinks as expiration approaches, the opposite of gamma and theta. The at-the-money HBR call's vega is {{ num(a7.vega) }} points per volatility point with a week left, but only {{ num(a0.vega) }} on the last morning. A five-point jump in implied volatility would add about {{ num(5 * a0.vega) }} points to the same-day option, against the {{ num(up0.price - a0.price) }} points a 25-point index move adds.

```figure compare
{ caption: `What moves each HBR 5,000 call, in index points. Blue is the same-day call (6.5 hours left), green the weekly (7 days left); each pair of bars is what one change adds to its value. On the last morning a 25-point index move adds ${num(up0.price - a0.price)} points and a 5-point jump in implied volatility only ${num(5 * a0.vega)}; with a week left the two are about equal, ${num(up7.price - a7.price)} and ${num(5 * a7.vega)}.`, alt: 'Grouped bars for the same-day and weekly calls: the gain from a 25-point index move and from a 5-point rise in implied volatility; for the same-day call the index move dominates.', fmt: 'num', axisFmt: 'num', series: [{ name: 'Same-day call', tone: 'call' }, { name: 'Weekly call', tone: 's3' }], groups: [{ label: 'HBR +25 points', values: [up0.price - a0.price, up7.price - a7.price] }, { label: 'Implied vol +5 points', values: [5 * a0.vega, 5 * a7.vega] }] }
```


So a same-day option is mostly a bet on how far the index actually moves in the next few hours (realized volatility) against how much decay you pay for it. Implied volatility still matters, because it sets the price you pay or receive at entry, but once you hold the position, changes in it move your profit and loss far less than moves in the index do. That is very different from a 30-day option, whose value can swing on a change in implied volatility with the index standing still, as [Implied volatility](#core-06) showed.

## A caveat on the clock

Counting the session's 6.5 hours as calendar time is one convention. Many desks instead measure options in *trading time*, treating each trading day as an equal share of the year's volatility (\( 1/252 \) of a year for a full session) because most price movement happens while markets are open. On that convention, the same call at the same {{ pct(iv0) }} volatility is worth {{ num(tradingT) }} points at the open instead of {{ num(a0.price) }}. Neither is "right"; what matters is that you compare implied volatilities measured the same way. Quoted 0DTE implied volatilities depend heavily on the time convention a platform uses, which is why the same option can show very different implied volatilities on two platforms.

```figure compare
{ caption: `One option, two clocks, the same ${pct(iv0)} volatility: counting the session as 6.5 calendar hours gives ${num(a0.price)} points at the open; counting it as 1/252 of a year gives ${num(tradingT)}. Compare implied volatilities only on the same convention.`, alt: 'Two bars: the at-the-money call value at the open under calendar-time and under trading-time conventions, the second noticeably higher.', fmt: 'num', axisFmt: 'num', series: [{ name: 'Call value at the open (points)', tone: 'call' }], groups: [{ label: 'Calendar time (6.5 h)', values: [a0.price] }, { label: 'Trading time (1/252 year)', values: [tradingT] }] }
```


:::rule Daily expirations (as of 2026)
SPX and XSP options have expirations every weekday, Monday to Friday, so a same-day (0DTE) option exists on every trading day. Options on SPY and a few other large ETFs also expire every weekday. Single-stock options generally have fewer expirations: standard monthlies and, for many actively traded stocks, Friday weeklies. Exchanges add and change expirations; check the chain.
:::

```figure timeline
{ caption: `One week of expirations, the week of the Course's today (${longDate(TODAY)}). Every weekday, SPX (SPXW series), XSP and SPY each have a series expiring that day, so a 0DTE option exists every trading day. ACME, a single stock, has only Friday's: the November monthly. Friday also brings the AM-settled standard SPX monthly, which stops trading on Thursday.`, alt: 'Timeline of the five weekdays from Monday November 16 to Friday November 20: index and large-ETF options expire every day; ACME and the AM-settled SPX monthly only on Friday.', start: weekDays[0], end: weekDays[4], events: [{ date: weekDays[0], label: 'SPXW, XSP, SPY expire', tone: 'accent' }, { date: weekDays[1], label: 'SPXW, XSP, SPY', tone: 'accent' }, { date: weekDays[2], label: 'SPXW, XSP, SPY: today', tone: 'accent' }, { date: weekDays[3], label: 'SPXW, XSP, SPY', tone: 'accent' }, { date: weekDays[4], label: '+ ACME, SPX monthly (AM)', tone: 'warn' }] }
```

:::key
On its last day an option's time is measured in hours, and that magnifies gamma and theta. An at-the-money HBR call with 6.5 hours left has about {{ num(gammaRatio, 0) }} times the gamma of a one-week call, so a half-percent move nearly turns it into the index itself, and it decays by the hour, faster toward the close. Per-day theta is meaningless for a same-day option, and implied volatility depends on the time convention used.
:::

```quiz
- q: >-
    HBR is at 5,000. The 5,000 call has 6.5 hours left and a delta of {{ num(a0.delta) }}. HBR rises 25 points. Roughly what is the call's delta now?
  choices:
    - >-
      About {{ num(a0.delta) }}; 25 points is a small move
    - >-
      About {{ num(up0.delta) }}
    - >-
      Exactly 1.00
  answer: 1
  explain: >-
    With gamma of {{ num(a0.gamma, 4) }} per point at this stage, a 25-point move shifts delta to about {{ num(up0.delta) }}. For a weekly option the same move would barely change delta ({{ num(up7.delta) }}), which is why the "small move" intuition fails on the last day. Delta reaches exactly 1.00 only at expiration once the call is in the money.
- q: >-
    At the open, the at-the-money HBR call is worth {{ num(a0.price) }} points and its per-day theta is {{ num(a0.theta) }}. What is the right reading?
  choices:
    - >-
      It will lose {{ num(-a0.theta) }} points today
    - >-
      Per-day theta assumes a full day the option does not have; measure decay per hour, about {{ num(-perHour(a0)) }} points now and faster later
    - >-
      Theta is positive for long options on their last day
  answer: 1
  explain: >-
    The option can lose at most its {{ num(a0.price) }} points of value, so a per-day theta larger than that is an artifact of the units. Hourly theta is the useful measure, and it rises toward the close. Theta is negative for a long option on every day, including the last.
- q: >-
    Why do short 0DTE positions need closer watching than the same strikes one week out?
  choices:
    - >-
      Their gamma is much larger, so their delta can swing sharply on a modest index move
    - >-
      Same-day options cannot be closed before expiration
    - >-
      They are American-style
  answer: 0
  explain: >-
    Gamma for the same-day at-the-money option is about {{ num(gammaRatio, 0) }} times the weekly option's, so a short position's exposure can grow from small to large within minutes. Same-day options trade until 4:00 p.m. ET and can be closed any time before then, and SPX-style index options are European.
- q: >-
    Two platforms show very different implied volatilities for the same 0DTE option at the same price. What is the most likely reason?
  choices:
    - >-
      One platform has stale prices
    - >-
      They measure the time remaining differently (calendar hours versus trading time, for example)
    - >-
      Implied volatility cannot be calculated on expiration day
  answer: 1
  explain: >-
    With so little time left, the time convention dominates the calculation: the same price implies a much lower volatility if more time is assumed to remain. Stale data is possible but is not the usual cause. Implied volatility can be calculated on the last day; it just needs a stated clock.
```
