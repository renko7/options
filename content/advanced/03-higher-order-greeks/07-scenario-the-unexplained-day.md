---
title: "Scenario: the day the Greeks did not add up"
summary: Explain a large loss that the first-order Greeks leave unexplained, find the missing terms and inputs, and choose hedges and limits for the book that remains.
kind: scenario
builds_on: [advanced-03-pnl-attribution, advanced-03-hedging-a-book]
---

```calc
const r = RATE, q = ACME.q;
const iv0 = (K, dte) => smileIV(ACME, K, dte / 365);
const mk = (K, type, dte, S = 100, sigma) => ({ S, K, T: dte / 365, r, q, sigma: sigma ?? iv0(K, dte), type });
const book = [
  { name: 'Short 150 December 90 puts', K: 90, type: 'put', dte: 30, qty: -150, dv: 0.09 },
  { name: 'Short 40 December 100 calls', K: 100, type: 'call', dte: 30, qty: -40, dv: 0.07 },
  { name: 'Short 40 December 100 puts', K: 100, type: 'put', dte: 30, qty: -40, dv: 0.07 },
  { name: 'Long 60 January 110 calls', K: 110, type: 'call', dte: 58, qty: 60, dv: 0.04 },
];
const dS = -7, atm = 0.07;
const delta0 = book.reduce((s, b) => s + b.qty * 100 * bs.greeks(mk(b.K, b.type, b.dte)).delta, 0);
const hedge = -Math.round(delta0);
const KEYS = ['delta', 'gamma', 'vega', 'theta', 'vanna', 'volga'];
const explain = (dvOf) => {
  const T = { actual: hedge * dS };
  for (const kk of KEYS) T[kk] = 0;
  T.delta += hedge * dS;
  let third = 0;
  for (const b of book) {
    const o = mk(b.K, b.type, b.dte);
    const m = b.qty * 100, dv = dvOf(b);
    const e = bs.pnlExplain(o, { dS, dSigma: dv, days: 1 });
    for (const kk of KEYS) T[kk] += e[kk] * m;
    T.actual += bs.pnlExplain(o, { dS, dSigma: b.dv, days: 1 }).actual * m;
    const g = bs.greeks(o), mg = bs.moreGreeks(o);
    third += (g.speed * dS ** 3 / 6 + 0.5 * mg.zomma * dS * dS * dv) * m;
  }
  T.four = T.delta + T.gamma + T.vega + T.theta;
  T.six = T.four + T.vanna + T.volga;
  T.res4 = T.actual - T.four; T.res6 = T.actual - T.six; T.third = third;
  return T;
};
const A = explain(() => atm), B = explain((b) => b.dv);
// Greeks the morning after: ACME $93, 29 and 57 days left, new marks
const post = { delta: hedge, gamma: 0, vega: 0, volga: 0, vanna: 0 };
for (const b of book) {
  const g = bs.greeks(mk(b.K, b.type, b.dte - 1, 93, iv0(b.K, b.dte) + b.dv));
  post.delta += g.delta * 100 * b.qty; post.gamma += g.gamma * 100 * b.qty; post.vega += g.vega * 100 * b.qty;
  post.volga += g.volga / 100 * b.qty; post.vanna += g.vanna * b.qty;
}
// hedge instruments: December and January 95 straddles at the new marks
const sD = iv0(95, 30) + 0.08, sJ = iv0(95, 58) + 0.05;
const strad = (dte, s) => { const c = bs.greeks(mk(95, 'call', dte, 93, s)), p = bs.greeks(mk(95, 'put', dte, 93, s)); return { delta: (c.delta + p.delta) * 100, gamma: (c.gamma + p.gamma) * 100, vega: (c.vega + p.vega) * 100 }; };
const H1 = strad(29, sD), H2 = strad(57, sJ);
const det = H1.gamma * H2.vega - H2.gamma * H1.vega;
const a = Math.round((-post.gamma * H2.vega + post.vega * H2.gamma) / det);
const b = Math.round((-post.vega * H1.gamma + post.gamma * H1.vega) / det);
const newDelta = post.delta + a * H1.delta + b * H2.delta;
const gammaCost5 = 0.5 * post.gamma * 25;
const deltaCost3 = post.delta * -3 + 0.5 * post.gamma * 9;
// what a stress grid would have shown on Wednesday
const legs0 = [...book.map((x) => ({ kind: x.type, qty: x.qty, strike: x.K, dte: x.dte, iv: iv0(x.K, x.dte), premium: bs.price(mk(x.K, x.type, x.dte)) })), { kind: 'stock', qty: hedge, price: 100 }];
const stress = payoff.pnlAt(legs0, 93, 1, { r, q, ivShift: 0.07 });
const legsNow = book.map((x) => ({ kind: x.type, qty: x.qty, strike: x.K, dte: x.dte, iv: iv0(x.K, x.dte) + x.dv, premium: bs.price(mk(x.K, x.type, x.dte)) })).concat([{ kind: 'stock', qty: hedge, price: 100 }]);
```

