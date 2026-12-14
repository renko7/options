---
title: "Scenario: your first call"
summary: Choose how to express a bullish view with options, decide between exercising and selling, and handle an in-the-money option on expiration day.
kind: scenario
---

```calc
const q = chain(ACME, { dte: 30 });
const row = (k) => q.rows.find((r) => r.strike === k);
const prem = row(100).call.ask;
const cost = prem * 100;
const n = Math.floor(10000 / cost);
const c115 = row(115).call.ask;
const legs = [{ kind: 'call', qty: 1, strike: 100, premium: prem }];
const bigLegs = [{ kind: 'call', qty: n, strike: 100, premium: prem }];
const otmLegs = [{ kind: 'call', qty: 10, strike: 115, premium: c115 }];
const be115 = payoff.breakevens(otmLegs)[0];
// twelve days later (Monday, 18 days left)
const later = chain(ACME, { dte: 18, spot: 105 });
const lrow = later.rows.find((r) => r.strike === 100).call;
const bid = lrow.bid;
const extr = bid - 5;
const sellBuyCash = 105 * 100 - bid * 100;
// expiration day, a quarter of an hour before the close
const s3 = 105.25;
const last = chain(ACME, { dte: 0.01, spot: s3 });
const l105 = last.rows.find((r) => r.strike === 105).call;
const c105prem = row(105).call.ask;
const md = (iso) => longDate(iso).replace(/, \d{4}$/, '');
const g = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const sharesLegs = [{ kind: 'stock', qty: 100, price: 100 }];
```

This Scenario follows one trader through the life of a first options trade. Each decision uses something from this Module: the multiplier, moneyness, intrinsic and extrinsic value, leverage and the ways an option can end.

```figure timeline
{ caption: `The three decisions: today, with ACME at $100; Monday ${md(expiryDate(12))}, with ACME at $105 and 18 days left; and expiration day, ${md(expiryDate(30))}, at 3:45 p.m. with a different call in your account.`, alt: `Timeline from ${md(TODAY)} to ${md(expiryDate(30))} with decision 1 today, decision 2 on ${md(expiryDate(12))}, the ex-dividend date on ${md(ACME_EX_DIVIDEND)}, and decision 3 on expiration day.`, start: TODAY, end: expiryDate(30), events: [{ date: TODAY, label: 'Decision 1', tone: 'accent' }, { date: expiryDate(12), label: 'Decision 2', tone: 'accent' }, { date: ACME_EX_DIVIDEND, label: 'Ex-dividend', tone: 'muted' }, { date: expiryDate(30), label: 'Decision 3', tone: 'accent' }] }
```


