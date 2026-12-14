---
title: P&L attribution
summary: Expand an option's P&L to second order in the stock, volatility and time, attribute a day's result to delta, gamma, vega, theta, vanna and volga for one option and for a book, and read what the unexplained residual is telling you.
builds_on: [advanced-03-greeks-as-derivatives, advanced-03-vanna, advanced-03-volga-and-veta, advanced-03-charm-speed-zomma-color, core-05-greek-pnl]
---

```calc
const r = RATE, q = ACME.q;
const mk = (K, type, dte) => ({ S: 100, K, T: dte / 365, r, q, sigma: smileIV(ACME, K, dte / 365), type });
// single option: long 10 December 95 puts, ACME -6, vol +6, one day
const n1 = 10, m1 = n1 * 100;
const p95 = mk(95, 'put', 30);
const dS = -6, dv = 0.06;
const e = bs.pnlExplain(p95, { dS, dSigma: dv, days: 1 });
const g = bs.greeks(p95), mg = bs.moreGreeks(p95);
const core = e.delta + e.gamma + e.vega + e.theta;
const k = 1e-4;
const dvanna = (bs.greeks({ ...p95, sigma: p95.sigma + k }).vanna - bs.greeks({ ...p95, sigma: p95.sigma - k }).vanna) / (2 * k);
const third = {
  speed: g.speed * dS ** 3 / 6, zomma: 0.5 * mg.zomma * dS * dS * dv, dvanna: 0.5 * dvanna * dS * dv * dv, ultima: mg.ultima * dv ** 3 / 6,
  charm: g.charm * dS * 1, veta: mg.veta * 100 * dv * 1, color: 0.5 * mg.color * dS * dS * 1,
};
const thirdSum = Object.values(third).reduce((a, b) => a + b, 0);
const res4 = (e.actual - core) * m1, res6 = e.residual * m1, res3 = (e.residual - thirdSum) * m1;
// residual against move size, vol rising 1 point per $1 fall
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const resAt = (x) => { const z = bs.pnlExplain(p95, { dS: x, dSigma: -0.01 * x, days: 1 }); return { four: (z.actual - z.delta - z.gamma - z.vega - z.theta) * m1, six: z.residual * m1 }; };
const small = resAt(-1.5);
const maxSmall = Math.max(...grid(-2, 2, 0.25).map((x) => Math.max(Math.abs(resAt(x).four), Math.abs(resAt(x).six))));
// the book
const book = [
  { name: 'Short 20 December 100 calls', K: 100, type: 'call', dte: 30, qty: -20, dv: 0.02 },
  { name: 'Short 20 December 100 puts', K: 100, type: 'put', dte: 30, qty: -20, dv: 0.02 },
  { name: 'Short 50 December 90 puts', K: 90, type: 'put', dte: 30, qty: -50, dv: 0.035 },
  { name: 'Long 40 January 110 calls', K: 110, type: 'call', dte: 58, qty: 40, dv: 0.01 },
  { name: 'Long 30 January 85 puts', K: 85, type: 'put', dte: 58, qty: 30, dv: 0.025 },
];
const bdS = -3;
const KEYS = ['delta', 'gamma', 'vega', 'theta', 'vanna', 'volga', 'residual', 'actual'];
const rowOf = (b, dvUsed) => { const z = bs.pnlExplain(mk(b.K, b.type, b.dte), { dS: bdS, dSigma: dvUsed, days: 1 }); const a = bs.pnlExplain(mk(b.K, b.type, b.dte), { dS: bdS, dSigma: b.dv, days: 1 }).actual; const out = {}; for (const kk of KEYS) out[kk] = (kk === 'actual' ? a : z[kk]) * b.qty * 100; out.residual = out.actual - ['delta', 'gamma', 'vega', 'theta', 'vanna', 'volga'].reduce((s, kk) => s + out[kk], 0); return out; };
const rows = book.map((b) => ({ ...b, ...rowOf(b, b.dv) }));
const optDelta = book.reduce((s, b) => s + b.qty * 100 * bs.greeks(mk(b.K, b.type, b.dte)).delta, 0);
const hedgeSh = -Math.round(optDelta);
const stockPnl = hedgeSh * bdS;
const sum = (rs, kk) => rs.reduce((s, x) => s + x[kk], 0);
const T = {}; for (const kk of KEYS) T[kk] = sum(rows, kk);
const bookDelta = T.delta + stockPnl;
const bookTotal = T.actual + stockPnl;
const fmtRow = (x) => `| ${x.name} | +${num(x.dv * 100, 1)} pts | ${signedUsd(x.delta, 0)} | ${signedUsd(x.gamma, 0)} | ${signedUsd(x.vega, 0)} | ${signedUsd(x.theta, 0)} | ${signedUsd(x.vanna, 0)} | ${signedUsd(x.volga, 0)} | ${signedUsd(x.residual, 0)} | ${signedUsd(x.actual, 0)} |`;
const tbl = ['| Position | Vol move | Delta | Gamma | Vega | Theta | Vanna | Volga | Residual | Actual |', '|---|---|---|---|---|---|---|---|---|---|', ...rows.map(fmtRow), `| Stock hedge: ${hedgeSh < 0 ? 'short' : 'long'} ${int(Math.abs(hedgeSh))} shares | | ${signedUsd(stockPnl, 0)} | | | | | | | ${signedUsd(stockPnl, 0)} |`, `| **Book** | | **${signedUsd(bookDelta, 0)}** | **${signedUsd(T.gamma, 0)}** | **${signedUsd(T.vega, 0)}** | **${signedUsd(T.theta, 0)}** | **${signedUsd(T.vanna, 0)}** | **${signedUsd(T.volga, 0)}** | **${signedUsd(T.residual, 0)}** | **${signedUsd(bookTotal, 0)}** |`].join('\n');
// wrong input: one at-the-money vol move for every option
const wrong = book.map((b) => rowOf(b, 0.02));
const W = {}; for (const kk of KEYS) W[kk] = sum(wrong, kk);
```

