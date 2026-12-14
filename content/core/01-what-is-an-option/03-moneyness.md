---
title: In, at and out of the money
summary: Classify any call or put as in, at or out of the money, and explain why that one fact shapes its price, its behavior and what happens at expiration.
---

```calc
const T = 30 / 365;
const S = ACME.spot;
const m = (x) => usd(x, Math.abs(x * 100 - Math.round(x * 100)) < 1e-6 ? 2 : 3);
const q = chain(ACME, { dte: 30 });
const row = (k) => q.rows.find((r) => r.strike === k);
const pITM = (K, type) => bs.probITM({ S, K, T, r: RATE, q: ACME.q, sigma: smileIV(ACME, K, T), type });
const status = (K, type, s = S) => {
  const itm = type === 'call' ? s > K : s < K;
  if (K === s) return 'at the money';
  return itm ? 'in the money' : 'out of the money';
};
const tableRows = [85, 90, 95, 100, 105, 110, 115].map((K) =>
  `| ${status(K, 'call')} | ${m(row(K).call.mid)} | **$${K}** | ${m(row(K).put.mid)} | ${status(K, 'put')} |`
).join('\n');
const S2 = 107;
const ks = q.rows.map((r) => r.strike).filter((k) => k >= 75 && k <= 125);
const d = (K) => row(K).call.delta;
const ret = (K, x) => (Math.max(x - K, 0) - row(K).call.mid) / row(K).call.mid;
const g = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
```

Every option is either worth exercising right now or it is not. That single distinction, called [[moneyness]], tells you a great deal about an option before you look at anything else: roughly what it costs, how much it moves when the stock moves, and what will happen to it at expiration if nothing changes. Traders use the vocabulary constantly, so it is worth getting exact.

## The three states

Compare the strike with the current stock price.

A **call** is:

- [[In the money]] (ITM) when the stock is **above** the strike. The right to buy below the market price is worth something today.
- [[At the money]] (ATM) when the stock is at the strike.
- [[Out of the money]] (OTM) when the stock is **below** the strike. Nobody would exercise a right to pay more than the market price.

A **put** is the mirror image:

- In the money when the stock is **below** the strike: the right to sell above the market price is worth something.
- At the money when the stock is at the strike.
- Out of the money when the stock is **above** the strike.

The rule that never fails: an option is in the money when exercising it right now would be better than trading the stock in the market.

```figure ladder
{ caption: 'One strike, two verdicts. The line is the stock price; the mark in the middle is a $100 strike shared by a call and a put. Blue is every price where the 100 call is in the money and the 100 put out of it; orange is the reverse. With ACME at $110 the call is $10 in the money and the put $10 out; at $90 it flips. Only at $100 are both at the money.', alt: 'Price line from $85 to $115 with the $100 strike marked. Below it: call out of the money, put in the money. Above it: call in the money, put out of the money. Example prices $90 and $110 marked.', min: 85, max: 115, points: [{ x: 90, label: 'ACME $90: put ITM $10', tone: 'put', hideValue: true }, { x: 100, label: 'Strike, both ATM', tone: 'ink' }, { x: 110, label: 'ACME $110: call ITM $10', tone: 'call', hideValue: true }], zones: [{ to: 100, label: 'Call OTM · Put ITM', tone: 'put' }, { from: 100, label: 'Call ITM · Put OTM', tone: 'call' }] }
```


In practice "at the money" is loose. The stock is rarely exactly at a strike, so traders call the strike *nearest* the stock price the ATM strike, and options a strike or two either side of it "near the money". Options far from the stock price are "deep" in or out of the money.

