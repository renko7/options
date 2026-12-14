---
title: Term structure and VIX
summary: Read how implied volatility changes with time to expiration, compute the volatility the market implies between two expirations, and interpret the VIX index.
---

```calc
const dtes = EXPIRATIONS.map((e) => e.dte);
const atmIv = (u, d) => smileIV(u, u.spot, d / 365);
const s30 = atmIv(ACME, 30), s58 = atmIv(ACME, 58);
const fwd = Math.sqrt((s58 * s58 * 58 - s30 * s30 * 30) / (58 - 30));
const v30 = s30 * s30 * 30 / 365, v58 = s58 * s58 * 58 / 365;
const vixLike = 0.20;
const mv30 = vixLike * Math.sqrt(30 / 365);
const mvDay = vixLike / Math.sqrt(252);
const hbr30 = atmIv(HBR, 30);
const dG5 = Array.from({ length: 79 }, (_, i) => 2 + i * 5).concat([394]);
const vixSettle = new Date(Date.parse(expiryDate(58) + 'T12:00:00Z') - 30 * 864e5).toISOString().slice(0, 10);
const futB = 22, futA = 21, rollLoss = futB - futA;
const tv = (d) => atmIv(ACME, d) ** 2 * d / 365;
const stressed = (d) => atmIv(ACME, 394) + 0.02 + 0.15 * Math.exp(-d / 60);
```