Every options desk produces a daily [[P&L attribution]]: the day's profit or loss split into the parts each risk produced. The Core Track's version used four Greeks. A practitioner's version uses six, and the number that matters most is the one left over: the residual. A small residual says the desk understands its book. A large one says something is missing, and the size and sign usually say what.

## The expansion, term by term

:::derivation The second-order P&L expansion
Let the option value be \(V(S, \sigma, t)\), and over one day let the stock move \(dS\), implied volatility move \(d\sigma\) and time advance \(dt\). The [[Taylor expansion]] in three variables, with every partial derivative taken at the start of the day, is
\[ dV = V_S\,dS + V_\sigma\,d\sigma + V_t\,dt + \tfrac12 V_{SS}\,dS^2 + V_{S\sigma}\,dS\,d\sigma + \tfrac12 V_{\sigma\sigma}\,d\sigma^2 + V_{St}\,dS\,dt + V_{\sigma t}\,d\sigma\,dt + \tfrac12 V_{tt}\,dt^2 + R_3 , \]
where subscripts are partial derivatives and \(R_3\) collects all third- and higher-order terms. Each mixed term appears once with coefficient 1 because \(V_{S\sigma} = V_{\sigma S}\), and so on.

**Name the derivatives.** \(V_S\) is delta, \(V_\sigma\) vega, \(V_t\) theta, \(V_{SS}\) gamma, \(V_{S\sigma}\) vanna, \(V_{\sigma\sigma}\) volga, \(V_{St}\) charm and \(V_{\sigma t}\) veta.

**Decide what to keep.** Over one day, \(dt = 1/365\). The stock's move is random with a typical size of \(\sigma S\sqrt{dt}\), so \(dS^2\) is of the same size as \(dt\), not smaller. Implied volatility also moves by an amount proportional to \(\sqrt{dt}\), so \(d\sigma^2\) and \(dS\,d\sigma\) are of order \(dt\) too. Sorting every term by its order in \(dt\):

