---
title: Taxes when you write options
summary: Work out the tax result when an option you wrote expires, is bought back, or is assigned, and see how assignment folds the premium into the stock trade.
---

```calc
const ST = 0.32, LT = 0.15;
const jan = chain(ACME, { dte: 58 });
const mar = chain(ACME, { dte: 121 });
const row = (c, k) => c.rows.find((r) => r.strike === k);
const marCall = row(mar, 110).call.bid;
const nMar = 2;
const marPrem = marCall * 100 * nMar;
const ccPrem = row(jan, 105).call.bid;
const ccBasis = 70;
const ccRealized = 105 + ccPrem;
const ccGain = (ccRealized - ccBasis) * 100;
const btc = 7.20;
const btcLoss = (btc - ccPrem) * 100;
const spPrem = row(jan, 95).put.bid;
const spBasis = 95 - spPrem;
const sellLater = 99;
const spGain = (sellLater - spBasis) * 100;
const leapsW = chain(ACME, { dte: 394 }).rows.find((r) => r.strike === 130).call.bid;
const short = (iso) => longDate(iso).replace(/, 20\d\d$/, '');
const unrealized112 = (112 - ccBasis) * 100;
const wheelCall = Number(bs.price({ S: 90, K: 95, T: 30 / 365, r: RATE, q: ACME.q, sigma: ACME.iv, type: 'call' }).toFixed(2));
const wheelGain = (95 + wheelCall - spBasis) * 100;
const ccLegs = [
  { kind: 'stock', qty: 100, price: 100 },
  { kind: 'call', qty: -1, strike: 105, premium: ccPrem, dte: 58, iv: row(jan, 105).call.iv },
];
```

Writing an option reverses the cash flow of buying one: you receive the premium first and find out later what it cost you. The tax rules follow the same logic. Nothing is taxed when you receive the premium; the result is settled when the obligation ends. And two of the ways it can end (expiration and buying back) always produce *short-term* results, however long the position was open.

