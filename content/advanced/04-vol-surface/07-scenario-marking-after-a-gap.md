---
title: Marking the surface after a gap
summary: Re-mark a desk's ACME surface the morning after a 10% gap down, find the calendar arbitrage your own system created, and decide what to do with a broker's bid that breaks convexity.
kind: scenario
builds_on: [advanced-04-building-the-surface, advanced-04-no-arbitrage, advanced-04-smile-dynamics]
---

```calc
const r = RATE, q = ACME.q;
const T0 = 30 / 365, T1 = 29 / 365, TJ = 57 / 365;
// yesterday: the desk sold 100 December 90 puts at the ask and hedged
const y = chain(ACME, { dte: 30 }).rows.find((x) => x.strike === 90).put;
const nP = 100;
const hedge = Math.round(-y.delta * 100 * nP);
const S1 = 90, dS = S1 - 100;
const hedgePnl = hedge * -dS;
// this morning's screen: ACME at $90, December repriced
const uN = { ...ACME, spot: S1, iv: 0.46 };
const cN = chain(uN, { dte: 29 });
const rowN = (K) => cN.rows.find((x) => x.strike === K);
const mkt = (K) => smileIV(uN, K, T1);
// overnight rules for the 90 strike
const slopeK = smileIV(ACME, 100.5, T0) - smileIV(ACME, 99.5, T0);
const vSS = smileIV(ACME, 90, T1), vSD = smileIV({ ...ACME, spot: S1 }, 90, T1), vLV = smileIV(ACME, 90, T1) + slopeK * dS;
const P90 = (v) => bs.price({ S: S1, K: 90, T: T1, r, q, sigma: v, type: 'put' });
const book = (v) => (y.ask - P90(v)) * 100 * nP + hedgePnl;
const markScreen = book(mkt(90));
// January
const F1 = bs.forward({ S: S1, T: T1, r, q }), FJ = bs.forward({ S: S1, T: TJ, r, q });
const decAtm = smileIV(uN, F1, T1), wDec = decAtm * decAtm * T1;
const janStale = smileIV({ ...ACME, spot: S1 }, FJ, TJ), wJanStale = janStale * janStale * TJ;
const janFloor = Math.sqrt(wDec / TJ);
const fwdVarY = smileIV(ACME, bs.forward({ S: 100, T: 58 / 365, r, q }), 58 / 365) ** 2 * 58 / 365 - smileIV(ACME, bs.forward({ S: 100, T: T0, r, q }), T0) ** 2 * T0;
const janRebuilt = Math.sqrt((wDec + fwdVarY) / TJ);
const K2 = 90 * Math.exp((r - q) * 28 / 365), N2 = Math.exp(q * 28 / 365);
const Pdec = bs.price({ S: S1, K: 90, T: T1, r, q, sigma: mkt(90), type: 'put' });
const PjanStale = bs.price({ S: S1, K: K2, T: TJ, r, q, sigma: smileIV({ ...ACME, spot: S1 }, K2, TJ), type: 'put' });
const calCredit = Pdec - N2 * PjanStale;
const calSize = 500;
// broker bid on December 85 puts
const a80 = rowN(80).put.ask, a90 = rowN(90).put.ask;
const thr = (a80 + a90) / 2;
const bid85 = Math.ceil((thr + 0.10 - 1e-9) / 0.05) * 0.05;
const bidIv = bs.impliedVol({ price: bid85, S: S1, K: 85, T: T1, r, q, type: 'put' });
const flyCredit = 2 * bid85 - a80 - a90;
const nBroker = 200;
const P85 = (v) => bs.price({ S: S1, K: 85, T: T1, r, q, sigma: v, type: 'put' });
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
```

You run the ACME options book on a market-making desk. Yesterday, Wednesday, ACME closed at $100 and the surface was the one this Module has studied. Overnight ACME issued a profit warning. It opens Thursday at $90, and the December options reprice violently. Before the desk can trade, it has to know what its book is worth, and that means re-marking the surface.

```figure line
{ caption: `December implied volatility by strike: yesterday's smile (which sticky strike would keep), and this morning's screen with ACME at $90. The 90 strike went from ${pct(smileIV(ACME, 90, T0), 1)} to ${pct(mkt(90), 1)}; no rule of thumb from Lesson 6 predicts a move that large.`, alt: 'Two implied volatility smiles against strike from 70 to 115: yesterday\'s near 30 percent, this morning\'s much higher, near 46 percent at 90 and rising to the left.', x: { min: 70, max: 115, fmt: 'strike', label: 'December strike' }, y: { fmt: 'pct', label: 'Implied volatility' }, series: [{ name: 'Yesterday, ACME $100', tone: 'muted', dash: true, points: grid(70, 115, 0.5).map((K) => [K, smileIV(ACME, K, T0)]) }, { name: 'This morning, ACME $90', tone: 'put', points: grid(70, 115, 0.5).map((K) => [K, mkt(K)]) }], marks: [{ x: 90, label: 'ACME $90' }, { x: 100, label: 'Yesterday $100' }] }
```