```figure ladder
{ caption: 'The December strikes with ACME at $100, grouped the way traders talk about them. The tick at $100 is the ATM strike; the strikes a step or two either side are near the money; the strikes far below are deep in the money for calls (deep out of the money for puts), and the strikes far above the reverse.', alt: 'Strike line from $75 to $125 with ACME at $100 marked as the ATM strike, a near-the-money band from $95 to $105, a deep band below $85 and a deep band above $115.', min: 75, max: 125, points: [80, 85, 90, 95, 105, 110, 115, 120].map((k) => ({ x: k, label: '', tone: 'ink' })).concat([{ x: 100, label: 'ATM', tone: 'accent' }]), zones: [{ to: 85, label: 'Deep: calls ITM, puts OTM', tone: 'call' }, { from: 95, to: 105, label: 'Near the money', tone: 'neutral' }, { from: 115, label: 'Deep: calls OTM, puts ITM', tone: 'put' }] }
```

:::example Classifying the ACME December chain
ACME is at $100. Here are the December midpoint prices (the average of the bid and the ask) around the money:

| Call | Call mid | Strike | Put mid | Put |
|---|---|---|---|---|
{{ tableRows }}

Read across any row. At the 90 strike the call is in the money (the right to buy at $90 a stock worth $100) and the put is out of the money (the right to sell at $90 a stock you could sell for $100). At 110 it is the other way round. At 100 both are at the money.

Now look at the prices. The ITM 90 call costs {{ m(row(90).call.mid) }}; the OTM 110 call costs {{ m(row(110).call.mid) }}. Puts run the other way: the OTM 90 put is {{ m(row(90).put.mid) }} and the ITM 110 put is {{ m(row(110).put.mid) }}. In-the-money options are expensive because they already contain value you could take by exercising. Out-of-the-money options are cheap because they hold nothing but the chance that the stock gets there.
:::

```figure line
{ caption: `The table as two curves. Blue is the December call's mid at each strike, orange the put's. Calls get cheaper as the strike rises and puts dearer, crossing near the $100 strike: the in-the-money 90 call costs ${m(row(90).call.mid)} against ${m(row(110).call.mid)} for the out-of-the-money 110 call, and the 90 put ${m(row(90).put.mid)} against ${m(row(110).put.mid)} for the 110 put.`, alt: 'Line chart of December call and put midpoint prices against strike from $85 to $120: the call line falls, the put line rises, and they cross near $100.', x: { min: 85, max: 120, fmt: 'strike', label: 'Strike' }, y: { fmt: 'usd0', label: 'Mid price per share', zero: true }, series: [{ name: 'Call mid', tone: 'call', points: ks.filter((k) => k >= 85 && k <= 120).map((k) => [k, row(k).call.mid]) }, { name: 'Put mid', tone: 'put', points: ks.filter((k) => k >= 85 && k <= 120).map((k) => [k, row(k).put.mid]) }], dots: [{ x: 90, y: row(90).call.mid, label: `90 call ${m(row(90).call.mid)}`, tone: 'call', anchor: 'start' }, { x: 110, y: row(110).call.mid, label: `110 call ${m(row(110).call.mid)}`, tone: 'call', below: false, anchor: 'start' }, { x: 110, y: row(110).put.mid, label: `110 put ${m(row(110).put.mid)}`, tone: 'put', below: true, anchor: 'start' }, { x: 90, y: row(90).put.mid, label: `90 put ${m(row(90).put.mid)}`, tone: 'put', below: false, anchor: 'end' }] }
```


Notice that at any one strike, the call and the put are always on opposite sides. If the call is in the money, the put at the same strike is out of the money, and the other way round. Only at the money are both in the same state.

## Moneyness moves with the stock

Moneyness is not a property of the contract; it is a relationship between the strike and today's stock price, so it changes every time the stock ticks. An option you bought out of the money can be in the money by lunchtime.

:::example ACME rallies to $107
Suppose ACME rises from $100 to ${{ num(S2, 0) }}.