```figure flow
{ caption: `The three ways a written option ends, and what each puts on your return, with this Lesson's examples. The left box is the option you wrote, its premium held in suspense; each box on the right is one ending. Expiring and buying back are short-term gains or losses on the option however long it was open; assignment produces no option result, because the premium joins the stock trade.`, alt: `Flowchart: a written option ends one of three ways. Expired: the premium is a short-term gain, such as ${usd(marPrem)} on two March 110 calls. Bought back: premium minus cost is a short-term gain or loss, such as a ${usd(btcLoss)} loss on the January 105 call. Assigned: no option gain or loss; the premium raises the sale price of called-away stock or lowers the basis of stock put to you.`, steps: [{ label: 'You wrote an option', sub: 'premium received, not yet income' }], branches: [{ label: 'Expires', sub: `premium is a short-term gain, e.g. ${signedUsd(marPrem, 0)}`, tone: 'accent', edge: 'expire' }, { label: 'Bought back', sub: `short-term gain or loss, e.g. ${signedUsd(-btcLoss, 0)}`, tone: 'warn', edge: 'buy back' }, { label: 'Assigned', sub: 'no option result; premium joins the stock trade', tone: 'ink', edge: 'assigned' }] }
```

## The premium is not income yet

:::rule Writing a put or call (as of 2026)
If you write (sell to open) a put or call, the premium you receive is not included in income when you receive it. It is held, for tax purposes, in suspense until your obligation expires, you buy or sell the stock because the option is exercised, or you close the position with an offsetting purchase.
:::

:::example Cash this year, income next year
On {{ longDate(TODAY) }} you write {{ int(nMar) }} ACME March 110 calls at {{ usd(marCall) }}, collecting {{ usd(marPrem) }}. The cash is in your account in 2026.

If the calls expire worthless on {{ longDate(expiryDate(121)) }}, the {{ usd(marPrem) }} is a short-term capital gain on your **2027** return. Nothing about this position appears on your 2026 return, even though you had the money all along.
:::

```figure timeline
{ caption: `The cash arrives on ${longDate(TODAY)}, but the ${usd(marPrem)} only becomes a short-term gain when the March calls expire on ${longDate(expiryDate(121))}, on the 2027 return.`, alt: 'Timeline from November 18, 2026 to March 19, 2027 split into the 2026 and 2027 tax years: premium received in 2026, gain recognized at expiration in 2027.', start: TODAY, end: expiryDate(121), events: [{ date: TODAY, label: 'Write calls: cash in', tone: 'call' }, { date: '2026-12-31', label: 'Nothing on the 2026 return', tone: 'muted' }, { date: expiryDate(121), label: 'Expire: gain recognized', tone: 'accent' }], spans: [{ from: TODAY, to: '2026-12-31', label: '2026' }, { from: '2027-01-01', to: expiryDate(121), label: '2027 tax year' }] }
```


## Expiring and buying back

:::rule When a written option expires or is bought back (as of 2026)
If an option you wrote expires, the premium you received is a short-term capital gain. If you buy it back (buy to close), the difference between the premium received and the amount paid is a short-term capital gain or loss. Both are short-term regardless of how long the option was open.
:::

The "regardless of how long" part matters for anyone who writes long-dated options. If you write an ACME December 2027 130 call for {{ usd(leapsW) }} and it expires worthless 394 days later, the {{ usd(leapsW * 100) }} is still a short-term gain. A writer never gets long-term treatment on the option itself.

```figure timeline
{ caption: `The December 2027 130 call written on ${longDate(TODAY)}: a holder would cross into long-term after one year, but the writer's ${usd(leapsW * 100)} at expiration, 394 days later, is still a short-term gain.`, alt: 'Timeline from November 18, 2026 to December 17, 2027 with the one-year mark and the expiration after it, where the writer’s gain is still short-term.', start: TODAY, end: expiryDate(394), events: [{ date: TODAY, label: 'Write the call', tone: 'call' }, { date: '2027-11-19', label: 'A holder would be long-term', tone: 'muted' }, { date: expiryDate(394), label: 'Expires: short-term gain', tone: 'warn' }], spans: [{ from: TODAY, to: expiryDate(394), label: 'Open 394 days: always short-term for the writer' }] }
```


## Assignment folds the premium into the stock trade

When a written option is assigned, there is no separate option gain or loss. The premium becomes part of the stock transaction.

:::rule Assignment on a call you wrote (as of 2026)
If a call you wrote is exercised and you sell the stock, add the premium you received to the amount realized on the sale. The gain or loss is short-term or long-term according to how long you held the *stock*.
:::

```figure exchange
{ caption: `A covered call that is assigned, using the example below: the ${usd(ccPrem * 100)} premium received in 2026 and the $10,500 from the shares are one sale, for ${usd(ccRealized)} a share.`, alt: `Exchange diagram between you and the call holder: first you hand over the call and receive ${usd(ccPrem * 100, 0)}; on assignment you deliver 100 shares and receive $10,500, one sale at ${usd(ccRealized)} a share with a ${usd(ccGain)} long-term gain.`, left: 'You', right: 'Call holder', leftSub: ['writer', 'owns 100 shares'], rightSub: ['long the call'], rows: [{ stages: [{ title: 'Write the call', flows: [{ dir: 'right', label: 'January 105 call', kind: 'option' }, { dir: 'left', label: `Premium ${usd(ccPrem * 100, 0)}`, kind: 'cash' }], foot: ['Not income yet: the premium waits'] }, { title: 'Assigned at $105', flows: [{ dir: 'right', label: '100 shares', kind: 'shares' }, { dir: 'left', label: 'Strike $10,500', kind: 'cash' }], foot: [`One sale at ${usd(ccRealized)} a share: ${usd(ccGain)} long-term`], footTone: 'gain' }] }] }
```


:::example A covered call assigned
You bought 100 ACME shares at ${{ int(ccBasis) }} in 2023. On {{ longDate(TODAY) }}, with ACME at $100, you write one ACME January 105 call at {{ usd(ccPrem) }}, a [[covered call]]. At January expiration ACME is at $112 and you are assigned: your shares are sold at $105.

Amount realized: $105 + {{ usd(ccPrem) }} = {{ usd(ccRealized) }} a share. Gain: ({{ usd(ccRealized) }} − {{ usd(ccBasis) }}) × 100 = **{{ usd(ccGain) }}**, all of it long-term, because the shares were held for years. At the assumed {{ pct(LT, 0) }} rate, tax {{ usd(ccGain * LT) }}.

Suppose instead you had bought the call back just before expiration at {{ usd(btc) }} to keep the shares. You would have a **short-term** loss of ({{ usd(btc) }} − {{ usd(ccPrem) }}) × 100 = {{ usd(btcLoss) }}, and the stock's gain would stay unrealized. Same position, very different tax results: assignment converts the premium into part of a long-term gain; a buy-back produces a short-term loss now.
:::

```figure compare
{ withTool: true, caption: `Same covered call, two endings, with ACME at $112. Teal is what is realized this time and taxed; grey is gain left unrealized in the shares. Assigned: one long-term gain of ${usd(ccGain)}, premium included, and nothing left over. Bought back at ${usd(btc)}: a ${usd(btcLoss)} short-term loss now, while the shares keep an unrealized ${usd(unrealized112)} gain to be taxed whenever they are sold.`, alt: 'Grouped bars for the two endings: assigned, a large realized long-term gain and nothing unrealized; bought back, a realized short-term loss and a large unrealized gain still in the shares.', fmt: 'signed', series: [{ name: 'Realized now', tone: 'accent' }, { name: 'Unrealized in the shares', tone: 'muted' }], groups: [{ label: 'Assigned: long-term', values: [ccGain, 0] }, { label: 'Bought back: short-term', values: [-btcLoss, unrealized112] }] }
```


```tool position-builder
{ title: 'Covered call: 100 ACME shares and a short January 105 call', legs: ccLegs, range: [85, 120] }
```

Covered calls interact with the stock's holding period in one more way. If the call is written in the money, it can suspend the stock's holding period, and if it does not meet the conditions of a *qualified* covered call, the position falls under the straddle rules. The [straddles Lesson](#core-14-straddles) explains both.

:::rule Assignment on a put you wrote (as of 2026)
If a put you wrote is exercised and you buy the stock, reduce your basis in the stock by the premium you received. Your holding period for the stock begins when you buy it, not when you wrote the put.
:::

```figure exchange
{ caption: `A cash-secured put that is assigned, using the example below. You collect the ${usd(spPrem * 100)} premium when you write the put; on assignment you pay the $9,500 strike and receive 100 shares. The premium never becomes income on its own: it lowers the shares' basis to ${usd(spBasis)} a share.`, alt: `Exchange diagram between you and the put holder: first you hand over the put and receive ${usd(spPrem * 100, 0)}; on assignment you pay $9,500 and receive 100 shares, basis ${usd(spBasis * 100)}.`, left: 'You', right: 'Put holder', leftSub: ['writer', 'cash set aside'], rightSub: ['long the put'], repeatTitles: true, rows: [
  { stages: [{ title: `${short(TODAY)}: write the January 95 put`, flows: [{ dir: 'right', label: 'January 95 put', kind: 'option' }, { dir: 'left', label: `premium ${usd(spPrem * 100, 0)}`, kind: 'cash' }], foot: ['Not income yet: the premium waits'] }] },
  { stages: [{ title: `${short(expiryDate(58))}: assigned, ACME at $90`, flows: [{ dir: 'left', label: '100 shares', kind: 'shares' }, { dir: 'right', label: `strike ${usd(95 * 100, 0)}`, kind: 'cash' }], foot: [`Share basis ${usd(95 * 100, 0)} − ${usd(spPrem * 100)} = ${usd(spBasis * 100)}; holding period starts`], footTone: 'accent' }] } ] }
