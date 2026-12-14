---
title: AM and PM settlement
summary: Tell AM-settled from PM-settled index options, know how the special opening quotation is calculated, and manage the overnight gap risk it creates.
---

```calc
const q1 = chain(HBR, { dte: 1 });
const row = (k) => q1.rows.find((r) => r.strike === k);
const p4950 = row(4950).put;
const p4925 = row(4925).put;
const credit = p4950.bid - p4925.ask;
const legs = [{ kind: 'put', qty: -1, strike: 4950, premium: p4950.bid, dte: 1, iv: p4950.iv }, { kind: 'put', qty: 1, strike: 4925, premium: p4925.ask, dte: 1, iv: p4925.iv }];
const soq = 4910;
const pmClose = 4960;
const amPnl = payoff.pnlAtExpiry(legs, soq);
const pmPnl = payoff.pnlAtExpiry(legs, pmClose);
const n = 10;
const sumMax = payoff.summary(legs).maxLoss;
```

Two index options with the same strike and the same expiration date can settle on different numbers, hours apart. The difference is whether the option is AM-settled or PM-settled, and it decides when you can last trade, what number you are paid on, and whether you can be caught by an overnight move with no way out.

## PM settlement: the closing value

[[PM settlement]] uses the index's official closing value on the expiration day. Options keep trading until the close (4:00 p.m. ET for expiring SPXW and XSP), and the settlement value is essentially the last index level you watched. If you are still holding at the close, you know your result.

All SPXW series (SPX weekly, daily and end-of-month options) and all XSP options are PM-settled. Not every SPX option that expires outside the third Friday is, though: see the Rule Note below.

## AM settlement: the special opening quotation

[[AM settlement]] uses a number calculated from the *opening* prices of the index's components on the expiration morning. For the standard monthly SPX options, which expire on the third Friday, this is the [[special opening quotation]] (SOQ).

:::rule AM settlement of SPX options (as of 2026)
- Standard monthly SPX options are AM-settled. Their last trading day is the business day before expiration (usually a Thursday); trading in them ends that day.
- The exercise settlement value (published under the symbol SET) is calculated from the opening price of each S&P 500 component on the expiration morning. Each component enters at its first trade of the day, whenever that occurs, so the value can include stocks that opened late.
- Because each stock's opening trade happens at a slightly different time, the SOQ is not a level the index ever printed in real time, and it can differ noticeably from both the prior close and the index level shortly after the open.
- SPXW series and XSP options are PM-settled, using the closing index value on expiration day.
- Since November 2026 Cboe also lists AM-settled SPX options in some non-monthly expirations under a separate symbol, SPXO (at first, Wednesday expirations that coincide with VIX settlement). They work like the standard monthlies: trading ends the business day before, and they settle on the opening quotation. Check the symbol and settlement type in the contract details.
:::

```figure flow
{ caption: 'How an AM settlement value comes into being, for a standard monthly expiring on a Friday. Trading in the option ends at Thursday\'s close. On Friday morning each component stock opens at its own moment, and its first trade is the price that enters the calculation, even if it comes well after 9:30 a.m. The resulting value is published under SET, and the in-the-money amount × $100 is paid in cash the next business day.', alt: 'Flowchart: Thursday 4:00 p.m., last trade in the AM-settled options; Friday from 9:30 a.m., each component opens; each component\'s first trade enters, late openers included; the settlement value is published as SET; cash is paid the next business day.', steps: [{ label: 'Thursday 4:00 p.m.', sub: 'last trade in the AM-settled options', tone: 'warn' }, { label: 'Friday from 9:30 a.m.', sub: 'each component stock opens' }, { label: 'First trade of each', sub: 'late openers enter when they open' }, { label: 'SET published', sub: 'the settlement value', tone: 'accent' }, { label: 'Cash paid', sub: 'ITM points × $100, next business day' }], perRow: 5 }
```