```scenario
setup: >-
  It is {{ longDate(TODAY) }}. ACME is at $100. You have {{ usd(12000) }} in a margin account approved for buying options, and you expect ACME to rise over the next few weeks on a product launch. Normally you would buy 100 shares. The December options expire on {{ longDate(expiryDate(30)) }}, in 30 days. The December 100 call is offered at {{ usd(prem) }} and the December 115 call at {{ usd(c115) }}.
steps:
  - prompt: >-
      How do you express the view?
    choices:
      - text: >-
          Buy 100 shares for {{ usd(10000) }}
        grade: acceptable
        feedback: >-
          A perfectly sound trade. You profit from the first dollar ACME rises, there is no deadline and you collect the dividend. The cost is {{ usd(10000) }} tied up and the full downside of the stock: a fall to $85 would cost {{ usd(1500) }}. It is not wrong, but it ignores what this Module was about.
      - text: >-
          Buy one December 100 call for {{ usd(cost) }} and keep the rest in cash
        grade: best
        feedback: >-
          This matches the exposure you wanted, 100 shares, and caps your loss at {{ usd(cost) }} however far ACME falls. In exchange, ACME must be above {{ usd(payoff.breakevens(legs)[0]) }} at expiration for you to profit, and the call loses value every day it does not move. Sized like this, a total loss is survivable.
      - text: >-
          Put the {{ usd(10000) }} into December 100 calls: {{ int(n) }} contracts
        grade: poor
        feedback: >-
          That is exposure to {{ int(n * 100) }} shares, {{ int(n) }} times what you normally hold. If ACME is still at $100 at expiration you lose {{ usd(-payoff.pnlAtExpiry(bigLegs, 100)) }}, the whole stake, without the stock having moved against you at all. Even at $103 you would lose {{ usd(-payoff.pnlAtExpiry(bigLegs, 103)) }}.
      - text: >-
          Buy ten December 115 calls at {{ usd(c115) }} because they are cheap
        grade: poor
        feedback: >-
          Ten contracts is 1,000 shares of exposure for {{ usd(c115 * 1000) }}, and every one of those calls is $15 out of the money. ACME has to rise above {{ usd(be115) }}, more than {{ pct((be115 - 100) / 100, 0) }}, in a month just to break even. A "cheap" option is cheap because it usually expires worthless.
  - prompt: >-
      You bought one December 100 call at {{ usd(prem) }}. Twelve days later, on Monday {{ longDate(expiryDate(12)) }}, ACME is at $105, with 18 days left. The call is bid at {{ usd(bid) }}. You like ACME even more now and decide you would rather own 100 shares outright than hold the call. ACME shares cost $105.
    choices:
      - text: >-
          Exercise the call: pay {{ usd(10000) }} and receive 100 shares
        grade: poor
        feedback: >-
          You get the shares, but exercising captures only the $5 of intrinsic value. The call's bid of {{ usd(bid) }} also contains {{ usd(extr) }} a share of extrinsic value, {{ usd(extr * 100) }} a contract, and exercising throws it away.
      - text: >-
          Sell the call to close at {{ usd(bid) }} and buy 100 shares at $105
        grade: best
        feedback: >-
          You collect {{ usd(bid * 100) }} for the call and pay {{ usd(10500) }} for the shares, a net outlay of {{ usd(sellBuyCash) }}. Exercising would have cost {{ usd(10000) }} for the same 100 shares, so selling and buying leaves you {{ usd(10000 - sellBuyCash) }} better off: exactly the extrinsic value that exercise would have discarded. Your total profit on the call trade is {{ signedUsd((bid - prem) * 100) }}.
      - text: >-
          Keep the call and let it be exercised at expiration
        grade: acceptable
        feedback: >-
          This keeps the call's extrinsic value working for you for now, but you do not own the shares you said you want, you are paying time decay every day, and if ACME falls back below $100 by expiration the call expires worthless and you get no shares at all. It is a different trade from the one you decided on.
  - prompt: >-
      Some weeks later, a different trade. You hold one December 105 call that you bought at {{ usd(c105prem) }}. It is expiration day, {{ longDate(expiryDate(30)) }}, 3:45 p.m. Eastern. ACME is at {{ usd(s3) }}. Your account has {{ usd(2000) }} in cash. The call is bid {{ usd(l105.bid) }}, ask {{ usd(l105.ask) }}.
    choices:
      - text: >-
          Do nothing; it will expire
        grade: poor
        feedback: >-
          If ACME closes where it is now, the call will not expire: it is {{ usd(s3 - 105) }} in the money, and the OCC auto-exercises anything a cent or more in the money. On Monday you would own 100 ACME shares bought for {{ usd(10500) }} with {{ usd(2000) }} in the account, which means a margin call, and you would carry the weekend risk of {{ usd(s3 * 100) }} of stock to collect {{ usd((s3 - 105) * 100) }} of intrinsic value.
      - text: >-
          Sell the call to close at {{ usd(l105.bid) }}
        grade: best
        feedback: >-
          You collect {{ usd(l105.bid * 100) }}, most of the {{ usd((s3 - 105) * 100) }} of intrinsic value (the bid sits a little below it), and the position is finished. No shares, no margin call, no weekend risk. Your loss on the trade is {{ usd((c105prem - l105.bid) * 100) }}, the premium you paid less what you recovered.
      - text: >-
          Tell your broker not to exercise it
        grade: acceptable
        feedback: >-
          This avoids buying shares you cannot afford, so it solves the dangerous problem. But the call then expires unexercised and you give up the {{ usd(l105.bid * 100) }} you could have collected by selling it. A do-not-exercise instruction makes sense when the option cannot be sold for anything, not when it has a bid.
wrap: >-
  A call is a right on 100 shares with a deadline. Size it by the shares you want exposure to, so that losing the whole premium is survivable. While the option has time left, sell it rather than exercise it, because the market pays you for its extrinsic value and exercise does not. And never let an in-the-money option reach the close on expiration day by accident: it turns into a stock position, whether or not you can pay for it.
```

