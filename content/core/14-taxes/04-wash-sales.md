---
title: Wash sales and options
summary: Recognize when buying an option, or rebuying one, turns a loss into a wash sale, and work out where the disallowed loss goes.
---

```calc
const ST = 0.32;
const jan = chain(ACME, { dte: 58 });
const row = (k) => jan.rows.find((r) => r.strike === k);
const sharesSold = 200, buyPx = 120, sellPx = 100;
const lossTotal = (buyPx - sellPx) * sharesSold;
const callPx = row(100).call.ask;
const covered = 100;
const disallowed = (buyPx - sellPx) * covered;
const allowed = lossTotal - disallowed;
const callBasis = callPx * 100 + disallowed;
const callSale = 6.50;
const laterResult = callSale * 100 - callBasis;
const c105 = row(105).call.ask;
const optSale = 1.20, optRebuy = 1.50;
const optLoss = (c105 - optSale) * 100;
const optNewBasis = optRebuy * 100 + optLoss;
const taxShift = allowed * ST;
// figures
const short = (iso) => longDate(iso).replace(/, 20\d\d$/, '');
const callDay = expiryDate(7);
const disallowedFor = (nCalls) => (buyPx - sellPx) * Math.min(nCalls * 100, sharesSold);
```

Selling a losing position before year end to bank the tax loss is a standard practice, called tax-loss harvesting. The [[wash sale]] rule stops you from doing it while keeping the position. For stock traders the rule is familiar: sell at a loss, buy the same stock back within 30 days, and the loss is disallowed. Options widen the rule in both directions. Buying a call can trigger it on a stock loss, and losses on options themselves are covered.

## The rule

:::rule Wash sales (as of 2026)
You cannot deduct a loss from selling or trading stock or securities if, within 30 days before or after the sale (a 61-day window), you:

1. buy substantially identical stock or securities,
2. acquire substantially identical stock or securities in a fully taxable trade,
3. acquire a contract or option to buy substantially identical stock or securities, or
4. acquire substantially identical stock for your IRA or Roth IRA.

It is also a wash sale if your spouse or a corporation you control makes the purchase. The rule covers losses on contracts and options to buy or sell stock or securities, as well as on the stock itself.
:::

```figure timeline
{ caption: `The 61-day window around a loss sale on ${longDate(TODAY)}, the bracket: a purchase of the same stock, or a call on it, from ${longDate('2026-10-19')} to ${longDate('2026-12-18')} washes the loss, in any of your accounts. In the Worked Example below, the call bought a week later, on ${short(callDay)}, is inside the window and washes ${usd(disallowed, 0)} of the ${usd(lossTotal, 0)} loss. ${longDate('2026-12-19')}, day 31, is the first safe day.`, alt: 'Timeline from October 19 to December 19, 2026 with the loss sale in the middle, 30 days on each side marked as the wash-sale window, the call bought a week after the sale inside it, and the first safe day after it.', start: '2026-10-19', end: '2026-12-19', events: [{ date: '2026-10-19', label: '30 days before', tone: 'warn' }, { date: TODAY, label: `Sell 200 ACME: ${signedUsd(-lossTotal, 0)}`, tone: 'loss' }, { date: '2026-12-18', label: '30 days after', tone: 'warn' }, { date: callDay, label: `Buy 1 call: ${usd(disallowed, 0)} washed`, tone: 'call' }, { date: '2026-12-19', label: 'Day 31: safe', tone: 'accent' }], spans: [{ from: '2026-10-19', to: '2026-12-18', label: '61-day window: no buying' }] }
```


Three features of the rule surprise people.

- **The window runs both ways.** Buying first and then selling the older shares at a loss within 30 days is a wash sale just as much as selling first and buying back.
- **A call option counts as a purchase.** Item 3 means you cannot sell ACME at a loss and buy ACME calls within the window to keep the upside.
- **It reaches across accounts and people.** A purchase in your other brokerage account, your spouse's account or your IRA counts.