AM settlement is a historical convention that remains because large institutions value a settlement price that is set by opening auctions across hundreds of stocks, rather than by the closing minutes of one trading day, and because futures and other products settle the same way. For the individual trader it has one large consequence: between Thursday's close and Friday's opening prices, the option cannot be traded, but its value can change completely.

```figure ladder
{ caption: 'Expiration week for a monthly, in hours from Thursday\'s open. AM-settled options stop at Thursday\'s 4:00 p.m. close and settle on Friday\'s opening prints, 17½ hours later; PM-settled options trade until Friday\'s 4:00 p.m. close and settle on it.', alt: 'A time line from Thursday morning to Friday afternoon: both kinds trade Thursday; overnight the AM-settled options are frozen until the Friday open sets their settlement; only PM-settled options trade Friday, settling at the close.', min: 0, max: 40, fmt: 'num', points: [{ x: 6.5, label: 'Thu close: AM last trade', hideValue: true, tone: 'warn' }, { x: 24, label: 'Fri open: AM settles', hideValue: true, tone: 'ink' }, { x: 30.5, label: 'Fri close: PM settles', hideValue: true, tone: 'accent' }], zones: [{ from: 0, to: 6.5, label: 'Both trade', tone: 'neutral' }, { from: 6.5, to: 24, label: 'AM-settled: frozen, value can change', tone: 'warn' }, { from: 24, to: 30.5, label: 'PM only', tone: 'accent' }] }
```


## The gap risk

:::example A put spread on the AM-settled monthly
It is Thursday afternoon, the last trading day for the AM-settled HBR monthly options. HBR is at 5,000. Suppose HBR, like SPX, lists AM-settled monthlies alongside PM-settled series.

You are short the 4,950/4,925 put spread: short the 4,950 put at {{ num(p4950.bid) }}, long the 4,925 put at {{ num(p4925.ask) }}, for a credit of {{ num(credit) }} points, {{ usd(credit * 100) }}. With HBR 50 points above your short strike and one session left, the spread looks almost certain to expire worthless, so you leave it.

Overnight, a major economic report surprises badly. Friday's opening prices produce a special opening quotation of 4,910. The spread settles at its full width:

- AM-settled result: {{ usd(amPnl) }}, the maximum loss.

By the afternoon the market has recovered, and HBR closes Friday at 4,960. A PM-settled spread with the same strikes, expiring the same day, would have expired worthless:

- PM-settled result: {{ usd(pmPnl) }}, the full credit.

Same strikes, same date: a {{ usd(pmPnl - amPnl) }} difference per spread, decided only by which prices went into the settlement value. Ten spreads would have lost {{ usd(-amPnl * n) }}.
:::

