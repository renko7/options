---
title: Hedging higher-order Greeks in a book
summary: Add up higher-order Greeks across a book, choose which instruments carry which Greek, solve for a two-option hedge that neutralizes vega and volga, and check what risks the hedge leaves behind.
builds_on: [advanced-03-pnl-attribution, advanced-03-volga-and-veta, advanced-03-vanna, core-05-position-greeks]
---

```calc
const r = RATE, q = ACME.q, env = { r, q };
const iv = (K, dte) => smileIV(ACME, K, dte / 365);
const mk = (K, type, dte, S = 100) => ({ S, K, T: dte / 365, r, q, sigma: iv(K, dte), type });
// per-contract desk Greeks
const G = (K, type, dte) => { const g = bs.greeks(mk(K, type, dte)); return { delta: g.delta * 100, gamma: g.gamma * 100, vega: g.vega * 100, volga: g.volga / 100, vanna: g.vanna, theta: g.theta * 100 }; };
const KS = ['delta', 'gamma', 'vega', 'volga', 'vanna', 'theta'];
const combo = (parts) => { const out = {}; for (const kk of KS) out[kk] = parts.reduce((s, [g, n]) => s + g[kk] * n, 0); return out; };
const leg = (kind, qty, K, dte) => ({ kind, qty, strike: K, dte, iv: iv(K, dte), premium: bs.price(mk(K, kind, dte)) });
// the book: short 100 December 85/115 strangles
const nB = 100;
const bookLegs = [leg('put', -nB, 85, 30), leg('call', -nB, 115, 30)];
const B = combo([[G(85, 'put', 30), -nB], [G(115, 'call', 30), -nB]]);
// hedge instruments
const H1 = combo([[G(100, 'call', 58), 1], [G(100, 'put', 58), 1]]); // January 100 straddle
const H2 = combo([[G(85, 'put', 58), 1], [G(115, 'call', 58), 1]]); // January 85/115 strangle
const RR = combo([[G(110, 'call', 30), 1], [G(90, 'put', 30), -1]]); // December 90/110 risk reversal
const CAL = combo([[G(100, 'call', 58), 1], [G(100, 'call', 30), -1]]); // January/December 100 call calendar
// solve a*H1 + b*H2 = -B for vega and volga
const det = H1.vega * H2.volga - H2.vega * H1.volga;
const aX = (-B.vega * H2.volga + B.volga * H2.vega) / det;
const bX = (-B.volga * H1.vega + B.vega * H1.volga) / det;
const a = Math.round(aX), b = Math.round(bX);
// vega-only hedge with straddles
const aV = Math.round(-B.vega / H1.vega);
const hLegs = (na, nb) => [leg('call', na, 100, 58), leg('put', na, 100, 58), leg('put', nb, 85, 58), leg('call', nb, 115, 58)];
const after = combo([[B, 1], [H1, a], [H2, b]]);
const afterV = combo([[B, 1], [H1, aV]]);
const stockSh = -Math.round(after.delta);
const full = [...bookLegs, ...hLegs(a, b), { kind: 'stock', qty: stockSh, price: 100 }];
const stockV = -Math.round(afterV.delta);
const vegaOnly = [...bookLegs, ...hLegs(aV, 0), { kind: 'stock', qty: stockV, price: 100 }];
const stockU = -Math.round(B.delta);
const bare = [...bookLegs, { kind: 'stock', qty: stockU, price: 100 }];
const pv = (legs, s, S = 100, d = 0) => payoff.pnlAt(legs, S, d, { ...env, ivShift: s });
const grid = (lo, hi, st) => Array.from({ length: Math.round((hi - lo) / st) + 1 }, (_, i) => lo + i * st);
// gamma profile across spot (per $1, shares)
const gam = (legs, S) => payoff.positionGreeks(legs, S, 0, env).gamma;
// stress grid one day later
const Ss = [90, 95, 100, 105, 110], Vs = [-0.05, 0, 0.05, 0.1];
const gridTbl = (legs) => ['| Vol shift | ' + Ss.map((S) => `ACME $${S}`).join(' | ') + ' |', '|---|' + Ss.map(() => '---').join('|') + '|', ...Vs.map((v) => `| ${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100)} pts | ` + Ss.map((S) => signedUsd(pv(legs, v, S, 1), 0)).join(' | ') + ' |')].join('\n');
// a term-structure move: December vol +5, January vol +2
const termMove = (legs) => legs.reduce((s, l) => s + (l.kind === 'stock' ? 0 : payoff.pnlAt([l], 100, 0, { ...env, ivShift: l.dte === 30 ? 0.05 : 0.02 })), 0);
const f = (x, dp = 0) => signed(x, dp);
const greekRow = (name, x) => `| ${name} | ${signed(x.delta, 0)} | ${signed(x.gamma, 1)} | ${signedUsd(x.vega, 0)} | ${signed(x.volga, 2)} | ${signed(x.vanna, 2)} | ${signedUsd(x.theta, 0)} |`;
const menu = ['| Structure (one unit) | Delta | Gamma | Vega | Volga | Vanna | Theta |', '|---|---|---|---|---|---|---|', greekRow('January 100 straddle', H1), greekRow('January 85/115 strangle', H2), greekRow('December 90/110 risk reversal (long call, short put)', RR), greekRow('January/December 100 call calendar', CAL)].join('\n');
const bookTbl = ['| | Delta | Gamma | Vega | Volga | Vanna | Theta |', '|---|---|---|---|---|---|---|', greekRow('Short ' + nB + ' December strangles', B), greekRow(`Plus ${a < 0 ? 'short' : 'long'} ${Math.abs(a)} January straddles and ${b < 0 ? 'short' : 'long'} ${Math.abs(b)} January strangles`, after), greekRow(`Plus ${stockSh < 0 ? 'short' : 'long'} ${int(Math.abs(stockSh))} shares`, { ...after, delta: after.delta + stockSh })].join('\n');
```

