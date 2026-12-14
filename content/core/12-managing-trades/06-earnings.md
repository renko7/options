---
title: Trading around earnings
summary: Read the expected move from the options before an earnings announcement, see how volatility crush decides who wins afterwards, and size earnings trades for the gap.
---

```calc
const env = { r: RATE, q: ACME.q };
const ivE = 0.70, ivAfter = 0.30, crush = ivAfter - ivE;
const T3 = 3 / 365;
const P = (K, type, sigma = ivE, t = T3, S = 100) => bs.price({ S, K, T: t, r: RATE, q: ACME.q, sigma, type });
const c100 = Number(P(100, 'call').toFixed(2)), p100 = Number(P(100, 'put').toFixed(2));
const straddle = c100 + p100;
const longStraddle = [
  { kind: 'call', qty: 1, strike: 100, premium: c100, dte: 3, iv: ivE },
  { kind: 'put', qty: 1, strike: 100, premium: p100, dte: 3, iv: ivE },
];
const after = (legs, S) => payoff.pnlAt(legs, S, 1, { ...env, ivShift: crush });
const outcomes = [100, 104, 106, 108, 94, 92];
const moveImplied = Math.sqrt((ivE * ivE - ivAfter * ivAfter) * T3);
const ic = [[95, 'put', -1], [90, 'put', 1], [105, 'call', -1], [110, 'call', 1]]
  .map(([K, type, qty]) => ({ kind: type, qty, strike: K, premium: Number(P(K, type).toFixed(2)), dte: 3, iv: ivE }));
const icS = payoff.summary(ic);
const icCredit = -payoff.netPremium(ic);
const stRow = (S) => `| ${usd(S, 0)} | ${pct(S / 100 - 1, 0)} | ${signedUsd(after(longStraddle, S))} | ${signedUsd(after(ic, S))} |`;
const c105 = Number(P(105, 'call').toFixed(2));
const c105After = P(105, 'call', ivAfter, 2 / 365, 104);
const past = [0.031, -0.068, 0.022, 0.049, -0.015, 0.084, -0.036, 0.027];
const avgAbs = past.reduce((a, x) => a + Math.abs(x), 0) / past.length;
const bigger = past.filter((x) => Math.abs(x) > straddle / 100).length;
const pastList = past.map((x) => (x > 0 ? '+' : '−') + pct(Math.abs(x), 1)).join(', ');
const account = 40000;
const budget = 0.01 * account;
const nIC = Math.floor(budget / -icS.maxLoss);
// figures
const varNormal = ivAfter * ivAfter / (ivE * ivE), varEvent = 1 - varNormal;
const mv = straddle / 100;
const xsE = Array.from({ length: 61 }, (_, i) => 85 + i * 0.5);
const nByCredit = Math.floor(budget / icCredit);
const callBefore = (S) => P(105, 'call', ivE, T3, S) * 100;
const callAfter = (S) => P(105, 'call', ivAfter, 2 / 365, S) * 100;
const xsC = Array.from({ length: 57 }, (_, i) => 96 + i * 0.25);
const callBE = xsC.find((S) => callAfter(S) >= c105 * 100);
const replay = past.map((x) => [x, after(longStraddle, 100 * (1 + x)), after(ic, 100 * (1 + x))]);
const replayWinsIC = replay.filter((r) => r[2] > 0).length;
const replaySum = (k) => replay.reduce((a, r) => a + r[k], 0);
```

An [[earnings announcement]] is the one large, scheduled piece of news in a stock's quarter. The stock often gaps, up or down, by more than it moves in a normal week, and everyone knows the date in advance. Options prices reflect that, and the way they reflect it creates a pattern that catches almost every beginner once: you can be right about the direction and still lose.

In this Module, ACME reports after the close on Tuesday, {{ longDate('2027-01-12') }}. The January options expire three days later, on Friday the 15th.

```figure timeline
{ caption: `The event window for the January options. ACME reports after the close on ${longDate('2027-01-12').replace(', 2027', '')}, with the options at ${pct(ivE, 0)} implied volatility; by the next morning it has collapsed to about ${pct(ivAfter, 0)}; and the January options expire two days after that. The bracket is the three days the options have left when the news comes out.`, alt: 'Timeline from January 11 to January 15, 2027: the earnings report after the close on the 12th, the morning after on the 13th, and January expiration on the 15th.', start: '2027-01-11', end: expiryDate(58), events: [{ date: '2027-01-12', label: `Report after the close: IV ${pct(ivE, 0)}`, tone: 'warn' }, { date: '2027-01-13', label: `Morning after: IV ${pct(ivAfter, 0)}`, tone: 'accent' }, { date: expiryDate(58), label: 'January expiration', tone: 'muted' }], spans: [{ from: '2027-01-12', to: expiryDate(58), label: '3 days left at the report' }] }
```


