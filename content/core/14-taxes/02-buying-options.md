---
title: Taxes when you buy options
summary: Work out the tax result of every way a long option can end (sold, expired, or exercised) and how exercise moves the premium into the stock's basis or sale price.
---

```calc
const ST = 0.32, LT = 0.15;
const jan = chain(ACME, { dte: 58 });
const row = (k) => jan.rows.find((r) => r.strike === k);
const putAsk = row(95).put.ask;
const nPut = 3;
const expLoss = putAsk * 100 * nPut;
const callAsk = row(95).call.ask;
const callBasis = 95 + callAsk;
const stockSale = 112;
const gainStock = (stockSale - callBasis) * 100;
const gainIfSold = (110 - 95 - callAsk) * 100;
const oldBasis = 70;
const amtRealized = 95 - putAsk;
const putGain = (amtRealized - oldBasis) * 100;
const putTax = putGain * LT;
const short = (iso) => longDate(iso).replace(/, 20\d\d$/, '');
const exDate = expiryDate(58);
const sharesSaleDate = '2027-03-15';
const ltDate = '2028-01-16';
const callLegs = [{ kind: 'call', qty: 1, strike: 95, premium: callAsk, dte: 58, iv: row(95).call.iv }];
```

A long option can end in three ways: you sell it, it expires, or you exercise it. Each has its own tax treatment, and one of them (exercise) does not produce a gain or loss at all at the time it happens. This Lesson works through all three for calls and puts. Everything here assumes a taxable account and the illustrative rates from [the first Lesson](#core-14-tax-basics): {{ pct(ST, 0) }} short-term and {{ pct(LT, 0) }} long-term.

```figure flow
{ caption: `The three ways a long option ends, and what each puts on your return, with this Lesson's examples. The left box is the option you bought; each box on the right is one ending. Selling and expiring produce a capital gain or loss on the option itself; exercise produces nothing at the time, because the premium moves into the stock trade.`, alt: `Flowchart: a long option ends one of three ways. Sold: gain or loss by the option's holding period, such as ${usd(gainIfSold)} on the January 95 call. Expired: a capital loss dated the expiration day, such as ${usd(expLoss)} on three January 95 puts in 2027. Exercised: no gain or loss now; the premium goes into the stock's basis or sale price.`, steps: [{ label: 'You bought an option', sub: 'the premium is your basis' }], branches: [{ label: 'Sold', sub: `gain or loss now, e.g. ${signedUsd(gainIfSold, 0)} on the 95 call`, tone: 'accent', edge: 'sell' }, { label: 'Expired', sub: `loss dated the expiry day, e.g. ${signedUsd(-expLoss, 0)} in 2027`, tone: 'loss', edge: 'expire' }, { label: 'Exercised', sub: 'nothing now; premium moves into the stock trade', tone: 'ink', edge: 'exercise' }] }
```

## The premium is your basis

:::rule Buying a put or call (as of 2026)
The premium you pay for an option, plus commissions, is a capital expenditure. It is not deductible when you pay it; it is your basis in the option.
:::

Nothing is reported when you buy. The tax result appears when the position ends.

## Selling and expiring

:::rule Closing or letting a long option expire (as of 2026)
If you sell an option you hold, the difference between its cost and what you receive is a capital gain or loss, short-term or long-term according to how long you held the option. If the option expires, its cost is a capital loss, treated as if you sold the option on the expiration date; the holding period ends on that date.
:::

The expiration rule has a timing consequence that surprises people at year end: an option that is obviously worthless in December but expires in January produces its loss in January, in the next tax year.

:::example A put that expires worthless
On {{ longDate(TODAY) }} you buy {{ int(nPut) }} ACME January 95 puts at {{ usd(putAsk) }}, for {{ usd(expLoss) }}. ACME stays above $95 and the puts expire worthless on {{ longDate(expiryDate(58)) }}.

You have a short-term capital loss of **{{ usd(expLoss) }}**, dated {{ longDate(expiryDate(58)) }}, so it belongs on your **2027** return, even though you paid the premium in 2026. If you want the loss in 2026, you have to sell the puts no later than December 31 (the trade date is what counts), for whatever small amount they still fetch.
:::

```figure timeline
{ caption: `The two brackets are the 2026 and 2027 tax years. The ${int(nPut)} puts are paid for on ${short(TODAY)}, in 2026, but expire on ${longDate(expiryDate(58))}, so the ${usd(expLoss)} loss is dated in 2027. To take it in 2026 instead, sell them with a trade date no later than December 31.`, alt: 'Timeline from November 18, 2026 to January 15, 2027, split into the 2026 and 2027 tax years: buy the puts, the last trade date of 2026, and the expiration that dates the loss in 2027.', start: TODAY, end: expiryDate(58), events: [{ date: TODAY, label: `Buy ${int(nPut)} puts: ${usd(expLoss, 0)}`, tone: 'put' }, { date: '2026-12-31', label: 'Last trade date for a 2026 loss', tone: 'warn' }, { date: expiryDate(58), label: `Expire: ${signedUsd(-expLoss, 0)}, 2027`, tone: 'loss' }], spans: [{ from: TODAY, to: '2026-12-31', label: '2026 tax year' }, { from: '2027-01-01', to: expiryDate(58), label: '2027' }] }
```


## Exercising a call

:::rule Exercising a call (as of 2026)
If you exercise a call, add its cost to the basis of the stock you buy. Exercise itself produces no gain or loss. Your holding period for the stock begins the day after you exercise; the time you held the call does not count.
:::

```figure exchange
{ caption: `The January 95 call from the example below, from purchase to the sale of the shares. You pay the writer the ${usd(callAsk * 100)} premium; on exercise you pay the $9,500 strike and receive 100 shares, so premium and strike together make the shares' basis, ${usd(callBasis)} a share, and nothing is taxed. Only the later sale of the shares at $${int(stockSale)} produces a gain.`, alt: `Exchange diagram in three rows. Buy the call: you pay ${usd(callAsk * 100, 0)} and receive the call. Exercise: you pay $9,500 and receive 100 shares, basis ${usd(callBasis * 100)}. Sell the shares: you deliver 100 shares to a buyer for $${int(stockSale * 100)}, a short-term gain of ${usd(gainStock)}.`, left: 'You', right: 'Writer', leftSub: ['long the call'], rightSub: ['short the call'], repeatTitles: true, rows: [
  { stages: [{ title: `${short(TODAY)}: buy the call`, flows: [{ dir: 'right', label: `premium ${usd(callAsk * 100, 0)}`, kind: 'cash' }, { dir: 'left', label: 'January 95 call', kind: 'option' }], foot: ['Nothing to report: the premium is your basis in the call'] }] },
  { stages: [{ title: `${short(exDate)}: exercise, ACME at $110`, flows: [{ dir: 'right', label: 'strike $9,500', kind: 'cash' }, { dir: 'left', label: '100 shares', kind: 'shares' }], foot: [`Share basis $9,500 + ${usd(callAsk * 100)} = ${usd(callBasis * 100)}; no gain or loss yet`] }] },
  { stages: [{ title: `${short(sharesSaleDate)}: sell the shares at $${int(stockSale)}`, rightSub: ['in the market'], right: 'Buyer', leftSub: ['owns 100 shares'], flows: [{ dir: 'right', label: '100 shares', kind: 'shares' }, { dir: 'left', label: `$${int(stockSale * 100)}`, kind: 'cash' }], foot: [`Gain ${usd(gainStock)}, short-term: shares held two months`], footTone: 'accent' }] } ] }
```


:::example Exercise versus sale
On {{ longDate(TODAY) }} you buy one ACME January 95 call at {{ usd(callAsk) }}. At January expiration ACME is at $110. You have two choices.

**Sell the call** for its $15.00 of intrinsic value. Short-term gain: ($15.00 − {{ usd(callAsk) }}) × 100 = {{ usd(gainIfSold) }}, on your 2027 return.

**Exercise it.** You pay $9,500 for 100 shares. Your basis in the shares is $95 + {{ usd(callAsk) }} = **{{ usd(callBasis) }}** a share. No tax arises on exercise. The shares' holding period starts the day after the exercise. If you sell them two months later at ${{ int(stockSale) }}, the gain is ({{ usd(stockSale) }} − {{ usd(callBasis) }}) × 100 = {{ usd(gainStock) }}, short-term, because you held the *shares* for two months.
:::

```figure compare
{ caption: `The realized gain from each choice with ACME at $110 at expiration. Left: selling the call for its $15.00 books ${usd(gainIfSold)} in 2027. Right: exercising books nothing then; selling the shares two months later at $${int(stockSale)}, against their ${usd(callBasis)} basis, gives ${usd(gainStock)}, also short-term, because the shares' own holding period starts after exercise. The difference is only the stock's further move.`, alt: 'Two bars: the short-term gain from selling the call, and the short-term gain from exercising and later selling the shares.', fmt: 'usd0', series: [{ name: 'Short-term gain', tone: 'accent' }], groups: [{ label: 'Sell the call at $15', values: [gainIfSold] }, { label: `Exercise, sell shares at $${int(stockSale)}`, values: [gainStock] }] }
```


Two things follow. Exercising defers the tax result until you sell the stock, which can move it into a later year. And it does not let you carry the option's holding period over: a LEAPS call held 18 months and then exercised gives you shares with a brand-new holding period. If you want a long-term result from a profitable LEAPS, sell the LEAPS itself after more than a year.

```figure timeline
{ withTool: true, caption: `The holding periods in the exercise example. The time you held the call, before the exercise, does not count toward the shares; the bracket is the shares' own first year. Their count starts on ${short('2027-01-16')}, the day after exercise; a sale on ${short(sharesSaleDate)} is short-term, and only a sale on ${longDate(ltDate)} or later would be long-term.`, alt: 'Timeline from November 18, 2026 to January 16, 2028: buy the call, exercise on January 15, 2027, the shares’ holding period starting January 16, a sale on March 15, 2027 that is short-term, and January 16, 2028 as the first long-term day.', start: TODAY, end: ltDate, events: [{ date: TODAY, label: 'Buy the call', tone: 'call' }, { date: exDate, label: `Exercise: basis ${usd(callBasis)}`, tone: 'ink' }, { date: ltDate, label: 'First long-term day', tone: 'accent' }, { date: sharesSaleDate, label: `Sell at $${int(stockSale)}: short-term`, tone: 'warn' }], spans: [{ from: '2027-01-16', to: '2028-01-15', label: 'Shares: short-term' }] }
```

```tool position-builder
{ title: 'Long one ACME January 95 call', legs: callLegs, range: [85, 120] }
```

The payoff is the same whether you sell the call at expiration or exercise and sell the shares at once; only the tax timing and the holding period differ.

## Exercising a put

:::rule Exercising a put (as of 2026)
If you exercise a put, you sell the underlying stock at the strike, and you reduce the amount realized on that sale by the cost of the put. The gain or loss on the stock is short-term or long-term according to how long you held the *stock*.
:::

:::example A protective put on stock held for years
You bought 100 ACME shares at ${{ int(oldBasis) }} in 2023. On {{ longDate(TODAY) }} you buy one ACME January 95 put at {{ usd(putAsk) }} to protect the gain. In January ACME falls to $88 and you exercise, selling the shares at $95.

Amount realized: $95 − {{ usd(putAsk) }} = {{ usd(amtRealized) }} a share. Gain: ({{ usd(amtRealized) }} − {{ usd(oldBasis) }}) × 100 = **{{ usd(putGain) }}**, long-term because the shares were held for years. At the assumed {{ pct(LT, 0) }} rate, tax {{ usd(putTax) }}.

The put's cost did not become a separate short-term loss; it reduced a long-term gain.
:::

```figure stack
{ caption: `Where the $95 a share from exercising the put goes for tax: ${usd(oldBasis)} recovers the old basis, ${usd(putAsk)} is the put's cost (it reduces the amount realized), and the remaining ${usd(amtRealized - oldBasis)} is the long-term gain.`, alt: 'One stacked bar of the $95 strike split into the original basis, the long-term gain and the put’s cost.', labelWidth: 120, bars: [{ label: 'Strike received', parts: [{ label: 'Basis', value: oldBasis, tone: 'muted' }, { label: 'Gain', value: amtRealized - oldBasis, tone: 'accent' }, { label: 'Put cost', value: putAsk, tone: 'put' }], total: '$95.00' }] }
```


That example works cleanly because the shares had been held for more than a year before the put was bought. Buying a put on stock you have held for a year or less is different: the tax law treats it much like a short sale, and it can wipe out the holding period you had built up. The [straddles Lesson](#core-14-straddles) covers that rule and its exception for puts bought the same day as the stock.

:::warning Automatic exercise has tax consequences too
An in-the-money option is usually exercised automatically at expiration (see [Exercise, assignment and expiration](#core-07)). For a long call that means you now own shares, with a basis that includes the premium and a new holding period, and possibly a margin balance. If you meant to take a gain on the option, sell it before expiration.
:::

```figure flow
{ caption: `Two ways the January 95 call can end with ACME at $110 on expiration day. The left box is the call you hold; the right boxes are what you get. Sold before the close, it is a ${usd(gainIfSold)} short-term gain, done. Left alone, it is exercised automatically: you pay $9,500, own 100 shares with a ${usd(callBasis)} basis and a new holding period, and owe a margin debit if the cash is not there.`, alt: `Flowchart: a January 95 call $15 in the money on expiration day; sold before the close, a ${usd(gainIfSold)} short-term gain; left alone, automatic exercise, $9,500 paid for 100 shares with a basis of ${usd(callBasis)} a share and a new holding period, possibly on margin.`, steps: [{ label: 'January 95 call', sub: 'ACME $110 on expiration day' }], branches: [{ label: 'Sold before the close', sub: `${signedUsd(gainIfSold, 0)} short-term gain, 2027`, tone: 'accent', edge: 'you sell' }, { label: 'Exercised automatically', sub: `pay $9,500; 100 shares at ${usd(callBasis)} basis; new holding period; maybe a margin debit`, tone: 'warn', edge: 'you wait' }] }
```


:::key
For an option you buy, the premium is basis. Selling it gives a capital gain or loss by the option's holding period; expiring gives a capital loss on the expiration date, in that year. Exercise is not a taxable event: a call's premium is added to the stock's basis and the stock gets a new holding period, and a put's premium reduces the amount realized on the stock you sell.
:::

```quiz
- q: >-
    You exercise an ACME January 95 call you bought for {{ usd(callAsk) }}. What is your basis per share in the stock?
  choices:
    - >-
      $95.00
    - >-
      {{ usd(callBasis) }}
    - >-
      $110.00, the market price on the exercise date
  answer: 1
  explain: >-
    The call's cost is added to the price you pay on exercise: $95 + {{ usd(callAsk) }} = {{ usd(callBasis) }}. Using $95 alone would lose the premium from your tax records, overstating the eventual gain. The market price on the exercise date is irrelevant: exercising is not a sale, and no gain is recognized then.
- q: >-
    You hold puts bought in November 2026 that are worthless but expire on {{ longDate(expiryDate(58)) }}. In which tax year is the loss?
  choices:
    - >-
      2026, because that is when you paid for them
    - >-
      2027, the year they expire, unless you sell them before year end
    - >-
      Neither: an option that expires worthless gives no deductible loss
  answer: 1
  explain: >-
    An expired option is treated as sold on its expiration date, so the loss falls in 2027. Paying the premium is not a deductible event. Selling the puts for a few cents by December 31 would move the loss into 2026. The loss is a genuine capital loss, not disallowed.
- q: >-
    You held a LEAPS call for 18 months, then exercised it and sold the shares a week later at a gain. Is the gain on the shares long-term?
  choices:
    - >-
      Yes, because the call was held more than a year
    - >-
      No, the shares' holding period started the day after exercise, so the gain is short-term
    - >-
      Yes, because exercise is not a taxable event
  answer: 1
  explain: >-
    The holding period of shares bought by exercising a call begins the day after exercise; the option's holding period does not carry over. Exercise is indeed not taxable, but that only means no gain is recognized at exercise; it does not extend the holding period. Selling the LEAPS itself after 18 months would have given a long-term result.
- q: >-
    You own ACME shares bought at ${{ int(oldBasis) }} years ago and exercise a 95 put that cost {{ usd(putAsk) }}. What is your gain per share?
  choices:
    - >-
      {{ usd(95 - oldBasis) }} long-term, plus a {{ usd(putAsk) }} short-term loss on the put
    - >-
      {{ usd(amtRealized - oldBasis) }} long-term
    - >-
      {{ usd(amtRealized - oldBasis) }} short-term, because the put was held less than a year
  answer: 1
  explain: >-
    The put's cost reduces the amount realized to {{ usd(amtRealized) }}, so the gain is {{ usd(amtRealized - oldBasis) }} a share, long-term because the shares were held for years. The put does not produce a separate loss when exercised, and its own holding period does not decide the character of the stock sale.
```
