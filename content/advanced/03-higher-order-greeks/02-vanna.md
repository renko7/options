---
title: Vanna
summary: Derive vanna from Black-Scholes, read its sign across strikes, and use it to explain how a book's delta moves when volatility moves and why the spot–vol correlation makes vanna pay or cost on every big down day.
builds_on: [advanced-03-greeks-as-derivatives, core-06-skew-and-smile]
---

```calc
const T = 30 / 365, r = RATE, q = ACME.q;
const mk = (K, type, x = {}) => ({ S: 100, K, T, r, q, sigma: smileIV(ACME, K, T), type, ...x });
const c110 = mk(110, 'call'), p110 = mk(110, 'put'), p90 = mk(90, 'put');
const g = bs.greeks(c110), gp = bs.greeks(p110), g90 = bs.greeks(p90);
const dq = Math.exp(-q * T), nd1 = normal.pdf(g.d1);
const vannaF = -dq * nd1 * g.d2 / c110.sigma;
const up5 = bs.greeks({ ...c110, sigma: c110.sigma + 0.05 }).delta;
const pred5 = g.delta + g.vanna * 0.05;
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const vannaK = (K, dte) => { const t = dte / 365; return bs.greeks({ S: 100, K, T: t, r, q, sigma: smileIV(ACME, K, t), type: 'call' }).vanna; };
// strike where vanna crosses zero (d2 = 0), 30 days
let lo = 90, hi = 110;
for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (vannaK(mid, 30) < 0) lo = mid; else hi = mid; }
const k0 = (lo + hi) / 2;
const fwd = bs.forward({ S: 100, T, r, q });
const deltaK = (K, shift) => bs.greeks({ S: 100, K, T, r, q, sigma: smileIV(ACME, K, T) + shift, type: 'call' }).delta;
// hedged short 90 puts
const N = 100;
const hedge = Math.round(-g90.delta * 100 * N); // shares to sell: short puts have positive delta
const ex = bs.pnlExplain(p90, { dS: -5, dSigma: 0.05, days: 1 });
const pos = (x) => -N * 100 * x;
const stockPnl = -hedge * -5;
const terms = { delta: pos(ex.delta) + stockPnl, gamma: pos(ex.gamma), vega: pos(ex.vega), theta: pos(ex.theta), vanna: pos(ex.vanna), volga: pos(ex.volga), resid: pos(ex.residual) };
const total = pos(ex.actual) + stockPnl;
const deltaAfterVol = bs.greeks({ ...p90, sigma: p90.sigma + 0.05 }).delta;
const reHedge = Math.round(-(deltaAfterVol - g90.delta) * 100 * N);
// spot-vol rule: implied vol rises 1 point per $1 fall
const beta = 0.01;
const crossTerm = (o, dS) => bs.greeks(o).vanna * dS * (-beta * dS) * 100;
const cross5c = crossTerm(c110, -5), cross5p = crossTerm(p90, -5);
```

[[Vanna]] is the cross term between the two inputs that move most: the stock price and implied volatility. It answers two questions at once. When volatility moves, how much delta do I gain or lose? When the stock moves, how much vega do I gain or lose? In equity options those two moves happen together, which is why vanna is the first higher-order Greek every desk watches.

## What vanna does to delta

Start with the picture. Higher implied volatility widens the distribution the model expects for ACME at expiration. An option far out of the money becomes more likely to finish in the money, so its delta rises toward roughly 0.5. An option deep in the money becomes less certain to stay there, so its delta falls toward roughly 0.5. Every delta is pulled toward the middle, and lower volatility pushes them all toward 0 or 1.

```figure line
{ caption: `December call deltas across strikes with every implied volatility shifted down 5 points, unchanged and up 5 points. Higher volatility flattens the curve: the 110 call's delta goes from ${num(deltaK(110, -0.05), 3)} to ${num(deltaK(110, 0.05), 3)}, while the 90 call's falls from ${num(deltaK(90, -0.05), 3)} to ${num(deltaK(90, 0.05), 3)}.`, alt: 'Three S-shaped delta curves across strikes; the high-volatility curve is flatter, crossing the others near the at-the-money strike.', x: { min: 75, max: 125, fmt: 'strike', label: 'Strike' }, y: { fmt: 'num', label: 'Call delta' }, series: [{ name: 'Vol −5 points', tone: 's3', points: grid(75, 125, 0.5).map((K) => [K, deltaK(K, -0.05)]) }, { name: 'Unchanged', tone: 'call', points: grid(75, 125, 0.5).map((K) => [K, deltaK(K, 0)]) }, { name: 'Vol +5 points', tone: 's4', points: grid(75, 125, 0.5).map((K) => [K, deltaK(K, 0.05)]) }], marks: [{ x: 90, label: '90' }, { x: 110, label: '110' }] }
```

