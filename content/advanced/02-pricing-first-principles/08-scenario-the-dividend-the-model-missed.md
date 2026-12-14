---
title: The dividend the model missed
summary: On an options desk whose quoting engine uses a 2% yield, decide what to do when the street's December quotes disagree with the engine, how to quote a deep in-the-money call, and what to do the day before ACME goes ex-dividend.
kind: scenario
builds_on: [advanced-02-discrete-dividends, advanced-02-american-exercise]
---

```calc
const D = ACME.dividend;
const T = 30 / 365;
const tDiv = ((Date.parse(ACME_EX_DIVIDEND) - Date.parse(TODAY)) / 864e5 - 0.5) / 365;
const exDate = longDate(ACME_EX_DIVIDEND);
const q30 = chain(ACME, { dte: 30 });
const row = (k) => q30.rows.find((x) => x.strike === k);
const amer = (K, type) => binomial.price({ S: 100, K, T, r: RATE, q: 0, sigma: row(K)[type].iv, type, american: true, steps: 800, dividends: [{ t: tDiv, amount: D }] }).price;
const euro = (K, type) => bs.price({ S: 100 - D * Math.exp(-RATE * tDiv), K, T, r: RATE, q: 0, sigma: row(K)[type].iv, type });
const tick = 0.05;
const quote = (v) => ({ bid: Math.floor((v - 0.04) / tick) * tick, ask: Math.ceil((v + 0.04) / tick) * tick });
const c100 = amer(100, 'call'), p100 = amer(100, 'put');
const sc = quote(c100), sp = quote(p100);
const eC = row(100).call.theo, eP = row(100).put.theo;
const engineEdge = (eC - sc.ask) + (sp.bid - eP);
// the reversal held to expiration: long call at the ask, short put at the bid, short 100 shares at $100 per contract
const revReal = (sp.bid - sc.ask) + 100 * (Math.exp(RATE * T) - 1) - D * Math.exp(RATE * (T - tDiv));
const nRev = 50;
// quoting 100 December 90 calls
const c90A = amer(90, 'call'), c90E = euro(90, 'call'), c90Y = row(90).call.theo;
const nCust = 100;
const offerE = Math.ceil((c90E + 0.04) / tick) * tick;
const lossE = (c90A - offerE) * 100 * nCust;
const offerA = Math.ceil((c90A + 0.04) / tick) * tick;
const c95A = amer(95, 'call'), c95Y = row(95).call.theo, c95E = euro(95, 'call');
// Dec 9 at the close, ACME at $100
const tau = (30 - 21.5) / 365;
const s9 = (K) => smileIV(ACME, K, 9 / 365);
const keep90 = bs.price({ S: 100 - D, K: 90, T: tau, r: RATE, q: 0, sigma: s9(90), type: 'put' }) + 90 * (1 - Math.exp(-RATE * tau));
const hold100 = bs.price({ S: 100 - D, K: 100, T: tau, r: RATE, q: 0, sigma: s9(100), type: 'call' });
const nLong = 200;
const lossEx100 = hold100 * 100 * nLong;
const ratio = (c90A - c90E) / (offerA - c90A);
const gainIfNotEx = (D - keep90) * 100 * nCust;
const divOwed = D * 100 * nCust;
const after90 = 100 - D - 90 + keep90;
const crit = (K) => { let lo = K, hi = 2 * K; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (bs.price({ S: m - D, K, T: tau, r: RATE, q: 0, sigma: s9(K), type: 'call' }) > m - K) lo = m; else hi = m; } return lo; };
const crit90 = crit(90), crit100 = crit(100);
const ivC = bs.impliedVol({ price: (sc.bid + sc.ask) / 2, S: 100, K: 100, T, r: RATE, q: ACME.q, type: 'call' });
const ivP = bs.impliedVol({ price: (sp.bid + sp.ask) / 2, S: 100, K: 100, T, r: RATE, q: ACME.q, type: 'put' });
```

