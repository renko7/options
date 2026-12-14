---
title: "Scenario: a dividend, a pin and a Monday surprise"
summary: Manage a covered stock position through an ex-dividend date and an expiration Friday, deciding when to close short options and what to do after an unexpected assignment.
kind: scenario
---

```calc
const D = ACME.dividend;
const exDate = longDate(ACME_EX_DIVIDEND);
const decDay = longDate(expiryDate(21));
const fri = longDate(expiryDate(30));
const mon = longDate(expiryDate(33));
// Wed Dec 9: ACME at $100; January options have 37 days left, December 9.
const qJan = chain(ACME, { dte: 37 });
const c80 = qJan.rows.find((r) => r.strike === 80).call;
const tDiv = 0.5 / 365;
const T80 = 37 / 365 - tDiv;
const extr80 = bs.price({ S: 100 - D, K: 80, T: T80, r: RATE, q: 0, sigma: smileIV(ACME, 80, 37 / 365), type: 'put' }) + 80 * (1 - Math.exp(-RATE * T80));
const buyback = c80.ask * 500;
const aboveIntrinsic = (c80.ask - 20) * 500;
const qDec = chain(ACME, { dte: 9 });
const c100bid = qDec.rows.find((r) => r.strike === 100).call.bid;
const p95 = qDec.rows.find((r) => r.strike === 95).put.bid;
const putIncome = p95 * 500;
const late = bs.price({ S: 100.04, K: 100, T: 0.25 / 24 / 365, r: RATE, q: ACME.q, sigma: ACME.iv, type: 'call' });
const lateAsk = Math.ceil((late + 0.01) * 100) / 100;
const lateCost = lateAsk * 500;
const assigned = 4;
const buyCost = 95 * 100 * assigned;
const openPx = 92.5;
const assignLoss = (openPx - 95) * 100 * assigned + putIncome;
const fridayUp = (103 - 100) * 500;
// Figures
const short = (iso) => longDate(iso).replace(', 2026', '');
const decLegs = [{ kind: 'stock', qty: 500, price: 100 }, { kind: 'call', qty: -5, strike: 100, premium: c100bid, dte: 9 }, { kind: 'put', qty: -5, strike: 95, premium: p95, dte: 9 }];
```

This Scenario Exercise follows one account through ACME's December ex-dividend date and the December expiration. Every decision uses something from this Module: dividend risk, pin risk, after-hours exercise and assignment.

```figure timeline
{ caption: `The scenario's calendar, with what happens on each date. ${short(expiryDate(21))}: the dividend-risk decision on the five January 80 calls, before the close. ${short(ACME_EX_DIVIDEND)}: the ex-date; owners of record collect ${usd(D * 500, 0)} on 500 shares. ${short(expiryDate(30))}: December expiration, with ACME at $100.04 at 3:45 p.m. and after-hours news at 4:40 p.m. ${short(expiryDate(33))}: Monday, when the weekend's assignments show up in the account.`, alt: `Timeline from ${short(expiryDate(21))} to ${short(expiryDate(33))}: the day before the ex-date, the ex-date with the dividend, December expiration Friday with the close and after-hours news, and the following Monday with assignments.`, start: expiryDate(21), end: expiryDate(33), events: [{ date: expiryDate(21), label: 'Jan 80 calls: act before the close', tone: 'warn' }, { date: ACME_EX_DIVIDEND, label: `Ex-date: ${usd(D * 500, 0)} dividend`, tone: 'accent' }, { date: expiryDate(30), label: 'Expiry: $100.04 close, 4:40 news', tone: 'ink' }, { date: expiryDate(33), label: 'Monday: assignments', tone: 'warn' }] }
```