- order \(\sqrt{dt}\): \(\Delta\,dS\) and \(\text{vega}\,d\sigma\);
- order \(dt\): \(\Theta\,dt\), \(\tfrac12\Gamma\,dS^2\), \(\text{vanna}\,dS\,d\sigma\) and \(\tfrac12\text{volga}\,d\sigma^2\);
- order \(dt^{3/2}\) or smaller: charm \(dS\,dt\), veta \(d\sigma\,dt\), every third-order term in \(R_3\), and \(V_{tt}\,dt^2\).

Keeping everything through order \(dt\) gives the six-term attribution:
\[ dV \approx \Delta\,dS + \tfrac12\Gamma\,dS^2 + \text{vega}\,d\sigma + \Theta\,dt + \text{vanna}\,dS\,d\sigma + \tfrac12\,\text{volga}\,d\sigma^2 . \]
This is why theta sits alongside gamma rather than alongside delta: over a day they are the same size. Vanna and volga belong in the same group, so an explain without them is incomplete at the order it claims.

**The residual** is the actual change, from repricing the option at the end of the day, minus this sum. It contains everything of order \(dt^{3/2}\) and beyond, plus anything that is not in \(V(S, \sigma, t)\) at all.
:::

## One option on a big day

:::example Long 10 December 95 puts, ACME −$6
You own {{ int(n1) }} ACME December 95 puts at {{ pct(p95.sigma, 2) }} implied volatility. Overnight ACME falls $6 to $94, and implied volatility on the puts rises 6 points (the spot–vol pattern from [Vanna](#advanced-03-vanna)). One day passes. Per contract times {{ int(n1) }}:

| Term | Formula | P&L |
|---|---|---|
| Delta | \(\Delta\,dS\) | {{ signedUsd(e.delta * m1, 0) }} |
| Gamma | \(\tfrac12\Gamma\,dS^2\) | {{ signedUsd(e.gamma * m1, 0) }} |
| Vega | \(\text{vega}\,d\sigma\) | {{ signedUsd(e.vega * m1, 0) }} |
| Theta | \(\Theta\,dt\) | {{ signedUsd(e.theta * m1, 0) }} |
| Vanna | \(\text{vanna}\,dS\,d\sigma\) | {{ signedUsd(e.vanna * m1, 0) }} |
| Volga | \(\tfrac12\,\text{volga}\,d\sigma^2\) | {{ signedUsd(e.volga * m1, 0) }} |
| **Sum** | | **{{ signedUsd(e.total * m1, 0) }}** |
| **Actual (repriced)** | | **{{ signedUsd(e.actual * m1, 0) }}** |
| Residual | | {{ signedUsd(res6, 0) }} |

With only the Core Track's four terms the explain would have been {{ signedUsd(core * m1, 0) }}, leaving {{ signedUsd(res4, 0) }} unexplained. Adding vanna and volga, {{ signedUsd((e.vanna + e.volga) * m1, 0) }} together, slightly overshoots and leaves the {{ signedUsd(res6, 0) }} in the table. The vanna term is large and positive because a put has negative vanna and \(dS\,d\sigma\) is negative: as volatility rose, the puts' deltas became more negative, so they gained more from the fall than their starting delta said.
:::

```figure compare
{ caption: `The December 95 put position's day by Greek: delta ${signedUsd(e.delta * m1, 0)}, gamma ${signedUsd(e.gamma * m1, 0)}, vega ${signedUsd(e.vega * m1, 0)}, vanna ${signedUsd(e.vanna * m1, 0)}; the residual is ${signedUsd(res6, 0)} out of an actual ${signedUsd(e.actual * m1, 0)}.`, alt: 'Bar chart of P&L by term for the long put position: a large delta bar, medium gamma and vega bars, a vanna bar, small volga, theta and residual bars.', series: [{ name: 'P&L', tone: 'put' }], groups: [{ label: 'Delta', values: [e.delta * m1] }, { label: 'Gamma', values: [e.gamma * m1] }, { label: 'Vega', values: [e.vega * m1] }, { label: 'Theta', values: [e.theta * m1] }, { label: 'Vanna', values: [e.vanna * m1] }, { label: 'Volga', values: [e.volga * m1] }, { label: 'Residual', values: [res6] }], fmt: 'signed', axisFmt: 'usd0' }
```

The remaining {{ signedUsd(res6, 0) }} is higher order. Adding speed, zomma, ultima, the vol sensitivity of vanna, and the time cross terms charm, veta and color (each computed from the start-of-day Greeks) leaves {{ signedUsd(res3, 0) }}. Each extra order of terms buys less, and on a really large move the series converges slowly, so for gaps and crashes desks reprice the book outright rather than add terms.

```figure compare
{ caption: `The unexplained part of the same day shrinks as terms are added: ${signedUsd(res4, 0)} with the four Core Greeks, ${signedUsd(res6, 0)} with vanna and volga, ${signedUsd(res3, 0)} with speed, zomma, ultima and the time cross terms added.`, alt: 'Three bars of residual P&L: a tall first bar, a much smaller negative second bar and a smaller third bar.', series: [{ name: 'Residual', tone: 'muted' }], groups: [{ label: 'Delta, gamma, vega, theta', values: [res4] }, { label: 'Plus vanna and volga', values: [res6] }, { label: 'Plus third order', values: [res3] }], fmt: 'signed', axisFmt: 'usd0' }
```

On an ordinary day the residual is small. If ACME falls $1.50 and volatility rises 1.5 points, the four-term residual on the same position is {{ signedUsd(small.four, 0) }} and the six-term residual {{ signedUsd(small.six, 0) }}. The residual of a correct explain stays small for ordinary moves and grows quickly once the move is several times a typical day.

```figure line
{ caption: `Residual for the 10 December 95 puts after one day, with implied volatility moving 1 point against each $1 of ACME. At −$6 it is ${signedUsd(resAt(-6).four, 0)} with four terms and ${signedUsd(resAt(-6).six, 0)} with six; for moves within $2 neither is larger than ${usd(maxSmall, 0)}.`, alt: 'Two residual curves against the stock move: the four-term residual rising steeply away from zero, the six-term residual staying much closer to zero.', x: { min: -8, max: 8, fmt: 'num0', label: 'Move in ACME ($), vol moving 1 point per $1 the other way' }, y: { fmt: 'usd0', label: 'Residual', zero: true }, series: [{ name: 'Four terms', tone: 'muted', points: grid(-8, 8, 0.25).map((x) => [x, resAt(x).four]) }, { name: 'Six terms', tone: 'put', points: grid(-8, 8, 0.25).map((x) => [x, resAt(x).six]) }] }
```

## A book

Real attribution runs on a book, and two things change. Every term is the sum of that term across positions, because each Greek is a derivative and derivatives add. And each position gets its own volatility move, because the desk marks each strike and expiry separately.

:::example One day for a five-position ACME book
The book below was delta-hedged at the close. Overnight ACME falls $3 to $97. The desk's volatility marks rise by different amounts by strike and expiry (the "Vol move" column), steepest on the December downside. One day passes.

{{ tbl }}

Read across a row to see what drove each position, and down a column to see what drove the book. The book lost {{ usd(-bookTotal, 0) }}. The stock hedge cancelled the options' delta almost exactly. The loss came from being short gamma ({{ signedUsd(T.gamma, 0) }}) and short vega ({{ signedUsd(T.vega, 0) }}), with vanna adding {{ signedUsd(T.vanna, 0) }}, mostly from the short December 90 puts. Theta earned {{ signedUsd(T.theta, 0) }}. The residual is {{ signedUsd(T.residual, 0) }}: the explain is sound.
:::

```figure compare
{ caption: `The hedged book's ${signedUsd(bookTotal, 0)} day by term: gamma ${signedUsd(T.gamma, 0)}, vega ${signedUsd(T.vega, 0)}, vanna ${signedUsd(T.vanna, 0)}, theta ${signedUsd(T.theta, 0)}, residual ${signedUsd(T.residual, 0)}.`, alt: 'Bar chart of book P&L by term: delta near zero, negative gamma, vega and vanna bars, a small negative volga bar, a positive theta bar and a small residual.', series: [{ name: 'Book P&L', tone: 'accent' }], groups: [{ label: 'Delta', values: [bookDelta] }, { label: 'Gamma', values: [T.gamma] }, { label: 'Vega', values: [T.vega] }, { label: 'Theta', values: [T.theta] }, { label: 'Vanna', values: [T.vanna] }, { label: 'Volga', values: [T.volga] }, { label: 'Residual', values: [T.residual] }], fmt: 'signed', axisFmt: 'usd0' }
```

## What a large residual tells you

A residual that is large relative to the day's move is a signal. Desks triage it in a fixed order, cheapest check first.

1. **Was the move large?** If ACME moved several standard deviations, a third-order residual is expected. Check it against the size of the move, or reprice the book at the day's prices.
2. **Are the inputs consistent?** The attribution must use the same volatility moves as the end-of-day marks. Suppose the risk system applied the at-the-money move of 2 points to every option in the book above while the marks moved by strike. The vega line becomes {{ signedUsd(W.vega, 0) }} instead of {{ signedUsd(T.vega, 0) }}, and the residual jumps from {{ signedUsd(T.residual, 0) }} to {{ signedUsd(W.residual, 0) }}, on a $3 day. The money is real; it is the skew moving, and the explain has put it in the wrong place.
3. **Is something outside \(V(S, \sigma, t)\)?** Trades done during the day (their entry edge is P&L too), an ex-dividend date, a change in rates or borrow costs, an exercise or assignment, an expiration, a corporate action.
4. **Is the booking right?** A wrong quantity, strike or expiry produces a residual that does not shrink when you reprice, and it repeats every day until fixed.
5. **Did the model change?** A new volatility surface fit or a changed day-count convention moves every value at once without any market move.

```figure flow
{ caption: `Triage for a large residual, cheapest check first. Applying one at-the-money vol move to every strike turns a ${signedUsd(T.residual, 0)} residual into ${signedUsd(W.residual, 0)} on the same day.`, alt: 'Flow of five boxes: size of the move, consistency of inputs, items outside the model, booking, model change.', steps: [{ label: 'Large move?', sub: 'third-order terms; reprice' }, { label: 'Inputs consistent?', sub: 'vol move by strike and expiry', tone: 'warn' }, { label: 'Outside the model?', sub: 'trades, dividends, rates, exercise' }, { label: 'Booking right?', sub: 'qty, strike, expiry' }, { label: 'Model changed?', sub: 'surface fit, day count' }], perRow: 5 }
```

```figure compare
{ caption: `The same book and the same day explained two ways: with each position's own vol move the residual is ${signedUsd(T.residual, 0)}; with one at-the-money move for every option it is ${signedUsd(W.residual, 0)}, and the vega line is wrong by ${usd(Math.abs(W.vega - T.vega), 0)}.`, alt: 'Grouped bars for vega and residual under two methods: by-strike vol moves and a single at-the-money move.', series: [{ name: 'Vol move by strike', tone: 'accent' }, { name: 'One at-the-money move', tone: 'warn' }], groups: [{ label: 'Vega term', values: [T.vega, W.vega] }, { label: 'Residual', values: [T.residual, W.residual] }], fmt: 'signed', axisFmt: 'usd0' }
```

:::practice How desks use the explain
- **Every day, before anything else.** The explain is produced overnight and reviewed at the open. Traders sign off on it; risk managers chase residuals over a set threshold.
- **Greek-based and full-revaluation explains.** Many desks run both: the Greek explain for its story, and a step-by-step revaluation (move the stock alone, then volatility, then time) whose steps sum to the actual P&L by construction. The two disagree on big days, and the disagreement is itself informative.
- **Ties to hedging P&L.** For a delta-hedged option the gamma and theta lines together are \(\tfrac12\Gamma\,(dS^2 - \sigma^2S^2dt)\) to a close approximation: realized against implied variance. [Delta hedging and gamma scalping](#advanced-05) builds on that line.
:::

## Try it

The builder holds the book above with its stock hedge. Move ACME down $3, raise implied volatility and step forward a day to see the position's value move; then try a $10 fall and compare the change with the sum of the Greek terms in the table.

```tool position-builder
{ title: 'The five-position ACME book, delta-hedged', legs: [...book.map((b) => ({ kind: b.type, qty: b.qty, strike: b.K, dte: b.dte, iv: smileIV(ACME, b.K, b.dte / 365), premium: bs.price(mk(b.K, b.type, b.dte)) })), { kind: 'stock', qty: hedgeSh, price: 100 }], range: [80, 120], daysPassed: 1, ivShift: 0.02 }
```

:::key
Over a day, \(dS^2\), \(dS\,d\sigma\) and \(d\sigma^2\) are the same size as \(dt\), so a complete second-order attribution has six terms: delta, gamma, vega, theta, vanna and volga. The residual is the actual repriced P&L minus their sum. It is small on ordinary days and grows quickly with the size of the move; a large residual on a small move points to inconsistent inputs (one vol move for every strike), items outside the model, or a booking error.
:::

```quiz
- q: >-
    Over one trading day, why does a correct P&L explain keep the theta term alongside the gamma term rather than dropping it as small?
  choices:
    - >-
      Because theta is always larger than gamma
    - >-
      Because the typical squared stock move over a day, \(dS^2\), is of the same order as \(dt\), so \(\tfrac12\Gamma\,dS^2\) and \(\Theta\,dt\) are the same size
    - >-
      Because theta is a first-order Greek and must always be included
  answer: 1
  explain: >-
    The stock moves about \(\sigma S\sqrt{dt}\) in a day, so \(dS^2\) scales like \(dt\). The gamma and theta terms are the same order and roughly offset on an average day. Theta is not always larger than the gamma term (on a big day gamma wins), and being first order in \(t\) is not the reason: \(\Delta\,dS\) is order \(\sqrt{dt}\), theta is order \(dt\).
- q: >-
    You own December 95 puts. ACME falls and implied volatility rises. Which sign does the vanna term have for your position, and why?
  choices:
    - >-
      Positive: the puts' vanna is negative and \(dS\,d\sigma\) is negative, so the product is positive
    - >-
      Negative: vanna always costs the option holder
    - >-
      Zero: vanna only matters for calls
  answer: 0
  explain: >-
    Below the forward, vanna is negative, for puts and calls alike. A fall with rising volatility makes \(dS\,d\sigma\) negative, so the term is positive: rising volatility made the puts' delta more negative while the stock was falling. In the example it was {{ signedUsd(e.vanna * m1, 0) }}. Vanna's sign depends on the strike and the direction of both moves, not on owning the option.
- q: >-
    ACME moved 30 cents today and volatility was unchanged, but your book's explain shows a residual of −$4,000 on a book whose Greek terms total −$200. What is the first thing to check?
  choices:
    - >-
      Add third-order Greeks to the explain
    - >-
      Whether something outside the model or the booking changed: new trades, an exercise, a dividend, a wrong quantity
    - >-
      Nothing; residuals are random noise
  answer: 1
  explain: >-
    A 30-cent move is far too small for third-order terms to produce $4,000: they scale with the cube of the move, and for 30 cents that is tiny. A residual that large on a quiet day almost always comes from inputs or items the expansion does not see: trades, exercises, dividends, marks, or a booking error. Ignoring it is how booking errors persist for weeks.
- q: >-
    In the five-position book, the residual is {{ signedUsd(T.residual, 0) }} when each option gets its own vol move and {{ signedUsd(W.residual, 0) }} when every option gets the at-the-money move. What does the larger residual represent?
  choices:
    - >-
      A loss that did not really happen
    - >-
      P&L from the skew steepening, which the explain failed to put in the vega line
    - >-
      Third-order Greeks
  answer: 1
  explain: >-
    The actual P&L is the same in both cases; only the explain changed. The December 90 puts' volatility rose more than the at-the-money volatility, so their loss was a real vega loss from the skew steepening. With one vol move for everything, the explain understates vega and the difference lands in the residual. Third-order terms are the same in both versions.
```
