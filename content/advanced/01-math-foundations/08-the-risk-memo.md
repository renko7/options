---
title: The analyst's risk memo
summary: Review a junior analyst's volatility, stress-test and probability numbers for an ACME options book, catch the math mistakes, and decide what the desk should do.
kind: scenario
builds_on: [advanced-01-probability, advanced-01-lognormal, advanced-01-ito]
---

```calc
const hist = sim.gbmPath({ S0: 100, sigma: 0.27, T: 60 / 252, steps: 60, seed: 2 });
const sdD = statistics.stdev(statistics.logReturns(hist));
const v252 = sdD * Math.sqrt(252), v365 = sdD * Math.sqrt(365), vx252 = sdD * 252;
const row30 = chain(ACME, { dte: 30 }).rows.find((r) => r.strike === 100);
const strAsk = row30.call.ask + row30.put.ask;
const strMid = row30.call.mid + row30.put.mid;
const T = 30 / 365;
const o = { S: 100, K: 100, T, r: RATE, q: ACME.q };
const strAt = (s) => bs.price({ ...o, sigma: s, type: 'call' }) + bs.price({ ...o, sigma: s, type: 'put' });
const fair252 = strAt(v252);
const lossBuy = (strAsk - fair252) * 50 * 100;
const z99 = normal.inv(0.99);
const dt = 1 / 365;
const c0 = bs.greeks({ ...o, sigma: 0.30, type: 'call' }), p0 = bs.greeks({ ...o, sigma: 0.30, type: 'put' });
const v0 = c0.price + p0.price, d0 = c0.delta + p0.delta;
const book = (dS) => -40 * 100 * (bs.price({ ...o, S: 100 + dS, T: T - dt, sigma: 0.30, type: 'call' }) + bs.price({ ...o, S: 100 + dS, T: T - dt, sigma: 0.30, type: 'put' }) - v0 - d0 * dS);
const mWrong = 100 * 0.30 / 252 * z99, mRight = 100 * 0.30 / Math.sqrt(252) * z99, mCal = 100 * 0.30 * Math.sqrt(dt) * z99;
const worst = (m) => Math.min(book(m), book(-m));
const T394 = 394 / 365;
const r394 = (k) => chain(ACME, { dte: 394 }).rows.find((r) => r.strike === k);
const pITM = (k) => bs.probITM({ S: 100, K: k, T: T394, r: RATE, q: ACME.q, sigma: r394(k).call.iv, type: 'call' });
const fwd = bs.forward({ S: 100, T: T394, r: RATE, q: ACME.q });
const sig100 = r394(100).call.iv;
const med100 = 100 * Math.exp((RATE - ACME.q - sig100 * sig100 / 2) * T394);
const extra = (r394(100).call.bid - r394(105).call.bid) * 20 * 100;
```

You run a small options book in ACME on a trading desk. Before the morning meeting, a junior analyst hands you a one-page risk memo with three numbers and three recommendations. Each number rests on one piece of math from this Module. Check them before anything is traded.