- The December 105 call, out of the money when ACME was $100, is now {{ status(105, 'call', S2) }} by {{ usd(S2 - 105) }}.
- The December 105 put, in the money by $5 before, is now {{ status(105, 'put', S2) }}.
- The 110 call is still {{ status(110, 'call', S2) }}, but by {{ usd(110 - S2) }} instead of $10.
- The ATM strike, the one nearest the stock, is now 105, not 100.
:::

```figure ladder
{ caption: `The same strikes after the move to ${usd(S2, 0)}. Grey marks where ACME was, teal where it is now. The blue band is how far the 105 call is now in the money, ${usd(S2 - 105, 0)} (so the 105 put, in the money by $5 before, is now out of it); the grey band is how far the 110 call is still out of the money, ${usd(110 - S2, 0)} instead of $10. The strike nearest the stock, the new ATM strike, is 105.`, alt: `Price line from $97 to $113 showing ACME moving from $100 to ${usd(S2, 0)}, past the 105 strike and short of the 110 strike.`, min: 97, max: 113, points: [{ x: 100, label: 'ACME was', tone: 'muted' }, { x: 105, label: 'New ATM strike', tone: 'ink' }, { x: S2, label: 'ACME', tone: 'accent' }, { x: 110, label: '', tone: 'ink' }], zones: [{ from: 105, to: S2, label: `105 call ITM ${usd(S2 - 105, 0)} · 105 put OTM`, tone: 'call' }, { from: S2, to: 110, label: `110 call OTM ${usd(110 - S2, 0)}`, tone: 'neutral' }] }
```


Only one moment makes moneyness final: the close on expiration day. An option that is in the money then has value and is normally exercised; one that is out of the money expires worthless. Everything before that is a snapshot.

```figure flow
{ caption: `How moneyness becomes final, using the strikes from the example with ACME closing at ${usd(S2, 0)} on expiration day. The first box is the closing price; the second compares it with each strike; the two boxes on the right are the endings. The 105 call, ${usd(S2 - 105, 0)} in the money, is exercised and worth ${usd((S2 - 105) * 100, 0)} a contract; the 110 call, still ${usd(110 - S2, 0)} out, expires worthless.`, alt: `Flowchart: the expiration close of ${usd(S2, 0)} is compared with each strike; the 105 call is in the money and exercised, worth ${usd((S2 - 105) * 100, 0)}; the 110 call is out of the money and expires worthless.`, steps: [{ label: `Close on ${longDate(expiryDate(30)).replace(', 2026', '')}`, sub: `say ACME ${usd(S2, 0)}` }, { label: 'Compare with each strike', sub: 'call ITM if ACME is above it' }], branches: [{ label: `105 call: ITM by ${usd(S2 - 105, 0)}`, sub: `exercised; worth ${usd((S2 - 105) * 100, 0)} a contract`, tone: 'call' }, { label: `110 call: OTM by ${usd(110 - S2, 0)}`, sub: 'expires worthless', tone: 'muted' }] }
```

## Measuring how far

"Out of the money" covers both an option one dollar away and one forty dollars away, which behave nothing alike. Traders measure the distance in three ways:

- **In dollars.** The 110 call is $10 out of the money.
- **In percent of the stock price.** The 110 call is {{ pct((110 - S) / S, 0) }} out of the money; the 90 put is also {{ pct((S - 90) / S, 0) }} out of the money. Percent lets you compare a $20 stock with a $2,000 one.
- **By [[delta]].** A number between 0 and 1 for calls (0 and −1 for puts) that every chain shows. Deep ITM options have deltas near 1, ATM near 0.5, far OTM near 0. Traders say "the 30-delta call" instead of naming a strike. [Reading an options chain](#core-02) introduces the column and [The Greeks in practice](#core-05) explains it fully.

```figure line
{ caption: `Delta across the December strikes, with ACME at $100. Blue is each call's delta, orange each put's. The deep ITM 80 call has a delta of ${num(d(80))}, the ATM 100 call ${num(d(100))}, the far OTM 120 call ${num(d(120))}; the put line is the same shape shifted down by one, running from near 0 at low strikes to near −1 at high ones.`, alt: 'Line chart of December call delta falling from near 1 to near 0 as strike rises from $75 to $125, and put delta falling from near 0 to near −1.', x: { min: 75, max: 125, fmt: 'strike', label: 'Strike (ACME at $100)' }, y: { fmt: 'num', label: 'Delta', zero: true }, series: [{ name: 'Call delta', tone: 'call', points: ks.map((k) => [k, d(k)]) }, { name: 'Put delta', tone: 'put', points: ks.map((k) => [k, row(k).put.delta]) }], marks: [{ x: 100, label: 'ATM' }], dots: [{ x: 80, y: d(80), label: `80 call ${num(d(80))}`, tone: 'call', below: true, anchor: 'start' }, { x: 100, y: d(100), label: `100 call ${num(d(100))}`, tone: 'call', below: false, anchor: 'start' }, { x: 120, y: d(120), label: `120 call ${num(d(120))}`, tone: 'call', below: true, anchor: 'end' }] }
```


Distance matters because it decides how likely the option is to finish in the money. Option prices themselves imply a rough probability for this. For the December options, they put the chance of the 90 call finishing in the money at about {{ pct(pITM(90, 'call'), 0) }}, the 100 call at about {{ pct(pITM(100, 'call'), 0) }}, and the 110 call at about {{ pct(pITM(110, 'call'), 0) }}. These are market-implied figures, not forecasts, and [What drives an option's price](#core-04) explains where they come from. The pattern is what matters here: the further out of the money, the less likely, and the cheaper.

```figure compare
{ caption: `Each bar is the market-implied chance that a December call finishes in the money, with the call's distance from ACME's $100 under it. The 90 call, already $10 in, needs ACME only to stay above $90: about ${pct(pITM(90, 'call'), 0)}. The 100 call needs any rise: ${pct(pITM(100, 'call'), 0)}. The 110 call needs a ${pct((110 - S) / S, 0)} rise in a month: ${pct(pITM(110, 'call'), 0)}.`, alt: `Bar chart of risk-neutral probability of finishing in the money: 90 call ${pct(pITM(90, 'call'), 0)}, 100 call ${pct(pITM(100, 'call'), 0)}, 110 call ${pct(pITM(110, 'call'), 0)}.`, fmt: 'pct', axisFmt: 'pct', series: [{ name: 'Chance of finishing in the money', tone: 'call' }], groups: [{ K: 90, d: '$10 ITM' }, { K: 100, d: 'ATM' }, { K: 110, d: '$10 OTM' }].map((o) => ({ label: `${o.K} call (${o.d})`, values: [pITM(o.K, 'call')] })) }
```


## Why it matters for what you trade

Moneyness is the first dial you turn when choosing an option.

- **Deep in the money** options behave most like the stock. They cost the most, move nearly dollar for dollar with the shares and are the least likely to expire worthless.
- **At the money** options are the middle ground. They have the most time value of any strike (the next Lesson explains this) and respond most to changes in volatility.
- **Out of the money** options are cheap and need the stock to move before they are worth anything at expiration. Most of them expire worthless. When they do pay, the percentage return can be very large, which is why they attract beginners and why beginners lose money on them.

```figure line
{ caption: `Return at expiration on the money each December call costs at its mid. Dashed purple is the deep ITM 90 call, teal the ATM 100 call, blue the OTM 110 call. At $115 the 110 call returns ${pct(ret(110, 115), 0)} against ${pct(ret(90, 115), 0)} for the deep ITM 90 call; but at $105 the 110 call has lost everything while the 90 call is up ${pct(ret(90, 105), 0)}.`, alt: 'Line chart of percent return at expiration for the 90, 100 and 110 calls against ACME from $90 to $120. The 110 call sits at −100% until $110 and then rises most steeply.', x: { min: 90, max: 120, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'pct', label: 'Return on premium', zero: true, min: -4.5 }, series: [90, 100, 110].map((K, i) => ({ name: `${K} call (${i === 0 ? 'deep ITM' : i === 1 ? 'ATM' : 'OTM'})`, tone: ['s4', 'accent', 'call'][i], dash: i === 0, points: g(90, 120).map((x) => [x, ret(K, x)]) })), dots: [{ x: 115, y: ret(110, 115), label: `110 call ${pct(ret(110, 115), 0)}`, tone: 'call', anchor: 'end', below: false }, { x: 115, y: ret(90, 115), label: `90 call ${pct(ret(90, 115), 0)}`, tone: 's4', anchor: 'start', below: true }, { x: 105, y: ret(90, 105), label: `90 call at $105: ${pct(ret(90, 105), 0)}`, tone: 's4', anchor: 'end', below: false }, { x: 105, y: ret(110, 105), label: '110 call: all lost', tone: 'call', below: true, anchor: 'end' }] }
```


[Payoffs at expiration](#core-03) works through the trade-off between strikes in detail.

In the pricer below, drag the stock price across the 105 strike and watch the call go from out of the money to in the money. Then drag the days to expiration down toward zero: below $105 the price collapses toward nothing, and above it the price settles at the stock price minus $105.

```tool pricer
{ S: 100, K: 105, dte: 30, iv: smileIV(ACME, 105, 30 / 365), type: 'call' }
```

:::key
A call is in the money when the stock is above the strike; a put is in the money when the stock is below it. At any one strike, the call and put are on opposite sides. Moneyness changes as the stock moves and becomes final only at the close on expiration day.
:::

```quiz
- q: >-
    ACME is at $103. Which of these December options is in the money?
  choices:
    - >-
      The 105 call
    - >-
      The 100 put
    - >-
      The 105 put
    - >-
      The 110 call
  answer: 2
  explain: >-
    A put is in the money when the stock is below the strike: $103 is below $105, so the right to sell at $105 is worth $2 today. The 105 call is the tempting choice because 105 is close, but a call needs the stock above the strike, and $103 is not. The 100 put is out of the money (stock above strike) and the 110 call is $7 out of the money.
- q: >-
    ACME is at $100. The 95 call is in the money. What is the 95 put?
  choices:
    - >-
      In the money
    - >-
      At the money
    - >-
      Out of the money
  answer: 2
  explain: >-
    At any one strike the call and the put sit on opposite sides. Selling at $95 a stock worth $100 is worse than selling in the market, so the 95 put is out of the money. Both are at the money only when the stock is at the strike.
- q: >-
    You bought an ACME December 105 call when ACME was at $100. With a week left, ACME is at {{ usd(S2) }}. How would a trader describe your call now?
  choices:
    - >-
      Still out of the money, because it was bought out of the money
    - >-
      In the money by {{ usd(S2 - 105) }}
    - >-
      At the money
  answer: 1
  explain: >-
    Moneyness compares the strike with the stock price now, not when you traded. With ACME at {{ usd(S2) }}, the right to buy at $105 is worth {{ usd(S2 - 105) }} a share today, so the call is in the money by that amount. The option's terms never changed; the stock did.
- q: >-
    Why does the December 110 call cost so much less than the December 90 call?
  choices:
    - >-
      The 110 call has less time until expiration
    - >-
      The 90 call is in the money and already holds value you could take by exercising; the 110 call needs ACME to rise $10 before it is worth anything at expiration
    - >-
      Calls with higher strikes always have higher implied volatility
  answer: 1
  explain: >-
    Both expire on the same day, so time is not the difference. The 90 call contains $10 a share of value right now plus some time value; the 110 call is only a bet that ACME rises above $110, which the market prices at roughly a {{ pct(pITM(110, 'call'), 0) }} chance. Implied volatility does vary by strike, but on ACME it is actually lower at 110 than at 90, so it cannot explain the gap.
```
