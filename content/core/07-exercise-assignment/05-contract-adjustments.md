---
title: Contract adjustments and non-standard deliverables
summary: Work out what an option delivers after a split, special dividend, merger or spin-off, and recognize adjusted contracts on a chain before they cost you money.
---

```calc
const T = 30 / 365;
const c = (S, K) => bs.price({ S, K, T, r: RATE, q: ACME.q, sigma: ACME.iv, type: 'call' });
const before = c(100, 100) * 100;
const after2for1 = 2 * c(50, 50) * 100;
const k32 = Number((100 / 1.5).toFixed(2));
const after3for2 = 150 * c(100 / 1.5, 100 / 1.5);
const strikeCash32 = k32 * 150;
const rsShares = 100 / 5;
const rsPrice = 100 * 5;
const rsDeliverValue = rsShares * rsPrice;
const special = 5;
const mergerCash = 10;
const mergerRatio = 0.8;
const bigco = 150;
const mergerValue = mergerRatio * 100 * bigco + mergerCash * 100;
const cashDeal = 120;
const cashCall = (cashDeal - 100) * 100;
const exSpin = 90;
const labs = 40;
const spinValue = 100 * exSpin + 25 * labs;
const stdCall = c(exSpin, 100);
const adjCall = c(spinValue / 100, 100);
// Figures
const sdAdj = c(100 - special, 100 - special) * 100;
const sdUnadj = c(100 - special, 100) * 100;
const spinUpValue = 100 * 95 + 25 * 44;
const spinNet = adjCall * 100 - (spinUpValue - 10000);
```

An option is a promise to deliver something specific: normally 100 shares of the [[underlying]]. When the company does something that changes what a share is, such as splitting it, paying out a large chunk of cash, merging, or spinning off a division, the promise has to be rewritten so that neither the holder nor the writer gains or loses from the event itself. That rewrite is a [[contract adjustment]]. The OCC decides it, publishes it, and every open contract in the affected series changes overnight.

```figure flow
{ caption: 'A corporate event rewrites the contract, not the trade: the OCC publishes the adjustment in an Information Memo, and every open contract in the series changes overnight so the event itself moves no value between holder and writer.', alt: 'Flowchart: a corporate event is announced; the OCC decides and publishes an Information Memo; open contracts are rewritten overnight; neither side gains or loses from the event.', steps: [{ label: 'Corporate event', sub: 'split, special dividend, merger, spin-off' }, { label: 'OCC decides', sub: 'Information Memo', tone: 'accent' }, { label: 'Contracts rewritten', sub: 'overnight, every open position' }, { label: 'Value unchanged', sub: 'for holder and writer alike' }] }
```


:::rule How contract adjustments work (as of 2026)
- Adjustments are governed by the OCC's By-Laws and Rules and decided case by case by the OCC itself, following general policies set with the exchanges through its Securities Committee. The OCC announces each one in an Information Memo, which brokers and the OCC's website publish before the event takes effect.
- Ordinary cash dividends paid under a company's regular policy are not adjusted for; the market prices them in.
- Special (non-ordinary) cash dividends are generally adjusted for, usually by reducing strike prices by the dividend amount, unless they are less than $0.125 per share.
- Stock splits, reverse splits, stock dividends, mergers, spin-offs and similar events are adjusted for. When a contract's deliverable becomes cash only (for example in an all-cash takeover), the OCC ordinarily accelerates its expiration to shortly after the deal closes.
:::

## Splits

A split multiplies the number of shares and divides the price, so the option is changed to deliver the same total value.

:::example ACME splits 2-for-1
Every ACME share becomes two shares worth $50 each. Your one December 100 call (100 shares at $100) becomes **two** December 50 calls, each for 100 shares at $50.

The value of the position does not change: one 100 call on a $100 stock was worth {{ usd(before) }}; two 50 calls on a $50 stock are worth {{ usd(after2for1) }}. These are standard contracts afterwards, and they trade alongside newly listed strikes as normal.
:::

