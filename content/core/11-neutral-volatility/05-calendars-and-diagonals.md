---
title: Calendar and diagonal spreads
summary: Sell a near-term option against a longer-dated one, see the P&L at the front expiration, and understand the theta and vega profile that makes calendars different from every other spread.
---

```calc
const env = { r: RATE, q: ACME.q };
const dec = chain(ACME, { dte: 30 });
const jan = chain(ACME, { dte: 58 });
const mar = chain(ACME, { dte: 121 });
const D = (k) => dec.rows.find((r) => r.strike === k);
const J = (k) => jan.rows.find((r) => r.strike === k);
const M = (k) => mar.rows.find((r) => r.strike === k);
const fillD = (m) => Math.ceil((m + 0.02) * 20 - 1e-9) / 20;
const front = expiryDate(30), back = expiryDate(58);
// call calendar: short Dec 100 call, long Jan 100 call
const calMid = J(100).call.mid - D(100).call.mid;
const calNat = J(100).call.ask - D(100).call.bid;
const calFill = fillD(calMid);
const cal = [
  { kind: 'call', qty: -1, strike: 100, premium: D(100).call.mid, dte: 30, iv: D(100).call.iv },
  { kind: 'call', qty: 1, strike: 100, premium: D(100).call.mid + calFill, dte: 58, iv: J(100).call.iv },
];
const at30 = (legs, S, shift = 0) => payoff.pnlAt(legs, S, 30, { ...env, ivShift: shift });
const root = (f, a, b) => { for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (f(a) * f(m) <= 0) b = m; else a = m; } return (a + b) / 2; };
const be = [root((S) => at30(cal, S), 80, 100), root((S) => at30(cal, S), 100, 125)];
const G = (d) => payoff.positionGreeks(cal, 100, d, env);
// diagonal: short Dec 105 call, long Jan 100 call
const dgMid = J(100).call.mid - D(105).call.mid;
const dgFill = fillD(dgMid);
const dg = [
  { kind: 'call', qty: -1, strike: 105, premium: D(105).call.mid, dte: 30, iv: D(105).call.iv },
  { kind: 'call', qty: 1, strike: 100, premium: D(105).call.mid + dgFill, dte: 58, iv: J(100).call.iv },
];
const dgG = payoff.positionGreeks(dg, 100, 0, env);
// "poor man's covered call": long Mar 85 call, short Dec 105 call
const pmMid = M(85).call.mid - D(105).call.mid;
const pmFill = fillD(pmMid);
const pmG = payoff.positionGreeks([
  { kind: 'call', qty: -1, strike: 105, premium: D(105).call.mid, dte: 30, iv: D(105).call.iv },
  { kind: 'call', qty: 1, strike: 85, premium: D(105).call.mid + pmFill, dte: 121, iv: M(85).call.iv },
], 100, 0, env);
const ccDelta = 100 - 100 * D(105).call.delta;
const prices = [85, 90, 95, 100, 105, 110, 115];
const gr = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const cv = (dteLeft, iv) => bs.price({ S: 100, K: 100, T: Math.max(dteLeft, 0.0001) / 365, r: RATE, q: ACME.q, sigma: iv, type: 'call' });
const decV = (d) => cv(30 - d, D(100).call.iv), janV = (d) => cv(58 - d, J(100).call.iv);
const sharesCost = 100 * 100;
const gapDays = Math.round((Date.parse(back) - Date.parse(front)) / 864e5);
const pmLegs = [{ kind: 'call', qty: -1, strike: 105, premium: D(105).call.mid, dte: 30, iv: D(105).call.iv }, { kind: 'call', qty: 1, strike: 85, premium: D(105).call.mid + pmFill, dte: 121, iv: M(85).call.iv }];
const ccLegs = [{ kind: 'stock', qty: 100, price: 100 }, { kind: 'call', qty: -1, strike: 105, premium: D(105).call.mid, dte: 30, iv: D(105).call.iv }];
const pm30 = (S) => at30(pmLegs, S), cc30 = (S) => at30(ccLegs, S);
```