```figure flow
{ caption: `Whose purchases count, using the Worked Example below: you sell 200 ACME shares at a ${usd(lossTotal, 0)} loss in your taxable account. The left box is the sale; each box on the right is a buyer whose purchase of ACME shares, or a call on ACME, within the 61 days washes the loss. Only the IRA case destroys it; in the others it moves into the replacement's basis.`, alt: 'Flowchart: a loss sale in your taxable account is washed by a purchase within 30 days before or after in the same account, in another account of yours, in your IRA or Roth IRA, where the loss is lost for good, or by your spouse or a corporation you control.', steps: [{ label: 'You sell at a loss', sub: `200 ACME, ${signedUsd(-lossTotal, 0)}, taxable account` }], branches: [{ label: 'Your accounts', sub: 'the same one or any other taxable account', tone: 'warn', edge: 'you buy' }, { label: 'Your IRA or Roth IRA', sub: 'washes it, and the loss is lost for good', tone: 'loss', edge: 'IRA buys' }, { label: 'Your spouse, your company', sub: 'a corporation you control counts too', tone: 'warn', edge: 'related' }] }
```

## Where the disallowed loss goes

A wash sale does not destroy the loss in most cases. It postpones it.

:::rule Basis and holding period after a wash sale (as of 2026)
The disallowed loss is added to the cost of the new stock or securities, which becomes their basis, and the holding period of the shares you sold is added to the holding period of the new ones. If the replacement was bought in an IRA or Roth IRA, the loss is not added to any basis.
:::

The IRA case is the one where the loss is effectively lost for good: it is disallowed now and never added back anywhere.

```figure flow
{ caption: `Where a disallowed loss goes, with the numbers from the Worked Example below. The first two boxes are the loss sale and the part of it the call washes; the boxes on the right are the two places the replacement can sit. In a taxable account the ${usd(disallowed, 0)} rides along in the call's basis and comes back when the call is sold; bought in an IRA, it is lost for good.`, alt: `Flowchart: 200 ACME shares sold at a ${usd(lossTotal, 0)} loss; one call bought within 30 days washes ${usd(disallowed, 0)}; if the call is in a taxable account, its basis becomes ${usd(callBasis)} and the loss returns when it is sold; if it is in an IRA, the ${usd(disallowed, 0)} is lost for good.`, steps: [{ label: 'Sell 200 ACME', sub: `loss ${usd(lossTotal, 0)}` }, { label: '1 call within 30 days', sub: `${usd(disallowed, 0)} disallowed, ${usd(allowed, 0)} allowed` }], branches: [{ label: 'Call in a taxable account', sub: `basis ${usd(callBasis)}; loss returns when sold, old holding period carried over`, tone: 'accent', edge: 'taxable' }, { label: 'Call in your IRA', sub: `${usd(disallowed, 0)} lost for good`, tone: 'loss', edge: 'IRA' }] }
```


:::example Harvesting a stock loss and buying a call
You bought {{ int(sharesSold) }} ACME shares at ${{ int(buyPx) }} in March 2026. On {{ longDate(TODAY) }}, with ACME at ${{ int(sellPx) }}, you sell them all to realize a loss of {{ usd(lossTotal, 0) }}. You still like ACME, so a week later you buy one ACME January 100 call at {{ usd(callPx) }}.

**What is disallowed.** One call is an option to buy 100 shares, so it replaces {{ int(covered) }} of the {{ int(sharesSold) }} shares you sold. The loss on those {{ int(covered) }} shares, {{ usd(disallowed, 0) }}, is disallowed. The loss on the other 100 shares, {{ usd(allowed, 0) }}, is deductible in 2026.

**Where it goes.** The {{ usd(disallowed, 0) }} is added to the call's basis: {{ usd(callPx * 100) }} + {{ usd(disallowed, 0) }} = **{{ usd(callBasis) }}**.

**When it comes back.** In January 2027 you sell the call for {{ usd(callSale) }}, or {{ usd(callSale * 100) }}. Your result is {{ usd(callSale * 100) }} − {{ usd(callBasis) }} = {{ usd(laterResult) }}: the postponed loss reappears on the 2027 return, less the call's own gain. Had you waited 31 days to buy the call, the full {{ usd(lossTotal, 0) }} would have been a 2026 loss.
:::

```figure stack
{ caption: `The example's three steps as bars. Top: the ${usd(lossTotal, 0)} stock loss splits into ${usd(allowed, 0)} deductible in 2026 and ${usd(disallowed, 0)} disallowed. Middle: the disallowed part moves into the call, raising its basis from ${usd(callPx * 100)} to ${usd(callBasis)}. Bottom: when the call is sold in 2027 for ${usd(callSale * 100)}, the rest of that basis is the ${usd(-laterResult)} loss on the 2027 return.`, alt: 'Three stacked bars: the stock loss split into a deductible part and a disallowed part; the call’s basis made of its price plus the disallowed loss; the same basis split into the 2027 sale proceeds and the 2027 loss.', labelWidth: 130, bars: [{ label: 'Stock loss, 2026', parts: [{ label: 'Deductible 2026', value: allowed, tone: 'accent' }, { label: 'Disallowed', value: disallowed, tone: 'warn' }], total: usd(lossTotal, 0) }, { label: 'Call’s basis', parts: [{ label: 'Price', value: callPx * 100, tone: 'call' }, { label: 'Added loss', value: disallowed, tone: 'warn' }], total: usd(callBasis, 0) }, { label: 'Call sold, 2027', parts: [{ label: 'Proceeds', value: callSale * 100, tone: 'muted' }, { label: 'Loss in 2027', value: -laterResult, tone: 'loss' }], total: usd(callBasis, 0) }] }
```


When the replacement is smaller than the sale, as here, only the matched part of the loss is disallowed. When it is larger (three calls against 200 shares sold), the whole loss is disallowed and allocated to the replacement contracts in the order you bought them.

```figure compare
{ caption: `How much of the ${usd(lossTotal, 0)} loss on 200 shares is disallowed, by the number of ACME calls bought in the window: ${usd(disallowedFor(1), 0)} for one call, all of it from two calls on.`, alt: 'Bars of the disallowed loss for one, two and three calls: half the loss for one call, the whole loss for two or three.', fmt: 'usd0', series: [{ name: 'Disallowed loss', tone: 'warn' }], groups: [1, 2, 3].map((k) => ({ label: `${k} call${k > 1 ? 's' : ''} (${k * 100} shares)`, values: [disallowedFor(k)] })) }
```


## Losses on options themselves

The same rule applies when the losing position is an option.

:::example Selling a losing call and buying it back
You bought one ACME January 105 call at {{ usd(c105) }}. On December 1, ACME has fallen and you sell the call at {{ usd(optSale) }}, a loss of {{ usd(optLoss) }}. On December 10 you buy the same January 105 call back at {{ usd(optRebuy) }}.

The {{ usd(optLoss) }} loss is disallowed, and the new call's basis is {{ usd(optRebuy * 100) }} + {{ usd(optLoss) }} = **{{ usd(optNewBasis) }}**. If it expires worthless in January, the whole {{ usd(optNewBasis) }} becomes a loss then, in 2027.
:::

```figure timeline
{ caption: `Selling the call on December 1 and rebuying it on December 10, nine days later and inside the 30-day window, moves the ${usd(optLoss)} loss out of 2026. Added to the new call's ${usd(optRebuy * 100)} cost, it makes a basis of ${usd(optNewBasis)}, which returns as a ${usd(optNewBasis)} loss if the call expires on ${short(expiryDate(58))}, in 2027.`, alt: 'Timeline from December 1, 2026 to January 15, 2027: sell the call at a loss, rebuy it nine days later inside the window, and the expiration where the postponed loss is taken.', start: '2026-12-01', end: expiryDate(58), events: [{ date: '2026-12-01', label: `Sell at ${usd(optSale)}: ${signedUsd(-optLoss, 0)}`, tone: 'loss' }, { date: '2026-12-10', label: `Rebuy at ${usd(optRebuy)}: washed`, tone: 'warn' }, { date: '2026-12-31', label: 'Year end: no 2026 loss', tone: 'muted' }, { date: expiryDate(58), label: `Expires: ${signedUsd(-optNewBasis, 0)} in 2027`, tone: 'ink' }] }
```


## What counts as substantially identical

:::rule Substantially identical (as of 2026)
Whether stock or securities are substantially identical depends on all the facts and circumstances. Ordinarily, stocks or securities of one corporation are not considered substantially identical to those of another corporation.
:::

For options, the IRS has not published a test for when two options on the same stock with different strikes or expirations are substantially identical to each other. Rebuying the identical contract (same underlying, type, strike and expiration) is clearly a wash sale. A call on the same stock at a nearby strike or in the next month is a gray area, and conservative traders treat it as one. Calls on a *different* company, even a close competitor, ordinarily do not trigger the rule.

```figure ladder
{ caption: 'What a trader might buy back after selling an ACME January 105 call at a loss, from safest to clearly washed. Only the identical contract is settled law; the middle is a gray area.', alt: 'A scale with three zones: a competitor’s call ordinarily does not trigger the rule, a nearby ACME strike or month is a gray area, and the same ACME contract is a wash sale.', min: 0, max: 3, points: [{ x: 0.5, label: 'Competitor call', tone: 'ink', hideValue: true }, { x: 1.5, label: 'ACME Jan 110 or Feb 105', tone: 'ink', hideValue: true }, { x: 2.5, label: 'ACME Jan 105 again', tone: 'ink', hideValue: true }], zones: [{ from: 0, to: 1, label: 'Ordinarily not', tone: 'accent' }, { from: 1, to: 2, label: 'Gray area', tone: 'neutral' }, { from: 2, to: 3, label: 'Wash sale', tone: 'warn' }] }
```


Writing puts is a related gray area. Writing a put is not buying an option, but the IRS has ruled (Revenue Ruling 85-87) that writing a put so deep in the money that there is no substantial likelihood it will go unexercised is in substance a contract to acquire the stock, so it can trigger a wash sale on a recent stock loss. Writing an out-of-the-money put is not addressed by that ruling.

:::warning Your 1099-B will not catch most of this
Brokers are required to report a wash sale on Form 1099-B (box 1g) only when the sale and the purchase are of the same security, identified by the same CUSIP number, in the same account. A call bought after a stock sale, a purchase in another account or in an IRA, or your spouse's purchase will usually not be reported. You are still required to apply the rule; report the adjustment on Form 8949 with code "W" and the disallowed loss in column (g).
:::

:::rule Reporting a wash sale yourself (as of 2026)
You cannot deduct a loss from a wash sale even if it is not reported on Form 1099-B. Report the sale on Form 8949 with code "W" in column (f) and the disallowed loss as a positive number in column (g).
:::

```figure flow
{ caption: `What is reported where. The left box is a purchase that washes a loss; the right boxes are who reports it. Only a same-CUSIP repurchase in the same account reaches the 1099-B. Everything else, including the call bought after the ACME shares were sold in this Lesson's example, is yours to enter on Form 8949: code W in column (f) and the ${usd(disallowed, 0)} as a positive number in column (g).`, alt: `Flowchart: a purchase that washes a loss forks two ways: same security and same account, reported by the broker in box 1g of Form 1099-B; a call after a stock sale, another account, an IRA or a spouse's purchase, not reported, so you enter code W and the disallowed ${usd(disallowed, 0)} on Form 8949.`, steps: [{ label: 'A purchase washes a loss', sub: 'within 30 days, before or after' }], branches: [{ label: 'Broker reports it', sub: 'same CUSIP, same account: Form 1099-B box 1g', tone: 'ink', edge: 'same security' }, { label: 'You report it', sub: `a call after a stock sale, another account, an IRA or a spouse: Form 8949, code W, ${usd(disallowed, 0)} in (g)`, tone: 'warn', edge: 'anything else' }] }
```

## Harvesting losses without a wash sale

The ways around the rule all follow from its text.

- **Wait.** Repurchase on day 31 or later, accepting the market risk of being out for a month.
- **Replace with something not substantially identical.** A different company in the same industry, or a broad index fund, keeps market exposure without repurchasing the same stock.
- **Watch both sides of the window.** Check that you did not buy shares or calls in the 30 days *before* the sale, including dividend reinvestment and purchases in other accounts.
- **Year end.** A loss realized in late December and "washed" by a purchase in early January moves the loss into the next year at best. In this Lesson's first example, waiting would have kept {{ usd(disallowed, 0) }} of loss in 2026; at the assumed {{ pct(ST, 0) }} rate, that is {{ usd(disallowed * ST) }} of 2026 tax postponed.

```figure compare
{ caption: `The first example two ways, on the 2026 return at the assumed ${pct(ST, 0)} rate. Teal is the loss deductible in 2026; amber is the 2026 tax it saves. Buying the call a week after the sale leaves ${usd(allowed, 0)} deductible, saving ${usd(allowed * ST)}; waiting until day 31 keeps the whole ${usd(lossTotal, 0)}, saving ${usd(lossTotal * ST)}. The ${usd(disallowed * ST)} difference is postponed, not lost, but only if the replacement is not in an IRA.`, alt: 'Grouped bars for buying the call a week later and for waiting 31 days: the deductible loss and the tax saved in 2026, both twice as large when you wait.', fmt: 'usd0', series: [{ name: 'Loss deductible in 2026', tone: 'accent' }, { name: '2026 tax saved', tone: 'warn' }], groups: [{ label: 'Buy the call a week later', values: [allowed, allowed * ST] }, { label: 'Wait 31 days, then buy', values: [lossTotal, lossTotal * ST] }] }
```

:::key
A loss on stock or an option is disallowed if you buy substantially identical stock or securities, or an option to buy them, within 30 days before or after the sale, in any of your accounts, your spouse's, or your IRA. The disallowed loss moves into the replacement's basis and comes back when that is sold, except in an IRA, where it is lost. Brokers report only same-security, same-account wash sales; the rest are yours to find.
:::

```quiz
- q: >-
    You sell 200 ACME shares at a {{ usd(lossTotal, 0) }} loss and, 10 days later, buy two ACME January 100 calls. How much of the loss is disallowed?
  choices:
    - >-
      None: calls are not shares
    - >-
      {{ usd(disallowed, 0) }}, the loss on 100 shares
    - >-
      All {{ usd(lossTotal, 0) }}
  answer: 2
  explain: >-
    Each call is an option to buy 100 shares, so two calls replace all 200 shares sold within the window, and the whole loss is disallowed. With one call, only the loss on 100 shares would be. Options to buy substantially identical stock are explicitly covered by the rule.