```figure stack
{ caption: `A 2-for-1 split cuts the position in two without changing its size: one December 100 call worth ${usd(before, 0)} becomes two December 50 calls worth ${usd(after2for1, 0)} together.`, alt: 'Two horizontal bars of equal length: one December 100 call before the split, and two December 50 calls after it, each half the bar.', fmt: 'usd0', labelWidth: 170, bars: [{ label: 'Before: one 100 call', parts: [{ label: '100 call', value: before, tone: 'call' }] }, { label: 'After: two 50 calls', parts: [{ label: '50 call', value: after2for1 / 2, tone: 'call' }, { label: '50 call', value: after2for1 / 2, tone: 'call' }] }] }
```


Splits that do not divide evenly are adjusted differently. In a 3-for-2 split the number of contracts stays the same, but each now delivers 150 shares and the strike is divided by 1.5. The December 100 call becomes one call on **150 shares at {{ usd(k32) }}**. Exercising it costs {{ usd(strikeCash32) }}, the same as the original $10,000 (up to rounding), and the call's value is unchanged at {{ usd(after3for2) }}. That contract is *non-standard*: its deliverable is not 100 shares.

Reverse splits produce the most confusing contracts. In a 1-for-5 reverse split, five shares become one share worth about {{ usd(rsPrice) }}. The December 100 call becomes a call delivering **{{ int(rsShares) }} new shares** for a total of $10,000, still quoted as a "$100 strike" with the usual 100 multiplier applied to the premium. The deliverable is worth {{ int(rsShares) }} × {{ usd(rsPrice) }} = {{ usd(rsDeliverValue) }}, the same as before; the strike and premium have to be read against that, not against the new $500 share price.

```figure exchange
{ caption: `What one original December 100 call delivers if exercised, before and after each kind of split. Left box: the holder who exercises; right box: the assigned writer. The number of shares and the strike change, but in every row the holder pays about $10,000 and receives shares worth about $10,000: two 50 calls deliver 200 shares at $50; the 3-for-2 call delivers 150 shares for ${usd(strikeCash32, 0)}; the reverse-split call delivers ${int(rsShares)} shares worth ${usd(rsPrice, 0)} each.`, alt: `Exchange diagram with four rows. No split: $10,000 for 100 shares at $100. 2-for-1: two contracts, 2 × $5,000 for 200 shares at $50. 3-for-2: ${usd(strikeCash32, 0)} for 150 shares at about ${usd(k32)}. 1-for-5 reverse: $10,000 for ${int(rsShares)} shares at about ${usd(rsPrice, 0)}.`, left: 'Holder', right: 'Writer', leftSub: ['exercises'], rightSub: ['assigned'], repeatTitles: true, rows: [{ label: '', stages: [{ title: 'No split: one 100 call', flows: [{ dir: 'right', label: '$10,000 (100 × $100)', kind: 'cash' }, { dir: 'left', label: '100 shares at $100', kind: 'shares' }] }] }, { label: '', stages: [{ title: '2-for-1: two 50 calls', flows: [{ dir: 'right', label: '$10,000 (2 × 100 × $50)', kind: 'cash' }, { dir: 'left', label: '200 shares at $50', kind: 'shares' }] }] }, { label: '', stages: [{ title: `3-for-2: one call on 150 shares at ${usd(k32)}`, flows: [{ dir: 'right', label: `${usd(strikeCash32, 0)} (150 × ${usd(k32)})`, kind: 'cash' }, { dir: 'left', label: `150 shares at ${usd(k32)}`, kind: 'shares' }], foot: ['Non-standard: delivers 150 shares'], footTone: 'warn' }] }, { label: '', stages: [{ title: '1-for-5 reverse: still a "100 call"', flows: [{ dir: 'right', label: '$10,000 aggregate strike', kind: 'cash' }, { dir: 'left', label: `${int(rsShares)} shares at ${usd(rsPrice, 0)}`, kind: 'shares' }], foot: [`Non-standard: delivers ${int(rsShares)} shares worth ${usd(rsDeliverValue, 0)}`], footTone: 'warn' }] }] }
```