```figure line
{ caption: `Black is HBR over the two days; the dashed and solid orange lines are the short 4,950 and long 4,925 put strikes. HBR closes Thursday at 5,000, the overnight shock sets the AM settlement at 4,910 below both strikes, and the market recovers to 4,960 by Friday\'s close, above the short 4,950 strike. The same spread settles at ${signedUsd(amPnl, 0)} on the AM number and ${signedUsd(pmPnl, 0)} on the PM number.`, alt: 'HBR level against hours from Thursday open: flat at 5,000 through Thursday close, a gap down to 4,910 at Friday open, recovery to 4,960 at Friday close, with the 4,950 and 4,925 strikes drawn as dashed lines.', x: { min: 0, max: 31, fmt: 'num0', label: 'Hours from Thursday 9:30 a.m.' }, y: { fmt: 'index', label: 'HBR' , min: 4880, max: 5020 }, series: [{ name: 'HBR level', tone: 'ink', points: [[0, 5000], [6.5, 5000], [23.9, 5000], [24, soq], [30.5, pmClose]] }, { name: 'Short 4,950 put', tone: 'put', dash: true, points: [[0, 4950], [31, 4950]] }, { name: 'Long 4,925 put', tone: 'put', points: [[0, 4925], [31, 4925]] }], marks: [{ x: 6.5, label: 'Thu close' }, { x: 24, label: 'Fri open' }, { x: 30.5, label: 'Fri close' }], dots: [{ x: 24, y: soq, label: `AM: ${signedUsd(amPnl, 0)}`, tone: 'loss', below: true, anchor: 'end' }, { x: 30.5, y: pmClose, label: `PM: ${signedUsd(pmPnl, 0)}`, tone: 'gain', below: false, anchor: 'end', dy: -4 }] }
```

```figure payoff
{ caption: `The short 4,950/4,925 put spread's payoff at settlement, the one diagram both versions share: keep the ${usd(credit * 100, 0)} credit above 4,950, lose $100 a point below it, down to ${signedUsd(sumMax, 0)} below 4,925. Only the number plugged in differs: the AM settlement of 4,910 lands on the maximum loss, ${signedUsd(amPnl, 0)}; the PM settlement of 4,960 keeps the full credit, ${signedUsd(pmPnl, 0)}.`, alt: `Expiration P&L of the short HBR 4,950/4,925 put spread: flat gain of the credit above 4,950, falling to a flat maximum loss below 4,925, with the AM outcome at 4,910 and the PM outcome at 4,960 marked.`, underlying: 'HBR', legs: legs, range: [4880, 5020], spot: false, breakevens: false, ymin: -3200, ymax: 1600, marks: [{ x: soq, label: 'AM 4,910' }, { x: pmClose, label: 'PM 4,960' }], dots: [{ x: soq, y: amPnl, label: `AM: ${signedUsd(amPnl, 0)}`, tone: 'loss', anchor: 'start', below: true }, { x: pmClose, y: pmPnl, label: `PM: ${signedUsd(pmPnl, 0)}`, tone: 'gain', anchor: 'start', below: false }] }
```


There was nothing you could do on Friday morning. The options stopped trading Thursday; their fate was set by opening prints you did not control. That is the core rule of AM-settled options: **once you hold one past its last trading day, you are holding an overnight gap bet with no exit.**

:::warning Close AM-settled positions you are not willing to hold through the open
If a short AM-settled position is near the money on Thursday afternoon, decide before the close whether you can live with any opening print. If not, close it, even if it looks almost certain to expire worthless. "Almost certain" is how AM settlement catches people.
:::

```figure flow
{ caption: `The Thursday-afternoon decision for a short AM-settled position near the money, with the example's spread. If you can live with any opening print, including one like 4,910 that costs ${signedUsd(amPnl, 0)} per spread, you may hold; if you cannot, close it before Thursday's 4:00 p.m. close, because nothing can be done on Friday morning.`, alt: `Flowchart: Thursday afternoon, short an AM-settled spread near the money. Two choices: hold if you accept any opening print, such as ${signedUsd(amPnl, 0)} at 4,910; otherwise close before the 4:00 p.m. close.`, steps: [{ label: 'Thursday afternoon', sub: 'short AM-settled spread near the money', tone: 'warn' }], branches: [{ label: 'Can accept any opening print', sub: `hold; e.g. 4,910 would mean ${signedUsd(amPnl, 0)}`, tone: 'muted' }, { label: 'Cannot', sub: 'close before 4:00 p.m. Thursday', tone: 'accent' }] }
```

## Which one should you trade?

- **For short-dated trades and anything you might manage on expiration day**, PM settlement lets you trade until the end and settle on a number you can watch.
- **AM-settled monthlies** are mainly used by institutions and in strategies linked to futures and volatility products that settle the same way. If you trade them, plan to be flat or fully hedged by Thursday's close, or accept the gap.
- **Check the symbol.** On most platforms the AM-settled monthly SPX options trade under SPX, the AM-settled non-monthly series under SPXO, and the PM-settled series under SPXW. The expiration date alone does not tell you which you are looking at, because an AM-settled and a PM-settled series can expire on the same day.

```figure flow
{ caption: 'Same expiration date, three settlements: the symbol tells you which number you will be paid on and when you can last trade. SPX (the standard monthly) and SPXO are AM-settled: last trade the business day before, settled on the opening quotation. SPXW and XSP are PM-settled: trade until 4:00 p.m. on expiration day and settle on the close.', alt: 'Flowchart: an S&P 500 option expiring on a given day forks by symbol: SPX monthly, AM, last trade the day before, settles on the opening quotation; SPXO, AM, the same; SPXW and XSP, PM, trade until 4:00 p.m., settle on the close.', steps: [{ label: 'An S&P 500 index option', sub: 'expiring on a given day' }], branches: [{ label: 'SPX (standard monthly): AM', sub: 'last trade the day before; settles on the opening quotation', tone: 'warn' }, { label: 'SPXO: AM', sub: 'same as the monthly; some non-monthly dates', tone: 'warn' }, { label: 'SPXW or XSP: PM', sub: 'trades until 4:00 p.m.; settles on the close', tone: 'accent' }] }
```

Both kinds are cash-settled and European. Neither can be assigned early or leave you with a stock position. The question is only *when* the settlement value is fixed.

Move HBR in the position builder to see where the spread's payoff changes. The AM-settled and PM-settled versions have exactly the same payoff diagram; what differs is which index number is plugged into it.

```tool position-builder
{ title: 'Short HBR 4,950/4,925 put spread, one day left', underlying: 'HBR', spot: 5000, legs: legs, range: [4850, 5050] }
```

:::key
PM-settled index options (SPXW, XSP) settle on the closing value and trade until 4:00 p.m. ET on expiration day. AM-settled standard monthly SPX options stop trading the day before and settle on the special opening quotation, built from each component's opening price on expiration morning. That leaves an overnight gap you cannot trade out of, so close AM-settled positions you would not hold through any opening print.
:::

```quiz
- q: >-
    Your short HBR put spread is AM-settled and HBR closes at 5,000 on its last trading day. Overnight news knocks the market down and the special opening quotation is 4,910. HBR then recovers to close at 4,960. What is your result?
  choices:
    - >-
      {{ usd(amPnl) }}, settled on the 4,910 opening quotation
    - >-
      {{ usd(pmPnl) }}, settled on the 4,960 close
    - >-
      You can choose the better of the two
  answer: 0
  explain: >-
    AM-settled options settle on the special opening quotation, 4,910, which puts the spread at its maximum loss. The 4,960 close is used only for PM-settled series. Holders and writers have no choice of settlement value; it is fixed by the contract.