- q: >-
    After the wash sale in this Lesson's example, what is the basis of the January 100 call bought for {{ usd(callPx) }}?
  choices:
    - >-
      {{ usd(callPx * 100) }}
    - >-
      {{ usd(callBasis) }}
    - >-
      {{ usd(callPx * 100 + lossTotal) }}
  answer: 1
  explain: >-
    The disallowed {{ usd(disallowed, 0) }} (the loss on the 100 shares the call replaced) is added to the call's cost of {{ usd(callPx * 100) }}. Adding the full {{ usd(lossTotal, 0) }} would count the deductible half twice. Leaving the basis at cost would lose the postponed loss altogether.
- q: >-
    You sell ACME at a loss in your taxable account and buy ACME the next day in your IRA. What happens to the loss?
  choices:
    - >-
      It is disallowed, and it is not added to any basis
    - >-
      Nothing: the IRA is a separate account
    - >-
      It is disallowed and added to the basis of the IRA shares
  answer: 0
  explain: >-
    A purchase for your IRA within the window is a wash sale, and the basis adjustment does not apply to it, so the loss is effectively lost. The rule looks at all your purchases, not one account. Your broker will almost certainly not report this one.
- q: >-
    Which of these, done within 30 days after selling ACME shares at a loss, is least likely to create a wash sale?
  choices:
    - >-
      Buying ACME calls in another brokerage account
    - >-
      Buying shares of a different company in the same industry
    - >-
      Writing a deep in-the-money ACME put that is almost certain to be exercised
  answer: 1
  explain: >-
    Ordinarily, stock of one corporation is not substantially identical to stock of another, so a competitor's shares do not trigger the rule. Calls on ACME are options to acquire the same stock, in any of your accounts. A deep in-the-money put you write has been treated by the IRS as, in substance, a contract to acquire the stock.
```