Every spread so far has used one expiration. A [[calendar spread]] uses two: it sells a near-term option and buys a longer-dated option at the same strike. Because the two legs decay at different speeds and respond differently to implied volatility, a calendar has a profile no single-expiration trade can produce: it earns time decay *and* gains when implied volatility rises.

```figure timeline
{ caption: `Two expirations, one trade. The short December call expires on ${longDate(front)}; the long January call lives ${gapDays} days longer, to ${longDate(back)}, and its life spans ACME's earnings report on ${longDate(ACME_EARNINGS)}.`, alt: `Timeline from ${longDate(TODAY)} to ${longDate(back)}: today, December expiration of the short call on ${longDate(front)}, ACME earnings on ${longDate(ACME_EARNINGS)}, January expiration of the long call ${gapDays} days after the December one.`, start: TODAY, end: back, events: [{ date: TODAY, label: 'Open the calendar', tone: 'ink' }, { date: front, label: 'Short Dec call expires', tone: 's4' }, { date: ACME_EARNINGS, label: 'Earnings', tone: 'warn' }, { date: back, label: 'Long Jan call expires', tone: 'call' }] }
```


## The call calendar

:::example The December/January 100 call calendar
ACME is at $100. Sell the December 100 call (30 days, mid {{ usd(D(100).call.mid, 3) }}) and buy the January 100 call (58 days, mid {{ usd(J(100).call.mid, 3) }}). The natural debit is {{ usd(calNat) }}, the mid {{ usd(calMid, 3) }}; you are filled at **{{ usd(calFill) }}**, {{ usd(calFill * 100) }}.

The trade is judged at the front expiration, {{ longDate(front) }}. On that day the December call is worth its intrinsic value and the January call still has 28 days of life. The P&L depends on where ACME is:

| ACME on {{ longDate(front) }} | P&L | P&L if implied vol is 5 points higher | 5 points lower |
|---|---|---|---|
{{ prices.map((S) => `| $${S} | ${usd(at30(cal, S))} | ${usd(at30(cal, S, 0.05))} | ${usd(at30(cal, S, -0.05))} |`).join('\n') }}

- **At the strike** the December call expires worthless and the January call is at the money with the most time value it can have. This is the best case, about {{ usd(at30(cal, 100)) }}.
- **Far from the strike in either direction**, both calls are worth about the same (both nearly worthless, or both nearly pure intrinsic value), and the spread collapses toward zero. The loss approaches the {{ usd(calFill * 100) }} debit.
- **Break-evens at the front expiration**, with implied volatility unchanged: about {{ usd(be[0]) }} and {{ usd(be[1]) }}.
:::

```figure line
{ caption: `The calendar's profit or loss on December expiration day, valued with the January call's 28 days left, under three volatility outcomes. Green: implied volatility unchanged; it peaks at ${signedUsd(at30(cal, 100))} at $100 and breaks even near ${usd(be[0])} and ${usd(be[1])}. Light green: 5 points higher, peak ${signedUsd(at30(cal, 100, 0.05))}. Purple: 5 points lower, peak ${signedUsd(at30(cal, 100, -0.05))}. Far from $100 every curve sinks toward the ${usd(calFill * 100)} debit (${signedUsd(at30(cal, 84))} at $84).`, alt: 'Three rounded tent-shaped P&L curves on December expiration day, for implied volatility up 5 points, unchanged, and down 5 points; all peak at $100.', height: 280, x: { min: 82, max: 118, fmt: 'strike', label: `ACME price on ${longDate(front)}` }, y: { fmt: 'usd0', zero: true, max: 330 }, series: [{ name: 'IV +5', tone: 's3', points: gr(82, 118).map((S) => [S, at30(cal, S, 0.05)]) }, { name: 'IV unchanged', tone: 'accent', points: gr(82, 118).map((S) => [S, at30(cal, S)]) }, { name: 'IV −5', tone: 's4', points: gr(82, 118).map((S) => [S, at30(cal, S, -0.05)]) }], marks: [{ x: be[0], label: `Break-even ${usd(be[0])}` }, { x: be[1], label: `Break-even ${usd(be[1])}` }], dots: [{ x: 100, y: at30(cal, 100, 0.05), label: `At $100: ${signedUsd(at30(cal, 100, 0.05), 0)} / ${signedUsd(at30(cal, 100), 0)} / ${signedUsd(at30(cal, 100, -0.05), 0)}`, tone: 's3', below: false, anchor: 'start', dx: 2 }, { x: 100, y: at30(cal, 100), tone: 'accent' }, { x: 100, y: at30(cal, 100, -0.05), tone: 's4' }, { x: 84, y: at30(cal, 84), label: `$84: ${signedUsd(at30(cal, 84), 0)}`, tone: 'loss', below: true, anchor: 'start' }] }
```


The shape is a rounded tent, like a butterfly's, but it is not fixed: it depends on what the January call is worth on that day, and that depends on implied volatility. There is no exact max profit or break-even until the long option is closed, which is why calendars are always analyzed with a model rather than a payoff formula. The builder below does exactly that: drag "Days passed" to 30 and move the volatility shift.

## The Greeks: positive theta and positive vega

At entry, with ACME at $100, the calendar has delta {{ signed(G(0).delta, 1) }} shares, gamma {{ signed(G(0).gamma, 2) }} shares per $1, theta {{ signedUsd(G(0).theta) }} a day and vega {{ signedUsd(G(0).vega) }} per vol point.

- **Theta is positive** because the short 30-day option decays faster than the long 58-day option. That gap widens as the front month approaches expiration.
- **Vega is positive** because the longer option has more vega than the shorter one. A rise in implied volatility helps; a fall hurts, as the table's last two columns show.
- **Gamma is negative**: a large move in either direction hurts.

```figure line
{ caption: `Why theta is positive: with ACME held at $100, the December call you sold falls from ${usd(decV(0))} to zero over 30 days, while the January call you own only falls from ${usd(janV(0))} to ${usd(janV(30))}. The gap between them, the calendar's value, widens from ${usd(janV(0) - decV(0))} to ${usd(janV(30))}.`, alt: 'Value of the December and January 100 calls against days passed with ACME at $100: the December call drops to zero at day 30, the January call declines more slowly.', x: { min: 0, max: 30, fmt: 'num0', label: 'Days since opening' }, y: { fmt: 'usd', label: 'Option value per share', zero: true }, series: [{ name: 'January 100 call (long)', tone: 'call', points: gr(0, 30).map((d) => [d, janV(d)]) }, { name: 'December 100 call (short)', tone: 's4', points: gr(0, 30).map((d) => [d, decV(d)]) }], dots: [{ x: 30, y: janV(30), label: `Jan call ${usd(janV(30))}`, tone: 'call', below: false, anchor: 'end' }, { x: 30, y: 0, tone: 's4' }] }
```


| Days passed | Theta ($/day) | Vega ($/vol pt) | Gamma |
|---|---|---|---|
{{ [0, 10, 20, 25, 29].map((d) => `| ${d} | ${signedUsd(G(d).theta)} | ${signedUsd(G(d).vega)} | ${signed(G(d).gamma, 2)} |`).join('\n') }}

All three grow as the front month runs down: in the last week the calendar becomes a large bet that ACME sits near $100, plus a growing bet that implied volatility holds up. That combination, short gamma but long vega, is the calendar's signature. It is a bet that the stock stays put while the market keeps *expecting* movement.

```figure line
{ caption: `The calendar's Greeks as the front month runs down, ACME at $100: green is theta in dollars a day, purple is vega in dollars per vol point. Theta grows from ${signedUsd(G(0).theta)} to ${signedUsd(G(29).theta)} a day and vega from ${signedUsd(G(0).vega)} to ${signedUsd(G(29).vega)} per vol point, most of it in the last week.`, alt: 'Two rising curves against days passed: the calendar theta and vega, both small at first and climbing steeply near day 30.', x: { min: 0, max: 29, fmt: 'num0', label: 'Days since opening' }, y: { fmt: 'usd', zero: true, label: 'Dollars' }, series: [{ name: 'Theta ($ per day)', tone: 'accent', points: gr(0, 29).map((d) => [d, G(d).theta]) }, { name: 'Vega ($ per vol point)', tone: 's4', points: gr(0, 29).map((d) => [d, G(d).vega]) }], dots: [{ x: 0, y: G(0).theta, label: `Day 0: theta ${signedUsd(G(0).theta)}`, tone: 'accent', below: true, anchor: 'start' }, { x: 0, y: G(0).vega, label: `vega ${signedUsd(G(0).vega)}`, tone: 's4', below: false, anchor: 'start' }, { x: 29, y: G(29).theta, label: `Day 29: theta ${signedUsd(G(29).theta)}`, tone: 'accent', below: false, anchor: 'end' }, { x: 29, y: G(29).vega, label: `vega ${signedUsd(G(29).vega)}`, tone: 's4', below: true, anchor: 'end' }] }
```


## Term structure and events

A calendar buys one expiration's implied volatility and sells another's. In the ACME chain the January 100 call trades at {{ pct(J(100).call.iv, 1) }} implied volatility and the December at {{ pct(D(100).call.iv, 1) }}: you are buying the slightly richer month. The shape of the [[term structure]] matters to every calendar.

```figure line
{ caption: `ACME's at-the-money term structure: the 100 strike trades at ${pct(D(100).call.iv, 1)} in December and ${pct(J(100).call.iv, 1)} in January. The calendar sells the first and buys the second.`, alt: 'At-the-money implied volatility against days to expiration for ACME, with the December and January points marked.', x: { min: 0, max: 150, fmt: 'num0', label: 'Days to expiration' }, y: { fmt: 'pct1', label: 'ATM implied volatility' }, series: [{ name: 'ACME 100 strike', tone: 'accent', points: gr(5, 150, 1).map((d) => [d, smileIV(ACME, 100, d / 365)]) }], dots: [{ x: 30, y: D(100).call.iv, label: `Dec (sell) ${pct(D(100).call.iv, 1)}`, tone: 's4', below: true, anchor: 'start' }, { x: 58, y: J(100).call.iv, label: `Jan (buy) ${pct(J(100).call.iv, 1)}`, tone: 'call', below: false, anchor: 'end' }] }
```


Events change that shape. ACME reports earnings on {{ longDate(ACME_EARNINGS) }}, inside the January expiration but after December's. In a real market, January options would carry extra implied volatility for that event, making this calendar more expensive. The trade then wins if January's implied volatility stays high until you close it, and loses badly if you hold the January call through the announcement and the [[volatility crush]] arrives. Calendar traders who buy an event month usually plan to exit before the event.

:::warning A calendar is not "free" time decay
The positive theta comes with negative gamma and a dependence on implied volatility. A sharp move, or a fall in the back month's implied volatility, can turn the trade into a loss of most of the debit even with time passing in your favor.
:::

## Diagonal spreads

A [[diagonal spread]] is a calendar whose two legs have different strikes. The common version sells a near-term out-of-the-money call against a longer-dated call at or below the money, which adds a directional tilt.

:::example The December 105 / January 100 call diagonal
Sell the December 105 call and buy the January 100 call, filled at a debit of **{{ usd(dgFill) }}**. At entry: delta {{ signed(dgG.delta, 1) }} shares, theta {{ signedUsd(dgG.theta) }} a day, vega {{ signedUsd(dgG.vega) }}.

On {{ longDate(front) }}, with implied volatility unchanged:

| ACME | {{ prices.map((S) => `$${S}`).join(' | ') }} |
|---|{{ prices.map(() => '---').join('|') }}|
| P&L | {{ prices.map((S) => usd(at30(dg, S))).join(' | ') }} |

The diagonal is mildly bullish: it does best if ACME rises to the short strike, $105, by December expiration, and it still has a long January call afterward, which can be kept, sold, or written against again.
:::

```figure line
{ caption: `Purple is the December 105 / January 100 diagonal on December expiration day; dashed green is the December/January 100 calendar; both valued with implied volatility unchanged. Moving the short call up to 105 shifts the peak from $100 to about $105 and tilts the trade bullish: at $105 the diagonal shows ${signedUsd(at30(dg, 105))} against the calendar's ${signedUsd(at30(cal, 105))}; at $100 the calendar leads, ${signedUsd(at30(cal, 100))} against ${signedUsd(at30(dg, 100))}; at $90 they show ${signedUsd(at30(dg, 90))} and ${signedUsd(at30(cal, 90))}.`, alt: 'Two P&L curves on December expiration day: the calendar peaking at $100 and the diagonal peaking near $105.', height: 270, x: { min: 85, max: 120, fmt: 'strike', label: `ACME price on ${longDate(front)}` }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Dec 105 / Jan 100 diagonal', tone: 's4', points: gr(85, 120).map((S) => [S, at30(dg, S)]) }, { name: 'Dec/Jan 100 calendar', tone: 'accent', dash: true, points: gr(85, 120).map((S) => [S, at30(cal, S)]) }], dots: [{ x: 105, y: at30(dg, 105), label: `Diagonal at $105: ${signedUsd(at30(dg, 105), 0)}`, tone: 's4', below: false, anchor: 'start' }, { x: 105, y: at30(cal, 105), tone: 'accent' }, { x: 100, y: at30(cal, 100), label: `Calendar at $100: ${signedUsd(at30(cal, 100), 0)}`, tone: 'accent', below: false, anchor: 'end' }, { x: 90, y: at30(dg, 90), label: `$90: ${signedUsd(at30(dg, 90), 0)}`, tone: 's4', below: true, anchor: 'middle' }] }
```


The best-known diagonal replaces the shares in a [covered call](#core-09-covered-call) with a deep in-the-money long-dated call, sometimes called a "poor man's covered call". For example, buy the March 85 call and sell the December 105 call, for a debit of about {{ usd(pmFill) }}, {{ usd(pmFill * 100) }}, instead of the $10,000 that 100 shares cost. Its delta is {{ num(pmG.delta, 0) }} shares against the covered call's {{ num(ccDelta, 0) }}, because even a deep in-the-money call does not move fully with the stock; it behaves like a smaller covered call. The trade-offs: no dividends, the long call's own time decay and vega, the risk that a large rally leaves the short call deep in the money (and exposed to early assignment before the ex-dividend date) while the long call has lost its time value, and the fact that a cheaper position makes it easy to take on far more exposure than 100 shares.

```figure line
{ caption: `Purple is the "poor man's covered call" (long March 85 call, short December 105 call) on December expiration day, implied volatility unchanged; dashed black is the covered call on 100 shares with the same December 105 call. The diagonal ties up about ${usd(pmFill * 100)} against ${usd(sharesCost, 0)}, with ${num(pmG.delta, 0)} shares of delta against ${num(ccDelta, 0)}. Both stop rising near $105; at $105 the diagonal shows ${signedUsd(pm30(105))} against ${signedUsd(cc30(105))}, and at $85 it loses ${usd(-pm30(85))} against ${usd(-cc30(85))}: a smaller covered call.`, alt: 'Two P&L curves on December expiration day: the covered call on 100 shares, rising to a cap at $105, and the poor man\'s covered call, a flatter curve with a smaller gain and smaller loss.', height: 270, x: { min: 82, max: 120, fmt: 'strike', label: `ACME price on ${longDate(front)}` }, y: { fmt: 'usd0', zero: true, min: -2100 }, series: [{ name: 'Long Mar 85 call, short Dec 105 call', tone: 's4', points: gr(82, 120).map((S) => [S, pm30(S)]) }, { name: '100 shares, short Dec 105 call', tone: 'ink', dash: true, points: gr(82, 120).map((S) => [S, cc30(S)]) }], marks: [{ x: 105, label: 'Short strike $105' }], dots: [{ x: 85, y: pm30(85), tone: 's4' }, { x: 85, y: cc30(85), label: `At $85: diagonal ${signedUsd(pm30(85), 0)}, covered call ${signedUsd(cc30(85), 0)}`, tone: 'ink', below: true, anchor: 'start' }, { x: 112, y: cc30(112), label: `Covered call ${signedUsd(cc30(112), 0)}`, tone: 'ink', below: false, anchor: 'middle' }, { x: 112, y: pm30(112), label: `Diagonal ${signedUsd(pm30(112), 0)}`, tone: 's4', below: true, anchor: 'middle' }] }
```


:::practice How traders run calendars
Calendars are usually opened 30 to 60 days before the front expiration, at or near the strike where the trader expects the stock to be, preferably when the back month's implied volatility looks cheap. Most are closed on or before the front expiration rather than held on as an outright long option. If the stock moves away, traders either close the trade or roll the short option to a new strike, turning the calendar into a diagonal.
:::

```tool position-builder
{ title: 'December/January 100 call calendar', legs: cal, range: [85, 115], daysPassed: 20 }
```

:::key
A calendar sells a near-term option and buys a longer-dated one at the same strike. Judged at the front expiration, it pays most if the stock is at the strike, and loses up to its debit if the stock moves far away. It is positive theta and positive vega but negative gamma: a bet that the stock stays put while implied volatility holds up. A diagonal uses different strikes to add a directional tilt.
:::

```quiz
- q: >-
    You hold the December/January 100 call calendar. On December expiration ACME is at $100. Why is this the best case?
  choices:
    - >-
      The December call expires worthless while the January call, now at the money, has the most time value it can have
    - >-
      Both calls expire worthless and you keep the premium
    - >-
      The January call is worth its intrinsic value
  answer: 0
  explain: >-
    At the strike, the option you sold is worth nothing and the option you own is worth the most it can be as an at-the-money call with 28 days left: the calendar shows about {{ usd(at30(cal, 100)) }}. The January call does not expire in December, and at $100 it has no intrinsic value at all; its whole value is time value.
- q: >-
    How does a 5-point rise in implied volatility affect the calendar?
  choices:
    - >-
      It helps, because the long January call has more vega than the short December call
    - >-
      It hurts, because the calendar is a short-premium position
    - >-
      It has no effect, because the two calls offset
  answer: 0
  explain: >-
    The longer-dated option has more vega, so the calendar's vega is positive ({{ signedUsd(G(0).vega) }} per point at entry). At the front expiration with ACME at $100, the table shows {{ usd(at30(cal, 100, 0.05)) }} instead of {{ usd(at30(cal, 100)) }}. The calendar collects theta like a short-premium trade, but unlike one it is long vega.
- q: >-
    ACME gaps to $115 two weeks into the calendar. What happens?
  choices:
    - >-
      The calendar loses: far from the strike both calls behave alike and the spread shrinks toward zero
    - >-
      The calendar gains, because it contains a long call
    - >-
      Nothing, because a calendar is delta-neutral
  answer: 0
  explain: >-
    Deep in the money, both calls are mostly intrinsic value and their difference shrinks, so the spread loses most of the {{ usd(calFill * 100) }} debit (about {{ usd(at30(cal, 115)) }} at the front expiration). The calendar's near-zero delta holds only near the strike; its negative gamma means large moves in either direction hurt.
- q: >-
    You sell the December 105 call against a long January 100 call. What is this position, and what is its bias?
  choices:
    - >-
      A diagonal spread with a mildly bullish bias
    - >-
      A calendar spread with no directional bias
    - >-
      A bear call spread
  answer: 0
  explain: >-
    Different strikes and different expirations make it a diagonal. Its delta is {{ signed(dgG.delta, 1) }} shares at entry, and it does best if ACME rises to the short 105 strike by December expiration. A calendar uses the same strike in both expirations; a bear call spread uses one expiration and is short the lower strike.
```
