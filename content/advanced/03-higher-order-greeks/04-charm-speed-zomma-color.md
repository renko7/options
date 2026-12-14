---
title: Charm, speed, zomma and color
summary: Derive the Greeks that move delta and gamma (charm, speed, zomma and color), and use them to pre-hedge weekend delta drift, manage gamma into expiration, and see how a large move or a vol spike reshapes a book's gamma.
builds_on: [advanced-03-greeks-as-derivatives, advanced-03-vanna, core-05-gamma, core-05-theta]
---

```calc
const r = RATE, q = ACME.q;
const ivD = (K) => smileIV(ACME, K, 30 / 365);
const o = (K, dte, type = 'call', x = {}) => ({ S: 100, K, T: dte / 365, r, q, sigma: ivD(K), type, ...x });
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
// charm check on the December 105 call
const c105 = o(105, 30), g105 = bs.greeks(c105);
const sq = Math.sqrt(c105.T), dq = Math.exp(-q * c105.T);
const dd1 = (2 * (r - q) * c105.T - g105.d2 * c105.sigma * sq) / (2 * c105.T * c105.sigma * sq);
const charmY = q * dq * normal.cdf(g105.d1) - dq * normal.pdf(g105.d1) * dd1;
const charmD = charmY / 365;
const hD = 0.5 / 365;
const charmBump = -(bs.greeks({ ...c105, T: c105.T + hD }).delta - bs.greeks({ ...c105, T: c105.T - hD }).delta) / (2 * hD) / 365;
// weekend: December options go from 28 to 25 days
const N = 300;
const fri = bs.greeks(o(105, 28)), mon = bs.greeks(o(105, 25));
const hedgeFri = Math.round(N * 100 * fri.delta);
const drift = N * 100 * (mon.delta - fri.delta);
const est = N * 100 * 3 * fri.charm;
const sell = Math.round(-drift);
// into expiration, flat 30% vol
const f30 = (K, d) => bs.greeks({ S: 100, K, T: d / 365, r, q, sigma: 0.30, type: 'call' });
const dayGrid = grid(0.5, 30, 0.25);
// speed: December 95 put
const p95 = o(95, 30, 'put'), gp = bs.greeks(p95);
const speedF = -gp.gamma / 100 * (gp.d1 / (p95.sigma * Math.sqrt(p95.T)) + 1);
const gAt = (S) => bs.greeks({ ...p95, S }).gamma;
const gEst3 = gp.gamma + gp.speed * -3, gAct3 = gAt(97);
const P = (S) => bs.price({ ...p95, S }) - gp.price;
const t2 = (dS) => gp.delta * dS + 0.5 * gp.gamma * dS * dS;
const t3 = (dS) => t2(dS) + gp.speed * dS ** 3 / 6;
// zomma
const c100 = o(100, 30), g100 = bs.greeks(c100), m100 = bs.moreGreeks(c100);
const p85 = o(85, 30, 'put'), g85 = bs.greeks(p85), m85 = bs.moreGreeks(p85);
const zF = (g, s) => g.gamma * (g.d1 * g.d2 - 1) / s;
const after5 = (x) => bs.greeks({ ...x, sigma: x.sigma + 0.05 }).gamma;
const gK = (K, shift) => bs.greeks({ S: 100, K, T: 30 / 365, r, q, sigma: ivD(K) + shift, type: 'call' }).gamma * 100;
// color
const colorF = (x) => { const g = bs.greeks(x); const s = Math.sqrt(x.T); const d = (2 * (r - q) * x.T - g.d2 * x.sigma * s) / (2 * x.T * x.sigma * s); return g.gamma * (q + 1 / (2 * x.T) + g.d1 * d) / 365; };
const gDays = (K, d) => f30(K, d).gamma * 100;
// quiz: short December 90 puts, ACME $100 -> $93, vol +8 points, one day later
const gQ0 = bs.greeks(o(90, 30, 'put')).gamma * 100;
const gQS = bs.greeks(o(90, 29, 'put', { S: 93 })).gamma * 100;
const gQSV = bs.greeks(o(90, 29, 'put', { S: 93, sigma: ivD(90) + 0.08 })).gamma * 100;
```