- q: >-
    On Friday morning, before the open, you want to close an AM-settled SPX option that expires that day. What can you do?
  choices:
    - >-
      Sell it at the open
    - >-
      Nothing; its last trading day was Thursday
    - >-
      Trade it in the Global Trading Hours session
  answer: 1
  explain: >-
    AM-settled SPX options stop trading on the business day before expiration. On Friday morning they are waiting for the settlement value; no session, regular or overnight, trades them. That is exactly why the gap risk cannot be managed after Thursday.
- q: >-
    Why can the special opening quotation differ from the index level shown at 9:35 a.m.?
  choices:
    - >-
      It uses each component's first trade of the day, whenever it happens, rather than prices at one moment
    - >-
      It is the previous day's close
    - >-
      It is set by the OCC to reduce volatility
  answer: 0
  explain: >-
    The SOQ combines every component's opening price, and components open at slightly different times (some late), so it is not a level the index ever showed in real time. It is not the previous close, and the OCC does not set or adjust it; the OCC uses the published value to settle exercises.
- q: >-
    You want to trade an HBR-style index put spread expiring this Friday and expect to manage it during Friday's session. Which series is the better fit?
  choices:
    - >-
      The PM-settled series
    - >-
      The AM-settled monthly series
    - >-
      Either; they settle on the same number
  answer: 0
  explain: >-
    PM-settled series trade until 4:00 p.m. ET on expiration day and settle on the closing value, so you can manage the position all day. AM-settled monthlies stop trading on Thursday and settle on Friday's opening prices. They often settle on different numbers, as the worked example showed.
```