## Special dividends

ACME's $0.50 quarterly dividend is ordinary and changes nothing. Suppose ACME instead declares a one-time special dividend of $5 a share.

The OCC would normally reduce every strike by $5. The December 100 call becomes a December 95 call, still on 100 shares. On the ex-date ACME drops by about $5, from $100 to $95, so a call that was at the money stays at the money. Without the adjustment, call holders would lose $5 a share of value overnight and put holders would gain it, purely because of the payout.

```figure compare
{ caption: `A $5 special dividend drops ACME to $95. Lowering the strike to $95 keeps the call at the money, worth ${usd(sdAdj, 0)} against ${usd(before, 0)} before; left at $100 it would be $5 out of the money and worth only ${usd(sdUnadj, 0)}.`, alt: 'Three bars: the December 100 call before the special dividend, the adjusted 95 call after it at nearly the same value, and an unadjusted 100 call after it at a much lower value.', fmt: 'usd0', series: [{ name: 'Call value per contract', tone: 'call' }], groups: [{ label: 'Before: 100 call, ACME $100', values: [before] }, { label: 'Adjusted: 95 call, ACME $95', values: [sdAdj] }, { label: 'Unadjusted: 100 call, ACME $95', values: [sdUnadj] }] }
```


## Mergers, acquisitions and spin-offs

When ACME is acquired, its shares turn into whatever the buyer pays, and the options follow.

- **Stock-and-cash merger.** If each ACME share becomes {{ num(mergerRatio, 1) }} shares of BigCo plus {{ usd(mergerCash) }} in cash, each ACME option now delivers {{ int(mergerRatio * 100) }} BigCo shares plus {{ usd(mergerCash * 100) }}. With BigCo at {{ usd(bigco) }}, that deliverable is worth {{ usd(mergerValue) }}, against which the $10,000 aggregate exercise price of a December 100 call is compared.
- **All-cash takeover at {{ usd(cashDeal) }}.** Each option now delivers {{ usd(cashDeal * 100) }} in cash. There is no more uncertainty, so no more extrinsic value: a December 100 call is worth exactly {{ usd(cashCall) }}, and a December 100 put is worth nothing. The expiration is accelerated so these contracts are settled soon after the deal closes rather than in December.
- **Spin-off.** If ACME spins off ACME Labs, one Labs share for every four ACME shares, each existing ACME option is adjusted to deliver 100 ACME shares plus 25 ACME Labs shares.

```figure stack
{ caption: `After the stock-and-cash merger one ACME December 100 call delivers ${int(mergerRatio * 100)} BigCo shares and ${usd(mergerCash * 100, 0)}, worth ${usd(mergerValue, 0)} with BigCo at ${usd(bigco, 0)}; after an all-cash deal at ${usd(cashDeal, 0)} it delivers ${usd(cashDeal * 100, 0)}. Either is compared with the $10,000 aggregate strike.`, alt: 'Horizontal bars: the merger deliverable made of BigCo shares and cash, the all-cash deliverable, and the $10,000 aggregate exercise price.', fmt: 'usd0', labelWidth: 170, bars: [{ label: 'Stock-and-cash merger', parts: [{ label: 'BigCo shares', value: mergerRatio * 100 * bigco, tone: 's4' }, { label: 'Cash', value: mergerCash * 100, tone: 'accent' }] }, { label: `All cash at ${usd(cashDeal, 0)}`, parts: [{ label: 'Cash', value: cashDeal * 100, tone: 'accent' }] }, { label: 'Aggregate strike', parts: [{ label: 'You pay', value: 10000, tone: 'muted' }] }] }
```


## Spotting adjusted contracts

Adjusted contracts keep trading until they expire, but new standard strikes are listed next to them, and almost all trading moves to the new standard series. The adjusted ones become thinly traded, with wide bid-ask spreads. They are easy to misread:

- **A changed root symbol.** Brokers and the OCC usually give adjusted series a new root, often the old one with a digit: ACME1 or ACME2. In the [[OCC symbol]] the root changes too.
- **A deliverable that is not 100 shares.** The contract details screen lists the deliverable. Read it whenever the root has a digit or a price looks wrong.
- **Prices that do not fit the chain.** An adjusted call can look absurdly cheap or expensive next to standard strikes because it delivers something else.

:::example The spin-off trap
After the ACME Labs spin-off, ACME trades at {{ usd(exSpin) }} and ACME Labs at {{ usd(labs) }}. Your chain shows two "December 100 calls":

- **ACME December 100 call** (new, standard): 100 shares of a {{ usd(exSpin) }} stock, $10 out of the money. Fair value about {{ usd(stdCall) }}.
- **ACME1 December 100 call** (adjusted): 100 ACME + 25 ACME Labs, a deliverable worth 100 × {{ usd(exSpin) }} + 25 × {{ usd(labs) }} = {{ usd(spinValue) }}, or {{ usd(spinValue / 100) }} per "share". It is at the money. Fair value about {{ usd(adjCall) }}.

A trader who sees ACME at {{ usd(exSpin) }} and sells the ACME1 100 call, thinking it is $10 out of the money, has sold an at-the-money option on a different basket, for what looks like a rich premium. If ACME and Labs rise, the assignment requires delivering both. The fix is to read the deliverable before every trade in a series with an unusual root.
:::

```figure stack
{ caption: `Two "December 100 calls" on the same chain deliver different things: the standard one ${usd(100 * exSpin, 0)} of ACME, the ACME1 one ${usd(spinValue, 0)} of ACME plus Labs. Against the same $10,000 strike, one is $10 out of the money and the other is at the money.`, alt: 'Two horizontal bars: the standard call deliverable of 100 ACME shares, and the adjusted ACME1 deliverable of 100 ACME shares plus 25 Labs shares, which is longer.', fmt: 'usd0', labelWidth: 170, bars: [{ label: 'ACME 100 call (standard)', parts: [{ label: '100 ACME', value: 100 * exSpin, tone: 's4' }] }, { label: 'ACME1 100 call (adjusted)', parts: [{ label: '100 ACME', value: 100 * exSpin, tone: 's4' }, { label: '25 Labs', value: 25 * labs, tone: 's3' }] }, { label: 'Aggregate strike', parts: [{ label: 'Strike × 100', value: 10000, tone: 'muted' }] }] }
```

```figure exchange
{ caption: `The trap played out. Left box: you, selling the ACME1 December 100 call as if it were the standard one; right box: the holder who buys it. Top: you collect about ${usd(adjCall * 100, 0)}, believing you sold a $10 out-of-the-money call worth about ${usd(stdCall * 100, 0)}; in fact it is at the money. Bottom: by expiration ACME is $95 and Labs $44, so the holder exercises, pays $10,000 and receives 100 ACME plus 25 Labs, worth ${usd(spinUpValue, 0)}. Net of the premium you are ${signedUsd(spinNet, 0)}.`, alt: `Exchange diagram. Sale: the holder pays you about ${usd(adjCall * 100, 0)} for the ACME1 100 call. Assignment with ACME at $95 and Labs at $44: the holder pays $10,000; you deliver 100 ACME and 25 ACME Labs shares worth ${usd(spinUpValue, 0)}.`, left: 'You', leftSub: ['writer', 'sold ACME1 call'], right: 'Holder', rightSub: ['bought it'], repeatTitles: true, rows: [{ label: '', stages: [{ title: 'You sell the ACME1 December 100 call', flows: [{ dir: 'right', label: 'ACME1 100 call', kind: 'option' }, { dir: 'left', label: `premium ~${usd(adjCall * 100, 0)}`, kind: 'cash' }], foot: [`You think: $10 out of the money, worth ~${usd(stdCall * 100, 0)}`, `In fact: at the money on the basket, worth ~${usd(adjCall * 100, 0)}`] }] }, { label: '', stages: [{ title: 'Expiration: ACME $95, Labs $44, you are assigned', flows: [{ dir: 'right', label: '100 ACME + 25 ACME Labs', kind: 'shares' }, { dir: 'left', label: '$10,000 cash', kind: 'cash' }], foot: [`You deliver ${usd(spinUpValue, 0)} for $10,000: ${signedUsd(10000 - spinUpValue, 0)}`, `After the premium: ${signedUsd(spinNet, 0)}`], footTone: 'loss' }] }] }
```


