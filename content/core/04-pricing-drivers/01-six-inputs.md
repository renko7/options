---
title: The six inputs
summary: Name the six things that set an option's price and say which way each one pushes calls and puts.
---

```calc
const T30 = 30 / 365;
const base = { S: 100, K: 100, T: T30, r: RATE, q: ACME.q, sigma: 0.30 };
const px = (o) => ({ c: bs.price({ ...base, ...o, type: 'call' }), p: bs.price({ ...base, ...o, type: 'put' }) });
const b0 = px({});
const bS = px({ S: 105 });
const bK = px({ K: 105 });
const bT = px({ T: 58 / 365 });
const bV = px({ sigma: 0.35 });
const bR = px({ r: 0.05 });
const bQ = px({ q: 0.03 });
const leap = px({ T: 394 / 365 });
const leapR = px({ T: 394 / 365, r: 0.05 });
const deepPut30 = bs.price({ ...base, K: 160, type: 'put' });
const deepPut394 = bs.price({ ...base, K: 160, T: 394 / 365, type: 'put' });
const intr105 = bs.intrinsic({ S: 105, K: 100, type: 'call' });
const quietOut = [95, 105].map((s) => Math.max(s - 100, 0));
const wildOut = [85, 115].map((s) => Math.max(s - 100, 0));
const quietAvg = (quietOut[0] + quietOut[1]) / 2, wildAvg = (wildOut[0] + wildOut[1]) / 2;
const deepPutAt = (d) => bs.price({ ...base, K: 160, T: d / 365, type: 'put' });
const dteGrid = Array.from({ length: 80 }, (_, i) => 5 + i * 5).filter((d) => d <= 394).concat([394]);
const rateEffect = (d) => bs.price({ ...base, T: d / 365, r: 0.05, type: 'call' }) - bs.price({ ...base, T: d / 365, type: 'call' });
const day1 = { stock: px({ S: 101 }).c - b0.c, time: px({ T: 29 / 365 }).c - b0.c, vol: px({ sigma: 0.29 }).c - b0.c, rate: px({ r: 0.0405 }).c - b0.c };
const wk = { S1: px({ S: 101 }).c, S1T: px({ S: 101, T: 23 / 365 }).c, S1TV: px({ S: 101, T: 23 / 365, sigma: 0.25 }).c };
const g = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const exVal160 = 160 - 100;
const up = 1.1;
const ten = { S: px({ S: 100 * up }), K: px({ K: 100 * up }), T: px({ T: 30 * up / 365 }), V: px({ sigma: 0.30 * up }), R: px({ r: RATE * up }), Q: px({ q: ACME.q * up }) };
const chg = (k, t) => ten[k][t] / b0[t] - 1;
```

A share of ACME has one price: whatever buyers and sellers agree on right now. An option on ACME also trades at whatever buyers and sellers agree on, but that agreement is anchored. Professionals value an option from six inputs, and if the market price drifts far from that value, someone trades against it. Learn the six inputs and which way each one pushes, and you can explain almost every change in an option's price you will ever see.

## The six inputs

| Symbol | Input | ACME today |
|---|---|---|
| \(S\) | Price of the [[underlying]] (spot) | $100.00 |
| \(K\) | [[Strike price]] | set by the contract you pick |
| \(T\) | Time to expiration, in years | 30 days = 30/365 for the December series |
| \(\sigma\) | [[Volatility]] of the underlying, per year | 30% |
| \(r\) | [[Risk-free rate]] | 4.00% |
| \(q\) | Dividend yield | 2.0% (the $0.50 quarterly dividend) |

