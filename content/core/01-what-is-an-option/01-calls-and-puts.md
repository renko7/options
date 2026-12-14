---
title: Calls and puts
summary: Know exactly what a call and a put give you, what they cost, and who is on the other side of every trade.
---

```calc
const T = 30 / 365;
const exp = expiryDate(30);
const q = chain(ACME, { dte: 30 });
const c105 = q.rows.find((r) => r.strike === 105).call;
const p95 = q.rows.find((r) => r.strike === 95).put;
const callPrem = c105.ask;
const putPrem = p95.ask;
const callLegs = [{ kind: 'call', qty: 1, strike: 105, premium: callPrem }];
const putLegs = [{ kind: 'put', qty: 1, strike: 95, premium: putPrem }];
const callBE = payoff.breakevens(callLegs)[0];
const putBE = payoff.breakevens(putLegs)[0];
const shortCall = [{ kind: 'call', qty: -1, strike: 105, premium: callPrem }];
const g = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const sharesLegs = [{ kind: 'stock', qty: 100, price: 100 }];
const shortLegs = [{ kind: 'stock', qty: -100, price: 100 }];
const hiS = 130, loS = 70;
const callGain = (hiS - 105) * 100, putGain = (95 - loS) * 100;
const shortPut = [{ kind: 'put', qty: -1, strike: 95, premium: putPrem }];
```

When you buy 100 shares of ACME at $100, you have committed $10,000 and you own the stock. Every dollar it moves is a dollar per share to you, in either direction, for as long as you hold it.

An [[option]] is a different kind of agreement. It does not give you the stock. It gives you a *right* concerning the stock: the right to buy it, or the right to sell it, at a price fixed today, until a date fixed today. You pay for that right up front, and the price is far smaller than the stock itself. Everything else in this Course follows from those few facts.

## The two kinds of option

A [[call]] gives its owner the right to **buy** 100 shares of the [[underlying]] at a fixed price, the [[strike price]], on or before the [[expiration date]].

A [[put]] gives its owner the right to **sell** 100 shares of the underlying at the strike price, on or before the expiration date.

The owner is never obliged to use the right. If using it would lose money, they simply let the option expire. That one-sided choice is what you pay for, and it is why an option has value at all.

```figure timeline
{ caption: `When the right can be used. The strike ($105) is the price; the expiration date (${longDate(exp)}) is the deadline. ACME options are American-style: the holder can exercise on any business day from the purchase until 5:30 p.m. ET on expiration day. Index options such as HBR are European-style and can be exercised only at expiration. Most ACME holders sell the option instead of exercising early, because selling keeps its remaining time value; the main exception is the day before an ex-dividend date (${longDate(ACME_EX_DIVIDEND).replace(', 2026', '')}).`, alt: `Timeline from ${longDate(TODAY)} to ${longDate(exp)}: the whole span is marked as the American-style exercise window; the ex-dividend date and expiration day are marked; European-style exercise is marked only at expiration.`, start: TODAY, end: exp, events: [{ date: TODAY, label: 'Buy the option' }, { date: ACME_EX_DIVIDEND, label: 'Ex-dividend: early exercise can pay', tone: 'put' }, { date: exp, label: 'Expiration: last day, 5:30 p.m. ET', tone: 'call' }], spans: [{ from: TODAY, to: exp, label: 'American (ACME): exercise any business day in this window' }] }
```

```figure flow
{ caption: 'At any point before expiration, a holder who wants out has two routes. Selling the option is the usual one: you collect its full market price, time value included. Exercising gets you only the intrinsic value and needs the cash to buy 100 shares at the strike.', alt: 'Flowchart: a holder of an in-the-money call before expiration can sell the call, keeping intrinsic plus time value, or exercise it, paying the strike for 100 shares and keeping only intrinsic value.', steps: [{ label: 'You hold a call', sub: 'any day before expiration' }, { label: 'You want out', sub: 'take the profit or cut the loss' }], branches: [{ label: 'Sell the call (sell to close)', sub: 'collect intrinsic + time value', tone: 'accent', edge: 'usual' }, { label: 'Exercise it', sub: 'pay the strike, get 100 shares; time value lost', tone: 'warn', edge: 'rarely' }] }
```

