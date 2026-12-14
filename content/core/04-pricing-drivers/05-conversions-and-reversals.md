---
title: Conversions, reversals and parity violations
summary: Build the conversion and the reversal, work out what a parity violation would earn after costs, and read what a persistent violation is really telling you.
---

```calc
const T = 30 / 365;
const q30 = chain(ACME, { dte: 30 });
const r100 = q30.rows.find((x) => x.strike === 100);
const sBid = 99.99, sAsk = 100.01;
const kPv = 100 * Math.exp(-RATE * T);
const divPv = 100 * (1 - Math.exp(-ACME.q * T));
const fair = kPv + divPv;
const convCost = sAsk + r100.put.ask - r100.call.bid;
const convEdge = fair - convCost;
const revProceeds = sBid + r100.put.bid - r100.call.ask;
const revEdge = revProceeds - fair;
const stale = 3.80;
const staleCost = sAsk + r100.put.ask - stale;
const staleEdge = fair - staleCost;
const fImplied = 100 + Math.exp(RATE * T) * (r100.call.mid - r100.put.mid);
const fModel = bs.forward({ S: 100, T, r: RATE, q: ACME.q });
const convLegs = [{ kind: 'stock', qty: 100, price: sAsk }, { kind: 'put', qty: 1, strike: 100, premium: r100.put.ask, dte: 30, iv: r100.put.iv }, { kind: 'call', qty: -1, strike: 100, premium: r100.call.bid, dte: 30, iv: r100.call.iv }];
const xC = Array.from({ length: 61 }, (_, i) => 85 + i * 0.5);
const borrowFee = 0.03, feeCost = 10000 * borrowFee * 30 / 365;
```