```scenario
setup: >-
  You own 500 ACME shares, bought years ago at $40. You intend to keep them: they pay a dividend you like, and selling would realize a large taxable gain you do not want this year (taxes are covered in [US taxes](#core-14)). Earlier in the autumn, with ACME near $78, you sold 5 ACME January 80 calls against the shares as a [[covered call]]. Today is Wednesday, {{ decDay }}. ACME is at $100 and goes ex-dividend tomorrow, {{ exDate }}, with a {{ usd(D) }} dividend. The January 80 calls are quoted {{ usd(c80.bid) }} bid, {{ usd(c80.ask) }} ask.
steps:
  - prompt: >-
      It is 2:30 p.m. After tomorrow's ex-date, each January 80 call would keep only about {{ usd(extr80) }} of extrinsic value, less than the {{ usd(D) }} dividend. What do you do before the close?
    choices:
      - text: >-
          Nothing. Assignment is random and early exercise is rare.
        grade: poor
        feedback: >-
          Early exercise is rare in general, but not here. Holders of these calls gain by exercising today, because the dividend is worth more than the {{ usd(extr80) }} of extrinsic value they give up, and professional holders check this every time. Expect to be assigned on most or all five contracts tonight. Your 500 shares would be called away at $80, realizing exactly the gain you wanted to defer, and you would not receive the {{ usd(D * 500) }} dividend.
      - text: >-
          Buy back the 5 January 80 calls at {{ usd(c80.ask) }} before the close.
        grade: best
        feedback: >-
          This costs {{ usd(buyback) }}, of which only {{ usd(aboveIntrinsic) }} is above the calls' intrinsic value. In return you keep the shares and collect the {{ usd(D * 500) }} dividend. Economically, being assigned would have cost you about the same; the reason to act is that assignment would have sold shares you are determined to keep. Writers who want to keep the stock close deep in-the-money short calls the day before the ex-date.
      - text: >-
          Wait and buy the calls back tomorrow morning, after seeing whether you were assigned.
        grade: poor
        feedback: >-
          Assignment happens overnight. By tomorrow's open the exercises are done, and any calls assigned have already turned into a sale of your shares at $80. The only time to act on dividend risk is before the close on the day before the ex-date.
  - prompt: >-
      You bought the January calls back and kept the shares through the ex-date. For some income, the same afternoon you also sold 5 ACME December 100 calls at {{ usd(c100bid) }} against the shares, collecting {{ usd(c100bid * 500) }}, and sold 5 December 95 puts at {{ usd(p95) }}, collecting {{ usd(putIncome) }}; you have the cash to buy 500 more shares at $95 if you must. It is now 3:45 p.m. on Friday, {{ fri }}, the December expiration. ACME is at $100.04. The December 100 calls are offered at {{ usd(lateAsk) }}.
    choices:
      - text: >-
          Leave the calls; they are only four cents in the money.
        grade: poor
        feedback: >-
          Four cents is above the $0.01 exercise-by-exception threshold. If ACME closes here, the calls are exercised automatically unless holders opt out, and you may be assigned on some, all or none of the five: you will not know until Monday. Any assignment sells shares you want to keep, at $100, realizing the gain. If ACME jumps to $103 in after-hours trading, holders will certainly exercise and you give up shares worth {{ usd(fridayUp) }} more than the $100 a share you receive.
      - text: >-
          Buy back the 5 calls at {{ usd(lateAsk) }}, and leave the puts, which are about $5 out of the money.
        grade: best
        feedback: >-
          For {{ usd(lateCost) }} you remove the pin risk on the calls completely. The puts are a judgment call: $5 out of the money with fifteen minutes left, they are very likely to expire, and you are willing to own more ACME at $95. Leaving them keeps the {{ usd(putIncome) }} income but means an after-hours drop could still bring an assignment.
      - text: >-
          File a do-not-exercise instruction on the calls with your broker.
        grade: poor
        feedback: >-
          Do-not-exercise instructions are for holders. You are the writer: you have no say over whether the calls are exercised. The only way a writer controls expiration risk is to close the position before trading ends.
  - prompt: >-
      ACME closes at $100.04. At 4:40 p.m. ACME announces that its chief executive has resigned, and the stock trades at $93 after hours. On Monday morning, {{ mon }}, your broker reports that you were assigned on {{ int(assigned) }} of your 5 December 95 puts: you bought {{ int(assigned * 100) }} shares at $95, a {{ usd(buyCost) }} cash outflow. ACME is indicated to open at {{ usd(openPx) }}. What do you do?
    choices:
      - text: >-
          Call your broker and ask for the assignment to be reversed, since the puts were out of the money at the close.
        grade: poor
        feedback: >-
          The assignment is valid. Holders may exercise out-of-the-money options until their broker's cut-off, no later than 5:30 p.m. ET, and with ACME at $93 after hours, exercising a $95 put was worth $2 a share. Nobody will reverse it. The closing price only sets the automatic default.
      - text: >-
          Sell all 900 shares at the open to get out of ACME after the bad news.
        grade: poor
        feedback: >-
          Selling the 400 new shares may be reasonable, but selling your original 500 realizes the gain you have been working to defer, as a reaction to one headline. The assignment did not create a reason to change your long-term holding; treat the two blocks of shares separately.
      - text: >-
          Confirm the cash and margin position, then decide on the 400 new shares as a fresh trade: keep them if 900 shares fits your plan and account, otherwise sell them.
        grade: best
        feedback: >-
          You sold the puts accepting that you might buy ACME at $95, and the {{ usd(buyCost) }} purchase was covered by cash you had set aside, so there is no margin call. At a {{ usd(openPx) }} open the assigned shares show a loss of {{ usd(-assignLoss) }} after the {{ usd(putIncome) }} premium. Whether to hold them is now a stock decision like any other, made on its own merits rather than in a panic or out of a wish to "get back" to even.
wrap: >-
  Every decision here was about the gap between the default outcome and the outcome you wanted. Short calls deep in the money before an ex-dividend date are exercised by rational holders, so you close them if you want to keep the stock. Short options within a few cents of the strike at the close are a coin toss decided after hours, so you close them for a few cents. Options that are out of the money at 4:00 p.m. can still be exercised against you until the holders' cut-off. And an assignment, once it happens, is final: you are left with an ordinary stock position to manage on its merits, which is why you size short options so that the shares they could deliver fit your account.
```