The [previous Lesson](#core-06-skew-and-smile) looked at implied volatility across strikes for one expiration. This one looks across expirations for one strike, the at-the-money strike. That curve, implied volatility against time to expiration, is the [[term structure]] of volatility. Its shape tells you what the market thinks about the near future compared with the long run, and it is the shape behind the most watched number in options, the VIX.

## ACME's term structure

The at-the-money implied volatility of each listed ACME expiration, with ACME at $100:

| Days to expiration | {{ dtes.join(' | ') }} |
|---|{{ dtes.map(() => '---').join('|') }}|
| ACME | {{ dtes.map((d) => pct(atmIv(ACME, d), 1)) .join(' | ') }} |
| HBR | {{ dtes.map((d) => pct(atmIv(HBR, d), 1)).join(' | ') }} |

Both curves rise with time to expiration: short-dated options carry lower implied volatility than long-dated ones. This upward slope is the normal state in calm markets, and traders often call it contango (a word borrowed from futures markets).

```figure line
{ caption: `Purple is ACME's at-the-money implied volatility at each time to expiration, green the HBR index's; the dots are the listed expirations. Both slope up: ACME from ${pct(atmIv(ACME, 2), 1)} at 2 days to ${pct(atmIv(ACME, 394), 1)} at 394, HBR from ${pct(atmIv(HBR, 2), 1)} to ${pct(atmIv(HBR, 394), 1)}.`, alt: 'Two rising curves of at-the-money implied volatility against days to expiration, ACME above HBR, with dots at the listed expirations.', x: { min: 0, max: 400, fmt: 'days', label: 'Days to expiration' }, y: { fmt: 'pct', label: 'At-the-money implied volatility' }, series: [{ name: 'ACME (stock)', tone: 's4', points: dG5.map((d) => [d, atmIv(ACME, d)]) }, { name: 'HBR (index)', tone: 'accent', points: dG5.map((d) => [d, atmIv(HBR, d)]) }], dots: dtes.map((d) => ({ x: d, y: atmIv(ACME, d), tone: 's4' })).concat(dtes.map((d) => ({ x: d, y: atmIv(HBR, d), tone: 'accent' }))).concat([{ x: 30, y: atmIv(ACME, 30), tone: 's4', label: `ACME 30 days: ${pct(atmIv(ACME, 30), 1)}`, anchor: 'start', below: false }, { x: 394, y: atmIv(ACME, 394), tone: 's4', label: `394 days: ${pct(atmIv(ACME, 394), 1)}`, anchor: 'end', below: false }, { x: 30, y: atmIv(HBR, 30), tone: 'accent', label: `HBR 30 days: ${pct(atmIv(HBR, 30), 1)}`, anchor: 'start', below: true }, { x: 394, y: atmIv(HBR, 394), tone: 'accent', label: `394 days: ${pct(atmIv(HBR, 394), 1)}`, anchor: 'end', below: true }]) }
```


The reason is that volatility tends to revert to a long-run average. When markets have been calm, short-dated implied volatility reflects that calm, while long-dated implied volatility stays nearer the average of calm and turbulent periods, plus a premium for the chance that something changes over a long horizon.

```tool vol-surface
{ underlying: 'ACME', view: 'term' }
```

## When the curve inverts

In a sell-off the curve flips. Short-dated implied volatility jumps, often by many points in a day, while long-dated implied volatility rises only a little, because the market expects the turmoil to fade. The curve then slopes *down*: inverted, or in backwardation. An inverted term structure is one of the clearest signs of market stress, and it usually reverts to upward-sloping as the stress passes.

```figure line
{ caption: `An illustration of inversion. Solid purple is today's ACME at-the-money implied volatility by expiration, which slopes up; dashed is an illustrative stress day. On a stress day short-dated implied volatility might jump ${num((stressed(9) - atmIv(ACME, 9)) * 100, 0)} points at 9 days while the one-year rises about ${num((stressed(394) - atmIv(ACME, 394)) * 100, 0)}, so the curve slopes down.`, alt: 'Two curves of implied volatility against days to expiration: today rising gently, and an illustrative stress curve starting much higher at short maturities and falling toward the long end.', x: { min: 0, max: 400, fmt: 'days', label: 'Days to expiration' }, y: { fmt: 'pct', label: 'At-the-money implied volatility' }, series: [{ name: 'Today (contango)', tone: 's4', points: dG5.map((d) => [d, atmIv(ACME, d)]) }, { name: 'Stress day, illustrative (inverted)', tone: 'warn', dash: true, points: dG5.map((d) => [d, stressed(d)]) }], dots: [{ x: 9, y: stressed(9), tone: 'warn', label: `9 days: ${pct(atmIv(ACME, 9), 0)} → ${pct(stressed(9), 0)}`, anchor: 'start', below: false }, { x: 9, y: atmIv(ACME, 9), tone: 's4' }, { x: 394, y: stressed(394), tone: 'warn', label: `394 days: ${pct(atmIv(ACME, 394), 0)} → ${pct(stressed(394), 0)}`, anchor: 'end', below: false }, { x: 394, y: atmIv(ACME, 394), tone: 's4' }] }
```


Two consequences for positions:

- Short-dated implied volatility moves much more than long-dated. A 2-point move in one-year volatility often comes with a much larger move at one month. That is why vega alone overstates the volatility risk of long-dated options relative to short-dated ones, as [Vega and rho](#core-05-vega-and-rho) noted.
- Trades that buy one expiration and sell another, such as [[calendar spreads|calendar spread]], are bets on the shape of this curve, not only on its level.

## The volatility between two expirations

Because variance adds across time, the term structure contains a hidden forecast: the volatility the market implies for the period *between* two expirations.

:::derivation Forward volatility
Write the total implied variance to an expiration as \(\sigma^2 T\): the square of its implied volatility times its time in years. If the period to the first expiration \(T_1\) and the period from \(T_1\) to \(T_2\) are independent, their variances add:

\[ \sigma_2^2\,T_2 = \sigma_1^2\,T_1 + \sigma_{1\to2}^2\,(T_2 - T_1) , \]

where \(\sigma_{1\to2}\) is the volatility implied for the period between them. Solve for it:

\[ \sigma_{1\to2} = \sqrt{\frac{\sigma_2^2\,T_2 - \sigma_1^2\,T_1}{T_2 - T_1} } . \]
:::

:::example December to January
The December expiration (30 days) has an at-the-money implied volatility of {{ pct(s30, 2) }}; the January expiration (58 days) has {{ pct(s58, 2) }}.

- Total variance to December: \({{ num(s30, 4) }}^2 \times 30/365\) = {{ num(v30, 5) }}
- Total variance to January: \({{ num(s58, 4) }}^2 \times 58/365\) = {{ num(v58, 5) }}
- Forward volatility for the 28 days between them:

\[ \sqrt{\frac{ {{ num(v58, 5) }} - {{ num(v30, 5) }} }{28/365} } = {{ pct(fwd, 1) }} . \]

The market is charging {{ pct(fwd, 1) }} for the period from mid-December to mid-January, above both quoted volatilities, because the January number averages a cheaper first month with a dearer second month. Something in that second month is being charged for: ACME reports earnings after the close on {{ longDate(ACME_EARNINGS) }}, three days before the January options expire.
:::

```figure compare
{ caption: `Each bar is an implied volatility for one stretch of time: to December, to January, and the forward volatility for the stretch between them. December's ${pct(s30, 1)} and January's ${pct(s58, 1)} hide a dearer second leg: the 28 days from mid-December to mid-January, which include the January 12 earnings report, are priced at ${pct(fwd, 1)}.`, alt: 'Bar chart of December implied volatility, January implied volatility and the forward volatility between them, the forward the highest.', fmt: 'pct1', axisFmt: 'pct', series: [{ name: 'Implied volatility', tone: 's4' }], groups: [{ label: 'Now to Dec 18', values: [s30] }, { label: 'Now to Jan 15', values: [s58] }, { label: 'Dec 18 to Jan 15 (forward)', values: [fwd] }] }
```


Total variance must not fall as expiration gets further away: a longer option includes all the uncertainty of a shorter one. If a quoted term structure ever implied negative forward variance, a calendar spread would lock in an arbitrage. In practice the check is more useful in the other direction: when one expiration's forward volatility jumps far above its neighbours', that expiration contains an event. The [next Lesson](#core-06-earnings-and-the-crush) uses exactly this to measure what the market charges for an earnings report.

```figure line
{ caption: `The line is ACME's total implied variance, \\(\\sigma^2 T\\), at each listed expiration (the dots), joined. It must rise from left to right, and it does: ${num(v30, 4)} at December, ${num(v58, 4)} at January, ${num(atmIv(ACME, 394) ** 2 * 394 / 365, 4)} at 394 days. A sudden steepening between two expirations would flag an event between them.`, alt: 'Rising line of ACME total implied variance against days to expiration, with dots at each listed expiration.', x: { min: 0, max: 400, fmt: 'days', label: 'Days to expiration' }, y: { fmt: 'num', label: 'Total variance σ²T', zero: true }, series: [{ name: 'Total variance', tone: 's4', points: [[0, 0]].concat(dtes.map((d) => [d, atmIv(ACME, d) ** 2 * d / 365])) }], marks: [{ x: 30, label: `Dec: ${num(v30, 4)}` }, { x: 58, label: `Jan: ${num(v58, 4)}` }], dots: dtes.map((d) => ({ x: d, y: tv(d), tone: 's4' })).concat([{ x: 394, y: tv(394), tone: 's4', label: `394 days: ${num(tv(394), 4)}`, anchor: 'end', below: false, dy: -4 }]) }
```


## VIX: an index of implied volatility

The [[VIX]] is an index published by Cboe that measures the 30-day implied volatility of the S&P 500, computed from SPX option prices. It is quoted in volatility points: a VIX of 20 means the SPX options market is pricing about 20% annualized volatility over the next 30 days. Because it is a single number, it has become the market's shorthand for fear.

```figure flow
{ caption: 'How a VIX number is made: prices from a whole strip of SPX options at two expirations around 30 days become a variance for each, the two are blended to exactly 30 days, and the result is quoted as a volatility.', alt: 'Flowchart: SPX out-of-the-money puts and calls, implied variance for two expirations, interpolated to 30 days, quoted as VIX in volatility points.', steps: [{ label: 'SPX options', sub: 'out-of-the-money puts and calls, many strikes' }, { label: 'Two expirations', sub: '23 to 37 days out' }, { label: 'Blend to 30 days', sub: 'implied variance' }, { label: 'VIX', sub: 'square root, in vol points', tone: 'accent' }], perRow: 4 }
```


:::rule How VIX is calculated (as of 2026)
Cboe computes VIX in real time from the prices of out-of-the-money SPX puts and calls across a wide range of strikes, using standard and weekly SPX expirations with more than 23 and fewer than 37 days to expiration, and interpolates between the two expirations used to a constant 30-day horizon. Because it uses a whole strip of strikes rather than only the at-the-money option, it is a measure of 30-day implied *variance* expressed as a volatility, and the skew pushes it above at-the-money SPX implied volatility in most markets. The full methodology is in [Variance swaps and VIX](#advanced-07).
:::

You cannot buy the VIX index itself. Exposure comes through VIX futures and VIX options, which settle to a special value derived from SPX option prices on the settlement morning, and through exchange-traded products that hold VIX futures.

:::rule VIX futures and options (as of 2026)
VIX options are European-style and cash-settled. VIX futures and options settle on a Wednesday, normally 30 days before the following month's standard SPX expiration, to a Special Opening Quotation calculated from the opening prices of the SPX options used in the index that morning. A VIX option is priced off the VIX future for its expiration, not off the spot VIX index.
:::

```figure timeline
{ caption: `The December VIX settlement in dates. The following month's standard SPX expiration is ${longDate(expiryDate(58))}; 30 days before it, on Wednesday ${longDate(vixSettle)}, December VIX futures and options settle to the Special Opening Quotation from that morning's SPX option prices. That is two days before the December SPX options themselves expire.`, alt: 'Timeline from November 18 to January 15 with today, the Wednesday December VIX settlement, the December SPX expiration and the January SPX expiration marked.', start: TODAY, end: expiryDate(58), events: [{ date: TODAY, label: 'Today' }, { date: vixSettle, label: 'December VIX settles (Wed)', tone: 'accent' }, { date: expiryDate(30), label: 'December SPX expiry', tone: 'muted' }, { date: expiryDate(58), label: 'January SPX expiry', tone: 'muted' }] }
```

## Reading a VIX number

Use the same tools as for any implied volatility. Suppose a VIX-style index reads {{ num(vixLike * 100, 0) }}:

- the one-standard-deviation move over the next 30 days is about {{ num(vixLike * 100, 0) }}% × \(\sqrt{30/365}\) = {{ pct(mv30, 1) }};
- a typical daily move is about {{ num(vixLike * 100, 0) }}% ÷ \(\sqrt{252}\) = {{ pct(mvDay, 2) }}. Traders often round \(\sqrt{252}\) to 16 for this ("the rule of 16").

```figure compare
{ caption: `Each bar is a one-standard-deviation move, in percent, worked out from an implied volatility. A VIX of ${num(vixLike * 100, 0)} means about ${pct(mv30, 1)} over 30 days and ${pct(mvDay, 2)} on a typical day; HBR at ${pct(hbr30, 0)} means about ${pct(hbr30 / Math.sqrt(252), 2)} a day.`, alt: 'Bar chart of the one standard deviation move over 30 days and over one day for a VIX of 20, and over one day for HBR.', fmt: 'pct1', axisFmt: 'pct', series: [{ name: 'One-standard-deviation move', tone: 'accent' }], groups: [{ label: `VIX ${num(vixLike * 100, 0)}: 30 days`, values: [mv30] }, { label: `VIX ${num(vixLike * 100, 0)}: one day`, values: [mvDay] }, { label: `HBR ${pct(hbr30, 0)}: one day`, values: [hbr30 / Math.sqrt(252)] }] }
```


For the Harbor 100, at-the-money 30-day implied volatility is {{ pct(hbr30, 0) }}: a typical daily move of about {{ pct(hbr30 / Math.sqrt(252), 2) }}, or {{ int(5000 * hbr30 / Math.sqrt(252)) }} index points.

:::warning VIX products are not the VIX
VIX futures usually trade above the spot VIX when the term structure slopes upward, and drift down toward it as they approach settlement. Exchange-traded products that hold VIX futures and roll them each month buy the higher-priced longer contract and let it fall, so in calm markets they lose value steadily even if the VIX itself does not move. They are short-term trading tools, not long-term hedges; [Variance swaps and VIX](#advanced-07) explains the mechanics.
:::

```figure flow
{ caption: `One month of a VIX futures product in an upward-sloping market, with illustrative prices. Spot VIX is ${num(vixLike * 100, 0)} and stays there all month. The fund holds the second-month future, bought at ${int(futB)}; a month later that contract is the front month and has drifted down toward spot, to ${int(futA)}. The fund sells it and buys the new second month at ${int(futB)} again. It lost ${int(rollLoss)} point, ${pct(rollLoss / futB, 1)}, with the VIX unchanged, and repeats that every month the curve stays upward-sloping.`, alt: `Flowchart: buy the second-month VIX future at ${int(futB)}; a month passes with spot VIX at ${num(vixLike * 100, 0)}; the contract drifts to ${int(futA)}; sell it and buy the next at ${int(futB)}; loss of ${int(rollLoss)} point.`, steps: [{ label: `Buy at ${int(futB)}`, sub: `second-month future; spot VIX ${num(vixLike * 100, 0)}` }, { label: 'A month passes', sub: `VIX still ${num(vixLike * 100, 0)}` }, { label: `Now worth ${int(futA)}`, sub: 'front month, drifting toward spot', tone: 'warn' }, { label: `Sell ${int(futA)}, buy ${int(futB)}`, sub: 'the monthly roll' }, { label: `−${int(rollLoss)} point`, sub: `${pct(rollLoss / futB, 1)} lost, VIX unchanged`, tone: 'loss' }], perRow: 5 }
```

:::key
The term structure is at-the-money implied volatility by expiration. It normally slopes up in calm markets and inverts in stress, and short-dated implied volatility moves far more than long-dated. Variance adds across time, so the volatility implied between two expirations is \(\sqrt{(\sigma_2^2T_2 - \sigma_1^2T_1)/(T_2 - T_1)}\). VIX is Cboe's 30-day implied-volatility index for the S&P 500, computed from a strip of SPX options; it is traded only through futures, options and products built on them.
:::

```quiz
- q: >-
    The market sells off hard. What is the most likely change in the shape of ACME's term structure?
  choices:
    - >-
      All expirations rise by the same number of points
    - >-
      Short-dated implied volatility rises much more than long-dated, and the curve may invert
    - >-
      Long-dated implied volatility rises the most, because the uncertainty lasts longer
  answer: 1
  explain: >-
    In stress, near-term uncertainty is what spikes, and the market expects volatility to revert later, so the short end jumps and the long end moves less. That can flip the normal upward slope into an inverted curve. Long-dated volatility does rise, but by less, which is why a uniform shift is a poor assumption.
- q: >-
    A 30-day option has 20% implied volatility and a 60-day option has 25%. What volatility does the market imply for days 30 to 60?
  choices:
    - >-
      {{ pct(Math.sqrt((0.25 * 0.25 * 60 - 0.20 * 0.20 * 30) / 30), 1) }}
    - >-
      22.5%
    - >-
      {{ pct(2 * 0.25 - 0.20, 1) }}
  answer: 0
  explain: >-
    Variances add: \(\sigma_{1\to2} = \sqrt{(0.25^2 \times 60 - 0.20^2 \times 30)/30}\) = {{ pct(Math.sqrt((0.25 * 0.25 * 60 - 0.20 * 0.20 * 30) / 30), 1) }}. Averaging the two volatilities gives 22.5%, which forgets that the 60-day figure already includes the first 30 days. Doubling and subtracting the volatilities themselves ({{ pct(2 * 0.25 - 0.20, 1) }}) treats volatility rather than variance as additive.
- q: >-
    A VIX-style index reads 16. Roughly what typical daily move does that imply for the index?
  choices:
    - >-
      16%
    - >-
      About 1%
    - >-
      About 4.6%
  answer: 1
  explain: >-
    Divide by \(\sqrt{252}\), about 16: a daily standard deviation of about 1%. 16% is the annualized figure. About 4.6% is the 30-day move, \(16\% \times \sqrt{30/365}\), not the daily one.
- q: >-
    Why does VIX usually read above the at-the-money implied volatility of SPX options?
  choices:
    - >-
      Because Cboe adds a fixed premium
    - >-
      Because VIX is computed from a strip of out-of-the-money options, and the skew makes the downside strikes carry higher implied volatility
    - >-
      Because VIX uses a 30-day horizon and SPX options all expire sooner
  answer: 1
  explain: >-
    VIX weights in out-of-the-money puts and calls across many strikes, and the equity skew puts the low strikes well above at-the-money implied volatility, which lifts the result. No fixed premium is added. The 30-day horizon is interpolated between expirations on either side, so it is neither longer nor shorter than the options used.
```