The previous Lessons treated one option or one day at a time. A desk manages a book: hundreds of positions, each with its own Greeks, and a set of limits on the totals. This Lesson covers how the higher-order Greeks add up, which instruments carry which Greek, and how to solve for a hedge that neutralizes more than one Greek at once.

## Greeks add, within one underlying

Every Greek is a derivative, and the derivative of a sum is the sum of the derivatives. So for positions on the same underlying, a book's vanna is the sum of each position's vanna times its contracts times the multiplier, and the same holds for volga, charm, speed and every other Greek. Signs matter: a short position contributes minus its Greeks.

Two cautions:

- **Across underlyings, add in comparable units.** A share of ACME and a unit of HBR are different risks. Desks convert to dollar Greeks (dollar delta, [[dollar gamma]] per 1% move, vega per vol point) before summing, and even then the sum assumes the underlyings move together. [Portfolio risk](#advanced-09) handles that properly.
- **Across expiries, vega is not one number.** A vol point in a 30-day option and a vol point in a 121-day option are different events, because short-dated volatility moves more. Desks report vega, and often volga, by expiry bucket.

The book in this Lesson is a typical customer-facing position: the desk has sold {{ int(nB) }} ACME December 85/115 strangles to clients. Its Greeks, with delta in shares, gamma in shares per $1, vega in dollars per vol point, volga in dollars of vega per vol point, vanna in shares of delta per vol point and theta in dollars per day:

{{ bookTbl.split('\n').slice(0, 3).join('\n') }}

It is short vega and short volga, so it loses when volatility rises and loses more for each further point, the [short-wings warning](#advanced-03-volga-and-veta) in practice. Its vanna is small because the short put's vanna (positive when short) and the short call's (negative when short) largely offset.

```figure compare
{ caption: `Where the strangle book's volga comes from, in $ of vega per vol point: ${signed(G(85, 'put', 30).volga * -nB, 1)} from the short 85 puts and ${signed(G(115, 'call', 30).volga * -nB, 1)} from the short 115 calls. Their vanna largely offsets: ${signed(G(85, 'put', 30).vanna * -nB, 1)} and ${signed(G(115, 'call', 30).vanna * -nB, 1)}, net ${signed(B.vanna, 1)}.`, alt: 'Grouped bars for the two legs of the book: both legs have negative volga; their vanna bars point in opposite directions.', series: [{ name: 'Volga ($ vega per vol point)', tone: 's4' }, { name: 'Vanna (shares per vol point)', tone: 's3' }], groups: [{ label: 'Short 100 December 85 puts', values: [G(85, 'put', 30).volga * -nB, G(85, 'put', 30).vanna * -nB] }, { label: 'Short 100 December 115 calls', values: [G(115, 'call', 30).volga * -nB, G(115, 'call', 30).vanna * -nB] }], fmt: 'num', axisFmt: 'num' }
```

## Which instrument carries which Greek

Stock has delta and nothing else: one share, one delta, no gamma, no vega. It hedges delta and only delta. Every other Greek has to be hedged with options, and each standard structure is a fairly clean package of one or two of them. Per unit, using ACME's listed options:

{{ menu }}

- The **at-the-money straddle** is vega and gamma with almost no volga or vanna.
- The **strangle** adds volga: per unit of vega it carries far more than the straddle.
- The **risk reversal** is nearly pure vanna (plus delta, which stock removes): its two legs' vega and volga almost cancel while their vanna adds.
- The **calendar** is long back-month vega against short front-month vega and gamma, so it trades the term structure and carries veta.

## Solving for a two-option hedge

To neutralize \(n\) Greeks you need \(n\) instruments whose Greeks are not proportional to each other, plus stock for delta. With two Greeks and two options, the hedge is a two-equation linear system.

:::derivation The two-instrument hedge
Let the book have vega \(V_B\) and volga \(W_B\). Instrument 1 has vega \(v_1\) and volga \(w_1\) per unit; instrument 2 has \(v_2\) and \(w_2\). Buy \(a\) units of the first and \(b\) of the second (negative means sell). The hedged book's vega and volga are zero when
\[ a\,v_1 + b\,v_2 = -V_B , \qquad a\,w_1 + b\,w_2 = -W_B . \]
Multiply the first equation by \(w_2\) and the second by \(v_2\), and subtract to eliminate \(b\):
\[ a\,(v_1 w_2 - v_2 w_1) = -V_B w_2 + W_B v_2 . \]
Multiply the first by \(w_1\) and the second by \(v_1\), and subtract the first from the second to eliminate \(a\):
\[ b\,(v_1 w_2 - v_2 w_1) = -W_B v_1 + V_B w_1 . \]
Write \(D = v_1 w_2 - v_2 w_1\). If \(D \neq 0\),
\[ a = \frac{-V_B\,w_2 + W_B\,v_2}{D} , \qquad b = \frac{-W_B\,v_1 + V_B\,w_1}{D} . \]
\(D = 0\) exactly when \(w_1/v_1 = w_2/v_2\): the two instruments carry volga in the same proportion to vega, so any mix of them does too and they cannot be steered independently. Good hedge pairs are far apart in that ratio: one near the money (little volga per vega) and one in the wings (a lot).

After the options are chosen, they have changed the book's delta, so the last step is always stock: sell the new delta.
:::

:::example Hedging the strangle book's vega and volga
Use the January 100 straddle (instrument 1: \(v_1\) = {{ usd(H1.vega) }}, \(w_1\) = {{ signed(H1.volga, 3) }}) and the January 85/115 strangle (instrument 2: \(v_2\) = {{ usd(H2.vega) }}, \(w_2\) = {{ num(H2.volga, 3) }}). The book has \(V_B\) = {{ signedUsd(B.vega) }} and \(W_B\) = {{ signed(B.volga, 2) }}.

\[ D = {{ num(H1.vega, 2) }} \times {{ num(H2.volga, 4) }} - {{ num(H2.vega, 2) }} \times ({{ num(H1.volga, 4) }}) = {{ num(det, 3) }} \]

\[ a = \frac{ -({{ num(B.vega, 2) }}) \times {{ num(H2.volga, 4) }} + ({{ num(B.volga, 2) }}) \times {{ num(H2.vega, 2) }} }{ {{ num(det, 3) }} } = {{ num(aX, 2) }} , \qquad b = \frac{ -({{ num(B.volga, 2) }}) \times {{ num(H1.vega, 2) }} + ({{ num(B.vega, 2) }}) \times ({{ num(H1.volga, 4) }}) }{ {{ num(det, 3) }} } = {{ num(bX, 2) }} . \]

Round to whole contracts: {{ a < 0 ? 'sell' : 'buy' }} {{ int(Math.abs(a)) }} January straddles and {{ b < 0 ? 'sell' : 'buy' }} {{ int(Math.abs(b)) }} January strangles, then {{ stockSh < 0 ? 'sell' : 'buy' }} {{ int(Math.abs(stockSh)) }} shares to flatten delta. The result:

{{ bookTbl }}

The answer surprises most people the first time: the hedge *sells* at-the-money straddles. Buying enough January strangles to replace the lost volga brings far more vega than the book needs, {{ usd(b * H2.vega, 0) }} against {{ usd(-B.vega, 0) }}, so the excess is sold back where vega is cheapest in volga, at the money.
:::

```figure flow
{ caption: `The hedge in order: solve the two equations for the options (${a < 0 ? 'sell' : 'buy'} ${int(Math.abs(a))} straddles, ${b < 0 ? 'sell' : 'buy'} ${int(Math.abs(b))} strangles), recompute delta, hedge it with ${int(Math.abs(stockSh))} shares, then check what is left.`, alt: 'Flow of four boxes: solve for option quantities, recompute delta, trade stock, review remaining risks.', steps: [{ label: 'Solve for options', sub: 'vega and volga to zero', tone: 'accent' }, { label: 'Recompute delta', sub: 'the options added some' }, { label: 'Trade stock', sub: `${stockSh < 0 ? 'sell' : 'buy'} ${int(Math.abs(stockSh))} shares` }, { label: 'Check what is left', sub: 'gamma, vanna, term structure', tone: 'warn' }], perRow: 4 }
```

The test is the book's value as every implied volatility shifts together, with ACME unchanged. Unhedged, the book loses more for each point volatility rises. A vega-only hedge ({{ int(aV) }} January straddles bought) flattens the slope at zero but leaves the curvature. The vega-and-volga hedge is flat across a wide range.

```figure line
{ caption: `Book P&L as all implied volatilities shift, ACME unchanged. At +10 points: unhedged ${signedUsd(pv(bare, 0.1), 0)}, vega-hedged ${signedUsd(pv(vegaOnly, 0.1), 0)}, vega-and-volga-hedged ${signedUsd(pv(full, 0.1), 0)}. At −10 points: ${signedUsd(pv(bare, -0.1), 0)}, ${signedUsd(pv(vegaOnly, -0.1), 0)} and ${signedUsd(pv(full, -0.1), 0)}.`, alt: 'Three P&L curves against the vol shift: a falling, concave unhedged curve, a vega-hedged curve flat at zero but bending down on both sides, and a nearly flat fully hedged curve.', x: { min: -10, max: 10, fmt: 'num0', label: 'Parallel shift in implied volatility (vol points)' }, y: { fmt: 'usd0', label: 'P&L', zero: true }, series: [{ name: 'Unhedged', tone: 'put', points: grid(-10, 10, 0.25).map((s) => [s, pv(bare, s / 100)]) }, { name: 'Vega hedged', tone: 's3', points: grid(-10, 10, 0.25).map((s) => [s, pv(vegaOnly, s / 100)]) }, { name: 'Vega and volga hedged', tone: 'accent', points: grid(-10, 10, 0.25).map((s) => [s, pv(full, s / 100)]) }] }
```

## What the hedge leaves behind

A hedge neutralizes the Greeks you solved for, at today's prices, for the move you modelled. Three risks remain.

**Gamma, by strike.** The book is short December gamma at 85 and 115; the hedge is short January gamma at 100 and long it at 85 and 115. The totals differ, and so do the shapes: as ACME moves, speed carries the book's gamma to wherever the short strikes are.

```figure line
{ caption: `Book gamma across ACME prices (shares per $1). Unhedged it is ${signed(gam(bare, 100), 0)} at $100 and ${signed(gam(bare, 87), 0)} at $87; hedged it is ${signed(gam(full, 100), 0)} and ${signed(gam(full, 87), 0)}. The hedge reduces gamma but does not remove it, and the profile still dips at the short strikes.`, alt: 'Two gamma profiles across the stock price: the unhedged book negative with dips near 85 and 115, the hedged book with a different shape, also negative near the short strikes.', x: { min: 78, max: 122, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'num0', label: 'Gamma (shares per $1)', zero: true }, series: [{ name: 'Unhedged', tone: 'put', points: grid(78, 122, 0.5).map((S) => [S, gam(bare, S)]) }, { name: 'Vega and volga hedged', tone: 'accent', points: grid(78, 122, 0.5).map((S) => [S, gam(full, S)]) }], marks: [{ x: 85, label: 'Short 85' }, { x: 100, label: 'Spot' }, { x: 115, label: 'Short 115' }] }
```

**Term structure.** The hedge is in January; the risk is in December. If December volatility rises 5 points and January only 2, the hedged book makes {{ signedUsd(termMove(full), 0) }} instead of roughly zero, while the unhedged book makes {{ signedUsd(termMove(bare), 0) }}. Hedging with the same expiry removes this, but buying December wings back means paying away the premium the desk was paid for selling them.

**Skew.** Vanna was small to start with and the strangle hedge keeps it small ({{ signed(after.vanna, 1) }} shares per vol point after the hedge). A book with large vanna adds a third instrument, typically the risk reversal, and solves a three-equation system the same way.

:::example A stress grid for the hedged book
Desks do not rely on Greeks alone for large moves; they reprice the whole book on a grid of stock prices and parallel vol shifts. One day from now, the hedged book's P&L:

{{ gridTbl(full) }}

For comparison, the unhedged book (delta-hedged with stock only):

{{ gridTbl(bare) }}

Read down the $100 column: the hedged book barely moves as volatility shifts, from {{ signedUsd(pv(full, -0.05, 100, 1), 0) }} to {{ signedUsd(pv(full, 0.1, 100, 1), 0) }}, where the unhedged book swings from {{ signedUsd(pv(bare, -0.05, 100, 1), 0) }} to {{ signedUsd(pv(bare, 0.1, 100, 1), 0) }}. Read along any row: the hedged book still loses on large moves toward the short December strikes, {{ signedUsd(pv(full, 0, 90, 1), 0) }} at $90 with volatility unchanged. That is the gamma the mismatch left. That is the risk the desk has chosen to keep, and its size is now visible.
:::

```figure line
{ caption: `P&L one day from now with implied volatility up 5 points, across ACME prices. At $90 the unhedged book shows ${signedUsd(pv(bare, 0.05, 90, 1), 0)} and the hedged book ${signedUsd(pv(full, 0.05, 90, 1), 0)}; at $100, ${signedUsd(pv(bare, 0.05, 100, 1), 0)} and ${signedUsd(pv(full, 0.05, 100, 1), 0)}.`, alt: 'Two P&L curves across the stock price with volatility up five points: the unhedged curve well below zero throughout, the hedged curve near zero at the money and falling away toward the wings.', x: { min: 82, max: 118, fmt: 'strike', label: 'ACME price tomorrow' }, y: { fmt: 'usd0', label: 'P&L', zero: true }, series: [{ name: 'Unhedged', tone: 'put', points: grid(82, 118, 0.5).map((S) => [S, pv(bare, 0.05, S, 1)]) }, { name: 'Vega and volga hedged', tone: 'accent', points: grid(82, 118, 0.5).map((S) => [S, pv(full, 0.05, S, 1)]) }] }
```

:::practice How desks set limits
- **Limits by Greek and by bucket.** Vega by expiry, volga and vanna by expiry ("smile risk"), gamma by strike range, and stress losses on a spot-and-vol grid. A position can be inside every Greek limit and outside a stress limit.
- **Hedge the expensive risks, keep the paid ones.** A desk that sells wings to clients is paid a vol-of-vol premium for its short volga. Hedging all of it gives that premium back. Desks usually hedge enough to stay inside limits and keep the rest as the business they are paid for.
- **Re-solve often.** Every Greek in the system above moves with the stock, volatility and time. A hedge that zeroed vega and volga this morning will not do so after a 5% move. Desks recompute the hedge as the book changes, not on a schedule.
:::

## Try it

The builder holds the hedged book. Move the implied volatility slider and watch the dashed curve stay near zero around $100; move ACME toward $85 or $115 to see the gamma the hedge left behind. Delete the January legs to compare with the bare book.

```tool position-builder
{ title: 'Short December strangles, hedged with January options and stock', legs: full, range: [75, 125], daysPassed: 1, ivShift: 0.05 }
```

:::key
Greeks on one underlying add across positions, with signs. Stock hedges only delta; every other Greek needs options, and \(n\) Greeks need \(n\) option structures whose Greeks are not proportional, solved as a linear system, then stock for the leftover delta. For a book short wings, hedging vega and volga together usually means buying wings and selling at-the-money options. A hedge in a different expiry or strike leaves term-structure and gamma risk, which a stress grid shows.
:::

```quiz
- q: >-
    A desk wants to remove a book's vega and volga using two instruments. Which pair works worst?
  choices:
    - >-
      A January at-the-money straddle and a January 85/115 strangle
    - >-
      A January at-the-money straddle and a March at-the-money straddle
    - >-
      A December 100 straddle and a January 85/115 strangle
  answer: 1
  explain: >-
    Two at-the-money straddles both have almost no volga, so their volga-to-vega ratios are nearly equal and the determinant \(D = v_1 w_2 - v_2 w_1\) is close to zero: no mix of them can supply volga without enormous, offsetting positions. Each of the other pairs combines a low-volga instrument with a high-volga one, which is what the system needs.
- q: >-
    The book is short {{ int(nB) }} December 85/115 strangles. Why does the vega-and-volga hedge sell January straddles instead of buying them?
  choices:
    - >-
      Because the book is long vega
    - >-
      Because the strangles bought for volga bring more vega than the book is short, and the at-the-money straddle removes the excess vega with almost no volga
    - >-
      Because selling options earns theta that pays for the hedge
  answer: 1
  explain: >-
    The book needs {{ signed(-B.volga, 1) }} of volga; buying {{ int(b) }} January strangles provides it but adds {{ usd(b * H2.vega, 0) }} of vega against the {{ usd(-B.vega, 0) }} required. Selling straddles takes away vega without changing volga. The book is short vega, not long, and the theta is a side effect rather than the reason.
- q: >-
    After the vega-and-volga hedge, December implied volatility rises 5 points and January only 2. What happens?
  choices:
    - >-
      Nothing; vega and volga are hedged
    - >-
      The hedged book makes {{ signedUsd(termMove(full), 0) }}, because the hedge assumed all expiries move together
    - >-
      The hedged book makes exactly what the unhedged book makes
  answer: 1
  explain: >-
    The hedge zeroed the sum of vega across expiries, which protects only against parallel moves. December's short vega now loses more than January's long vega gains back, so the result is {{ signedUsd(termMove(full), 0) }}. It is still better than the unhedged {{ signedUsd(termMove(bare), 0) }}, because January volatility did rise. This is why desks bucket vega by expiry.
- q: >-
    A book has vega −$500, volga −40 and vanna +60 shares per vol point. Which set of instruments can neutralize all three plus delta?
  choices:
    - >-
      Stock and an at-the-money straddle
    - >-
      Stock, an at-the-money straddle, a strangle and a risk reversal
    - >-
      Stock and a risk reversal
  answer: 1
  explain: >-
    Three option Greeks need three option structures with independent Greeks, solved as a three-equation system: the straddle for vega, the strangle for volga and the risk reversal for vanna, with stock last for delta. A straddle alone fixes vega only; a risk reversal alone fixes vanna only. Stock never helps with anything but delta.
```