```figure payoffs
{ caption: `The four opening choices from the first decision, as small multiples of P&L at expiration with ACME from $85 to $125. Each panel has its own vertical scale, so read the dollar labels, not the heights. The ${int(n)} calls stand out: ACME flat at $100 costs them ${usd(-payoff.pnlAtExpiry(bigLegs, 100), 0)}, nearly the whole ${usd(10000, 0)}. One call never loses more than ${usd(cost, 0)}, and the ten 115 calls lose their whole ${usd(c115 * 1000, 0)} anywhere below $115.`, alt: `Four small payoff charts: 100 shares, a straight line; one December 100 call, losing at most ${usd(cost)}; ${int(n)} December 100 calls, losing ${usd(-payoff.pnlAtExpiry(bigLegs, 100))} at $100; ten December 115 calls, losing ${usd(c115 * 1000)} below $115.`, cols: 2, panels: [
  { title: 'Buy 100 shares', tone: 'ink', legs: sharesLegs, range: [85, 125], notes: [`Costs ${usd(10000, 0)}; no deadline, collects the dividend`, `At $85: ${signedUsd(payoff.pnlAtExpiry(sharesLegs, 85), 0)}`] },
  { title: 'One December 100 call', tone: 'call', legs, range: [85, 125], openTop: true, notes: [`Costs ${usd(cost, 0)}; covers the same 100 shares`, `Worst: ${signedUsd(-cost, 0)}; breaks even at ${usd(payoff.breakevens(legs)[0])}`] },
  { title: `${int(n)} December 100 calls`, tone: 'call', legs: bigLegs, range: [85, 125], openTop: true, notes: [`Costs ${usd(n * cost, 0)}: ${int(n * 100)} shares of exposure`, `ACME flat: ${signedUsd(payoff.pnlAtExpiry(bigLegs, 100), 0)}; at $103: ${signedUsd(payoff.pnlAtExpiry(bigLegs, 103), 0)}`] },
  { title: 'Ten December 115 calls', tone: 'call', legs: otmLegs, range: [85, 125], openTop: true, notes: [`Costs ${usd(c115 * 1000, 0)}: 1,000 shares of exposure`, `Below $115: ${signedUsd(-c115 * 1000, 0)}; breaks even at ${usd(be115)}`] } ] }
```

```figure exchange
{ caption: `The second decision, worked out per contract with ACME at $105 and 18 days left. Each arrow is cash, shares or the call changing hands. Exercising pays the writer ${usd(10000, 0)} for 100 shares and discards the call's ${usd(extr * 100)} of extrinsic value. Selling the call at the ${usd(bid)} bid and buying 100 shares at $105 ends with the same 100 shares for a net ${usd(sellBuyCash)}: ${usd(10000 - sellBuyCash)} less.`, alt: `Exchange diagram. Exercise: you pay the writer ${usd(10000)} and receive 100 shares. Sell and buy: you sell the call to a buyer for ${usd(bid * 100)}, then pay ${usd(10500)} in the market for 100 shares, a net ${usd(sellBuyCash)}.`, left: 'You', right: 'Writer', leftSub: ['long 1', 'Dec 100 call'], rightSub: ['short the call', 'assigned'], repeatTitles: true, rows: [
  { stages: [{ title: 'Exercise the call', flows: [{ dir: 'right', label: `${usd(10000, 0)} (strike)`, kind: 'cash' }, { dir: 'left', label: '100 shares', kind: 'shares' }], foot: [`Net cost of the shares: ${usd(10000, 0)}`, `Extrinsic thrown away: ${usd(extr * 100)}`], footTone: 'loss' }] },
  { stages: [{ title: 'Sell the call at the bid', right: 'Buyer', rightSub: ['pays the bid'], flows: [{ dir: 'right', label: 'Dec 100 call', kind: 'option' }, { dir: 'left', label: `${usd(bid * 100)}`, kind: 'cash' }] }, { title: 'Buy 100 shares at $105', right: 'Market', leftSub: ['call sold'], rightSub: ['sells at $105'], flows: [{ dir: 'right', label: `${usd(10500, 0)}`, kind: 'cash' }, { dir: 'left', label: '100 shares', kind: 'shares' }], foot: [`Net cost of the shares: ${usd(sellBuyCash)}`, `${usd(10000 - sellBuyCash)} cheaper than exercising`], footTone: 'gain' }] } ] }
```

```figure flow
{ caption: `The third decision as three paths from 3:45 p.m. on expiration day. The box on the left is your position and account; each box on the right is one choice and what it leads to. Doing nothing turns the ${usd(s3 - 105)}-in-the-money call into a ${usd(10500, 0)} share purchase against ${usd(2000, 0)} of cash; selling at the bid collects ${usd(l105.bid * 100)} and ends the trade; a do-not-exercise instruction avoids the shares but throws that ${usd(l105.bid * 100)} away.`, alt: `Flowchart: at 3:45 p.m. on expiration day, with ACME at ${usd(s3)} and one December 105 call held, three paths: do nothing and be exercised into a ${usd(10500)} purchase with ${usd(2000)} in cash, a margin call; sell to close for ${usd(l105.bid * 100)}; or file do-not-exercise and receive nothing.`, steps: [{ label: `${md(expiryDate(30))}, 3:45 p.m.`, sub: `ACME ${usd(s3)}; long 1 Dec 105 call; ${usd(2000, 0)} cash` }], branches: [{ label: 'Do nothing: exercised', sub: `owe ${usd(10500, 0)} for 100 shares with ${usd(2000, 0)} cash: margin call`, tone: 'warn' }, { label: `Sell to close at ${usd(l105.bid)}`, sub: `collect ${usd(l105.bid * 100)}; no shares, no weekend risk`, tone: 'accent' }, { label: 'Do-not-exercise instruction', sub: `call expires; the ${usd(l105.bid * 100)} it could fetch is lost`, tone: 'muted' }] }
```