```

:::example A cash-secured put assigned
On {{ longDate(TODAY) }} you write one ACME January 95 put at {{ usd(spPrem) }}, a [[cash-secured put]]. In January ACME is at $90 and you are assigned: you buy 100 shares at $95.

Your basis is $95 − {{ usd(spPrem) }} = **{{ usd(spBasis) }}** a share. The put produces no gain or loss of its own. The shares' holding period starts with the purchase in January 2027. If ACME recovers and you sell the shares in May 2027 at ${{ int(sellLater) }}, the gain is ({{ usd(sellLater) }} − {{ usd(spBasis) }}) × 100 = {{ usd(spGain) }}, short-term.
:::

```figure timeline
{ caption: `The put's weeks do not count. The bracket is the time the shares are held, from assignment on ${longDate(expiryDate(58))} (basis ${usd(spBasis)}) to the May sale; their count starts the next day, so the sale at $${int(sellLater)} gives a short-term gain of ${usd(spGain)}. Long-term treatment would need a sale after ${short(expiryDate(58))}, 2028.`, alt: 'Timeline from November 18, 2026 to May 2027: write the put, assignment in January when the holding period starts, and a sale in May that is short-term.', start: TODAY, end: '2027-05-14', events: [{ date: TODAY, label: `Write the put: +${usd(spPrem * 100, 0)}`, tone: 'put' }, { date: expiryDate(58), label: `Assigned: basis ${usd(spBasis)}`, tone: 'accent' }, { date: '2027-01-16', label: 'Count starts', tone: 'muted' }, { date: '2027-05-14', label: `Sell at $${int(sellLater)}: +${usd(spGain, 0)} short-term`, tone: 'warn' }], spans: [{ from: expiryDate(58), to: '2027-05-14', label: 'Shares held: under a year' }] }
```


Traders who run [[the wheel]] (selling puts, taking assignment, then selling calls on the shares) go through both of these rules in a cycle. The premiums are never taxed on their own as long as each option ends in assignment; they adjust the stock's basis and sale price, and the whole result is taxed when the shares are sold. Options that expire or are bought back along the way are separate short-term gains and losses. For example, after the put assignment above (basis {{ usd(spBasis) }}), a 30-day ACME 95 call written for {{ usd(wheelCall) }} with ACME at $90 and then assigned makes one sale at {{ usd(95 + wheelCall) }}: a single short-term gain of {{ usd(wheelGain) }}, which is exactly the two premiums.

```figure flow
{ caption: `One turn of the wheel for tax purposes, with the numbers from the example above. Each box is one step, in order. As long as each option ends in assignment, its premium only adjusts the stock trade, and the whole cycle is taxed once, when the shares are sold: ${usd(wheelGain)}, the two premiums, short-term because the shares were held under a year.`, alt: `Flowchart: write the January 95 put for ${usd(spPrem * 100)}; assigned at $95, basis ${usd(spBasis)}; write a 95 call for ${usd(wheelCall * 100)}; assigned at $95, sale price ${usd(95 + wheelCall)}; one short-term gain of ${usd(wheelGain)}.`, steps: [{ label: 'Write a 95 put', sub: `collect ${usd(spPrem * 100, 0)}; no tax yet`, tone: 'put' }, { label: 'Assigned at $95', sub: `basis $95 − ${usd(spPrem)} = ${usd(spBasis)}` }, { label: 'Write a 95 call', sub: `collect ${usd(wheelCall * 100, 0)}; no tax yet`, tone: 'call' }, { label: 'Assigned at $95', sub: `sale price $95 + ${usd(wheelCall)} = ${usd(95 + wheelCall)}` }, { label: 'One taxable sale', sub: `${usd(95 + wheelCall)} − ${usd(spBasis)} = ${usd(wheelGain / 100)} a share`, tone: 'accent' }, { label: 'On the return', sub: `${usd(wheelGain)} short-term gain: both premiums`, tone: 'accent' }], perRow: 3 }
```


## Checking the broker's numbers

When an option you wrote is assigned, the broker should fold the premium into the stock's basis (put) or sale proceeds (call) on your Form 1099-B. It does not always do so.

:::rule Premium missing from the reported proceeds (as of 2026)
If a call you wrote was exercised and the premium you received is not reflected in the sale price shown on Form 1099-B, report the sale on Form 8949 with the premium entered as a positive adjustment in column (g) and code "E" in column (f).
:::

Check every assignment on your statement: if the premium is missing, the reported gain is too small (call) or the basis too high (put), and the corresponding premium may also appear nowhere else.

```figure flow
{ caption: `What is reported where when the premium is missing, on the assigned covered call. Each box is one form, in the order you fill them. The 1099-B shows proceeds of ${usd(105 * 100, 0)} and a ${usd((105 - ccBasis) * 100)} gain; on Form 8949 you add the ${usd(ccPrem * 100)} premium in column (g) with code E; Schedule D then carries the correct ${usd(ccGain)} long-term gain.`, alt: `Flowchart: Form 1099-B from the broker shows proceeds ${usd(105 * 100, 0)}, basis ${usd(ccBasis * 100, 0)}, gain ${usd((105 - ccBasis) * 100)}; Form 8949 adds ${usd(ccPrem * 100)} in column (g) with code E in column (f); Schedule D shows the ${usd(ccGain)} long-term gain.`, steps: [{ label: 'Form 1099-B', sub: `from the broker: proceeds ${usd(105 * 100, 0)}, basis ${usd(ccBasis * 100, 0)}, gain ${usd((105 - ccBasis) * 100, 0)}`, tone: 'warn' }, { label: 'Form 8949', sub: `code E in (f); +${usd(ccPrem * 100)} in (g)` }, { label: 'Schedule D', sub: `long-term gain ${usd(ccGain)}`, tone: 'accent' }], edges: ['you fix', 'totals'], perRow: 3 }
```


:::key
Premium you receive is not taxed when you get it. If the option expires, it is a short-term gain; if you buy it back, the difference is a short-term gain or loss; either way short-term, however long the option was open. If you are assigned, the premium becomes part of the stock trade: it raises the sale price of stock called away and lowers the basis of stock put to you, and the stock's own holding period decides the character.
:::

```quiz
- q: >-
    You write an ACME December 2027 130 call for {{ usd(leapsW) }} on {{ longDate(TODAY) }}, and it expires worthless 394 days later. How is the {{ usd(leapsW * 100) }} taxed?
  choices:
    - >-
      As a long-term capital gain, since the position was open more than a year
    - >-
      As a short-term capital gain, in the year it expires
    - >-
      As ordinary income in 2026, when you received it
  answer: 1
  explain: >-
    Premium on a written option that expires is short-term capital gain regardless of how long the option was open, recognized when the option expires (here in 2027). The long-term rules apply to holders, not writers. It is not taxed when received.