```scenario
setup: >-
  ACME is at $100. The December 100 [[straddle]] (30 days) is quoted {{ usd(row30.call.bid + row30.put.bid) }} bid, {{ usd(strAsk) }} ask, and December at-the-money [[implied volatility]] is 30%. The analyst measured the standard deviation of ACME's last 60 daily log returns at {{ pct(sdD, 2) }}. The book is currently short 40 December 100 straddles, delta-hedged with stock, under a rule that the desk's 99% one-day stress loss must stay below $2,500.
steps:
  - prompt: >-
      **Memo item 1.** "[[Realized volatility]] is {{ pct(sdD, 2) }} × \(\sqrt{365}\) = {{ pct(v365, 1) }}, above the 30% implied. Options are cheap: buy 50 December 100 straddles at the ask, {{ usd(strAsk) }}, for {{ usd(strAsk * 5000, 0) }}." What do you do?
    choices:
      - text: >-
          Approve the trade: realized is {{ num((v365 - 0.30) * 100, 1) }} vol points above implied
        grade: poor
        feedback: >-
          The returns were measured over trading days, so they annualize with \(\sqrt{252}\), not \(\sqrt{365}\): {{ pct(sdD, 2) }} × {{ num(Math.sqrt(252), 2) }} = {{ pct(v252, 1) }}. Realized is *below* implied. If ACME keeps moving at about {{ pct(v252, 1) }}, the straddles are worth roughly {{ usd(fair252) }} each against the {{ usd(strAsk) }} you pay, an expected loss of about {{ usd(lossBuy, 0) }} on the 50 contracts. The same daily data annualized two ways differs by a factor of \(\sqrt{365/252}\) = {{ num(Math.sqrt(365 / 252), 3) }}, enough to flip the sign of the trade.
      - text: >-
          Recompute with \(\sqrt{252}\): realized is {{ pct(v252, 1) }}, below the 30% implied, so there is no case for buying
        grade: best
        feedback: >-
          Variances of independent daily returns add, so the annual standard deviation is the daily one times the square root of the number of *trading* days: {{ pct(v252, 1) }}. Measured that way, December options are priced about {{ num((0.30 - v252) * 100, 1) }} vol points above recent realized volatility. That is not by itself a reason to sell them (60 days is a short sample and implied volatility usually sits above realized), but it removes the reason to buy. You decline the trade and save the expected loss of about {{ usd(lossBuy, 0) }}.
      - text: >-
          Recompute by multiplying by 252: realized is {{ pct(vx252, 0) }}, so options are extremely cheap
        grade: poor
        feedback: >-
          Multiplying the standard deviation by 252 treats standard deviations as if they added over time; it is variances that add. A {{ pct(vx252, 0) }} volatility would mean ACME routinely doubles or goes to near zero within a year, which nothing in its price history shows. The right figure is {{ pct(sdD, 2) }} × \(\sqrt{252}\) = {{ pct(v252, 1) }}.
  - prompt: >-
      **Memo item 2.** "One-day 99% stress on the short straddles: a {{ num(z99, 2) }}-standard-deviation move of 30% / 252 × {{ num(z99, 2) }} = {{ pct(mWrong / 100, 3) }}, or {{ usd(mWrong) }}. Repricing the book gives {{ signedUsd(worst(mWrong), 0) }}, so we can add more short straddles under the $2,500 limit." Which daily move should the stress use?
    choices:
      - text: >-
          The memo's {{ usd(mWrong) }}; the book is delta-hedged, so the move size barely matters
        grade: poor
        feedback: >-
          Dividing an annual volatility by 252 instead of \(\sqrt{252}\) shrinks the daily move by a factor of {{ num(Math.sqrt(252), 1) }}, and the gamma loss, which grows with the *square* of the move, by a factor of 252. A delta hedge removes the first-order risk only: Itô's lemma leaves \(\tfrac12\Gamma(dS)^2\), and a short straddle is short that term twice. With the memo's tiny move, a day of theta even shows a gain. Adding straddles on this basis would take the book well over its limit.
      - text: >-
          \(30\% / \sqrt{252} \times {{ num(z99, 2) }}\) = {{ usd(mRight) }}, which reprices the book at {{ signedUsd(worst(mRight), 0) }}
        grade: best
        feedback: >-
          The daily standard deviation is \(\sigma/\sqrt{252}\) = {{ pct(0.30 / Math.sqrt(252), 2) }}, and {{ num(z99, 2) }} of them is {{ usd(mRight) }}. Repricing the 40 short straddles after a move that size (and a day's decay) gives {{ signedUsd(book(mRight), 0) }} on a rise and {{ signedUsd(book(-mRight), 0) }} on a fall. The book is already over the $2,500 limit, so instead of adding straddles you need to cut some. The memo's number was off by a factor of about 252 in gamma terms.
      - text: >-
          The calendar-day move, \(30\% \times \sqrt{1/365} \times {{ num(z99, 2) }}\) = {{ usd(mCal) }}, giving {{ signedUsd(worst(mCal), 0) }}
        grade: acceptable
        feedback: >-
          Using calendar days with a 365-day year is consistent with how Black-Scholes measures \(T\), and it is the right order of magnitude. But one trading day carries about \(1/252\) of a year's variance, not \(1/365\): weekends are quiet and trading days do the moving. The calendar version understates the trading-day move ({{ usd(mCal) }} against {{ usd(mRight) }}) and the stress loss ({{ signedUsd(worst(mCal), 0) }} against {{ signedUsd(worst(mRight), 0) }}), and here it would hide that the book is over its limit.
  - prompt: >-
      **Memo item 3.** A portfolio manager who owns 2,000 ACME shares wants to sell 20 of the 394-day calls against them at "the lowest listed strike with less than even odds of finishing in the money". The analyst writes: "The expected price in 394 days is the forward, {{ usd(fwd) }}. Any strike below it has better than even odds of finishing in the money, so the answer is the 105 strike." Which strike do you recommend?
    choices:
      - text: >-
          The 105 strike, as the memo says
        grade: poor
        feedback: >-
          The forward is the *mean* of a lognormal price, and the mean sits above the median. The level with even odds is the median, about \(100\,e^{(r - q - \sigma^2/2)T}\) = {{ usd(med100) }} at the 100 strike's {{ pct(sig100, 1) }} implied volatility. The 105 call's probability of finishing in the money is only {{ pct(pITM(105), 1) }}, and the 100 call's is already below 50%. Choosing 105 gives up {{ usd(extra, 0) }} of premium ({{ usd(r394(100).call.bid) }} against {{ usd(r394(105).call.bid) }} bid, on 2,000 shares) for no reason in the client's own terms.
      - text: >-
          The 100 strike: its probability of finishing in the money is {{ pct(pITM(100), 1) }}, because the median price is below the forward
        grade: best
        feedback: >-
          Under the lognormal model the median grows at \(r - q - \tfrac12\sigma^2\), so in 394 days it is about {{ usd(med100) }}, below today's $100 and well below the {{ usd(fwd) }} forward. The 100 call's \(N(d_2)\) is {{ pct(pITM(100), 1) }}, under 50%, and the 95 call's is {{ pct(pITM(95), 1) }}, over it, so 100 is the lowest strike that meets the mandate. Selling it at the {{ usd(r394(100).call.bid) }} bid collects {{ usd(extra, 0) }} more than the 105 call would. These are risk-neutral probabilities, as the mandate specifies; tell the client that a real-world view of ACME's growth would shift them.
      - text: >-
          The 95 strike, since it is the nearest strike below today's price
        grade: poor
        feedback: >-
          The 95 call's probability of finishing in the money is {{ pct(pITM(95), 1) }}, above 50%, so it breaks the mandate: the client is more likely than not to have the shares called away. Today's price is not the even-odds level either; the median, about {{ usd(med100) }}, is, and the 100 strike is the lowest one with odds below even ({{ pct(pITM(100), 1) }}).
wrap: >-
  Each mistake in the memo came from one idea in this Module. Annualizing a daily standard deviation needs \(\sqrt{252}\): variances add over trading days, standard deviations do not, and using \(\sqrt{365}\) on trading-day returns turned a {{ pct(v252, 1) }} realized volatility into {{ pct(v365, 1) }} and a bad trade into an apparently good one. A stress test that divides by 252 understates the move by \(\sqrt{252}\) and the gamma loss, which Itô's lemma ties to \((dS)^2\), by 252. And a lognormal price has its mean above its median by \(e^{\sigma^2T/2}\): "expected" and "even odds" are different prices, and the gap grows with volatility and time. None of these errors shows up in a spreadsheet as an error. Each one simply produces a number that looks reasonable and points the desk the wrong way.
```

Check the third decision in the pricer. It starts at the 394-day 100 call at its {{ pct(sig100, 1) }} implied volatility; move the strike between 95 and 105 and watch the probability of finishing in the money cross 50% well below the {{ usd(fwd) }} forward.

```tool pricer
{ S: 100, K: 100, dte: 394, iv: sig100, r: RATE, q: ACME.q, type: 'call' }
```