Delta and gamma are not fixed numbers you set once and hedge. They move with the stock, with volatility and with the calendar. [Vanna](#advanced-03-vanna) covered delta's response to volatility. This Lesson covers the other three Greeks a desk uses to forecast its own hedges: [[charm]] (delta's response to time), and [[speed]], [[zomma]] and [[color]] (gamma's response to the stock, to volatility and to time).

## Charm: delta that moves while nothing happens

As expiration approaches, the range of prices the model expects ACME to reach narrows. An out-of-the-money call becomes less likely to finish in the money, so its delta sinks toward 0. An in-the-money call becomes more certain to finish in the money, so its delta climbs toward 1. Time does to delta what falling volatility does, and the effect accelerates in the last days.

```figure line
{ caption: `Call deltas with ACME held at $100 and 30% volatility as expiration approaches. With 30 days left the 105 call has delta ${num(f30(105, 30).delta, 3)} and the 95 call ${num(f30(95, 30).delta, 3)}; with 2 days left they are ${num(f30(105, 2).delta, 3)} and ${num(f30(95, 2).delta, 3)}.`, alt: 'Three delta curves against days to expiration: the in-the-money call rising toward one, the out-of-the-money call falling toward zero and the at-the-money call staying near one half.', x: { min: 30, max: 0, fmt: 'num0', label: 'Days to expiration' }, y: { fmt: 'num', label: 'Delta', zero: true }, series: [{ name: '95 call (in the money)', tone: 's3', points: dayGrid.map((d) => [d, f30(95, d).delta]) }, { name: '100 call', flat: true, tone: 'call', points: dayGrid.map((d) => [d, f30(100, d).delta]) }, { name: '105 call (out of the money)', tone: 's4', points: dayGrid.map((d) => [d, f30(105, d).delta]) }] }
```

:::derivation Charm
Charm is the change in delta as calendar time passes. Time passing lowers \(T\), so \(\text{charm} = \partial\Delta/\partial t = -\partial\Delta/\partial T\).

**Call.** \(\Delta_C = e^{-qT}N(d_1)\) contains \(T\) in two places, the discount factor and \(d_1\). By the product rule and the chain rule,
\[ \frac{\partial\Delta_C}{\partial T} = -q\,e^{-qT}N(d_1) + e^{-qT}n(d_1)\frac{\partial d_1}{\partial T} . \]
Substitute Fact 3 of [the building blocks](#advanced-03-greeks-as-derivatives), \(\partial d_1/\partial T = \dfrac{2(r-q)T - d_2\sigma\sqrt{T} }{2T\sigma\sqrt{T} }\), and change the sign:
\[ \text{charm}_C = q\,e^{-qT}N(d_1) - e^{-qT}n(d_1)\,\frac{2(r-q)T - d_2\sigma\sqrt{T} }{2T\sigma\sqrt{T} } . \]

**Put.** \(\Delta_P = \Delta_C - e^{-qT}\), and \(-\partial(-e^{-qT})/\partial T = -q\,e^{-qT}\), so
\[ \text{charm}_P = \text{charm}_C - q\,e^{-qT} = -q\,e^{-qT}N(-d_1) - e^{-qT}n(d_1)\,\frac{2(r-q)T - d_2\sigma\sqrt{T} }{2T\sigma\sqrt{T} } , \]
using \(N(d_1) - 1 = -N(-d_1)\). Unlike gamma, vega and vanna, charm differs between a call and a put, by the small carry term \(q\,e^{-qT}\).

**Reading it.** With \(r = q = 0\) the formula collapses to \(\text{charm} = n(d_1)\,d_2/(2T)\). Compare vanna, \(-n(d_1)\,d_2/\sigma\): charm is vanna times \(-\sigma/(2T)\). The reason: with \(r = q = 0\), delta depends on \(\sigma\) and \(T\) only through \(\sigma\sqrt{T}\), whose derivative is \(\sqrt{T}\) in \(\sigma\) and \(\sigma/(2\sqrt{T})\) in \(T\). So \(\partial\Delta/\partial T = \tfrac{\sigma}{2T}\,\partial\Delta/\partial\sigma\), and one day passing acts on delta like a vol drop of \(\sigma/(2T \times 365)\). For a 30-day option at about 30% that is {{ num(c105.sigma / (2 * c105.T * 365) * 100, 2) }} of a vol point per day. So charm has the opposite sign to vanna: negative for strikes above the forward (out-of-the-money calls lose delta) and positive below.

Divide by 365 for charm per day.
:::

:::example Charm of the December 105 call
For the December 105 call, \(d_1\) = {{ num(g105.d1, 4) }}, \(d_2\) = {{ num(g105.d2, 4) }}, and \(\partial d_1/\partial T\) = {{ num(dd1, 4) }}. The formula gives charm {{ num(charmY, 5) }} per year, or {{ num(charmD, 6) }} per day. The library's charm is {{ num(g105.charm, 6) }}, and bumping delta half a day either side gives {{ num(charmBump, 6) }}. Per contract, the call loses {{ num(-charmD * 100, 3) }} shares of delta each day with nothing else changing.
:::

## Weekends and holidays

Theta and charm in this Course are per calendar day. The stock does not trade on Saturday or Sunday, but the option's time to expiry still shrinks, so from Friday's close to Monday's open the model's delta moves three days' worth.

:::example Monday's hedge, set on Friday
A desk is short {{ int(N) }} ACME December 105 calls, sold to a customer, and is long {{ int(hedgeFri) }} shares against them on Friday afternoon, with 28 days left. By Monday's open the calls have 25 days left. With ACME and volatility unchanged, the call delta falls from {{ num(fri.delta, 4) }} to {{ num(mon.delta, 4) }}, so the desk's short-call delta shrinks by {{ int(-drift) }} shares. Three days of charm predict {{ int(-est) }}.

The desk is now long {{ int(sell) }} shares more than it needs. If it waits until Monday's open to sell them, it carries unhedged delta across the weekend and trades at the open, often the most volatile point of the day. Many desks instead sell part of the charm on Friday afternoon, hedging the delta they will have on Monday rather than the delta they have now.
:::

```figure timeline
{ caption: `The weekend for the short December 105 calls: the hedge of ${int(hedgeFri)} shares is right at Friday's close and ${int(sell)} shares too long by Monday's open, with no trade and no price change.`, alt: 'A timeline from Friday to Monday, with the market closed over the weekend and the hedge drifting.', start: '2026-11-19', end: '2026-11-24', events: [{ date: '2026-11-20', label: `Fri: hedge ${int(hedgeFri)} sh`, tone: 'call' }, { date: '2026-11-23', label: `Mon: ${int(sell)} sh too long`, tone: 'warn' }], spans: [{ from: '2026-11-21', to: '2026-11-22', label: 'Market closed, 3 days of charm' }] }
```

:::practice Time conventions for decay
Some desks decay volatility over trading days only, putting little or no time decay on weekends and holidays and more on each trading day. That changes how much theta and charm hit on Monday. The total over a month is similar; the timing is not. Know which convention your risk system uses before you pre-hedge a weekend.
:::

## Charm into expiration

Charm grows sharply in the final days for strikes near, but not at, the money. A call a couple of dollars out of the money with a week left still has a meaningful delta; by expiration it has none, and most of that delta disappears in the last two or three days.

```figure line
{ caption: `Charm per contract (shares of delta lost per day) for calls with ACME at $100 and 30% volatility. The 102 call loses ${num(-f30(102, 5).charm * 100, 2)} shares a day with 5 days left and ${num(-f30(102, 1).charm * 100, 2)} with 1 day left; the 105 call's charm peaks earlier.`, alt: 'Two curves of charm against days to expiration, both near zero at 30 days and dropping steeply in the last week, the nearer strike more sharply.', x: { min: 30, max: 1, fmt: 'num0', label: 'Days to expiration' }, y: { fmt: 'num', label: 'Delta change per day', zero: true }, series: [{ name: '102 call', tone: 'call', points: grid(1, 30, 0.25).map((d) => [d, f30(102, d).charm * 100]) }, { name: '105 call', tone: 's4', points: grid(1, 30, 0.25).map((d) => [d, f30(105, d).charm * 100]) }] }
```

A dealer with large open interest near the money in an expiring weekly faces this every week: the hedge in the stock has to unwind on its own schedule, driven by the calendar rather than by the stock. Near-expiration flows from these hedges are a real feature of the index and single-stock markets.

## Speed: how gamma moves with the stock

Speed is \(\partial\Gamma/\partial S\), the third derivative of the value in the stock price.

:::derivation Speed
Write \(\Gamma = \dfrac{e^{-qT}n(d_1)}{S\sigma\sqrt{T} }\). Use the log-derivative: \(\ln\Gamma = -qT + \ln n(d_1) - \ln S - \ln\sigma - \tfrac12\ln T\). Differentiate in \(S\), using \(\partial\ln n(d_1)/\partial S = -d_1\,\partial d_1/\partial S\) and Fact 1:
\[ \frac{\partial\ln\Gamma}{\partial S} = -\frac{d_1}{S\sigma\sqrt{T} } - \frac{1}{S} . \]
Multiply by \(\Gamma\):
\[ \text{speed} = -\frac{\Gamma}{S}\left(\frac{d_1}{\sigma\sqrt{T} } + 1\right) . \]
Speed is zero where \(d_1 = -\sigma\sqrt{T}\), which is where gamma peaks: a little below the strike. Above that point speed is negative (gamma falls as the stock rises); below it, positive.
:::

:::example Speed of the December 95 put
The December 95 put has gamma {{ num(gp.gamma, 5) }} and \(d_1\) = {{ num(gp.d1, 4) }} with \(\sigma\sqrt{T}\) = {{ num(p95.sigma * Math.sqrt(p95.T), 4) }}. The formula gives speed {{ num(speedF, 6) }}, the library's {{ num(gp.speed, 6) }}. Negative speed with the stock above the strike means gamma rises as ACME falls toward 95. For a $3 drop, gamma should go to about {{ num(gp.gamma, 5) }} + ({{ num(gp.speed, 6) }}) × (−3) = {{ num(gEst3, 5) }}; repricing at $97 gives {{ num(gAct3, 5) }}.
:::

For a trader who is short these puts, speed is the warning: the further ACME falls, the more short gamma the book carries, so each additional dollar of decline costs more than the last. In the Taylor expansion, speed supplies the third-order term \(\tfrac16\,\text{speed}\,dS^3\), which is what makes large moves asymmetric. For the December 95 put after a $10 fall, the delta-plus-gamma estimate of the price change is {{ signedUsd(t2(-10)) }} per share, the speed term adds {{ signedUsd(gp.speed * -1000 / 6) }}, and the actual change is {{ signedUsd(P(90)) }}.

```figure line
{ caption: `The December 95 put's gamma per contract across ACME prices, with the speed tangent at $100. Gamma rises from ${num(gp.gamma * 100, 2)} at $100 to ${num(gAt(95) * 100, 2)} near $95, so a short-put book's gamma grows as the stock falls.`, alt: 'A bell-shaped gamma curve peaking slightly below 95, with a straight tangent line touching it at 100 and sloping down to the right.', x: { min: 82, max: 112, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'num', label: 'Gamma (shares per $1)', zero: true }, series: [{ name: 'Speed tangent at $100', tone: 'muted', dash: true, points: grid(94, 106, 0.25).map((S) => [S, (gp.gamma + gp.speed * (S - 100)) * 100]) }, { name: 'Gamma of the 95 put', tone: 'put', points: grid(82, 112, 0.25).map((S) => [S, gAt(S) * 100]) }], dots: [{ x: 100, y: gp.gamma * 100, label: 'Today', tone: 'put' }] }
```

## Zomma: how gamma moves with volatility

Zomma is \(\partial\Gamma/\partial\sigma\).

:::derivation Zomma
Differentiate \(\ln\Gamma = -qT + \ln n(d_1) - \ln S - \ln\sigma - \tfrac12\ln T\) in \(\sigma\), using Fact 2 (\(\partial d_1/\partial\sigma = -d_2/\sigma\)):
\[ \frac{\partial\ln\Gamma}{\partial\sigma} = -d_1\left(-\frac{d_2}{\sigma}\right) - \frac{1}{\sigma} = \frac{d_1 d_2 - 1}{\sigma} , \qquad \text{zomma} = \Gamma\,\frac{d_1 d_2 - 1}{\sigma} . \]
At the money \(d_1 d_2\) is close to zero, so zomma is about \(-\Gamma/\sigma\): negative. Far from the money \(d_1 d_2 > 1\) and zomma is positive.
:::

Higher volatility spreads gamma out: at-the-money gamma falls and wing gamma rises. Per share, the December 100 call has gamma {{ num(g100.gamma, 5) }} and zomma {{ num(zF(g100, c100.sigma), 5) }} (library: {{ num(m100.zomma, 5) }}); five points more volatility should take gamma to about {{ num(g100.gamma + m100.zomma * 0.05, 5) }}, and repricing gives {{ num(after5(c100), 5) }}. The December 85 put goes the other way: gamma {{ num(g85.gamma, 5) }}, zomma {{ signed(m85.zomma, 5) }}, about {{ num(g85.gamma + m85.zomma * 0.05, 5) }} after five points (repriced: {{ num(after5(p85), 5) }}).

```figure line
{ caption: `December gamma per contract across strikes with volatility shifted 0, +5 and +10 points. At the 100 strike gamma falls from ${num(gK(100, 0), 2)} to ${num(gK(100, 0.1), 2)}; at the 85 strike it rises from ${num(gK(85, 0), 2)} to ${num(gK(85, 0.1), 2)}.`, alt: 'Three gamma curves across strikes; higher volatility lowers the peak and raises the tails.', x: { min: 75, max: 125, fmt: 'strike', label: 'Strike' }, y: { fmt: 'num', label: 'Gamma (shares per $1)', zero: true }, series: [{ name: 'Unchanged', tone: 'call', points: grid(75, 125, 0.5).map((K) => [K, gK(K, 0)]) }, { name: 'Vol +5', tone: 's3', points: grid(75, 125, 0.5).map((K) => [K, gK(K, 0.05)]) }, { name: 'Vol +10', tone: 's4', points: grid(75, 125, 0.5).map((K) => [K, gK(K, 0.1)]) }], marks: [{ x: 85, label: '85' }, { x: 100, label: '100' }] }
```

Combine speed and zomma and you have the crash case for a book short downside puts. The stock falls, so speed adds short gamma; volatility rises, so zomma adds more on the strikes that are still in the wings. (On a strike the stock has fallen to, now near the money, zomma is negative and the vol rise takes some gamma back; the fall usually dominates.) The gamma the book has to manage after the move is much larger than the gamma it reported before it.

## Color: how gamma moves with time

Color is \(\partial\Gamma/\partial t\), gamma's daily drift.

:::derivation Color
Differentiate \(\ln\Gamma\) in \(T\), using \(\partial\ln n(d_1)/\partial T = -d_1\,\partial d_1/\partial T\):
\[ \frac{\partial\ln\Gamma}{\partial T} = -q - d_1\frac{\partial d_1}{\partial T} - \frac{1}{2T} . \]
Time passing lowers \(T\), so
\[ \text{color} = -\frac{\partial\Gamma}{\partial T} = \Gamma\left[q + \frac{1}{2T} + d_1\frac{\partial d_1}{\partial T}\right] , \]
with \(\partial d_1/\partial T\) from Fact 3. Divide by 365 for color per day. At the money the bracket is about \(1/(2T)\) and color is positive: at-the-money gamma grows as expiration approaches. Far from the money the \(d_1\,\partial d_1/\partial T\) term dominates and is negative.
:::

For the December 100 call the formula gives color {{ num(colorF(c100), 6) }} per day, against the library's {{ num(m100.color, 6) }}. Per contract, gamma rises by {{ num(colorF(c100) * 100, 4) }} shares per $1 each day.

```figure line
{ caption: `Gamma per contract as expiration approaches, ACME at $100 and 30% volatility. The 100 call's gamma climbs from ${num(gDays(100, 30), 2)} with 30 days left to ${num(gDays(100, 2), 2)} with 2 days left; the 105 call's peaks and then collapses to ${num(gDays(105, 1), 2)} with 1 day left.`, alt: 'Two gamma curves against days to expiration: the at-the-money curve rising steeply into expiration, the out-of-the-money curve rising, peaking and falling.', x: { min: 30, max: 1, fmt: 'num0', label: 'Days to expiration' }, y: { fmt: 'num', label: 'Gamma (shares per $1)', zero: true }, series: [{ name: '100 call', flat: true, tone: 'call', points: grid(1, 30, 0.25).map((d) => [d, gDays(100, d)]) }, { name: '105 call', tone: 's4', points: grid(1, 30, 0.25).map((d) => [d, gDays(105, d)]) }] }
```

:::practice Managing gamma with speed, zomma and color
- **Stress, do not extrapolate.** Speed and zomma tell you the direction gamma will move; for large moves, desks reprice on a grid of stock prices and vol shifts and read the gamma at each point.
- **Limit the gamma you could have, not just the gamma you have.** A short-wing book can show small gamma today and large gamma after a 5% fall with volatility up. Limits are often set on gamma at stressed points.
- **Watch color into expiration.** At-the-money gamma on an expiring option can grow several times over in the last days (the pin risk of [Core Module 7](#core-07)). Desks roll or close large near-the-money short positions before the final week rather than carry exploding gamma.
:::

## Try it

Switch the explorer to plot against days left. Delta shows charm: the in-the-money and out-of-the-money curves peel away from 0.5 as time runs out. Switch to gamma to see color: the at-the-money line shoots up while the others fall away.

```tool greeks-explorer
{ greek: 'delta', type: 'call', K: 100, iv: 0.30, x: 'dte' }
```

:::key
Charm is delta's time decay: out-of-the-money deltas drift to zero and in-the-money deltas to one, three days' worth over a weekend and fastest in the final week, so hedges need adjusting with no price change. Speed, zomma and color are gamma's sensitivities to the stock, volatility and time: a fall toward a short strike and a vol spike both grow a short-wing book's gamma, and at-the-money gamma explodes into expiration.
:::

```quiz
- q: >-
    You are short 300 December 105 calls, delta-hedged on Friday afternoon. Nothing changes over the weekend. What do you need to do on Monday?
  choices:
    - >-
      Nothing; the stock did not move
    - >-
      Sell about {{ int(sell) }} shares, because the calls' delta fell over three calendar days
    - >-
      Buy about {{ int(sell) }} shares, because the calls' delta rose
  answer: 1
  explain: >-
    The 105 calls are out of the money, so charm pulls their delta down: from {{ num(fri.delta, 4) }} to {{ num(mon.delta, 4) }} over the weekend. Your short calls are now short fewer shares of delta, so your long stock hedge is {{ int(sell) }} shares too big. A delta drift with no price move is exactly what charm measures; buying would double the error.
- q: >-
    Which statement about charm is true?
  choices:
    - >-
      It is the same for a call and a put at the same strike, like gamma
    - >-
      It differs between a call and a put by the carry term \(q\,e^{-qT}\)
    - >-
      It is always negative for long options
  answer: 1
  explain: >-
    Put delta is call delta minus \(e^{-qT}\), and \(e^{-qT}\) itself changes with time, so the two charms differ by \(q\,e^{-qT}\). Gamma, vega and vanna come from derivatives that kill that term; charm does not. Charm's sign depends on the strike: positive for in-the-money calls, whose delta climbs toward one.
- q: >-
    A book is short December 90 puts with ACME at $100. ACME falls to $93 and implied volatility jumps 8 points. Compared with the gamma the risk report showed yesterday, the book's short gamma is now
  choices:
    - >-
      Smaller, because the puts are closer to the money and vega has risen
    - >-
      Larger, because speed adds gamma as the stock falls toward the strike, more than the vol jump takes away
    - >-
      Unchanged; gamma only changes as time passes
  answer: 1
  explain: >-
    Per contract, the 90 put's gamma goes from {{ num(gQ0, 2) }} to {{ num(gQSV, 2) }} shares per $1. With the stock above the strike, speed is negative, so the fall alone would take it to {{ num(gQS, 2) }}. At $93 the 90 put is close to the money, where zomma is negative, so the vol jump takes some of that back, but the fall dominates and the short position ends up shorter gamma. Moving closer to the money raises gamma rather than lowering it, so the answer that gamma is smaller has it backward. Gamma changes with time too (color), but that is the smallest of the three effects over one day.
- q: >-
    With 2 days left, which option's gamma is growing fastest per day, all else unchanged?
  choices:
    - >-
      An at-the-money call
    - >-
      A call $5 out of the money
    - >-
      A call $5 in the money
  answer: 0
  explain: >-
    Color is positive at the money, where the bracket \(q + 1/(2T) + d_1\,\partial d_1/\partial T\) is about \(1/(2T)\), huge when \(T\) is 2 days. Options $5 away from the money are, with 2 days left, more than two standard deviations away, so their gamma is already collapsing toward zero, in or out of the money.
```