You run the pricing models for a small options market-making desk that trades ACME. Like the Course's chain, the desk's quoting engine prices every option with Black-Scholes and a 2% continuous dividend yield. It is Wednesday, November 18, and ACME is at $100.00. Its next $0.50 dividend goes ex on Thursday, {{ exDate }}, eight days before the December options expire.

```scenario
setup: >-
  At 10 a.m. a junior trader calls you over. The engine's theoretical values for the December 100 call and put are {{ usd(eC) }} and {{ usd(eP) }}. Other market makers are quoting the call at {{ usd(sc.bid) }} bid, {{ usd(sc.ask) }} offered and the put at {{ usd(sp.bid) }} bid, {{ usd(sp.ask) }} offered. By the engine, the street's calls are cheap and its puts rich at the same strike, and the engine reads their mid-market implied volatilities as {{ pct(ivC, 1) }} for the call and {{ pct(ivP, 1) }} for the put. The trader wants to buy {{ int(nRev) }} calls at {{ usd(sc.ask) }}, sell {{ int(nRev) }} puts at {{ usd(sp.bid) }} and short {{ int(nRev * 100) }} shares: a reversal that the engine says locks in {{ usd(engineEdge) }} a share, {{ usd(engineEdge * 100 * nRev) }} in all.
steps:
  - prompt: >-
      What do you tell the trader?
    choices:
      - text: >-
          Do it; a call and put at the same strike trading at different volatilities is a parity arbitrage
        grade: poor
        feedback: >-
          The reversal is short {{ int(nRev * 100) }} shares across {{ exDate }}, so the desk owes the $0.50 dividend on every one of them. Held to expiration, it is worth \(P_{\text{bid} } - C_{\text{ask} } + 100(e^{rT} - 1) - 0.50\,e^{r(T - t_D)}\) = {{ signedUsd(revReal, 3) }} a share: {{ signedUsd(revReal * 100 * nRev) }} for the trade, not {{ signedUsd(engineEdge * 100 * nRev) }}. The "edge" is the engine charging only {{ usd(100 * (1 - Math.exp(-ACME.q * T)), 2) }} of dividend over a month that contains a full $0.50 one.
      - text: >-
          Stop and reprice the December options with the $0.50 dividend on {{ exDate }} in an American tree before trading anything
        grade: best
        feedback: >-
          A call-put gap at one strike is the fingerprint of a wrong forward. With the escrowed dividend in an American tree, the December 100 call is worth {{ usd(c100, 3) }} and the put {{ usd(p100, 3) }}: both inside the street's markets. The street is pricing the real dividend and the engine is not. The trade the junior wanted would have lost {{ usd(-revReal * 100 * nRev) }} if held to expiration.
      - text: >-
          Leave the trade, but lower the engine's December call volatility and raise its put volatility until the theoretical values match the street
        grade: acceptable
        feedback: >-
          The quotes would stop being wrong for this strike, which avoids the immediate loss. But the cause is the forward, not volatility. A call-put volatility split hides a dividend error inside the surface, where it will misprice every other strike's Greeks and leak into the weeklies, which have no dividend at all and so need the opposite correction. Fix the input, not the output.
  - prompt: >-
      The desk switches December pricing to the American tree with the discrete dividend. At 2 p.m. a customer asks for a market in {{ int(nCust) }} December 90 calls, deep in the money. The tree values them at {{ usd(c90A, 3) }}; a European escrowed-dividend formula gives {{ usd(c90E, 3) }}; the old 2%-yield engine gives {{ usd(c90Y, 3) }}. Which value do you build the quote around?
    choices:
      - text: >-
          The European escrowed-dividend value, {{ usd(c90E, 3) }}, because it is the correct dividend model
        grade: poor
        feedback: >-
          Correct dividend, wrong exercise style. A holder of the 90 call will exercise on Dec 9 if ACME is above about {{ usd(crit90) }}, and collect the dividend; the European formula assumes they cannot. Offering at {{ usd(offerE) }} sells the calls {{ usd(c90A - offerE, 3) }} below their American value: {{ usd(lossE) }} on {{ int(nCust) }} contracts, given away to a customer who only has to exercise on time.
      - text: >-
          The American tree value, {{ usd(c90A, 3) }}, quoting around it
        grade: best
        feedback: >-
          The tree prices both the dividend and the holder's right to exercise before it. Offered at {{ usd(offerA) }}, the desk sells the calls above their value and can hedge them. The early exercise right alone is worth {{ usd(c90A - c90E, 3) }} a share here, about {{ num(ratio, 0) }} times the {{ usd(offerA - c90A, 3) }} of edge in that offer.
      - text: >-
          The old 2%-yield value, {{ usd(c90Y, 3) }}; it is close to the tree anyway
        grade: acceptable
        feedback: >-
          For this strike two errors nearly cancel. The yield charges the call for too little dividend, which overprices it; it also leaves out early exercise, which underprices it; and a deep call that will be exercised on Dec 9 barely suffers from the dividend at all. That is luck. At the 95 strike the yield engine says {{ usd(c95Y, 3) }} against the tree's {{ usd(c95A, 3) }}, and at the 100 strike the gap is larger still.
  - prompt: >-
      The customer bought the {{ int(nCust) }} December 90 calls, and the desk hedged them with ACME shares, now about {{ int(nCust * 100) }} shares long since the calls are deep in the money. The desk is also long {{ int(nLong) }} December 100 calls from earlier flow. It is 3 p.m. on Wednesday, Dec 9, the last day to exercise for the dividend, and ACME is at $100.00. What do you do?
    choices:
      - text: >-
          Exercise the {{ int(nLong) }} December 100 calls to collect the dividend on {{ int(nLong * 100) }} shares
        grade: poor
        feedback: >-
          The 100 calls are at the money. Exercising captures nothing: the share bought for $100.00 is worth $99.50 tomorrow plus the $0.50 dividend. Held, each call is still worth about {{ usd(hold100, 3) }} after the drop, which is why the critical price for exercising them today is {{ usd(crit100) }}. Exercising throws away the whole {{ usd(hold100, 3) }} a share: {{ usd(lossEx100) }} across {{ int(nLong) }} contracts.
      - text: >-
          Keep the share hedge and the 100 calls; expect assignment on the short 90 calls tonight and plan to deliver the shares you hold
        grade: best
        feedback: >-
          The 90 calls would keep only about {{ usd(keep90, 3) }} of extrinsic value after the drop, less than the $0.50 dividend, so a rational customer exercises tonight. The long shares are exactly what you need to deliver. If the customer fails to exercise, the desk keeps its shares through the ex-date (the dividend makes up for their drop), while the calls it is short fall from $10.00 of exercise value to about {{ usd(after90) }}: a gain of roughly {{ usd(gainIfNotEx) }}. Either way, the 90 calls and the shares against them leave no naked exposure; the {{ int(nLong) }} long December 100 calls are hedged separately and are not part of this pair.
      - text: >-
          Sell the share hedge now, since the 90 calls are about to be exercised and the shares will go anyway
        grade: poor
        feedback: >-
          If you are assigned tonight, you must deliver {{ int(nCust * 100) }} shares you no longer own, which leaves the desk short them over the record date: it owes the {{ usd(divOwed) }} dividend to the lender and carries a naked short position until it buys them back. If the customer does not exercise, you are short deep in-the-money calls with no hedge at all. The hedge should stay until the assignment settles it.
wrap: >-
  Every decision turned on the same two facts from this Module. First, a known cash dividend leaves the share price in one step on one day; a 2% yield spreads it so thinly that it charges the December options for about a third of it, and the error shows up as a call-put gap that looks like an arbitrage but is the engine's own mistake. The escrowed dividend model in a tree fixes the forward. Second, American exercise changes value only around dividends for calls, and the tree's exercise check is what tells you which calls go on Dec 9 (the deep ones) and which do not (the 100s), so you can price the right, quote it and hedge for the assignment that follows.
```