[Put-call parity](#core-04-put-call-parity) says what a call and a put must be worth relative to each other. This Lesson is about the trades that enforce it, the conversion and the reversal, and about what happens when you try to do them yourself. The short version: parity is enforced by firms whose costs are a fraction of yours, so by the time a violation is visible to you it is usually not a violation, or not one you can trade.

## The conversion

A [[conversion]] is three legs at one strike and one expiration:

- long 100 shares,
- long one put,
- short one call.

At expiration, exactly one of the options matters. If the stock is above the strike, the short call is assigned and you sell your shares at the strike. If it is below, you exercise the put and sell your shares at the strike. Either way you end up selling 100 shares at \(K\). The stock price at expiration has no effect at all.

```figure line
{ caption: 'The conversion at expiration, per share. Purple is the share, worth whatever ACME ends at; orange is the long 100 put, which pays below $100; blue is the short 100 call, which costs above $100; dashed black is the three added up. At $90 the put tops the $90 share up to $100; at $110 the short call takes $10 off the $110 share. The total is a flat $100 wherever ACME ends.', alt: 'Line chart of the three conversion legs at expiration: the share rising, the put falling to zero at $100, the short call falling below zero above $100, and their total flat at $100.', x: { min: 85, max: 115, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', label: 'Value per share', zero: true }, series: [{ name: 'Share', tone: 's4', points: xC.map((s) => [s, s]) }, { name: 'Long put', tone: 'put', points: xC.map((s) => [s, Math.max(100 - s, 0)]) }, { name: 'Short call', tone: 'call', points: xC.map((s) => [s, -Math.max(s - 100, 0)]) }, { name: 'Total', tone: 'ink', dash: true, points: xC.map((s) => [s, 100]) }], dots: [{ x: 90, y: 100, tone: 'ink', label: 'At $90: share $90 + put $10', anchor: 'start', below: false }, { x: 110, y: 100, tone: 'ink', label: 'At $110: share $110 − call $10', anchor: 'end', below: true, dy: 8 }, { x: 90, y: 10, tone: 'put' }, { x: 110, y: -10, tone: 'call' }], height: 280 }
```


So a conversion is a loan in disguise. You pay for the shares and the put, receive the call premium, and in return get a fixed \(K\) at expiration plus any dividends paid while you hold the shares. Its fair cost today is what that fixed money is worth today:

\[ S + P - C = K\,e^{-rT} + \text{(today's value of the dividends)} . \]

This is put-call parity rearranged; nothing new has been assumed. If you could put on a conversion for *less* than the right-hand side, you would have locked in a profit.

## The reversal

A [[reversal]] (also called a reverse conversion) is the mirror image:

- short 100 shares,
- short one put,
- long one call.

At expiration you buy back 100 shares at \(K\), whichever option is in the money, and you owe any dividends paid in the meantime to the lender of the shares. You collect the stock and put proceeds and pay the call premium today. A reversal is profitable if what you collect today is *more* than the fair value above, which happens when calls are cheap relative to puts.

```figure exchange
{ caption: `Both trades are loans in disguise; the boxes say what each side holds. A conversion pays about ${usd(fair * 100, 0)} net today for 100 shares, a put and a sold call, collects the dividends along the way and gets back exactly $10,000 for its shares at expiration, whichever option is used: it has lent money. A reversal is the other side: it receives the money today and must pay $10,000 to buy the shares back: it has borrowed.`, alt: `Exchange diagram between you and the market. Conversion: today you pay ${usd(fair * 100, 0)} net for 100 shares and a put while selling a call; at expiration you deliver 100 shares and receive $10,000. Reversal: today you sell borrowed shares and a put and buy a call, receiving ${usd(fair * 100, 0)}; at expiration you pay $10,000 for 100 shares.`, left: 'You', right: 'Market', repeatTitles: true, rows: [
  { label: 'Conv.', stages: [
    { title: 'Conversion: today', leftSub: ['long stock,', 'long put,', 'short call'], rightSub: ['other traders'], flows: [{ dir: 'right', label: `pay ${usd(fair * 100, 0)} net`, kind: 'cash' }, { dir: 'left', label: '100 shares', kind: 'shares' }, { dir: 'left', label: '1 put', kind: 'option' }, { dir: 'right', label: '1 call (sold)', kind: 'option' }] },
    { title: 'Conversion: at expiration', leftSub: ['one option', 'is used'], rightSub: ['the other', 'side'], flows: [{ dir: 'right', label: '100 shares', kind: 'shares' }, { dir: 'left', label: '$10,000 (the strike)', kind: 'cash' }], foot: ['You lent the money:', '$10,000 back, plus dividends'], footTone: 'gain' } ] },
  { label: 'Rev.', stages: [
    { title: 'Reversal: today', leftSub: ['short stock,', 'short put,', 'long call'], rightSub: ['other traders'], flows: [{ dir: 'left', label: `receive ${usd(fair * 100, 0)} net`, kind: 'cash' }, { dir: 'right', label: 'borrowed shares', kind: 'shares' }, { dir: 'right', label: '1 put (sold)', kind: 'option' }, { dir: 'left', label: '1 call', kind: 'option' }] },
    { title: 'Reversal: at expiration', leftSub: ['one option', 'is used'], rightSub: ['the other', 'side'], flows: [{ dir: 'right', label: '$10,000 (the strike)', kind: 'cash' }, { dir: 'left', label: '100 shares', kind: 'shares' }], foot: ['You borrowed the money:', 'pay $10,000, plus dividends owed'], footTone: 'loss' } ] }] }
```


:::derivation Why the conversion's payoff is fixed
At expiration, per share, the conversion holds a share worth \(S_T\), a put worth \(\max(K - S_T, 0)\) and a short call worth \(-\max(S_T - K, 0)\).

If \(S_T \ge K\): \(S_T + 0 - (S_T - K) = K\).

If \(S_T < K\): \(S_T + (K - S_T) - 0 = K\).

The total is \(K\) in both cases. A position worth a certain \(K\) at time \(T\) is worth \(K\,e^{-rT}\) today, plus the dividends it collects on the way. A reversal is the same three legs with every sign flipped, so it is worth \(-K\) at expiration: you pay \(K\) for certain.
:::

## Trying it at the market

:::example A conversion at quoted prices
ACME is quoted $99.99 bid, $100.01 ask. On the December chain, 30 days out, the 100 call is {{ usd(r100.call.bid) }} bid, {{ usd(r100.call.ask) }} ask and the 100 put is {{ usd(r100.put.bid) }} bid, {{ usd(r100.put.ask) }} ask.

**Fair value.** The conversion pays $100 in 30 days, worth \(100\,e^{-rT}\) = {{ usd(kPv, 3) }} today, plus the dividends, which the Course's 2% yield values at about {{ usd(divPv, 3) }} today. Total: {{ usd(fair, 3) }} per share.

**Cost at the market.** You buy the stock at the ask, buy the put at the ask and sell the call at the bid:

\[ {{ num(sAsk) }} + {{ num(r100.put.ask) }} - {{ num(r100.call.bid) }} = {{ num(convCost) }} . \]

You would pay {{ usd(convCost) }} for something worth {{ usd(fair, 3) }}, a loss of {{ usd(-convEdge, 3) }} per share, {{ usd(-convEdge * 100) }} per conversion, before commissions.

**The reversal** fares no better. Selling the stock at the bid and the put at the bid and buying the call at the ask brings in {{ usd(revProceeds) }}, against an obligation worth {{ usd(fair, 3) }}: a loss of {{ usd(-revEdge, 3) }} per share.

The quotes are *consistent* with parity, and the cost of crossing three bid-ask spreads is several times larger than any small gap between them.
:::

```figure ladder
{ caption: `Fair value, ${usd(fair, 3)}, sits between what a reversal brings in at the market (${usd(revProceeds)}) and what a conversion costs (${usd(convCost)}). Three bid-ask spreads wide, the band leaves no room for either trade.`, alt: 'Price ladder showing reversal proceeds below, fair value in the middle and conversion cost above, with the band between shaded as a loss either way.', min: revProceeds - 0.08, max: convCost + 0.08, fmt: 'usd', points: [{ x: revProceeds, label: 'Reversal collects', tone: 's3' }, { x: fair, label: 'Fair value', tone: 'ink' }, { x: convCost, label: 'Conversion costs', tone: 'accent' }], zones: [{ from: revProceeds, to: convCost, label: 'Both trades lose', tone: 'loss' }] }
```


One simplification sits under these numbers. The Course's chain prices ACME's dividend as a 2% continuous yield, and the fair value above uses the same yield, so within the Course's market the conversion is fairly priced and there is no free arbitrage. In a real market ACME's actual $0.50 dividend goes ex on December 10, inside the December expiration, and a desk would price the December conversion off that discrete dividend instead; [the Advanced Track](#advanced-02) shows how.

Here is the conversion in the position builder. The expiration line is flat: whatever ACME does, you get the same result. The chart counts only the stock and the options, so the line sits at {{ usd(payoff.pnlAtExpiry(convLegs, 100)) }}. Add the dividends you collect and subtract the interest your money would have earned in Treasury bills, and you arrive at the loss of {{ usd(-convEdge * 100) }} worked out above.

```tool position-builder
{ title: 'Conversion at market prices: long stock, long 100 put, short 100 call', legs: convLegs, range: [85, 115], editable: false }
```

## When the quotes really are out of line

Suppose a stale order sits in the book: someone is bidding {{ usd(stale) }} for the December 100 call while everything else is unchanged. Now the conversion costs

\[ {{ num(sAsk) }} + {{ num(r100.put.ask) }} - {{ num(stale) }} = {{ num(staleCost) }} \]

against a fair value of {{ usd(fair, 3) }}: an edge of {{ usd(staleEdge, 3) }} per share, {{ usd(staleEdge * 100) }} per conversion. Before you celebrate, count what stands between that number and a real profit:

- **Commissions and fees** on three legs, and again on the way out if you close early.
- **Execution risk.** A mispriced quote is the first thing every market maker's software hits. If you send the legs separately ([[legging]]) and the call bid vanishes after your stock order fills, you own stock you did not want.
- **Early assignment.** ACME options are American. Your short call can be assigned before expiration, typically just before an [[ex-dividend date]], which takes away the dividend you counted on.
- **[[Pin risk]].** If ACME closes exactly at $100 on expiration day, you do not know whether your short call will be assigned, so you do not know whether you will own shares on Monday.
- **Dividend changes.** The fair value counted a dividend. If ACME cuts it, the conversion is worth less.
- **Capital and margin.** The conversion ties up $10,000 of stock for a month to make {{ usd(staleEdge * 100) }} before costs.

```figure ladder
{ caption: `With a stale ${usd(stale)} call bid, the conversion costs ${usd(staleCost)}, below its fair value of ${usd(fair, 3)}: a paper edge of ${usd(staleEdge, 3)} a share, before any of the costs above.`, alt: 'Price ladder with the conversion cost using the stale bid below fair value, the gap shaded as the paper edge.', min: staleCost - 0.1, max: fair + 0.1, fmt: 'usd', points: [{ x: staleCost, label: 'Conversion with stale bid', tone: 'accent' }, { x: fair, label: 'Fair value', tone: 'ink' }], zones: [{ from: staleCost, to: fair, label: 'Paper edge', tone: 'gain' }] }
```


The firms that do conversions and reversals for a living pay a fraction of a cent per share to trade, finance stock at institutional rates and run thousands of these at once. That is why parity violations on liquid options rarely last longer than it takes to type an order.

:::practice What market makers use them for
Market makers do not hunt for conversions as free money. They use them to neutralise inventory. A market maker who has bought calls from customers and sold puts to others is long the call and short the put, which is synthetic long stock; selling 100 shares per contract turns the whole package into a reversal, a position with almost no exposure to ACME's price. They then earn the bid-ask spread they charged customers, not the parity gap.
:::

```figure flow
{ caption: 'How a market maker ends up holding a reversal, with 10 contracts. Customers sell it 10 December 100 calls and buy 10 December 100 puts from it. Long calls plus short puts at one strike are synthetic long stock: 1,000 shares of exposure. Selling 1,000 shares flattens it into 10 reversals, so a move in ACME no longer matters and what is left is the spread it charged the customers.', alt: 'Flowchart: buys 10 calls from customers, sells 10 puts to customers, holds synthetic long 1,000 shares, sells 1,000 shares, holds 10 reversals with little price exposure.', steps: [{ label: 'Buys 10 calls', sub: 'from customers, at the bid' }, { label: 'Sells 10 puts', sub: 'to customers, at the ask' }, { label: 'Long call + short put', sub: 'synthetic long 1,000 shares', tone: 'warn' }, { label: 'Sells 1,000 shares', sub: 'short, borrowed' }, { label: 'Holds 10 reversals', sub: 'no price exposure; keeps the spread', tone: 'accent' }], perRow: 5 }
```


## What a persistent violation tells you

If a gap between the parity value and the quotes persists on a liquid name, assume the market knows something your formula does not. The usual suspects, in order:

1. **Borrow cost.** A reversal requires selling shares short. When shares are hard to borrow, the fee is a cost the formula left out, so puts trade rich and calls cheap, and the reversal that would "capture" it does not pay. This is the most common reason by far.
2. **Dividend expectations.** The market may expect a special dividend, or a cut, that differs from the one you plugged in.
3. **Early exercise value.** Deep in-the-money American puts, and calls just before an ex-dividend date, are worth more than the European formula says.
4. **Stale or one-sided quotes**, especially in thinly traded strikes.

:::rule Selling short requires a borrow (as of 2026)
Under SEC Regulation SHO, a broker-dealer must have borrowed, arranged to borrow, or have reasonable grounds to believe it can borrow a security before accepting a customer's short sale (the "locate" requirement), and must close out failures to deliver within set deadlines. Brokers charge a borrow fee that can be large for hard-to-borrow stocks, and they can recall borrowed shares, forcing you to buy them back.
:::

```figure exchange
{ caption: `What a short sale of 100 ACME shares involves, for the reversal's stock leg, assuming a ${pct(borrowFee, 0)} a year borrow fee. The broker must locate shares before the sale; you then sell them at $99.99 and owe the lender a fee (about ${usd(feeCost)} over 30 days) plus every dividend paid while you are short, $50 on December 10. If the lender recalls the shares, you must buy 100 in the market and hand them back, whatever the price.`, alt: `Exchange diagram. Before the sale, the broker locates 100 shares from a lender. Short sale: the lender's shares come to you and you sell them for $9,999. While short: you pay the lender about ${usd(feeCost)} in fees and $50 of dividends. To close or on recall: you return 100 shares.`, left: 'You', right: 'Lender', leftSub: ['short seller'], rightSub: ['via your broker'], repeatTitles: true, rows: [
  { stages: [{ title: '1. Broker locates shares, then you sell them', flows: [{ dir: 'left', label: '100 borrowed shares', kind: 'shares' }], foot: ['You sell them in the market at $99.99: $9,999 to you'] }] },
  { stages: [{ title: '2. While you are short (30 days)', flows: [{ dir: 'right', label: `borrow fee, about ${usd(feeCost)}`, kind: 'cash' }, { dir: 'right', label: 'the December 10 dividend, $50', kind: 'cash' }], foot: ['Costs a parity formula may have left out'], footTone: 'loss' }] },
  { stages: [{ title: '3. You close, or the lender recalls', flows: [{ dir: 'right', label: '100 shares returned', kind: 'shares' }], foot: ['bought back in the market, at whatever price ACME then trades'] }] }] }
```

:::practice Reading the market's forward from parity
Traders run parity backwards. Solving \(C - P = e^{-rT}(F - K)\) for \(F\) gives \(F = K + e^{rT}(C - P)\). From the December 100 mids, \(F\) = {{ usd(fImplied, 3) }}, against {{ usd(fModel, 3) }} from ACME's 4% rate and 2% yield. When the two agree, the market's carry matches yours. When the implied forward is well below the computed one, the market is pricing a borrow fee or a bigger dividend, and you have just measured it.
:::

```figure ladder
{ caption: `The forward read from the December 100 mids, ${usd(fImplied, 3)}, against the forward computed from 4% rates and a 2% yield, ${usd(fModel, 3)}. They differ by only ${usd(Math.abs(Number(fImplied.toFixed(3)) - Number(fModel.toFixed(3))), 3)}: the market's carry matches the Course's.`, alt: 'Price ladder with spot at $100 and the implied and computed forwards almost on top of each other just above it.', min: 99.9, max: 100.3, fmt: 'usd', points: [{ x: 100, label: 'Spot', tone: 'muted' }, { x: fImplied, label: 'Implied forward', tone: 'accent' }, { x: fModel, label: 'Computed forward', tone: 'ink' }] }
```


:::key
A conversion (long stock, long put, short call) and a reversal (short stock, short put, long call) lock in the strike at expiration, so parity says what they must cost. At retail costs you cannot profit from the small gaps you see, and a large, persistent gap usually means a borrow fee, a dividend surprise or early-exercise value rather than free money.
:::

```quiz
- q: >-
    You hold a conversion on the ACME December 100 strike (long 100 shares, long the put, short the call). At expiration ACME is at $87. What do you end up with?
  choices:
    - >-
      You still own 100 shares, now worth $8,700
    - >-
      You sell 100 shares at $100 by exercising the put, receiving $10,000
    - >-
      Your short call is assigned and you sell 100 shares at $100
  answer: 1
  explain: >-
    Below the strike the call expires worthless and you exercise the put, selling your shares at $100. That is the point of a conversion: you sell at the strike whatever happens. The short call is assigned only when ACME finishes above $100, so the answer about the call being assigned describes the other half of the outcome, not this one.
- q: >-
    A stock is hard to borrow and its puts trade well above parity with its calls. Why does a reversal usually not capture that gap?
  choices:
    - >-
      Because a reversal buys puts, which are the expensive leg
    - >-
      Because a reversal requires shorting the stock, and the borrow fee eats the gap
    - >-
      Because parity does not apply to stocks that are hard to borrow
  answer: 1
  explain: >-
    A reversal is short stock, short put, long call. It sells the rich put and buys the cheap call, which looks attractive, but it also needs a short sale, and the borrow fee is exactly the cost the market priced into the put. Parity still applies; it just needs the borrow fee counted like an extra dividend yield. The answer saying a reversal buys puts has the put leg backwards.
- q: >-
    Using the December 100 quotes in this Lesson, a conversion at market prices costs {{ usd(convCost) }} for a payoff worth {{ usd(fair, 3) }}. What explains most of the loss?
  choices:
    - >-
      Parity is violated in the market's favour
    - >-
      Paying the bid-ask spread on three legs
    - >-
      The dividend you expected was too small
  answer: 1
  explain: >-
    Mid prices satisfy parity to within a cent or two. Buying the stock and put at the ask and selling the call at the bid gives away half a spread on each leg, which adds up to most of the {{ usd(-convEdge, 3) }} per share. Nothing is wrong with the market's pricing; this is simply what it costs a retail trader to cross three spreads.
- q: >-
    A stale bid of {{ usd(stale) }} for the December 100 call gives a conversion an edge of {{ usd(staleEdge * 100) }} per contract on paper. Which risk can remove the dividend you counted on before expiration?
  choices:
    - >-
      Pin risk
    - >-
      Early assignment of the short call before an ex-dividend date
    - >-
      Early exercise of your long put
  answer: 1
  explain: >-
    The holder of an in-the-money American call may exercise the day before the stock goes ex-dividend to collect the dividend. If your short call is assigned, your shares are gone and so is the dividend. Pin risk is real too, but it is about not knowing whether you will be assigned at expiration, not about losing a dividend. Exercising your own put is your choice, so it cannot surprise you.
```