- q: >-
    Your covered call on long-held ACME shares (basis ${{ int(ccBasis) }}) is assigned at $105. You received {{ usd(ccPrem) }} for the call. What is your gain per share, and its character?
  choices:
    - >-
      $35.00 long-term on the shares and {{ usd(ccPrem) }} short-term on the call
    - >-
      {{ usd(ccRealized - ccBasis) }} long-term
    - >-
      {{ usd(ccRealized - ccBasis) }} short-term, because the call was open less than a year
  answer: 1
  explain: >-
    On assignment, the premium is added to the amount realized: $105 + {{ usd(ccPrem) }} = {{ usd(ccRealized) }}, minus the {{ usd(ccBasis) }} basis, gives {{ usd(ccRealized - ccBasis) }} a share. The character follows the stock's holding period, years in this case, so it is all long-term. The call does not produce a separate short-term gain when assigned.
- q: >-
    A put you wrote for {{ usd(spPrem) }} is assigned at $95. What basis do the shares have, and when does their holding period start?
  choices:
    - >-
      {{ usd(spBasis) }}, starting when you buy the shares on assignment
    - >-
      $95.00, starting when you wrote the put
    - >-
      {{ usd(spBasis) }}, starting when you wrote the put
  answer: 0
  explain: >-
    The premium reduces the basis to $95 − {{ usd(spPrem) }} = {{ usd(spBasis) }}. The holding period begins when you actually buy the stock, not when you wrote the put; the weeks the put was open do not count toward long-term treatment.
- q: >-
    Instead of letting your in-the-money covered call be assigned, you buy it back for {{ usd(btc) }} after writing it for {{ usd(ccPrem) }}. What does that produce this year?
  choices:
    - >-
      A short-term capital loss of {{ usd(btcLoss) }} on the call, with the stock's gain still unrealized
    - >-
      A long-term loss, because the stock has been held for years
    - >-
      Nothing until you sell the stock
  answer: 0
  explain: >-
    Buying back a written option is a closing transaction, and its result is always short-term: ({{ usd(btc) }} − {{ usd(ccPrem) }}) × 100 = {{ usd(btcLoss) }}. The stock's holding period does not change the character of the option loss here. (If the call had been written in the money, a special rule can make such a loss long-term; that is covered under qualified covered calls.)
```