:::warning Avoid opening new positions in adjusted series
There is rarely a reason to open a position in an adjusted contract: liquidity is poor, the deliverable is awkward (fractional shares and cash parts are common), and pricing tools often mishandle them. If you already hold one, it is usually simplest to close it and, if you still want the exposure, reopen it in the standard series.
:::

The pricer below can value an adjusted contract once you know its deliverable: set the stock price to the deliverable's value divided by 100 (for the ACME1 call, {{ usd(spinValue / 100) }}) and compare it with the standard call at {{ usd(exSpin) }}.

```tool pricer
{ S: exSpin, K: 100, dte: 30, iv: ACME.iv, type: 'call' }
```

:::key
After splits, special dividends, mergers and spin-offs, the OCC adjusts open contracts so the event itself neither helps nor hurts either side; ordinary dividends are not adjusted. Adjusted contracts often have a non-standard deliverable and a root with a digit (ACME1). Before trading anything with an odd root or an odd price, read the deliverable in the contract details or the OCC's Information Memo.
:::

```quiz
- q: >-
    ACME splits 2-for-1. You were short three December 100 puts. What are you short afterwards?
  choices:
    - >-
      Three December 50 puts, each on 200 shares
    - >-
      Six December 50 puts, each on 100 shares
    - >-
      Three December 100 puts, each on 100 shares
  answer: 1
  explain: >-
    In an even split the OCC multiplies the number of contracts and divides the strike: three contracts become six, each for 100 shares at $50. Your total obligation is unchanged: 600 shares at $50 is the same $30,000 as 300 shares at $100. Leaving the contracts unchanged would hand a large gain to put holders, since the stock price halves.
- q: >-
    ACME declares a special dividend of $5 a share. What normally happens to the December 100 call?
  choices:
    - >-
      Nothing; dividends never change options
    - >-
      Its strike is reduced to $95
    - >-
      Its holder receives $500 in cash
  answer: 1
  explain: >-
    Special dividends of $0.125 a share or more are normally adjusted for by reducing the strike by the dividend, so the call becomes a 95 call. That keeps the call at the same moneyness when the stock drops by $5 on the ex-date. Ordinary dividends, like ACME's regular $0.50, are not adjusted for. Option holders do not receive dividends.
- q: >-
    You see an "ACME1 December 100 call" quoted far above the standard ACME December 100 call. What should you do first?
  choices:
    - >-
      Sell the ACME1 call, since it is overpriced
    - >-
      Open the contract details and read its deliverable
    - >-
      Buy the standard call, since it is cheaper
  answer: 1
  explain: >-
    A digit in the root signals an adjusted contract whose deliverable is probably not 100 ACME shares. After the spin-off in this Lesson, the ACME1 call delivers a basket worth {{ usd(spinValue / 100) }} per share against ACME's {{ usd(exSpin) }}, so its higher price is fair, not an opportunity. Trading on the price difference without reading the deliverable is how traders get hurt.
- q: >-
    ACME agrees to be acquired for {{ usd(cashDeal) }} a share in cash, and the deal closes. You hold a December 100 call. What is it worth?
  choices:
    - >-
      Its intrinsic value, {{ usd(cashCall) }}, settled soon after the deal closes
    - >-
      More than {{ usd(cashCall) }}, because it still has time until December
    - >-
      Nothing, because the stock no longer trades
  answer: 0
  explain: >-
    The deliverable becomes {{ usd(cashDeal * 100) }} in cash, which can no longer change, so there is no extrinsic value left; the OCC ordinarily accelerates expiration so it settles soon after the deal closes. Time until December is worthless when nothing can move. The call is far from worthless: it still delivers cash worth {{ usd(cashCall) }} more than its exercise price.
```