You run the ACME options book on a derivatives desk. The positions came from client business, and the desk normally delta-hedges with stock at the close. This Scenario starts the morning after a bad day.

```figure compare
{ caption: `Thursday's ${signedUsd(A.actual, 0)} explained three ways. With the four Core terms (delta, gamma, vega, theta) and one at-the-money vol move, ${signedUsd(A.res4, 0)} is unexplained; adding vanna and volga leaves ${signedUsd(A.res6, 0)}; using each option's own vol move leaves ${signedUsd(B.res6, 0)}.`, alt: 'Three bars of unexplained P&L shrinking from a large negative bar to a smaller negative bar to a small positive bar.', series: [{ name: 'Unexplained', tone: 'muted' }], groups: [{ label: 'Four terms, one vol move', values: [A.res4] }, { label: 'Plus vanna and volga', values: [A.res6] }, { label: 'Plus vol move by strike', values: [B.res6] }], fmt: 'signed', axisFmt: 'usd0' }
```

```scenario
setup: >-
  At Wednesday's close ACME was at $100 and the book held: short 150 December 90 puts, short 40 December 100 straddles, and long 60 January 110 calls, delta-hedged with {{ int(Math.abs(hedge)) }} shares sold short. After the close ACME warned that quarterly sales would miss. On Thursday it opened down and closed at $93, a $7 fall. The desk's end-of-day volatility marks rose by strike: December 90 up 9 points, December 100 up 7, January 110 up 4. In the scramble on Thursday the stock hedge was not adjusted: the book still carries Wednesday's short shares.


  Thursday's P&L, from repricing every position at the close, is {{ signedUsd(A.actual, 0) }}. Friday morning's automated explain shows delta {{ signedUsd(A.delta, 0) }}, gamma {{ signedUsd(A.gamma, 0) }}, vega {{ signedUsd(A.vega, 0) }} (computed with the at-the-money move of 7 points for every option) and theta {{ signedUsd(A.theta, 0) }}. Unexplained: {{ signedUsd(A.res4, 0) }}. Your head of desk wants an answer before the open.
steps:
  - prompt: >-
      An unexplained {{ usd(-A.res4, 0) }} is over a third of the day's loss. What do you do first?
    choices:
      - text: >-
          Add the vanna and volga terms to the explain
        grade: best
        feedback: >-
          On a day when the stock moved $7 and volatility 7 points, \(dS\,d\sigma\) and \(d\sigma^2\) are of the same order as \(dS^2\), so their terms belong in the explain alongside gamma. Vanna is {{ signedUsd(A.vanna, 0) }}: the short December 90 puts have negative vanna, so you are long vanna, and with the stock down and volatility up the term \(\text{vanna}\,dS\,d\sigma\) is negative. Volga adds {{ signedUsd(A.volga, 0) }}. The unexplained part falls to {{ signedUsd(A.res6, 0) }}.
      - text: >-
          Report a suspected booking error and ask operations to reconcile the positions before trading
        grade: poor
        feedback: >-
          A booking check is on the list, but it comes after the cheap checks. A 7% gap with a 7-point vol rise is exactly when an explain missing its cross terms leaves a large residual. Adding vanna and volga explains {{ usd(-(A.vanna + A.volga), 0) }} of it in a minute; freezing the book delays hedging a position that is now far from flat.
      - text: >-
          Skip the explain; the repriced P&L is correct, so the number is what it is
        grade: poor
        feedback: >-
          The {{ signedUsd(A.actual, 0) }} is right, but the explain is not there to check the total; it is there to say which risk produced it. A residual of {{ usd(-A.res4, 0) }} is the method telling you the book ran a risk its Greeks did not show, and skipping the explain throws that signal away on the one day it matters. You are about to hedge, and without the attribution you would not learn that the book was long vanna and short volga into a spot-down, vol-up move, which is what you need to fix.
  - prompt: >-
      With vanna and volga added, {{ signedUsd(A.res6, 0) }} is still unexplained. The explain still applies the at-the-money move of 7 points to every option. What next?
    choices:
      - text: >-
          Re-run the explain with each option's own vol move from the marks
        grade: best
        feedback: >-
          The December 90 puts' volatility rose 9 points, not 7, and the January 110 calls' only 4. With each position's own move, vega becomes {{ signedUsd(B.vega, 0) }} instead of {{ signedUsd(A.vega, 0) }}, vanna {{ signedUsd(B.vanna, 0) }}, volga {{ signedUsd(B.volga, 0) }}, and the unexplained part is {{ signedUsd(B.res6, 0) }}. The skew steepened, and that money belongs in the vega line. What is left is the higher-order tail of the expansion, as expected on a move of this size.
      - text: >-
          Add speed and zomma terms
        grade: acceptable
        feedback: >-
          The move was large, so third-order terms are real: speed and zomma together come to {{ signedUsd(A.third, 0) }} with the single vol move. But they do not address the main problem: the explain is using the wrong volatility moves for the wing options. Fix the inputs first, then decide whether higher-order terms are worth adding.
      - text: >-
          Accept the remainder as model noise
        grade: poor
        feedback: >-
          {{ usd(-A.res6, 0) }} is not noise. It is the skew move, put in the wrong line because the explain used one vol move for every strike. Leaving it unexplained hides that the book loses when the downside steepens, which it will keep doing.
  - prompt: >-
      It is Friday morning. With ACME at $93 and the new marks, the book now has delta {{ signed(post.delta, 0) }} shares, gamma {{ signed(post.gamma, 0) }} shares per $1 and vega {{ signedUsd(post.vega, 0) }} per vol point. December 95 straddles are marked at {{ pct(sD, 1) }} and January 95 straddles at {{ pct(sJ, 1) }}. What do you trade?
    choices:
      - text: >-
          Solve for gamma and vega with the two straddles, then flatten delta with stock
        grade: best
        feedback: >-
          The short-dated straddle carries much more gamma per unit of vega than the January one, so the pair can steer both. Solving the two equations gives: buy {{ int(a) }} December 95 straddles and {{ b < 0 ? 'sell' : 'buy' }} {{ int(Math.abs(b)) }} January 95 straddles. That leaves delta at {{ signed(newDelta, 0) }} shares, which you sell. You pay up for options after the vol spike, but the book is no longer short gamma and vega into the next leg down. Use limit orders: spreads are wide after a gap.
      - text: >-
          Sell {{ int(post.delta) }} shares and leave the options alone
        grade: acceptable
        feedback: >-
          Flattening delta is urgent and right: the short puts' delta grew as ACME fell and volatility rose. But the book is still short {{ int(-post.gamma) }} gamma, so another $5 move either way costs about {{ usd(-gammaCost5, 0) }} before re-hedging, and still short {{ usd(-post.vega, 0) }} of vega into a market where volatility is rising.
      - text: >-
          Buy January straddles for the vega and leave delta for later
        grade: poor
        feedback: >-
          Vega is the smaller problem this morning. The book is long {{ int(post.delta) }} shares of delta; if ACME falls another $3, delta and gamma together cost about {{ usd(-deltaCost3, 0) }}. Hedge delta first, every time.
      - text: >-
          Buy back all 150 December 90 puts with a market order at the open
        grade: poor
        feedback: >-
          Market orders on options after a gap fill at the worst prices of the day, and the open is when spreads are widest. Closing the puts also leaves the December straddles and the stock hedge mismatched. If you want to reduce the puts, work limit orders and re-solve the hedge for what remains.
  - prompt: >-
      The head of risk asks what limit would have caught this before it happened. On Wednesday the book was delta-flat and inside its vega limit.
    choices:
      - text: >-
          A stress limit on a spot-down, vol-up grid, plus vanna and volga limits by expiry
        grade: best
        feedback: >-
          On Wednesday, repricing the book at ACME $93 with every volatility up 7 points shows {{ signedUsd(stress, 0) }}. The Greek limits could not see it, because the loss came from the cross term between spot and volatility and from gamma growing on the way down. A stress limit catches it directly; vanna and volga limits by expiry catch the build-up of short wings that causes it.
      - text: >-
          A tighter vega limit
        grade: acceptable
        feedback: >-
          It would have shrunk the position, and with it the loss, but vega alone does not see the vanna and volga that made this a bad day rather than an ordinary one, nor the gamma that grew as ACME fell toward the short strikes.
      - text: >-
          A tighter delta limit
        grade: poor
        feedback: >-
          The book was delta-flat at the close. Its delta appeared during Thursday's fall, from gamma and vanna; a delta limit measured on Wednesday would not have been breached.
wrap: >-
  The four Core Greeks left {{ usd(-A.res4, 0) }} unexplained because vanna and volga are the same order as gamma and theta, and on a large day they are large: vanna ({{ signedUsd(B.vanna, 0) }}) and volga ({{ signedUsd(B.volga, 0) }}) belonged in the explain, and the skew's steepening belonged in vega once each option got its own vol move. The book was short downside wings, so it was long vanna and short volga, the exposure the market pays for in quiet times and collects on days like this. Explain with all six terms and the right inputs, triage residuals cheapest check first, hedge delta before anything else, solve for gamma and vega with instruments that carry them in different proportions, and limit the stress loss, not just the Greeks.
```

The position builder holds the book after Thursday's move, at the new volatility marks, against Wednesday's prices. Move ACME and volatility to see how much further a second leg down would cost.

```tool position-builder
{ title: 'The ACME book after the gap (Wednesday prices, Thursday marks)', legs: legsNow, spot: 93, range: [75, 115], daysPassed: 1 }
```