```figure exchange
{ caption: `Who gives what to whom, using the two options in this Lesson. Today the holder pays the writer the premium. If a call is exercised, the holder pays the strike ($105 × 100) and receives the shares; if a put is exercised, the shares and the cash ($95 × 100) travel the other way.`, alt: `Exchange diagram. Call: today the holder pays the writer ${usd(callPrem * 100)}; if exercised, the holder pays $10,500 and the writer delivers 100 ACME shares. Put: today the holder pays ${usd(putPrem * 100)}; if exercised, the holder delivers 100 shares and the writer pays $9,500.`, left: 'Holder', right: 'Writer', rows: [{ label: 'Call', tone: 'call', stages: [{ title: 'Today: buy the option', flows: [{ dir: 'right', label: `premium ${usd(callPrem * 100, 0)}`, kind: 'cash' }] }, { title: `If exercised, by ${longDate(exp).replace(', 2026', '')}`, flows: [{ dir: 'right', label: '$10,500 cash', kind: 'cash' }, { dir: 'left', label: '100 ACME shares', kind: 'shares' }] }] }, { label: 'Put', tone: 'put', stages: [{ title: 'Today', flows: [{ dir: 'right', label: `premium ${usd(putPrem * 100, 0)}`, kind: 'cash' }] }, { title: 'If exercised', flows: [{ dir: 'right', label: '100 ACME shares', kind: 'shares' }, { dir: 'left', label: '$9,500 cash', kind: 'cash' }] }] }] }
```

The price you pay for the option is the [[premium]]. Premiums are quoted per share, but one standard contract covers 100 shares (the [[contract multiplier]]), so a quoted premium of $2.00 costs $200 per contract.

:::example A call on ACME
ACME trades at $100. Today is {{ longDate(TODAY) }}. The December option series expires on {{ longDate(exp) }}, 30 days away.

The ACME December 105 call is offered at {{ usd(callPrem) }}. Buying one contract costs {{ usd(callPrem) }} × 100 = **{{ usd(callPrem * 100) }}**.

For that, you have the right to buy 100 ACME shares at $105 each, any time until {{ longDate(exp) }}.

- If ACME is at $120 at expiration, the right to buy at $105 is worth $15 per share, $1,500 per contract. Your profit is {{ usd(payoff.pnlAtExpiry(callLegs, 120)) }} after the premium.
- If ACME is at $105 or below at expiration, nobody would pay $105 for shares they can buy for that or less on the open market. The call expires worthless and you lose the {{ usd(callPrem * 100) }} you paid, and no more.
:::

```figure payoff
{ caption: `The December 105 call, drawn out. Anywhere at or below $105 you lose the ${usd(callPrem * 100)} you paid, no more. Above $105 the call gains $100 for every $1, passes zero at ${usd(callBE)}, and at $120 shows ${signedUsd(payoff.pnlAtExpiry(callLegs, 120))}.`, alt: `Profit and loss of one ACME December 105 call at expiration: flat at a loss of ${usd(callPrem * 100)} up to $105, rising after, with the $120 outcome marked at ${signedUsd(payoff.pnlAtExpiry(callLegs, 120))}.`, legs: callLegs, range: [85, 125], dots: [{ x: 120, y: payoff.pnlAtExpiry(callLegs, 120), label: `ACME $120: ${signedUsd(payoff.pnlAtExpiry(callLegs, 120), 0)}`, tone: 'gain', anchor: 'end', below: false }, { x: 88, y: -callPrem * 100, label: `At or below $105: ${signedUsd(-callPrem * 100, 0)}`, tone: 'loss', below: false, anchor: 'start' }] }
```


The call buyer is betting on a rise, but with a twist. Owning the shares would have made money from $100 up. The call only starts paying at $105, and only covers its own cost above {{ usd(payoff.breakevens(callLegs)[0]) }}. In exchange, the most you can lose is {{ usd(callPrem * 100) }}, against $10,000 committed to the shares.