## What the options are pricing

In a normal week, ACME's at-the-money options trade near 30% [[implied volatility]]. On the afternoon of the announcement, suppose ACME is at $100 and the January options, with 3 days left, trade at {{ pct(ivE, 0) }}. Nothing is wrong with the prices. Three days of ordinary 30% volatility plus one day carrying a large jump average out to a high annualized number.

```figure stack
{ caption: `The bar is all the variance priced into the 3-day January options: grey is the part from ordinary days, amber the part from the earnings jump. Why ${pct(ivE, 0)} is not a mistake: of the variance priced into the 3-day January options, only ${pct(varNormal, 0)} is ordinary ${pct(ivAfter, 0)} volatility. The other ${pct(varEvent, 0)} is the one-day earnings jump.`, alt: 'One stacked bar of the variance priced into the January options: a small part from ordinary volatility and a large part from the earnings event.', fmt: 'pct', labelWidth: 150, bars: [{ label: 'Priced variance', parts: [{ label: 'Ordinary days', value: varNormal, tone: 'muted' }, { label: 'Earnings jump', value: varEvent, tone: 'warn' }], total: '' }] }
```


:::example Reading the expected move
The January 100 call costs {{ usd(c100) }} and the January 100 put costs {{ usd(p100) }}. The at-the-money straddle costs **{{ usd(straddle) }}**, about {{ pct(straddle / 100) }} of the stock price.

Traders read the straddle price as the market's [[expected move]] for the announcement: roughly how far, in either direction, the options are priced for ACME to travel by expiration. A second way to get the same idea is to strip out the normal volatility: if 30% is ACME's ordinary level, the extra variance in the January options implies a one-day earnings move with a standard deviation of

\[ \sqrt{ \left( {{ num(ivE) }}^2 - {{ num(ivAfter) }}^2 \right) \times \tfrac{3}{365} } = {{ num(moveImplied * 100, 1) }}\%. \]

Both numbers say the same thing: the options are priced for a move of about 5%.
:::

```figure ladder
{ caption: `ACME prices by Friday's expiration. Grey, between the two marks, is the expected move the straddle prices; amber, beyond them, is a move bigger than priced, the only place a straddle bought for ${usd(straddle)} makes money at expiration. The straddle's price marks out the expected move: from ${usd(100 - straddle)} to ${usd(100 + straddle)} by Friday, about ${pct(mv)} either way.`, alt: 'Price ladder with ACME at $100 in the middle and the expected move marked on either side, outside which a straddle buyer profits.', min: 90, max: 110, points: [{ x: 100 - straddle, label: 'Down', tone: 'put' }, { x: 100, label: 'ACME', tone: 'muted' }, { x: 100 + straddle, label: 'Up', tone: 'call' }], zones: [{ to: 100 - straddle, label: 'Bigger than priced', tone: 'warn' }, { from: 100 - straddle, to: 100 + straddle, label: 'Expected move', tone: 'neutral' }, { from: 100 + straddle, label: 'Bigger than priced', tone: 'warn' }] }
```


The useful comparison is with what ACME has actually done. Its last eight earnings moves were {{ pastList }}. The average size was {{ pct(avgAbs) }}, smaller than the {{ pct(straddle / 100) }} the straddle implies, but {{ int(bigger) }} of the eight were larger. That is the typical shape: options usually price earnings a little above the average move, because the occasional large gap is what sellers must be paid for. Eight observations are a small sample, and the next announcement can be the biggest yet.