```figure payoff
{ caption: `The December position as opened on ${short(expiryDate(21))}, before the second step's buyback: the line is its profit or loss at expiration, for 500 shares counted from $100, short 5 December 100 calls and short 5 December 95 puts, premiums included. It is capped above $100, and twice as exposed below $95. The 4:00 p.m. close at $100.04 sits on the cap; the after-hours $93 sits in the zone where the puts add shares.`, alt: 'Expiration P&L of 500 ACME shares with 5 short December 100 calls and 5 short December 95 puts: flat above $100, sloping down between $95 and $100, and sloping twice as steeply below $95, with the close and the after-hours price marked.', legs: decLegs, range: [85, 110], spot: false, breakevens: false, marks: [{ x: 100.04, label: 'Close $100.04' }, { x: 93, label: 'After hours $93' }], dots: [{ x: 100.04, y: payoff.pnlAtExpiry(decLegs, 100.04), label: `At the close: ${signedUsd(payoff.pnlAtExpiry(decLegs, 100.04), 0)}`, tone: 'gain', anchor: 'start', below: false }, { x: 93, y: payoff.pnlAtExpiry(decLegs, 93), label: `At $93: ${signedUsd(payoff.pnlAtExpiry(decLegs, 93), 0)}`, tone: 'loss', anchor: 'start', below: true }] }
```

```figure exchange
{ caption: `Monday's assignment in the last step. Left box: you, short five December 95 puts; right box: the holders who exercised four of them after the 4:40 p.m. news. You pay ${usd(buyCost, 0)} and receive ${int(assigned * 100)} shares. At the ${usd(openPx)} indicated open they are worth ${usd(openPx * assigned * 100, 0)}; with the ${usd(putIncome, 0)} of premium from all five puts, the assignment leaves you ${signedUsd(assignLoss, 0)}. The cash was set aside, so there is no margin call.`, alt: `Exchange diagram. Monday: you pay ${usd(buyCost, 0)} and receive ${int(assigned * 100)} ACME shares from the put holders; worth ${usd(openPx * assigned * 100, 0)} at the open; ${signedUsd(assignLoss, 0)} after the premium.`, left: 'You', leftSub: ['short 5 Dec 95 puts', `assigned on ${int(assigned)}`], right: 'Holders', rightSub: ['exercised', 'after hours'], boxWidth: 120, rows: [{ label: '', stages: [{ title: `${short(expiryDate(33))}: four puts assigned at $95`, flows: [{ dir: 'right', label: `${usd(buyCost, 0)} cash`, kind: 'cash' }, { dir: 'left', label: `${int(assigned * 100)} ACME shares`, kind: 'shares' }], foot: [`At the ${usd(openPx)} open: worth ${usd(openPx * assigned * 100, 0)}`, `After the ${usd(putIncome, 0)} premium: ${signedUsd(assignLoss, 0)}`], footTone: 'loss' }] }] }
```