That is vanna, \(\partial\Delta/\partial\sigma\): positive where higher volatility raises delta (strikes above the money for calls), negative where it lowers delta (strikes below). A put's delta is the call's minus the constant \(e^{-qT}\), so puts have exactly the same vanna as calls at the same strike. For a put below the money, negative vanna means higher volatility makes its delta more negative: the put behaves like more short shares.

## The closed form

:::derivation Vanna
**From delta.** The call delta is \(\Delta_C = e^{-qT}N(d_1)\), and \(\sigma\) enters only through \(d_1\). By the chain rule and Fact 2 of [the building blocks](#advanced-03-greeks-as-derivatives) (\(\partial d_1/\partial\sigma = -d_2/\sigma\)):
\[ \text{vanna} = \frac{\partial \Delta_C}{\partial\sigma} = e^{-qT}\,n(d_1)\,\frac{\partial d_1}{\partial\sigma} = -\frac{e^{-qT}\,n(d_1)\,d_2}{\sigma} . \]
The put delta \(\Delta_P = \Delta_C - e^{-qT}\) differs by a term that does not contain \(\sigma\), so its vanna is identical.

**From vega.** As a check, differentiate vega, \(S e^{-qT} n(d_1)\sqrt{T}\), with respect to \(S\), using the product rule, Fact 1 (\(\partial d_1/\partial S = 1/(S\sigma\sqrt{T})\)) and Fact 4 (\(n'(x) = -x\,n(x)\)):
\[ \frac{\partial\,\text{vega} }{\partial S} = e^{-qT}\sqrt{T}\left[n(d_1) + S\,n'(d_1)\frac{1}{S\sigma\sqrt{T} }\right] = e^{-qT}\sqrt{T}\,n(d_1)\left[1 - \frac{d_1}{\sigma\sqrt{T} }\right] . \]
Multiply the \(\sqrt{T}\) into the bracket: \(\sqrt{T} - d_1/\sigma = -(d_1 - \sigma\sqrt{T})/\sigma = -d_2/\sigma\). So
\[ \frac{\partial\,\text{vega} }{\partial S} = -\frac{e^{-qT}\,n(d_1)\,d_2}{\sigma} , \]
the same expression, as Schwarz's theorem requires.

**Sign.** \(e^{-qT}\), \(n(d_1)\) and \(\sigma\) are positive, so vanna has the sign of \(-d_2\). It is zero where \(d_2 = 0\), that is where \(\ln(S/K) + (r - q - \tfrac12\sigma^2)T = 0\), or \(K = S\,e^{(r-q)T}e^{-\sigma^2T/2}\): the forward price pulled down slightly by \(e^{-\sigma^2 T/2}\). Above that strike vanna is positive, below it negative.

**Units.** This vanna is per share per 1.00 of volatility. Divide by 100 for the change in delta per vol point; per contract (×100) the two factors cancel and the same number reads as shares of delta per vol point, or dollars of vega per $1.
:::

:::example Vanna of the December 110 call, by hand
The December 110 call (ACME $100, 30 days, implied volatility {{ pct(c110.sigma, 2) }}) has \(d_1\) = {{ num(g.d1, 4) }}, \(d_2\) = {{ num(g.d2, 4) }}, \(n(d_1)\) = {{ num(nd1, 5) }} and \(e^{-qT}\) = {{ num(dq, 5) }}. Then

\[ \text{vanna} = -\frac{ {{ num(dq, 5) }} \times {{ num(nd1, 5) }} \times ({{ num(g.d2, 4) }}) }{ {{ num(c110.sigma, 4) }} } = {{ num(vannaF, 5) }} , \]

matching the library's {{ num(g.vanna, 5) }}. The December 110 put has vanna {{ num(gp.vanna, 5) }}: the same.

Per contract that is {{ num(g.vanna, 3) }} shares of delta per vol point. If implied volatility rises 5 points, delta should rise by about \(5 \times {{ num(g.vanna / 100, 5) }}\) per share, from {{ num(g.delta, 4) }} to {{ num(pred5, 4) }}. Repricing at the higher volatility gives {{ num(up5, 4) }}. The small gap is the next-order term: vanna itself changes as volatility moves.
:::

```figure ladder
{ caption: `The December 110 call's delta before and after a 5-point rise in implied volatility: vanna predicts ${num(pred5, 3)}, repricing gives ${num(up5, 3)}, up from ${num(g.delta, 3)}.`, alt: 'A number line of delta values with three ticks: today, the vanna prediction and the repriced value, close together on the right.', min: 0.12, max: 0.2, fmt: 'num', points: [{ x: g.delta, label: `Delta today ${num(g.delta, 3)}`, tone: 'muted', hideValue: true }, { x: up5, label: `Repriced ${num(up5, 3)}`, tone: 'call', hideValue: true }, { x: pred5, label: `Vanna estimate ${num(pred5, 3)}`, tone: 'accent', hideValue: true }], zones: [{ from: g.delta, to: up5, label: 'Delta added by the vol rise', tone: 'neutral' }] }
```

## Vanna across strikes

The sign rule gives the whole shape. With ACME at $100 and 30 days left, the forward is {{ usd(fwd) }} and vanna crosses zero at about the {{ usd(k0) }} strike. Above it, vanna is positive and peaks near the 10 to 25 delta calls; below it, vanna is negative and troughs near the 10 to 25 delta puts. At the money it is close to zero. Longer expirations spread the humps over a wider range of strikes.

```figure line
{ caption: `Vanna per contract (shares of delta per vol point) across strikes for the December (30-day) and January (58-day) expirations. It crosses zero near ${usd(k0)} and is ${num(vannaK(110, 30), 2)} at the December 110 strike and ${num(vannaK(90, 30), 2)} at the December 90 strike.`, alt: 'Two S-shaped curves across strikes, negative below about 100 and positive above, with the longer expiration wider.', x: { min: 70, max: 135, fmt: 'strike', label: 'Strike' }, y: { fmt: 'num', label: 'Shares per vol point', zero: true }, series: [{ name: 'December (30 days)', tone: 'call', points: grid(70, 135, 0.5).map((K) => [K, vannaK(K, 30)]) }, { name: 'January (58 days)', tone: 's4', points: grid(70, 135, 0.5).map((K) => [K, vannaK(K, 58)]) }], marks: [{ x: k0, label: 'Vanna = 0' }] }
```

A position's vanna is the sum over its legs. Long out-of-the-money calls and short out-of-the-money puts are both long vanna. The classic vanna trade is a [[risk reversal]]: buying an out-of-the-money call and selling an out-of-the-money put stacks positive vanna from both legs.

## Vanna in a delta-hedged book

Vanna matters most to a trader who thinks they are flat. Delta-hedging sets the stock delta to zero at today's volatility. If volatility moves and the stock does not, delta changes anyway by vanna times the vol move, and the hedge is wrong.

:::example A short-put book on a bad day
A desk is short {{ int(N) }} December 90 puts at {{ pct(p90.sigma, 2) }} implied volatility. The short puts carry {{ signed(-g90.delta * 100 * N, 0) }} shares of delta, so the desk has sold {{ int(hedge) }} shares to be flat.

**Volatility alone.** Before the open, implied volatility on the puts rises 5 points with ACME unchanged. The put delta goes from {{ num(g90.delta, 4) }} to {{ num(deltaAfterVol, 4) }}, so the short position is now longer by {{ int(reHedge) }} shares. The desk must sell that many more to stay flat, with the stock not having moved.

**The day.** ACME then falls $5 to $95 and the puts end the day 5 points higher in volatility. Explaining the day's P&L term by term (the [P&L attribution](#advanced-03-pnl-attribution) Lesson builds this in full):

| Term | P&L |
|---|---|
| Delta (puts plus stock hedge) | {{ signedUsd(terms.delta, 0) }} |
| Gamma | {{ signedUsd(terms.gamma, 0) }} |
| Vega | {{ signedUsd(terms.vega, 0) }} |
| Theta (one day) | {{ signedUsd(terms.theta, 0) }} |
| **Vanna** | **{{ signedUsd(terms.vanna, 0) }}** |
| Volga | {{ signedUsd(terms.volga, 0) }} |
| Unexplained | {{ signedUsd(terms.resid, 0) }} |
| **Total** | **{{ signedUsd(total, 0) }}** |

The vanna term, the position's vanna times \(dS \times d\sigma\), costs {{ usd(-terms.vanna, 0) }}. A short-put seller is short gamma and short vega, and on a down day with rising volatility, vanna adds a third loss: as volatility rose, the puts' deltas grew, so the desk was effectively getting longer stock all the way down.
:::

```figure compare
{ caption: `The hedged short-put book's day, ACME −$5 and volatility +5 points: gamma ${signedUsd(terms.gamma, 0)}, vega ${signedUsd(terms.vega, 0)} and vanna ${signedUsd(terms.vanna, 0)} all lose; theta earns only ${signedUsd(terms.theta, 0)}.`, alt: 'Bar chart of P&L by Greek for the hedged short put book: delta near zero, large negative bars for gamma, vega and vanna, a small negative volga bar and a small positive theta bar.', series: [{ name: 'P&L', tone: 'put' }], groups: [{ label: 'Delta', values: [terms.delta] }, { label: 'Gamma', values: [terms.gamma] }, { label: 'Vega', values: [terms.vega] }, { label: 'Theta', values: [terms.theta] }, { label: 'Vanna', values: [terms.vanna] }, { label: 'Volga', values: [terms.volga] }], fmt: 'signed', axisFmt: 'usd0' }
```

## The spot–vol correlation

In equity and index options, implied volatility tends to rise when the stock falls and fall when it rises. This negative spot–vol correlation is the main reason for the [[volatility skew|skew]]. It also turns the vanna term into something with a predictable sign.

Suppose, as a working rule, ACME's implied volatilities rise 1 point for every $1 it falls. Then \(d\sigma = -0.01\,dS\), and the vanna term becomes

\[ \text{vanna}\cdot dS\cdot d\sigma = -0.01\,\text{vanna}\cdot dS^2 . \]

Up or down, \(dS^2\) is positive. So under this correlation a long-vanna position (an out-of-the-money call) loses on the cross term on every big day, as if it were short gamma, and a short-vanna position (an out-of-the-money put) gains on every big day. For one contract of each, a $5 fall costs the December 110 call {{ usd(-cross5c) }} through vanna and earns the December 90 put {{ usd(cross5p) }}.

```figure line
{ caption: `The vanna term per contract when implied volatility rises 1 point per $1 fall: a parabola opening down for the December 110 call and up for the December 90 put. At ACME −$5 it is ${signedUsd(cross5c)} for the call and ${signedUsd(cross5p)} for the put.`, alt: 'Two parabolas across the stock move: the call curve below zero opening downward, the put curve above zero opening upward.', x: { min: -8, max: 8, fmt: 'num0', label: 'Move in ACME ($)' }, y: { fmt: 'usd0', label: 'Vanna P&L per contract', zero: true }, series: [{ name: 'December 110 call', tone: 'call', points: grid(-8, 8, 0.25).map((x) => [x, crossTerm(c110, x)]) }, { name: 'December 90 put', tone: 'put', points: grid(-8, 8, 0.25).map((x) => [x, crossTerm(p90, x)]) }] }
```

This is how the market prices vanna. If owning downside puts earns the cross term on average, sellers of those puts demand a higher implied volatility to compensate, and the upside calls, which pay it, trade at a lower one. The slope of the skew is, to a first approximation, the price of the spot–vol correlation acting through vanna. [The volatility surface](#advanced-04) measures it.

```figure flow
{ caption: 'The vanna loop on a down day for a dealer short downside puts: falling prices raise volatility, rising volatility lengthens the short puts\' delta, and the dealer sells more stock into the decline.', alt: 'Flow of four boxes: ACME falls, implied volatility rises, the short puts gain positive delta through vanna, the dealer sells stock to re-hedge.', steps: [{ label: 'ACME falls', tone: 'put' }, { label: 'Implied vol rises', sub: 'spot–vol correlation', tone: 'warn' }, { label: 'Short puts gain delta', sub: 'vanna × vol move' }, { label: 'Dealer sells stock', sub: 'into the decline', tone: 'loss' }], perRow: 4 }
```

:::practice What desks do with vanna
- **Re-hedge on vol moves, not only stock moves.** A desk with large vanna re-checks its delta when implied volatility gaps, even if the stock is flat.
- **Smile-adjusted delta.** Because volatility tends to move with the stock, many desks hedge a delta that includes the expected vol change: \(\Delta + \text{vega}\times d\sigma/dS\). With \(d\sigma/dS\) negative this lowers call deltas and makes put deltas more negative. Note that this adjustment uses vega; vanna is what makes the adjusted delta itself drift. [The volatility surface](#advanced-04) covers how the smile moves.
- **Dealer flows.** When dealers as a group are short downside puts, the loop in the figure makes them sell into declines; when the market rallies and volatility falls, the same vanna makes them buy. Index option traders watch estimates of dealer vanna for this reason.
:::

## Try it

The explorer shows delta across stock prices for a December 100 call. Raise implied volatility and watch the curve flatten: below the strike delta rises, above it delta falls. That rotation is vanna.

```tool greeks-explorer
{ greek: 'delta', type: 'call', K: 100, iv: 0.30, dtes: [30, 58], x: 'spot' }
```

:::key
Vanna, \(-e^{-qT}n(d_1)d_2/\sigma\), is both the change in delta per vol move and the change in vega per stock move; calls and puts at one strike share it, positive for strikes above about the forward and negative below. A delta-hedged book with vanna is unhedged against vol moves. Because equity volatility rises as prices fall, the vanna term \(\text{vanna}\cdot dS\,d\sigma\) systematically hurts long-vanna positions (upside calls, short downside puts) and helps short-vanna ones, which is a large part of why the skew exists.
:::

```quiz
- q: >-
    An option has \(d_2 = -0.80\). Without computing, what sign is its vanna, and is it the same for the call and the put at that strike?
  choices:
    - >-
      Positive for both
    - >-
      Positive for the call, negative for the put
    - >-
      Negative for both
  answer: 0
  explain: >-
    Vanna is \(-e^{-qT}n(d_1)d_2/\sigma\), so it has the sign of \(-d_2\): positive here. Call and put deltas differ by \(e^{-qT}\), which does not depend on volatility, so their vanna is identical. The tempting answer splits by option type, as delta does, but vanna depends only on the strike's position relative to the forward.
- q: >-
    You are short {{ int(N) }} December 90 puts, delta-hedged. Implied volatility on them rises 5 points with ACME unchanged. What must you do to stay delta-neutral?
  choices:
    - >-
      Nothing; the stock has not moved
    - >-
      Sell about {{ int(reHedge) }} more shares
    - >-
      Buy about {{ int(reHedge) }} shares back
  answer: 1
  explain: >-
    The puts have negative vanna, so higher volatility makes each put's delta more negative, from {{ num(g90.delta, 4) }} to {{ num(deltaAfterVol, 4) }}. You are short the puts, so your delta rises by about {{ int(reHedge) }} shares and you must sell that many. Doing nothing leaves you long stock without having traded; buying shares doubles the exposure.
- q: >-
    Implied volatility on ACME rises 1 point for every $1 the stock falls. Which position gains from the vanna term on both a $5 rally and a $5 decline?
  choices:
    - >-
      Long the December 110 call
    - >-
      Long the December 90 put
    - >-
      Long the December 100 call
  answer: 1
  explain: >-
    With \(d\sigma = -0.01\,dS\), the vanna term is \(-0.01\,\text{vanna}\,dS^2\), which is positive whenever vanna is negative. The 90 put has negative vanna, so it earns about {{ signedUsd(cross5p) }} per contract either way. The 110 call has positive vanna and loses the same way on both moves. The at-the-money call has vanna near zero, so the term barely matters.
- q: >-
    Why do out-of-the-money ACME puts trade at higher implied volatility than equally out-of-the-money calls?
  choices:
    - >-
      Because puts have more vega than calls at the same distance from the money
    - >-
      Partly because implied volatility rises when ACME falls, so downside puts earn the vanna cross term and sellers charge for it
    - >-
      Because put-call parity forces puts to be more expensive
  answer: 1
  explain: >-
    The negative spot–vol correlation makes the vanna term pay the holder of a downside put on large moves, so sellers demand more implied volatility, and the skew is the result (crash risk adds to it). Vega is similar for strikes equally far from the money. Put-call parity links a put to the call at the same strike, not to a call at a different strike, so it cannot create a skew.
```