```figure line
{ caption: `Blue is your profit or loss on one December 105 call at expiration; dashed black is 100 shares bought at $100. The call's line is flat at ${signedUsd(-callPrem * 100, 0)} up to $105 (the most it can lose), breaks even at ${usd(callBE)} and then rises like the shares. Below ${usd(100 - callPrem)} the call loses less than the shares; above it the shares are ahead by ${usd(500 + callPrem * 100, 0)}.`, alt: `Two profit-and-loss lines at expiration. The call is flat at a loss of ${usd(callPrem * 100)} up to $105, then rises $100 per dollar; 100 shares are a straight line through $100. They cross at ${usd(100 - callPrem)}.`, x: { min: 95, max: 112, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'One December 105 call', tone: 'call', points: g(95, 112).map((x) => [x, payoff.pnlAtExpiry(callLegs, x)]) }, { name: '100 shares bought at $100', tone: 'ink', dash: true, points: g(95, 112).map((x) => [x, payoff.pnlAtExpiry(sharesLegs, x)]) }], dots: [{ x: 100.5, y: -callPrem * 100, tone: 'call', label: `Call's worst case ${signedUsd(-callPrem * 100, 0)}`, below: true, anchor: 'start' }, { x: callBE, y: 0, tone: 'call', label: `Call break-even ${usd(callBE)}`, below: true, anchor: 'start' }, { x: 100 - callPrem, y: -callPrem * 100, tone: 'ink' }] }
```


:::example A put on ACME
The ACME December 95 put is offered at {{ usd(putPrem) }}, or {{ usd(putPrem * 100) }} per contract. It gives you the right to sell 100 ACME shares at $95 until {{ longDate(exp) }}.

- If ACME falls to $80, the right to sell at $95 is worth $15 per share. Your profit is {{ usd(payoff.pnlAtExpiry(putLegs, 80)) }}.
- If ACME stays at or above $95, selling at $95 is pointless; the put expires worthless and you lose {{ usd(putPrem * 100) }}.
:::

```figure payoff
{ caption: `The December 95 put is the call turned around: it loses ${usd(putPrem * 100)} anywhere at or above $95, passes zero at ${usd(putBE)}, and gains $100 for every $1 ACME falls below that. At $80 it shows ${signedUsd(payoff.pnlAtExpiry(putLegs, 80))}.`, alt: `Profit and loss of one ACME December 95 put at expiration: rising as ACME falls below $95, flat at a loss of ${usd(putPrem * 100)} above.`, legs: putLegs, range: [75, 115], dots: [{ x: 80, y: payoff.pnlAtExpiry(putLegs, 80), label: `ACME $80: ${signedUsd(payoff.pnlAtExpiry(putLegs, 80), 0)}`, tone: 'gain', anchor: 'start', below: false }] }
```