Four of these are known exactly the moment you look at a quote. The contract fixes \(K\) and the expiration date, the screen shows \(S\), and the rate and dividend are known closely enough. **Volatility is the odd one out.** It describes how much the stock *will* move between now and expiration, and nobody can observe that in advance. That single unknown is why options markets exist as their own discipline; it gets its own Lesson, [Volatility, rates and dividends](#core-04-volatility-and-carry), and a whole Module, [Implied volatility](#core-06).

```figure flow
{ caption: `Five inputs are known when you look at a quote, the rate and dividend closely enough; the sixth, volatility, is an estimate of the future. All six go into the model, and out comes the December 100 call at ${usd(b0.c)}.`, alt: 'Flowchart: five known inputs and one estimated input, volatility, feed the pricing model, which produces the option price.', steps: [{ label: 'Five known inputs', sub: 'spot $100, strike, 30 days, rate 4%, dividend 2%' }, { label: 'One estimate', sub: 'volatility 30%: how much ACME will move', tone: 'warn' }, { label: 'Pricing model', sub: 'Black-Scholes', tone: 'accent' }, { label: `Call worth ${usd(b0.c)}`, sub: 'December 100, per share', tone: 'call' }], perRow: 4 }
```


The pricing model that turns these six numbers into a price is the [[Black-Scholes model]], which you will meet in [The Black-Scholes formula](#core-04-black-scholes). You do not need the formula to understand the directions. Each one follows from what a call and a put *are*.

## Which way each input pushes

Raise one input and hold the other five fixed:

| Input rises | Call price | Put price | Why |
|---|---|---|---|
| Spot \(S\) | up | down | A call is a right to buy at \(K\); the higher the stock, the more that right is worth. A put is the mirror image. |
| Strike \(K\) | down | up | A higher purchase price makes the right to buy worth less and the right to sell worth more. |
| Time \(T\) | up | up (almost always) | More time gives the stock more room to move in your favour, and your loss is still capped at the premium. |
| Volatility \(\sigma\) | up | up | Bigger swings help an option holder on one side and cost nothing extra on the other, because the option can never be worth less than zero. |
| Rate \(r\) | up | down | Buying a call instead of the stock lets you keep the strike money in the bank until expiration; higher rates make that worth more. A put holder is the one waiting to *receive* the strike, which higher rates make less valuable today. |
| Dividend yield \(q\) | down | up | The stock price drops by the dividend on the [[ex-dividend date]]. A call holder does not receive the dividend, so the drop hurts; a put holder benefits from it. |

```figure compare
{ caption: `The table's directions measured on the December 100 call and put (ACME $100, 30 days). Each pair of bars raises one input by a tenth of its value (spot $100, strike 100, 30 days, 30% volatility, 4% rate, 2% yield) and holds the other five fixed: blue is the change in the call's price, orange the change in the put's, as a share of what each was worth (${usd(b0.c)} and ${usd(b0.p)}). A bar above the line is an "up" in the table, a bar below it a "down". Spot and strike swing them most, ${pct(chg('S', 'c'), 0)} and ${pct(chg('S', 'p'), 0)} for a move to $${num(100 * up, 0)}; time and volatility lift both; a tenth more rate or dividend yield moves a 30-day option by under 1%, in the directions the table gives.`, alt: 'Grouped bar chart of the percentage change in the December 100 call and put when each of the six inputs rises by a tenth: spot up lifts the call and cuts the put, strike up does the opposite, time and volatility lift both, rate lifts the call and cuts the put slightly, dividend yield cuts the call and lifts the put slightly.', fmt: 'pct1', axisFmt: 'pct', series: [{ name: 'Call', tone: 'call' }, { name: 'Put', tone: 'put' }], groups: [{ label: `Spot → $${num(100 * up, 0)}`, values: [chg('S', 'c'), chg('S', 'p')] }, { label: `Strike → ${num(100 * up, 0)}`, values: [chg('K', 'c'), chg('K', 'p')] }, { label: `Time → ${num(30 * up, 0)} d`, values: [chg('T', 'c'), chg('T', 'p')] }, { label: `Vol → ${pct(0.30 * up, 0)}`, values: [chg('V', 'c'), chg('V', 'p')] }, { label: `Rate → ${pct(RATE * up, 1)}`, values: [chg('R', 'c'), chg('R', 'p')] }, { label: `Yield → ${pct(ACME.q * up, 1)}`, values: [chg('Q', 'c'), chg('Q', 'p')] }], height: 300 }
```

Two rows deserve a second look.

**Volatility raises both.** This is the input that surprises stock traders. When you own shares, a stock that swings wildly is riskier, full stop. An option holder sees it differently. If ACME swings hard up, the call gains a lot. If it swings hard down, the call can only go to zero, which it was going to do in a quiet market too. The holder keeps the good tail and is protected from the bad one, so more movement in *either* direction is worth paying for. The same argument applies to a put.

```figure line
{ caption: `Blue is what the December 100 call is worth at expiration; dashed black is the gain or loss on one ACME share bought at $100. The grey lines mark the four outcomes. A quiet ACME ends at $95 or $105, so the call ends at ${usd(quietOut[0])} or ${usd(quietOut[1])}, ${usd(quietAvg)} on average. A wild ACME ends at $85 or $115: the share's average is still $0, but the call cannot go below $0, so the bad case costs it nothing extra and the good case pays ${usd(wildOut[1])}. Its average triples to ${usd(wildAvg)}.`, alt: `Line chart from $80 to $120: the call's value at expiration is zero up to $100 and rises one for one after; one share's gain is a straight line through zero at $100. Dots mark the quiet outcomes, $95 and $105, and the wild outcomes, $85 and $115.`, x: { min: 80, max: 120, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', label: 'Per share', zero: true }, series: [{ name: 'December 100 call, value at expiration', tone: 'call', points: g(80, 120).map((x) => [x, Math.max(x - 100, 0)]) }, { name: 'One share bought at $100, gain or loss', tone: 'ink', dash: true, points: g(80, 120).map((x) => [x, x - 100]) }], marks: [{ x: 85, label: 'Wild, down' }, { x: 95, label: 'Quiet, down' }, { x: 105, label: 'Quiet, up' }, { x: 115, label: 'Wild, up' }], dots: [{ x: 85, y: wildOut[0], tone: 'accent', label: `call ${usd(wildOut[0], 0)}`, below: false, anchor: 'start' }, { x: 85, y: -15, tone: 'ink', label: 'share −$15', below: true, anchor: 'start' }, { x: 95, y: quietOut[0], tone: 'muted', label: `call ${usd(quietOut[0], 0)}`, below: false, anchor: 'start' }, { x: 105, y: quietOut[1], tone: 'muted', label: `call ${usd(quietOut[1], 0)}`, below: false, anchor: 'end' }, { x: 115, y: wildOut[1], tone: 'accent', label: `both ${usd(wildOut[1], 0)}`, below: false, anchor: 'end' }] }
```


**Time raises both, almost always.** The exception is a deep [[in the money]] put on a stock that pays little or no dividend, when exercise is not allowed early. Its holder is waiting to receive the strike, and waiting longer for a fixed sum is worth less when rates are positive. For a 160-strike put with ACME at $100, a 30-day [[European-style option]] is worth {{ usd(deepPut30) }} but a 394-day one is worth only {{ usd(deepPut394) }}. ACME options are American-style, which lets the holder exercise early and avoid that loss; [Exercise, assignment and expiration](#core-07) explains when that matters.

```figure line
{ caption: `Orange is the value of a European 160 put with ACME at $100, by days left to run; dashed black is the ${usd(exVal160, 0)} its holder would get by exercising today (strike minus spot), which a European put does not allow. The longer the put runs, the longer its holder waits to collect the strike, so the value falls: ${usd(deepPut30)} with 30 days left, ${usd(deepPut394)} with 394.`, alt: 'Line chart of a European 160 put value against days to expiration, falling from just under $60 at short maturities to a lower value at 394 days, below a flat dashed line at $60.', x: { min: 0, max: 400, fmt: 'days', label: 'Days to expiration' }, y: { fmt: 'usd', label: 'Put value per share', min: 56 }, series: [{ name: 'European 160 put', tone: 'put', points: dteGrid.map((d) => [d, deepPutAt(d)]) }, { name: 'Exercise value today, if allowed', tone: 'ink', dash: true, points: [[0, exVal160], [400, exVal160]] }], dots: [{ x: 30, y: deepPut30, label: `30 d: ${usd(deepPut30)}`, anchor: 'start', below: true, dy: 18 }, { x: 394, y: deepPut394, label: `394 days: ${usd(deepPut394)}`, anchor: 'end', below: true }] }
```


## The inputs at work on ACME

:::example Moving one input at a time
Start from the ACME December 100 call and 100 put: \(S\) = $100, \(K\) = 100, 30 days, 30% volatility, 4% rate, 2% dividend yield. They are worth {{ usd(b0.c) }} and {{ usd(b0.p) }} per share.

Now change one input at a time, leaving the others at those values:

| Change | Call | Change in call | Put | Change in put |
|---|---|---|---|---|
| Starting point | {{ usd(b0.c) }} | | {{ usd(b0.p) }} | |
| Spot $100 → $105 | {{ usd(bS.c) }} | {{ signedUsd(bS.c - b0.c) }} | {{ usd(bS.p) }} | {{ signedUsd(bS.p - b0.p) }} |
| Strike 100 → 105 | {{ usd(bK.c) }} | {{ signedUsd(bK.c - b0.c) }} | {{ usd(bK.p) }} | {{ signedUsd(bK.p - b0.p) }} |
| Time 30 → 58 days | {{ usd(bT.c) }} | {{ signedUsd(bT.c - b0.c) }} | {{ usd(bT.p) }} | {{ signedUsd(bT.p - b0.p) }} |
| Volatility 30% → 35% | {{ usd(bV.c) }} | {{ signedUsd(bV.c - b0.c) }} | {{ usd(bV.p) }} | {{ signedUsd(bV.p - b0.p) }} |
| Rate 4% → 5% | {{ usd(bR.c) }} | {{ signedUsd(bR.c - b0.c) }} | {{ usd(bR.p) }} | {{ signedUsd(bR.p - b0.p) }} |
| Dividend yield 2% → 3% | {{ usd(bQ.c) }} | {{ signedUsd(bQ.c - b0.c) }} | {{ usd(bQ.p) }} | {{ signedUsd(bQ.p - b0.p) }} |

Read the table for sizes, not just signs:

- A $5 rise in the stock adds {{ usd(bS.c - b0.c) }} to the call. The call is now {{ usd(intr105) }} in the money, so {{ usd(intr105) }} of its {{ usd(bS.c) }} is [[intrinsic value]].
- Five points of volatility moves both options by about the same amount, {{ usd(bV.c - b0.c) }} on the call and {{ usd(bV.p - b0.p) }} on the put. For [[at the money]] options, five points of volatility is worth about as much as a $1 move in the stock, and volatility can move five points in a day around news.
- Almost doubling the time to expiration does *not* double the price: the call goes from {{ usd(b0.c) }} to {{ usd(bT.c) }}. Time value grows more slowly than time, a fact the next Lesson, [Time value and decay](#core-04-time-value), builds on.
- A full percentage point on the rate or the dividend yield moves a 30-day option by only a few cents.
:::

```figure compare
{ caption: `The Worked Example's table as bars, per contract: blue is the change in the December 100 call, orange the change in the 100 put, for each one-input change. The signs are the directions in the table above. Spot and strike move the options by hundreds of dollars, five vol points by about ${usd((bV.c - b0.c) * 100, 0)} on both, and a full point of rate or dividend yield by a few dollars.`, alt: 'Bar chart of the change in the December 100 call and put for each of six one-input changes.', fmt: 'signed', axisFmt: 'usd0', series: [{ name: 'Change in call', tone: 'call' }, { name: 'Change in put', tone: 'put' }], groups: [{ label: 'Spot +$5', values: [(bS.c - b0.c) * 100, (bS.p - b0.p) * 100] }, { label: 'Strike +5', values: [(bK.c - b0.c) * 100, (bK.p - b0.p) * 100] }, { label: 'Time +28 d', values: [(bT.c - b0.c) * 100, (bT.p - b0.p) * 100] }, { label: 'Vol +5 pts', values: [(bV.c - b0.c) * 100, (bV.p - b0.p) * 100] }, { label: 'Rate +1 pt', values: [(bR.c - b0.c) * 100, (bR.p - b0.p) * 100] }, { label: 'Div +1 pt', values: [(bQ.c - b0.c) * 100, (bQ.p - b0.p) * 100] }], height: 280 }
```

```figure stack
{ caption: `The December 100 call's price split into its two parts: blue is intrinsic value (what exercising would pay now), purple is time value. At ACME $100 it is all time value. After the $5 rise, ${usd(intr105)} of the call's ${usd(bS.c)} is intrinsic value; only ${usd(bS.c - intr105)} is time value, less than half the ${usd(b0.c)} of time value it had at $100.`, alt: 'Two stacked bars: the call at ACME $100, all time value, and at ACME $105, split into $5 intrinsic and the rest time value.', fmt: 'usd', bars: [{ label: 'Call at ACME $100', parts: [{ label: 'Time value', value: b0.c, tone: 's4' }] }, { label: 'Call at ACME $105', parts: [{ label: 'Intrinsic', value: intr105, tone: 'call' }, { label: 'Time value', value: bS.c - intr105, tone: 's4' }] }] }
```


The last point changes with time. Rates and dividends act on the option through the whole life of the contract, so their effect grows with \(T\). For the 394-day [[LEAPS]] 100 call, the same move from 4% to 5% lifts the price from {{ usd(leap.c) }} to {{ usd(leapR.c) }}, a change of {{ usd(leapR.c - leap.c) }}. On a one-month option you can ignore rates; on a LEAPS you cannot.

```figure line
{ caption: `Blue is what one extra point of interest (4% to 5%) adds to an ACME 100 call, by its time to expiration: ${usd(bR.c - b0.c)} at 30 days, ${usd(leapR.c - leap.c)} at 394 days. The effect grows almost in a straight line with time.`, alt: 'Line chart of the change in a 100 call price when the rate rises from 4% to 5%, rising steadily with days to expiration.', x: { min: 0, max: 400, fmt: 'days', label: 'Days to expiration' }, y: { fmt: 'usd', label: 'Call gain from rate +1 pt', zero: true }, series: [{ name: 'Rate 4% → 5%', tone: 'call', points: dteGrid.map((d) => [d, rateEffect(d)]) }], dots: [{ x: 30, y: bR.c - b0.c, label: `30 days: ${usd(bR.c - b0.c)}`, anchor: 'start', below: true }, { x: 394, y: leapR.c - leap.c, label: `LEAPS: ${usd(leapR.c - leap.c)}`, anchor: 'end', below: false }] }
```


## Which inputs matter day to day

On any normal trading day, almost all of the change in an option's price comes from three inputs: the stock moved, a day passed, and the market's estimate of volatility changed. The strike never changes, and rates and dividend forecasts move rarely and slowly. That is why the sensitivities to those three inputs get the most attention. They have names, [[delta]], [[theta]] and [[vega]], and [The Greeks in practice](#core-05) is devoted to them.

```figure compare
{ caption: `Each bar is the change in the December 100 call's price, per share, from one ordinary daily move, the others held fixed: ACME up $1 adds ${usd(day1.stock)}, one day passing costs ${usd(-day1.time)}, one vol point lower costs ${usd(-day1.vol)}. A five-basis-point move in rates, a big day for rates, changes it by less than a cent.`, alt: 'Bar chart of the change in the call from four typical daily moves: stock up $1, one day passing, volatility down one point, rate up 0.05 points.', fmt: 'usd', axisFmt: 'usd', series: [{ name: 'Change in the December 100 call', tone: 'call' }], groups: [{ label: 'ACME +$1', values: [day1.stock] }, { label: 'One day passes', values: [day1.time] }, { label: 'Vol −1 point', values: [day1.vol] }, { label: 'Rate +0.05 pt', values: [day1.rate] }] }
```


:::warning Being right on direction is not enough
A common first trade is buying a call because "the stock will go up." The stock can rise and the call can still lose money, because two other inputs moved against it: a week passed, and volatility fell. Before you buy or sell an option, ask what you expect from all three: the stock, time and volatility.
:::

```figure flow
{ caption: `One week in the life of the December 100 call, one change at a time. Each box gives the call's price per share after that change and what the change did. ACME rises $1 (${signedUsd(wk.S1 - b0.c)}), but the week passing costs ${usd(wk.S1 - wk.S1T)} and volatility falling from 30% to 25% another ${usd(wk.S1T - wk.S1TV)}. Right on direction, the holder still ends ${signedUsd((wk.S1TV - b0.c) * 100, 0)} per contract.`, alt: `Flowchart: call at ${usd(b0.c)}; ACME up $1 takes it to ${usd(wk.S1)}; a week passing to ${usd(wk.S1T)}; volatility falling to 25% to ${usd(wk.S1TV)}; net ${signedUsd(wk.S1TV - b0.c)} per share.`, steps: [{ label: `Buy at ${usd(b0.c)}`, sub: 'ACME $100, 30 days, vol 30%', tone: 'call' }, { label: `ACME $101: ${usd(wk.S1)}`, sub: `stock up $1: ${signedUsd(wk.S1 - b0.c)}`, tone: 'gain' }, { label: `7 days pass: ${usd(wk.S1T)}`, sub: `time: ${signedUsd(wk.S1T - wk.S1)}`, tone: 'loss' }, { label: `Vol 25%: ${usd(wk.S1TV)}`, sub: `volatility −5 pts: ${signedUsd(wk.S1TV - wk.S1T)}`, tone: 'loss' }, { label: `Net ${signedUsd(wk.S1TV - b0.c)}`, sub: `${signedUsd((wk.S1TV - b0.c) * 100, 0)} per contract`, tone: 'loss' }], perRow: 5 }
```


Use the pricer to check every row of the table yourself. Move one slider at a time and watch which way the call and put go.

```tool pricer
{ S: 100, K: 100, dte: 30, iv: 0.30, r: RATE, q: ACME.q, type: 'call' }
```

:::key
An option's price is set by six inputs: spot, strike, time, volatility, the risk-free rate and the dividend yield. Calls rise with spot, time, volatility and rates and fall with strike and dividends; puts rise with strike, time, volatility and dividends and fall with spot and rates. Volatility is the only input nobody can observe.
:::

```quiz
- q: >-
    ACME stays at $100, nothing else changes, but the market's estimate of ACME's volatility rises from 30% to 35%. What happens to the December 100 call and the December 100 put?
  choices:
    - >-
      The call rises and the put falls
    - >-
      Both rise, by roughly {{ usd(bV.c - b0.c) }} each
    - >-
      Both fall, because the stock is now riskier
    - >-
      Neither changes, because the stock did not move
  answer: 1
  explain: >-
    Higher volatility raises both calls and puts. The holder keeps the benefit of a big move in their direction and loses no more than the premium on a big move against them, so more movement is worth more. At these inputs the call goes to {{ usd(bV.c) }} and the put to {{ usd(bV.p) }}. The idea that a riskier stock is worth less applies to owning the shares, not to holding an option, whose loss is capped.
- q: >-
    Which change would *lower* the price of an ACME call, with everything else held fixed?
  choices:
    - >-
      The risk-free rate rises
    - >-
      ACME raises its dividend
    - >-
      There is more time to expiration
    - >-
      ACME's share price rises
  answer: 1
  explain: >-
    A higher dividend means a larger drop in the share price on the ex-dividend date, and the call holder does not receive the dividend. In the table, raising the yield from 2% to 3% takes the 30-day call from {{ usd(b0.c) }} to {{ usd(bQ.c) }}. A higher rate does the opposite: it *raises* calls, because owning a call instead of the shares lets you keep the strike money earning interest.
- q: >-
    You hold a 394-day ACME call and a 30-day ACME call. The risk-free rate rises one percentage point. Which call is affected more, and why?
  choices:
    - >-
      The 30-day call, because short-dated options react faster to everything
    - >-
      Both equally, because the rate change is the same
    - >-
      The 394-day call, because the rate acts over the whole life of the option
  answer: 2
  explain: >-
    Rates affect an option through the interest earned or paid over its life, so the effect grows with time. The LEAPS call moves by {{ usd(leapR.c - leap.c) }}, the 30-day call by only {{ usd(bR.c - b0.c) }}. Short-dated options do react faster to the *stock* (that is gamma, covered in [The Greeks in practice](#core-05)), but not to rates.
- q: >-
    Of the six inputs, which one can nobody observe at the time of the trade?
  choices:
    - >-
      The risk-free rate
    - >-
      Time to expiration
    - >-
      The volatility of the stock until expiration
    - >-
      The dividend yield
  answer: 2
  explain: >-
    Volatility describes how much the stock will move between now and expiration, which is in the future. Time is fixed by the contract, and the rate and dividend are known to within a small margin. The dividend can change, which is why it is the tempting answer, but companies rarely change it without warning and its effect on a short-dated option is small.
```