```figure line
{ caption: `Each dot is one of ACME's last eight earnings moves, oldest first; the dashed lines are the ${pct(mv)} move up or down that the straddle implies. Amber dots landed outside that band, teal dots inside. The average size was ${pct(avgAbs)}, but ${int(bigger)} of the eight landed outside the band.`, alt: `Dots for eight past earnings moves plotted against report number, between two dashed horizontal lines at plus and minus the implied move; ${int(bigger)} dots fall outside the lines.`, x: { min: 0.5, max: 8.5, fmt: 'int', label: 'Past report (oldest first)' }, height: 320, y: { fmt: 'pct', zero: true, min: -0.1, max: 0.1, label: 'Earnings move' }, series: [{ name: 'Implied move, up', tone: 'muted', dash: true, points: [[0.5, mv], [8.5, mv]] }, { name: 'Implied move, down', tone: 'muted', dash: true, points: [[0.5, -mv], [8.5, -mv]] }], dots: past.map((x, i) => ({ x: i + 1, y: x, label: (x > 0 ? '+' : '−') + pct(Math.abs(x), 1), tone: Math.abs(x) > mv ? 'warn' : 'accent', below: Math.abs(x) < 0.025 ? x < 0 : Math.abs(x) > mv ? x < 0 : x > 0 })) }
```


## Volatility crush: why direction is not enough

Once the news is out, the uncertainty it carried is gone, and implied volatility collapses back toward its normal level overnight. That is [[volatility crush]]. Every option loses the event premium at once, regardless of which way the stock moved.

:::example The morning after
On Wednesday morning implied volatility is back at {{ pct(ivAfter, 0) }}, with 2 days left. Here is what happened, depending on the stock's open, to a buyer of the {{ usd(straddle) }} straddle and to a seller of the January 90/95/105/110 [[iron condor]] for {{ usd(icCredit / 100) }}:

| ACME opens at | Move | Long straddle | Short iron condor |
|---|---|---|---|
{{ outcomes.map(stRow).join('\n') }}

The straddle buyer needed a move of more than about 5% to make money. A 4% move, a large one by ACME's normal standards, still lost {{ usd(-after(longStraddle, 104)) }}, because the move was smaller than what had been paid for. The iron condor seller made money on any move inside the short strikes and lost on the larger moves, up to a defined maximum of {{ usd(-icS.maxLoss) }}.
:::

```figure line
{ withTool: true, caption: `The morning after, with implied volatility crushed to ${pct(ivAfter, 0)}: teal is the long straddle bought for ${usd(straddle)}, purple the short iron condor sold for ${usd(icCredit / 100)}, against ACME's opening price. The dots are four of the table's rows. The straddle needs more than about 5%: unchanged at $100 it shows ${signedUsd(after(longStraddle, 100), 0)}, at $104 still ${signedUsd(after(longStraddle, 104), 0)}, and only at $108 ${signedUsd(after(longStraddle, 108), 0)}. The iron condor wins inside its short strikes (${signedUsd(after(ic, 100), 0)} at $100) and loses at most ${usd(-icS.maxLoss)}.`, alt: 'Two P&L curves against ACME’s opening price after earnings: the long straddle, a V losing in the middle, and the short iron condor, a plateau of profit between the short strikes.', x: { min: 85, max: 115, fmt: 'strike', label: 'ACME opens at (volatility crushed to 30%)' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Long straddle', tone: 'accent', points: xsE.map((S) => [S, after(longStraddle, S)]) }, { name: 'Short iron condor', tone: 's4', points: xsE.map((S) => [S, after(ic, S)]) }], height: 300, dots: [{ x: 100, y: after(longStraddle, 100), label: `Straddle at $100: ${signedUsd(after(longStraddle, 100), 0)}`, tone: 'accent', below: true, anchor: 'end' }, { x: 104, y: after(longStraddle, 104), label: `$104: ${signedUsd(after(longStraddle, 104), 0)}`, tone: 'accent', below: true, anchor: 'start' }, { x: 108, y: after(longStraddle, 108), label: `$108: ${signedUsd(after(longStraddle, 108), 0)}`, tone: 'accent', below: true, anchor: 'start' }, { x: 100, y: after(ic, 100), label: `Condor at $100: ${signedUsd(after(ic, 100), 0)}`, tone: 's4', below: false, anchor: 'middle' }] }
```


```tool position-builder
{ title: 'Long the ACME January 100 straddle into earnings', legs: longStraddle, range: [85, 115], daysPassed: 1, ivShift: crush }
```

The dashed line shows the position the morning after, with implied volatility already crushed. Drag the volatility shift back to zero to see what the same price move would have been worth without the crush: that difference is the event premium the buyer paid.

The same arithmetic applies to directional trades. Buy the January 105 call for {{ usd(c105) }} before the announcement because you expect good news. ACME rises 4% to $104. The next morning the call is worth about {{ usd(c105After) }}: you were right, and you lost. A long option bought just before earnings is a bet that the move will be bigger than the market expects, not just in your direction.

```figure line
{ caption: `The value of one January 105 call against ACME's price. Dashed blue is the afternoon before the report, at ${pct(ivE, 0)} implied volatility with 3 days left; solid blue is the morning after, at ${pct(ivAfter, 0)} with 2 days left. You pay ${usd(c105 * 100)} with ACME at $100; after a 4% rise to $104 the call is worth about ${usd(c105After * 100)}. The crush drops the whole curve, so the morning after the call only gets back to what you paid above about ${usd(callBE)}, a move of ${pct(callBE / 100 - 1)}.`, alt: `Two curves of the January 105 call's value against ACME: before the report, higher and smoother; the morning after, lower, near zero until ACME approaches $105. Dots at the ${usd(c105 * 100)} paid with ACME at $100, the ${usd(c105After * 100)} value at $104, and the break-even near ${usd(callBE)}.`, x: { min: 96, max: 110, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'usd0', zero: true, min: -120, label: 'Value of one call' }, series: [{ name: 'Before the report (IV 70%)', tone: 'call', dash: true, points: xsC.filter((S) => S <= 110).map((S) => [S, callBefore(S)]) }, { name: 'Morning after (IV 30%)', tone: 'call', points: xsC.filter((S) => S <= 110).map((S) => [S, callAfter(S)]) }], dots: [{ x: 100, y: c105 * 100, label: `Paid ${usd(c105 * 100, 0)} at $100`, tone: 'ink', below: false, anchor: 'end' }, { x: 104, y: c105After * 100, label: `After, at $104: ${usd(c105After * 100, 0)}`, tone: 'call', below: true, anchor: 'end', dy: 14 }, { x: callBE, y: c105 * 100, tone: 'ink' }], marks: [{ x: callBE, label: `Back to cost: ${usd(callBE)}` }] }
```


:::warning Earnings inside a position you did not plan for it
The most common earnings loss is not a deliberate earnings trade. It is a 30- or 60-day credit spread or [[covered call]] whose expiration happens to fall after the report, opened without checking the calendar. That is why the [trading plan](#core-12-trading-plan) in this Module closes the January put spreads before the 12th. Check the earnings date for every underlying before you open a position, and write down whether the plan holds through it.
:::

## Choosing a side

There is no structural free lunch on either side.

- **Selling earnings premium** wins most of the time, because the stock usually moves less than the straddle implies, and loses large amounts occasionally. Over many quarters it pays only if the premium collected exceeds the average loss on the big gaps. Use [[defined risk]] structures such as iron condors or [[credit spreads|credit spread]]; a naked short straddle through earnings has a stress loss that only the next gap will reveal.
- **Buying earnings premium** loses most of the time, in small amounts, and wins large when the move exceeds expectations. It pays only if you can identify announcements where the market is underpricing the move, which is a claim about information most traders do not have.
- **Not trading** is a choice. Closing positions before the announcement removes the gap from your results. Many experienced traders do exactly that with everything except their deliberate earnings positions.

Replayed over ACME's last eight reports, at this quarter's prices, the iron condor seller wins {{ int(replayWinsIC) }} times out of eight and nets {{ signedUsd(replaySum(2)) }}; the straddle buyer nets {{ signedUsd(replaySum(1)) }}. Eight reports are far too few to say which side has the edge.

```figure compare
{ caption: `Each pair of bars is one of ACME's last eight earnings moves, replayed on this quarter's trades the morning after: teal is the long straddle bought for ${usd(straddle)}, purple the short iron condor sold for ${usd(icCredit / 100)}. The seller wins ${int(replayWinsIC)} of the eight, mostly small, and loses most on the big gaps (${pastList.split(', ')[5]} and ${pastList.split(', ')[1]}); the buyer is the mirror image. Totals: condor ${signedUsd(replaySum(2), 0)}, straddle ${signedUsd(replaySum(1), 0)}.`, alt: 'Grouped bars for eight past earnings moves: the long straddle loses on most small moves and wins on the largest; the short iron condor wins on most small moves and loses on the largest.', fmt: 'signed', axisFmt: 'usd0', height: 280, series: [{ name: 'Long straddle', tone: 'accent' }, { name: 'Short iron condor', tone: 's4' }], groups: replay.map(([x, a, b]) => ({ label: (x > 0 ? '+' : '−') + pct(Math.abs(x), 1), values: [a, b] })) }
```

## Sizing for the gap

An earnings trade lasts a day or two, but its max loss is as large as a two-month trade with the same strikes. Size it from the max loss like any other position, and expect the max loss to be reached more often than on an ordinary trade, because the gap is the whole point of the event.

:::example Sizing the iron condor
The January iron condor above risks {{ usd(-icS.maxLoss) }} per contract. Treating the earnings gap as a stress event and allowing 1% of a {{ usd(account, 0) }} account, {{ usd(budget, 0) }}, the plan allows {{ int(nIC) }} iron condor{{ nIC === 1 ? '' : 's' }}. A trader who sized it by the {{ usd(icCredit) }} credit, or by the probability of profit, would trade many more and lose many times that amount on the first large gap.
:::

```figure compare
{ caption: `Each red bar is the loss if the first large gap takes the condors to their max loss of ${usd(-icS.maxLoss, 0)} each, for the two ways of sizing. Sized by max loss, ${int(nIC)} condor${nIC === 1 ? '' : 's'} lose${nIC === 1 ? 's' : ''} ${usd(-icS.maxLoss * nIC, 0)}; sized by dividing the same ${usd(budget, 0)} by the credit, ${int(nByCredit)} condors lose ${usd(-icS.maxLoss * nByCredit, 0)}, ${pct(-icS.maxLoss * nByCredit / account, 0)} of the account.`, alt: 'Two bars of the maximum loss: small for the position sized by max loss, many times larger for the position sized by credit.', fmt: 'signed', series: [{ name: 'Max loss', tone: 'loss' }], groups: [{ label: `By max loss: ${int(nIC)}`, values: [icS.maxLoss * nIC] }, { label: `By credit: ${int(nByCredit)}`, values: [icS.maxLoss * nByCredit] }] }
```


:::practice What professionals do around earnings
They keep a calendar of every report on every underlying they hold. They compare the implied move with the stock's own history of moves and with similar companies. They trade the event with defined risk and small size, close or hedge positions they do not want exposed, and record each earnings trade separately in the journal, because earnings results are noisy and only a long record shows whether there is an edge.
:::

:::key
Before an earnings announcement, the at-the-money straddle prices the expected move; after it, implied volatility collapses and every option loses its event premium at once. Long options bought into earnings need a bigger move than the market expects, not just the right direction. Short premium usually wins and occasionally loses big. Size every earnings trade from its max loss as if the gap will come, and check the calendar before every trade.
:::

```quiz
- q: >-
    Before the announcement, the ACME January 100 call costs {{ usd(c100) }} and the 100 put costs {{ usd(p100) }}. Roughly what move is the market pricing?
  choices:
    - >-
      About {{ usd(c100, 2) }}, the price of the call
    - >-
      About {{ usd(straddle) }} in either direction, the price of the straddle
    - >-
      About {{ usd(100 * ivE, 0) }}, implied volatility times the stock price
  answer: 1
  explain: >-
    The at-the-money straddle pays off on a move either way, so its price is the market's estimate of the size of the move, about {{ pct(straddle / 100) }}. The call alone prices only half of that. Implied volatility is an annualized number; multiplying it by the price without scaling for the 3 days left overstates the move many times over.
- q: >-
    You buy the January 105 call for {{ usd(c105) }} the afternoon before the report. ACME rises to $104 and implied volatility falls back to {{ pct(ivAfter, 0) }}. What is the call worth?
  choices:
    - >-
      More than you paid, because ACME rose 4%
    - >-
      About {{ usd(c105After) }}, less than you paid
    - >-
      Nothing, because it is still out of the money
  answer: 1
  explain: >-
    The rise to $104 helped, but the call lost most of its event premium overnight, and it is still out of the money with 2 days left. The direction was right and the trade still lost {{ usd((c105 - c105After) * 100) }} per contract. It is not worthless yet: it keeps some time value until Friday.
- q: >-
    Over eight past reports ACME moved {{ pct(avgAbs) }} on average, and the straddle now implies about {{ pct(straddle / 100) }}. What does that comparison justify?
  choices:
    - >-
      Selling the straddle with no limit on size, since the market overprices every report
    - >-
      Considering a defined-risk short premium trade, sized for a gap, knowing {{ int(bigger) }} of the eight moves were larger than the implied move
    - >-
      Buying the straddle, since a large move is due
  answer: 1
  explain: >-
    Options often price earnings a little above the average move, which is a reason to consider selling premium, but the larger moves in the history are exactly the losses that eat the premium. Eight data points cannot rule out a bigger gap, so the trade must be defined risk and sized for its max loss. "A large move is due" is not a reason: past moves do not create future ones.
- q: >-
    You allow 1% of a {{ usd(account, 0) }} account on an earnings trade. The iron condor's max loss is {{ usd(-icS.maxLoss) }} per contract. How many can you sell?
  choices:
    - >-
      {{ int(nIC) }}
    - >-
      {{ int(Math.floor(budget / icCredit)) }}
    - >-
      {{ int(Math.floor(account * 0.2 / -icS.maxLoss)) }}
  answer: 0
  explain: >-
    {{ usd(budget, 0) }} divided by the {{ usd(-icS.maxLoss) }} max loss, rounded down, gives {{ int(nIC) }}. Dividing by the credit sizes the trade by what it can make. {{ int(Math.floor(account * 0.2 / -icS.maxLoss)) }} condors would risk 20% of the account on one report, which the gap will eventually collect.
```