A put pays when the stock falls. You can use one to profit from a decline, or, if you already own the shares, as insurance: whatever happens, you can sell at $95. Both uses get full Lessons in [Income and hedging strategies](#core-09).

```figure line
{ caption: `Orange is your profit or loss on one December 95 put at expiration; dashed black is 100 ACME shares sold short at $100 (borrowed and sold, to be bought back later). The put's line is flat at ${signedUsd(-putPrem * 100, 0)} from $95 up (the most it can lose), breaks even at ${usd(putBE)} and then gains like the short. Above ${usd(100 + putPrem)} the put loses less than the short, whose losses keep growing as ACME rises; below $95 the short stays ${usd(500 + putPrem * 100, 0)} ahead.`, alt: `Two profit-and-loss lines at expiration. The put is flat at a loss of ${usd(putPrem * 100)} from $95 up, and rises $100 per dollar as ACME falls below $95; 100 shares sold short at $100 are a straight line falling as ACME rises. They cross at ${usd(100 + putPrem)}.`, x: { min: 88, max: 105, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'One December 95 put', tone: 'put', points: g(88, 105).map((x) => [x, payoff.pnlAtExpiry(putLegs, x)]) }, { name: '100 shares sold short at $100', tone: 'ink', dash: true, points: g(88, 105).map((x) => [x, payoff.pnlAtExpiry(shortLegs, x)]) }], dots: [{ x: 99.5, y: -putPrem * 100, tone: 'put', label: `Put's worst case ${signedUsd(-putPrem * 100, 0)}`, below: true, anchor: 'end' }, { x: putBE, y: 0, tone: 'put', label: `Put break-even ${usd(putBE)}`, below: true, anchor: 'end' }, { x: 100 + putPrem, y: -putPrem * 100, tone: 'ink' }] }
```

## Every option has two sides

Options are contracts between two parties. For every buyer there is a seller.

- The [[holder]] (also called being *long* the option) paid the premium and owns the right.
- The [[writer]] (being *short* the option) received the premium and took on the **obligation**: if the holder uses the right, the writer must deliver.

When the holder of a call uses it, which is called [[exercise]], a call writer somewhere must sell 100 shares at the strike, even if the stock is far higher. When a put holder exercises, a put writer must buy 100 shares at the strike, even if the stock has collapsed. The writer who is picked to fulfil an exercise receives an [[assignment]].

```figure exchange
{ caption: `Both sides of the same two contracts, from the trade to exercise. The holder pays the premium and gets the right; the writer collects it and takes on the obligation. If ACME ends far from the strike, the writer must still deliver at the strike: selling shares worth ${usd(hiS * 100, 0)} for ${usd(10500, 0)} on the call, or paying ${usd(9500, 0)} for shares worth ${usd(loS * 100, 0)} on the put. The premium the writer kept covers only a small part of that ${usd(2500, 0)} gap.`, alt: `Exchange diagram with a call row and a put row. At the trade, the holder pays the writer the premium. On exercise of the call with ACME at ${usd(hiS, 0)}, the holder pays $10,500 and the writer delivers 100 shares worth ${usd(hiS * 100, 0)}. On exercise of the put with ACME at ${usd(loS, 0)}, the holder delivers 100 shares worth ${usd(loS * 100, 0)} and the writer pays $9,500.`, left: 'Holder', right: 'Writer', leftSub: ['long', 'owns the right'], rightSub: ['short', 'owes the obligation'], rows: [
  { label: 'Call', tone: 'call', stages: [
    { title: 'Call: the trade', flows: [{ dir: 'right', label: `premium ${usd(callPrem * 100, 0)}`, kind: 'cash' }], foot: ['Holder: right to buy 100 at $105', 'Writer: must sell 100 at $105 if assigned'] } ] },
  { label: '', stages: [
    { title: `Call: exercise, with ACME at ${usd(hiS, 0)}`, flows: [{ dir: 'right', label: '$10,500 (the strike)', kind: 'cash' }, { dir: 'left', label: `100 shares (worth ${usd(hiS * 100, 0)})`, kind: 'shares' }], foot: [`Holder: ${signedUsd(callGain - callPrem * 100, 0)} after the premium`, `Writer: ${signedUsd(-(callGain - callPrem * 100), 0)} after the premium`], footTone: 'loss' } ] },
  { label: 'Put', tone: 'put', stages: [
    { title: 'Put: the trade', flows: [{ dir: 'right', label: `premium ${usd(putPrem * 100, 0)}`, kind: 'cash' }], foot: ['Holder: right to sell 100 at $95', 'Writer: must buy 100 at $95 if assigned'] } ] },
  { label: '', stages: [
    { title: `Put: exercise, with ACME at ${usd(loS, 0)}`, flows: [{ dir: 'right', label: `100 shares (worth ${usd(loS * 100, 0)})`, kind: 'shares' }, { dir: 'left', label: '$9,500 (the strike)', kind: 'cash' }], foot: [`Holder: ${signedUsd(putGain - putPrem * 100, 0)} after the premium`, `Writer: ${signedUsd(-(putGain - putPrem * 100), 0)} after the premium`], footTone: 'loss' } ] } ], repeatTitles: true, boxWidth: 118 }
```

```figure flow
{ caption: 'How a writer gets picked. You never choose who fills your exercise: the OCC assigns it at random to a brokerage firm with short positions in that series, and the firm passes it to one of its customers who wrote it, by a random or first-in, first-out method. That writer gets the assignment notice, usually the next morning.', alt: 'Flowchart: the holder submits exercise; the OCC assigns it at random to a clearing firm with writers of that series; the firm allocates it to one of its writers; that writer is assigned and must deliver.', steps: [{ label: 'Holder exercises', sub: 'tells their broker' }, { label: 'OCC receives it', sub: 'from the broker' }, { label: 'OCC picks a firm', sub: 'at random, among firms short the series' }, { label: 'Firm picks a writer', sub: 'random or first-in, first-out' }, { label: 'That writer is assigned', sub: 'must deliver at the strike', tone: 'loss' }], perRow: 5 }
```

So the four basic positions are:

| Position | You paid or received | You have | You want ACME to |
|---|---|---|---|
| Long call | paid premium | the right to buy at the strike | rise well above the strike |
| Short call | received premium | the obligation to sell at the strike if assigned | stay below the strike |
| Long put | paid premium | the right to sell at the strike | fall well below the strike |
| Short put | received premium | the obligation to buy at the strike if assigned | stay above the strike |

```figure payoffs
{ caption: `The four basic positions as pictures, using the two options in this Lesson (profit or loss at expiration, ACME from $80 to $130). The two calls are the same contract seen from opposite sides, and so are the two puts: whatever one side gains, the other loses. Holders' losses stop at the premium; writers' gains stop at the premium.`, alt: 'Four small payoff charts: long call (flat loss then rising), long put (rising as the stock falls, flat loss above the strike), short call (flat gain then falling), short put (flat gain above the strike, falling below).', cols: 2, panels: [
  { title: 'Long call: the holder', tone: 'call', legs: callLegs, range: [80, 130], notes: [`Paid ${usd(callPrem * 100, 0)} for the right to buy at $105`, `Worst: ${signedUsd(-callPrem * 100, 0)}. Best: no limit`], openTop: true },
  { title: 'Long put: the holder', tone: 'put', legs: putLegs, range: [80, 130], notes: [`Paid ${usd(putPrem * 100, 0)} for the right to sell at $95`, `Worst: ${signedUsd(-putPrem * 100, 0)}. Best: ${signedUsd(payoff.extremes(putLegs).maxProfit, 0)} if ACME goes to $0`] },
  { title: 'Short call: the writer', tone: 'call', legs: shortCall, range: [80, 130], notes: [`Received ${usd(callPrem * 100, 0)}; must sell at $105 if assigned`, `Best: ${signedUsd(callPrem * 100, 0)}. Worst: no limit`], openBottom: true },
  { title: 'Short put: the writer', tone: 'put', legs: shortPut, range: [80, 130], notes: [`Received ${usd(putPrem * 100, 0)}; must buy at $95 if assigned`, `Best: ${signedUsd(putPrem * 100, 0)}. Worst: ${signedUsd(payoff.extremes(shortPut).maxLoss, 0)} if ACME goes to $0`] } ] }
```

The holder's risk is limited to the premium. The writer's reward is limited to the premium, and their risk can be large; for a short call, it has no upper limit, because there is no limit to how high a stock can go. [Payoffs at expiration](#core-03) works through all four in detail.

:::warning Writing options is not "free income"
Collecting a premium feels like getting paid. It is payment for accepting a risk. A writer who sells the ACME December 105 call for {{ usd(callPrem) }} keeps {{ usd(callPrem * 100) }} if ACME stays below $105, and owes the difference above $105 if it does not. At $150, that obligation costs $4,500 minus the premium received.
:::

```figure payoff
{ caption: `The writer's side of the December 105 call. The best case is keeping ${usd(callPrem * 100)}; above ${usd(callBE)} every $1 ACME rises costs $100, with no floor. At $150 the writer is down ${usd(-payoff.pnlAtExpiry(shortCall, 150))}.`, alt: 'Profit and loss of a short December 105 call: a small flat gain up to $105, then falling without limit.', legs: shortCall, range: [90, 155], dots: [{ x: 150, y: payoff.pnlAtExpiry(shortCall, 150), label: `ACME $150: ${signedUsd(payoff.pnlAtExpiry(shortCall, 150), 0)}`, tone: 'loss', anchor: 'end', below: true }] }
```


## Who you are really trading with

You will never know the person on the other side of your trade, and you do not need to. Every listed US option is cleared by the [[Options Clearing Corporation]] (OCC), which steps between buyer and seller and guarantees both sides. If the writer of your call disappears, the OCC still delivers. This is why listed options are standardized: every ACME December 105 call is identical and interchangeable, so you can sell yours to anyone, at any time the market is open, instead of waiting for the original writer.

```figure flow
{ caption: 'You never deal with the writer directly. Each side trades through a broker, and the OCC stands in the middle as buyer to every seller and seller to every buyer, guaranteeing both.', alt: 'Flowchart: holder, holder\'s broker, the OCC in the middle, writer\'s broker, writer.', steps: [{ label: 'You, the holder' }, { label: 'Your broker' }, { label: 'OCC', sub: 'guarantees both sides', tone: 'accent' }, { label: "Writer's broker" }, { label: 'The writer' }], perRow: 5 }
```


:::rule Who guarantees listed options (as of 2026)
All US exchange-listed equity and index options are issued and cleared by the OCC. Brokers must give new options customers the OCC disclosure document *Characteristics and Risks of Standardized Options* before approving them to trade.
:::

## Opening and closing

Most options are never exercised. Traders buy or sell them, and later reverse the trade in the market, like a stock. Your broker's order ticket asks which of four things you are doing:

- [[Buy to open]]: you become a holder.
- [[Sell to open]]: you become a writer.
- [[Sell to close]]: you sell an option you hold, ending the position.
- [[Buy to close]]: you buy back an option you wrote, ending your obligation.

If you buy the December 105 call at {{ usd(callPrem) }} and ACME rallies next week, you do not need to exercise and come up with $10,500 to buy the shares. You can sell the call to close, at whatever the market now pays for it, and keep the difference.

Try it below. The solid line is your profit or loss at expiration; the dashed line is what the call would be worth earlier. Drag "Days passed" forward to watch the dashed line sink toward the solid one as time runs out.

```tool position-builder
{ title: 'Long one ACME December 105 call', legs: [{ kind: 'call', qty: 1, strike: 105, premium: callPrem, dte: 30, iv: c105.iv }], range: [80, 125] }
```

:::key
A call is the right to buy at the strike; a put is the right to sell at the strike. Holders pay a premium for a right they never have to use, so their loss is capped at that premium. Writers collect the premium and take on the obligation, so their gain is capped at that premium.
:::

```quiz
- q: >-
    You buy one ACME December 105 call at {{ usd(callPrem) }}. How much cash leaves your account?
  choices:
    - >-
      {{ usd(callPrem) }}
    - >-
      {{ usd(callPrem * 100) }}
    - >-
      $10,500
    - >-
      Nothing until you exercise
  answer: 1
  explain: >-
    Premiums are quoted per share and one contract covers 100 shares, so you pay {{ usd(callPrem) }} × 100 = {{ usd(callPrem * 100) }} up front. The $10,500 is what you would pay *if* you exercised and bought the shares at $105, which you never have to do.
- q: >-
    Which position carries an obligation that has no upper limit on its cost?
  choices:
    - >-
      Long call
    - >-
      Long put
    - >-
      Short call
    - >-
      Short put
  answer: 2
  explain: >-
    A short call obliges you to sell shares at the strike if assigned. Since a stock can rise without limit, the cost of delivering shares you must buy at the market price has no ceiling. A short put is also risky, but its worst case is bounded: the stock can only fall to zero, so you would pay at most the strike for worthless shares.
- q: >-
    At expiration ACME is at $97. You hold the December 95 put you bought for {{ usd(putPrem) }}. What happens?
  choices:
    - >-
      You exercise and sell at $95, making $2 a share
    - >-
      The put expires worthless and you lose {{ usd(putPrem * 100) }}
    - >-
      You are assigned and must buy 100 shares at $95
  answer: 1
  explain: >-
    Selling at $95 a stock you could sell for $97 makes no sense, so the put has no value at expiration. As the holder you lose the premium you paid, {{ usd(putPrem * 100) }}, and nothing more. Assignment only happens to writers, never to holders.
- q: >-
    You bought a call last week and it has risen in price. What is the usual way to take the profit?
  choices:
    - >-
      Exercise it, then sell the shares
    - >-
      Sell to close the call
    - >-
      Buy to close the call
  answer: 1
  explain: >-
    You hold the call, so you close by selling it ("sell to close"). Most options are closed this way rather than exercised. Exercising throws away whatever time value the option still has (see [Intrinsic and extrinsic value](#core-01-intrinsic-and-extrinsic)) and needs the cash to buy 100 shares. "Buy to close" is how a *writer* exits.
```