```scenario
setup: >-
  Yesterday a pension client bought 100 December 90 puts from your desk at the {{ usd(y.ask) }} offer. The puts had a delta of {{ num(y.delta, 3) }}, so you hedged by selling {{ int(hedge) }} ACME shares at $100. This morning ACME is at $90 and the December expiration has 29 days left. The screen shows the December 90 put {{ usd(rowN(90).put.bid) }} bid, {{ usd(rowN(90).put.ask) }} ask, and the 85 put {{ usd(rowN(85).put.bid) }} / {{ usd(rowN(85).put.ask) }}. Your stock hedge has made {{ signedUsd(hedgePnl, 0) }}. Risk wants a mark on the book before the desk trades.
steps:
  - prompt: >-
      Your system offers three ways to move the December smile overnight, or you can refit it to this morning's screen. For the 90 strike they give: sticky strike {{ pct(vSS, 1) }}, sticky delta {{ pct(vSD, 1) }}, the local-vol rule {{ pct(vLV, 1) }}. The screen mids imply about {{ pct(mkt(90), 1) }}. How do you mark the December slice?
    choices:
      - text: >-
          Refit the December slice to this morning's screen mids (out-of-the-money options with a bid), check it for butterfly arbitrage, and mark the book there
        grade: best
        feedback: >-
          The puts are worth about {{ usd(P90(mkt(90)), 2) }} at the screen's {{ pct(mkt(90), 1) }}, so the book, puts plus hedge, is at {{ signedUsd(markScreen, 0) }}. That is the number Risk needs: it is where the market values the position. The overnight rules are for the hours when there is no market; once the screen is open, the quotes are the surface, and Lesson 1's process (out-of-the-money mids, drop no-bid strikes, fit, check) is how you read it.
      - text: >-
          Use sticky strike: the 90 strike keeps yesterday's {{ pct(vSS, 1) }}
        grade: poor
        feedback: >-
          At {{ pct(vSS, 1) }} the puts mark at {{ usd(P90(vSS), 2) }} and the book at {{ signedUsd(book(vSS), 0) }}, {{ usd(book(vSS) - markScreen, 0) }} better than the screen says. The loss is real; the mark hides it until the first trade, and a desk that marks short options below where they trade will keep selling them too cheap. Sticky strike assumes nothing happened to volatility. After a profit warning, at-the-money volatility jumped by {{ num((mkt(90) - smileIV(ACME, 100, T0)) * 100, 0) }} points.
      - text: >-
          Use sticky delta: the new at-the-money strike keeps yesterday's at-the-money {{ pct(vSD, 1) }}
        grade: poor
        feedback: >-
          This is the worst of the three. It marks the puts at {{ usd(P90(vSD), 2) }} and the book at {{ signedUsd(book(vSD), 0) }}, {{ usd(book(vSD) - markScreen, 0) }} better than reality. Sticky delta assumes volatility does not rise when the stock falls, the opposite of what equity markets do in a sell-off and of what the screen shows this morning.
      - text: >-
          Use the local-vol rule: {{ pct(vLV, 1) }}, since equity volatility rises when the stock falls
        grade: acceptable
        feedback: >-
          Right direction, wrong size. The rule lifts the 90 strike by the skew slope times the move, to {{ pct(vLV, 1) }}, and marks the book at {{ signedUsd(book(vLV), 0) }}, still {{ usd(book(vLV) - markScreen, 0) }} better than the screen. It would be a reasonable placeholder before the open; with quotes available, a rule of thumb is no substitute for them. A profit warning is news, and news moves volatility far more than the smile's slope can predict.
  - prompt: >-
      You refit December: at-the-money-forward volatility {{ pct(decAtm, 1) }}, total variance {{ num(wDec, 5) }}. January has no quotes yet. Your system stores January by moneyness, so overnight it slid January's smile with the stock and now shows {{ pct(janStale, 1) }} at the money, total variance {{ num(wJanStale, 5) }}. The surface check flags the pair. What do you do?
    choices:
      - text: >-
          Leave January alone until it trades; it has no quotes, so any mark is a guess
        grade: poor
        feedback: >-
          January's total variance is below December's, which implies a negative forward variance between the two expirations: no real volatility can produce that. At your own marks, Lesson 4's trade is live: selling the December 90 put at {{ usd(Pdec, 3) }} and buying {{ num(N2, 4) }} January {{ num(K2, 2) }} puts at the stale {{ usd(PjanStale, 3) }} collects {{ usd(calCredit, 3) }} a share with no risk, {{ usd(calCredit * 100 * calSize, 0) }} on {{ int(calSize) }} contracts. A client who asks you for both prices takes that, less your bid-ask spread. "No quotes" is exactly when your marks become the quotes.
      - text: >-
          Rebuild January from December: take the new December total variance and add at least yesterday's December-to-January forward variance ({{ num(fwdVarY, 5) }}), giving about {{ pct(janRebuilt, 1) }} at the money; then refine it as January quotes arrive
        grade: best
        feedback: >-
          This restores a positive forward variance and keeps the information the old surface carried: the variance the market expected to accumulate between December and January, which a re-mark of December does not erase. On a real chain that gap would also carry the premium for the earnings report on {{ longDate(ACME_EARNINGS) }} ([Earnings and the crush](#core-06-earnings-and-the-crush)), and rebuilding from it keeps that too; in the Course's smooth surface it is ordinary term structure. January at {{ pct(janRebuilt, 1) }} passes the calendar check with room to spare (the floor is {{ pct(janFloor, 1) }}). After a shock the forward volatility itself usually rises, so this is a floor for January rather than a forecast, and the first January trades will tell you how far above it the market sits.
      - text: >-
          Lower December until its total variance matches January's
        grade: poor
        feedback: >-
          December has a live market at {{ pct(mkt(90), 1) }}; January has a stale number. Moving the observed slice to fit the unobserved one marks your short December puts well below where they trade and hides again the loss you just recognized in step 1. Fix the stale slice, not the live one.
      - text: >-
          Set January equal to December's {{ pct(decAtm, 1) }} at the money
        grade: acceptable
        feedback: >-
          It passes the calendar check, since equal volatility means January's total variance is {{ num(TJ / T1, 2) }} times December's, and it is conservative. But it throws away the December-to-January forward variance the old term structure carried and assumes the shock lasts at full strength for two months, a forward volatility of {{ pct(decAtm, 1) }}. It is a defensible stopgap; a rebuilt forward variance is better reasoned.
  - prompt: >-
      A voice broker calls: a customer will buy {{ int(nBroker) }} December 85 puts at {{ usd(bid85) }}. On the screen the December 80 put is offered at {{ usd(a80) }} and the 90 put at {{ usd(a90) }}. Your refitted December smile has the 85 strike at {{ pct(rowN(85).put.iv, 1) }}. What do you do?
    choices:
      - text: >-
          Sell the {{ int(nBroker) }} puts to the broker and, at the same time, buy {{ int(nBroker / 2) }} December 80 puts and {{ int(nBroker / 2) }} December 90 puts on the screen
        grade: best
        feedback: >-
          The bid is above the average of the two offers, {{ usd(thr, 3) }}, so the 80/85/90 put butterfly costs {{ usd(a80) }} + {{ usd(a90) }} − 2 × {{ usd(bid85) }} = {{ signedUsd(-flyCredit) }}: you are paid {{ usd(flyCredit) }} a share to own a payoff that cannot be negative. On {{ int(nBroker / 2) }} butterflies that is {{ usd(flyCredit * 100 * nBroker / 2, 0) }} up front, and up to $5 a share more if ACME finishes at $85. Lift the screen legs first or simultaneously, since the arbitrage exists only for what you actually fill. If an 85 put you sold is assigned early, exercise a 90 put: you buy at $85 and sell at $90.
      - text: >-
          Sell the {{ int(nBroker) }} puts outright: at {{ pct(bidIv, 1) }} they are far above your {{ pct(rowN(85).put.iv, 1) }} mark
        grade: poor
        feedback: >-
          The price is good, but you would add {{ int(nBroker) }} short puts to a book that is already short puts, the morning after a 10% gap, with volatility at {{ pct(mkt(90), 0) }}. Another 5% fall would cost far more than the {{ usd((bid85 - P85(rowN(85).put.iv)) * 100 * nBroker, 0) }} of edge. The butterfly captures a riskless {{ usd(flyCredit * 100 * nBroker / 2, 0) }} instead; the outright sale captures more edge only by taking risk you do not need.
      - text: >-
          Decline: the bid is {{ num((bidIv - rowN(85).put.iv) * 100, 1) }} points over your mark, so it must be a mistake
        grade: acceptable
        feedback: >-
          You lose nothing, and if the bid looks like an error it is fair to ask the broker to confirm it. But a firm bid that breaks convexity against the screen is a riskless trade, and on a day when the desk has just marked a {{ signedUsd(markScreen, 0) }} loss, {{ usd(flyCredit * 100 * nBroker / 2, 0) }} with no risk is worth taking. Confirm the order, then do the butterfly.
wrap: >-
  The morning used every Lesson in this Module. The surface came from the screen, read the way Lesson 1 builds it, not from a rule: on a 10% gap the 90 strike went from {{ pct(smileIV(ACME, 90, T0), 1) }} to {{ pct(mkt(90), 1) }}, far beyond sticky strike ({{ pct(vSS, 1) }}), sticky delta ({{ pct(vSD, 1) }}) or the local-vol rule ({{ pct(vLV, 1) }}) from Lesson 6, and marking by any of them would have hidden part of a {{ signedUsd(markScreen, 0) }} loss. Re-marking one expiration created a calendar arbitrage in the desk's own system, the most common way surfaces break (Lesson 4); total variance has to rise with maturity, and a stale neighbour has to be rebuilt from the live one, keeping known events such as earnings. And a quote that sat above the line joining its neighbours' offers was a butterfly bought for a credit: free money for whoever checks convexity, and a loss for whoever quotes without checking.
```
