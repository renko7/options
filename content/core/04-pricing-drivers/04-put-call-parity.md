---
title: Put-call parity
summary: Derive the exact link between a call and a put at the same strike, and use it to build any position synthetically from the others.
---

```calc
const T = 30 / 365;
const q30 = chain(ACME, { dte: 30 });
const r100 = q30.rows.find((x) => x.strike === 100);
const r105 = q30.rows.find((x) => x.strike === 105);
const c100 = bs.price({ S: 100, K: 100, T, r: RATE, q: ACME.q, sigma: r100.call.iv, type: 'call' });
const p100 = bs.price({ S: 100, K: 100, T, r: RATE, q: ACME.q, sigma: r100.put.iv, type: 'put' });
const sPv = 100 * Math.exp(-ACME.q * T);
const kPv = 100 * Math.exp(-RATE * T);
const midDiff = r100.call.mid - r100.put.mid;
const c105 = Number(r105.call.theo.toFixed(2));
const p105 = Number(r105.put.theo.toFixed(2));
const cc = [{ kind: 'stock', qty: 100, price: 100 }, { kind: 'call', qty: -1, strike: 105, premium: c105 }];
const sp = [{ kind: 'put', qty: -1, strike: 105, premium: p105 }];
const gap = payoff.pnlAtExpiry(cc, 100) - payoff.pnlAtExpiry(sp, 100);
const intK = 10500 * (1 - Math.exp(-RATE * T));
const divS = 10000 * (1 - Math.exp(-ACME.q * T));
const vGrid = Array.from({ length: 41 }, (_, i) => 0.10 + i * 0.01);
const cpAt = (v, type) => bs.price({ S: 100, K: 100, T, r: RATE, q: ACME.q, sigma: v, type });
const xG = Array.from({ length: 81 }, (_, i) => 80 + i * 0.5);
const ppLegs = [{ kind: 'stock', qty: 100, price: 100 }, { kind: 'put', qty: 1, strike: 100, premium: Number(r100.put.theo.toFixed(2)) }];
const lcLegs = [{ kind: 'call', qty: 1, strike: 100, premium: Number(r100.call.theo.toFixed(2)) }];
const c100r = Number(r100.call.theo.toFixed(2)), p100r = Number(r100.put.theo.toFixed(2));
const syn = {
  longStock: [{ kind: 'call', qty: 1, strike: 100, premium: c100r }, { kind: 'put', qty: -1, strike: 100, premium: p100r }],
  shortStock: [{ kind: 'call', qty: -1, strike: 100, premium: c100r }, { kind: 'put', qty: 1, strike: 100, premium: p100r }],
  longCall: [{ kind: 'stock', qty: 100, price: 100 }, { kind: 'put', qty: 1, strike: 100, premium: p100r }],
  longPut: [{ kind: 'stock', qty: -100, price: 100 }, { kind: 'call', qty: 1, strike: 100, premium: c100r }],
  shortCall: [{ kind: 'stock', qty: -100, price: 100 }, { kind: 'put', qty: -1, strike: 100, premium: p100r }],
  shortPut: [{ kind: 'stock', qty: 100, price: 100 }, { kind: 'call', qty: -1, strike: 100, premium: c100r }],
};
const mis = 0.20, aCost = (c100 - mis) + kPv, bCost = p100 + sPv;
const eePrem = (K) => binomial.price({ S: 100, K, T, r: RATE, q: ACME.q, sigma: 0.30, type: 'put', american: true, steps: 300 }).price - binomial.price({ S: 100, K, T, r: RATE, q: ACME.q, sigma: 0.30, type: 'put', american: false, steps: 300 }).price;
```

Calls and puts look like two separate markets: one for people who expect a rise, one for people who expect a fall. They are not. At the same strike and expiration, a call and a put are tied together by an equation that holds no matter what anyone thinks the stock will do. Once you know the call price, the stock price, the rate and the dividend, you know the put price. This Lesson derives that equation, called [[put-call parity]], and shows its most useful consequence: any option position can be rebuilt from other instruments.

## Two portfolios with the same payoff

The argument uses [[European-style options|European-style option]], which can only be exercised at expiration; the end of the Lesson says what changes for American-style ACME options. Use the same notation as before: \(C\) and \(P\) are today's call and put prices at strike \(K\) with \(T\) years to expiration, \(S\) is the stock price, \(r\) the rate and \(q\) the dividend yield.

:::derivation Put-call parity
Build two portfolios today.

**Portfolio A:** one call, plus cash of \(K\,e^{-rT}\) invested at the risk-free rate. The cash grows to exactly \(K\) by expiration.

**Portfolio B:** one put, plus \(e^{-qT}\) shares with dividends reinvested. As in the [forward price Derivation](#core-04-volatility-and-carry), that holding grows to exactly one share by expiration.

Let \(S_T\) be the stock price at expiration. Look at each portfolio's value then, in the two cases that can happen.

| | Stock finishes at or above the strike, \(S_T \ge K\) | Stock finishes below the strike, \(S_T < K\) |
|---|---|---|
| Portfolio A | Call worth \(S_T - K\), plus cash \(K\): total \(S_T\) | Call worthless, plus cash \(K\): total \(K\) |
| Portfolio B | Put worthless, plus one share: total \(S_T\) | Put worth \(K - S_T\), plus one share: total \(K\) |

In every case the two portfolios are worth the same at expiration: the larger of \(S_T\) and \(K\). Neither can be exercised early, so nothing can make them differ before then.

Two things that are guaranteed to be worth the same at a future date must cost the same today. If they did not, you could buy the cheaper one and sell the dearer one, collect the difference now, and owe nothing at expiration, because the two positions cancel exactly. So

\[ C + K\,e^{-rT} = P + S\,e^{-qT} . \]

Subtract \(P\) and \(K\,e^{-rT}\) from both sides to get the form traders use:

\[ C - P = S\,e^{-qT} - K\,e^{-rT} . \]

Since the forward price is \(F = S\,e^{(r-q)T}\), the right-hand side can also be written \(e^{-rT}(F - K)\): a call minus a put at the same strike is worth today's value of the forward minus the strike.
:::

```figure stack
{ caption: `The two portfolios for the 100 strike in two outcomes, per share, ignoring the tiny discounting: green is cash, purple the share, blue the call, orange the put. At $90 the call is worthless and the cash makes up $100; the put pays ${usd(bs.intrinsic({ S: 90, K: 100, type: 'put' }), 0)} on top of a $90 share. At $115 it is the other way round. Both portfolios always end at the larger of the stock and the strike.`, alt: 'Four stacked bars: portfolio A and portfolio B with ACME at $90, both totalling $100; portfolio A and B with ACME at $115, both totalling $115.', fmt: 'usd0', bars: [{ label: 'A at $90: call + cash', parts: [{ label: 'Call', value: 0, tone: 'call' }, { label: 'Cash', value: 100, tone: 'accent' }] }, { label: 'B at $90: put + share', parts: [{ label: 'Share', value: 90, tone: 's4' }, { label: 'Put', value: bs.intrinsic({ S: 90, K: 100, type: 'put' }), tone: 'put' }] }, { label: 'A at $115: call + cash', parts: [{ label: 'Cash', value: 100, tone: 'accent' }, { label: 'Call', value: bs.intrinsic({ S: 115, K: 100, type: 'call' }), tone: 'call' }] }, { label: 'B at $115: put + share', parts: [{ label: 'Share', value: 115, tone: 's4' }, { label: 'Put', value: 0, tone: 'put' }] }], labelWidth: 170 }
```


The step "same future value, same price today" is the most important argument in option pricing. A trade that makes money with no risk and no money put up is called an [[arbitrage]]. Markets full of professionals with computers do not leave arbitrages lying around for long, so prices that would allow one get traded back into line. Parity is what that pressure produces.

```figure flow
{ caption: `How an arbitrage would work if parity broke, per share on the December 100 options. Suppose the call traded ${usd(mis)} below its parity price. Portfolio A (call plus cash) would then cost ${usd(aCost, 3)} and portfolio B (put plus shares) ${usd(bCost, 3)}. A trader buys A, sells B, pockets the ${usd(mis)} difference today, ${usd(mis * 100, 0)} a contract, and owes nothing at expiration, because both portfolios are then worth the larger of ACME and $100. Traders doing exactly that push the call back up.`, alt: `Flowchart: buy portfolio A for ${usd(aCost, 3)}, sell portfolio B for ${usd(bCost, 3)}, keep ${usd(mis)} today; at expiration both are worth the larger of ACME and $100 and cancel.`, steps: [{ label: `Buy A: ${usd(aCost, 3)}`, sub: `call ${usd(c100 - mis, 3)} (too cheap) + cash ${usd(kPv, 3)}` }, { label: `Sell B: ${usd(bCost, 3)}`, sub: `put ${usd(p100, 3)} + shares ${usd(sPv, 3)}` }, { label: `Keep ${usd(mis)} today`, sub: `${usd(mis * 100, 0)} per contract, no risk`, tone: 'gain' }, { label: 'Expiration: they cancel', sub: 'A and B both worth the larger of ACME and $100', tone: 'accent' }], perRow: 4 }
```


## Checking it on ACME

:::example The December 100 call and put
ACME is at $100. The December options expire in 30 days. The right-hand side of parity is

\[ S\,e^{-qT} - K\,e^{-rT} = {{ num(sPv, 3) }} - {{ num(kPv, 3) }} = {{ num(sPv - kPv, 3) }} . \]

So the 100 call should be worth {{ usd(sPv - kPv, 3) }} more than the 100 put. At ACME's 30% volatility the two are worth {{ usd(c100, 3) }} and {{ usd(p100, 3) }}, a difference of {{ usd(c100 - p100, 3) }}, exactly as parity says.

On the chain the 100 call's mid is {{ usd(r100.call.mid, 3) }} and the put's mid is {{ usd(r100.put.mid, 3) }}, a difference of {{ usd(midDiff, 3) }}. That is within a couple of cents of the parity value, which is as close as quotes in five-cent increments and a [[bid-ask spread]] of {{ usd(r100.call.ask - r100.call.bid) }} allow.
:::

```figure stack
{ caption: `Parity on the December 100 options: the call (${usd(c100)}) equals the put (${usd(p100)}) plus the carry gap \\(S\\,e^{-qT} - K\\,e^{-rT}\\), ${usd(sPv - kPv, 3)}. The two bars are the same length.`, alt: 'Two stacked bars of equal length: the December 100 call, and the December 100 put plus the parity gap.', fmt: 'usd', bars: [{ label: 'December 100 call', parts: [{ label: 'Call', value: c100, tone: 'call' }] }, { label: 'Put + carry gap', parts: [{ label: 'Put', value: p100, tone: 'put' }, { label: 'Gap', value: sPv - kPv, tone: 'accent' }] }] }
```


Notice what the equation did not need: volatility. Parity is model-free. Whatever volatility the market uses to price the call, it must use the same one for the put at that strike, or parity breaks. This is why a call and a put at the same strike always show nearly the same [[implied volatility]] on a chain.

```figure line
{ caption: `Blue is the December 100 call, dashed orange the December 100 put, each priced at every volatility from 10% to 50%; black is the call minus the put. Both prices rise steeply, but the gap between them never moves from ${usd(sPv - kPv, 3)}: parity does not care which volatility the market uses, as long as it uses the same one for both.`, alt: 'Line chart: call and put prices rising together with volatility, and their difference a flat line near zero.', x: { min: 0.10, max: 0.50, fmt: 'pct', label: 'Volatility used for both options' }, y: { fmt: 'usd0', label: 'Price per share', zero: true }, series: [{ name: '100 call', tone: 'call', points: vGrid.map((v) => [v, cpAt(v, 'call')]) }, { name: '100 put', tone: 'put', dash: true, points: vGrid.map((v) => [v, cpAt(v, 'put')]) }, { name: 'Call − put', tone: 'ink', flat: true, points: vGrid.map((v) => [v, cpAt(v, 'call') - cpAt(v, 'put')]) }], dots: [{ x: 0.45, y: cpAt(0.45, 'call') - cpAt(0.45, 'put'), tone: 'ink', label: `Call − put: ${usd(sPv - kPv, 3)} at every volatility`, anchor: 'end', below: false }] }
```


## Synthetic positions

Parity has four pieces: a call, a put, the stock and cash. Rearrange it and any one piece equals a combination of the other three. A combination that reproduces another instrument's payoff is a [[synthetic position]].

Ignoring the small cash and carry terms, which only shift the profit by a constant, the six synthetics are:

| You want | Build it with | Rearranged parity |
|---|---|---|
| Long stock | long call + short put | \(S \approx C - P\) |
| Short stock | short call + long put | \(-S \approx P - C\) |
| Long call | long stock + long put | \(C \approx S + P\) |
| Long put | short stock + long call | \(P \approx C - S\) |
| Short call | short stock + short put | \(-C \approx -S - P\) |
| Short put | long stock + short call | \(-P \approx S - C\) |

The calls and puts in each line share one strike and one expiration. Two of these lines describe strategies you will meet as named trades. Long stock plus a long put is a [[protective put]], and the table says it is the same position as a long call. Long stock plus a short call is a [[covered call]], and the table says it is a short put.

```figure payoffs
{ caption: `The six lines of the table, each built from the other pieces with the December 100 options (call ${usd(c100r)}, put ${usd(p100r)}) and 100 shares at $100, profit or loss at expiration from $80 to $120. Each panel's title says what the combination copies; its shape is that instrument's shape, shifted by the small carry gap.`, alt: 'Six small payoff charts: call minus put is a rising diagonal like long stock; put minus call a falling diagonal like short stock; stock plus put a long-call hockey stick; call minus stock a long-put hockey stick; short stock plus short put a short-call shape; stock minus call a short-put shape.', cols: 2, panels: [
  { title: 'Long stock = long call + short put', tone: 'accent', legs: syn.longStock, range: [80, 120], notes: ['A diagonal through $100, like 100 shares'] },
  { title: 'Short stock = short call + long put', tone: 'accent', legs: syn.shortStock, range: [80, 120], notes: ['A falling diagonal, like 100 shares short'] },
  { title: 'Long call = long stock + long put', tone: 'call', legs: syn.longCall, range: [80, 120], notes: [`Loss capped below $100; gains above`] },
  { title: 'Long put = short stock + long call', tone: 'put', legs: syn.longPut, range: [80, 120], notes: ['Gains below $100; loss capped above'] },
  { title: 'Short call = short stock + short put', tone: 'call', legs: syn.shortCall, range: [80, 120], notes: ['Gain capped below $100; losses above'] },
  { title: 'Short put = long stock + short call', tone: 'put', legs: syn.shortPut, range: [80, 120], notes: ['Losses below $100; gain capped above'] } ] }
```

```figure line
{ caption: `Orange is 100 shares bought at $100 with a December 100 put under them (a protective put); dashed blue is one December 100 call on its own. They have the same bent shape, both losing at most a fixed amount below $100 and gaining without limit above. The two lines sit only ${usd(Math.abs(payoff.pnlAtExpiry(ppLegs, 120) - payoff.pnlAtExpiry(lcLegs, 120)))} apart, and that gap is carry.`, alt: 'Two expiration P&L lines with the same hockey-stick shape: stock plus 100 put, and a long 100 call, nearly on top of each other.', x: { min: 80, max: 120, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true, min: -1000 }, series: [{ name: 'Stock + 100 put', tone: 'put', points: xG.map((x) => [x, payoff.pnlAtExpiry(ppLegs, x)]) }, { name: '100 call', tone: 'call', dash: true, points: xG.map((x) => [x, payoff.pnlAtExpiry(lcLegs, x)]) }], dots: [{ x: 88, y: payoff.pnlAtExpiry(ppLegs, 88), tone: 'put', label: `Worst case: stock + put ${signedUsd(payoff.pnlAtExpiry(ppLegs, 88), 0)}, call ${signedUsd(payoff.pnlAtExpiry(lcLegs, 88), 0)}`, anchor: 'start', below: true, dx: -40 }, { x: 116, y: payoff.pnlAtExpiry(ppLegs, 116), tone: 'put', label: `At $116: ${signedUsd(payoff.pnlAtExpiry(ppLegs, 116), 0)} and ${signedUsd(payoff.pnlAtExpiry(lcLegs, 116), 0)}`, anchor: 'end', below: false }] }
```


:::example A covered call and a short put are the same trade
Two Learners want the same thing from ACME over the next 30 days.

- One buys 100 shares at $100 and sells the December 105 call at {{ usd(c105) }}: a covered call.
- The other sells the December 105 put at {{ usd(p105) }} and keeps $10,500 in Treasury bills in case of assignment: a cash-secured put.

Their profit or loss at expiration, counting only the stock and the options:

| ACME at expiration | Covered call | Short put |
|---|---|---|
| $85 | {{ usd(payoff.pnlAtExpiry(cc, 85)) }} | {{ usd(payoff.pnlAtExpiry(sp, 85)) }} |
| $95 | {{ usd(payoff.pnlAtExpiry(cc, 95)) }} | {{ usd(payoff.pnlAtExpiry(sp, 95)) }} |
| $100 | {{ usd(payoff.pnlAtExpiry(cc, 100)) }} | {{ usd(payoff.pnlAtExpiry(sp, 100)) }} |
| $105 | {{ usd(payoff.pnlAtExpiry(cc, 105)) }} | {{ usd(payoff.pnlAtExpiry(sp, 105)) }} |
| $115 | {{ usd(payoff.pnlAtExpiry(cc, 115)) }} | {{ usd(payoff.pnlAtExpiry(sp, 115)) }} |

The two columns differ by the same {{ usd(gap) }} at every price. That gap is carry, which the table leaves out. The put seller earns about {{ usd(intK) }} of interest on the $10,500 in bills; the stock owner collects dividends, which the 2% yield used to price these options values at about {{ usd(divS) }}. The interest minus the dividends is {{ usd(intK - divS) }}, which is the gap to within the rounding of the premiums. Count both and the two Learners have made the same trade.
:::

```figure line
{ caption: `Blue is the covered call (100 shares plus a short December 105 call), dashed orange the short December 105 put, profit or loss at expiration: the same shape, with the short put ${usd(Math.abs(gap))} below the covered call at every price. The dots are the table's rows at $85, $100 and $115: at $100 they show ${signedUsd(payoff.pnlAtExpiry(cc, 100))} and ${signedUsd(payoff.pnlAtExpiry(sp, 100))}.`, alt: 'Two parallel expiration P&L lines, covered call and short put, rising to $105 and flat above, a constant distance apart.', x: { min: 80, max: 120, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Covered call', tone: 'call', points: xG.map((x) => [x, payoff.pnlAtExpiry(cc, x)]) }, { name: 'Short 105 put', tone: 'put', dash: true, points: xG.map((x) => [x, payoff.pnlAtExpiry(sp, x)]) }], dots: [{ x: 85, y: payoff.pnlAtExpiry(cc, 85), tone: 'call', label: `$85: ${signedUsd(payoff.pnlAtExpiry(cc, 85), 0)} and ${signedUsd(payoff.pnlAtExpiry(sp, 85), 0)}`, anchor: 'start', below: true }, { x: 100, y: payoff.pnlAtExpiry(cc, 100), label: `$100: covered call ${signedUsd(payoff.pnlAtExpiry(cc, 100), 0)}`, anchor: 'end', below: false }, { x: 100, y: payoff.pnlAtExpiry(sp, 100), label: `short put ${signedUsd(payoff.pnlAtExpiry(sp, 100), 0)}`, anchor: 'start', below: true }, { x: 115, y: payoff.pnlAtExpiry(cc, 115), tone: 'call', label: `$115: ${signedUsd(payoff.pnlAtExpiry(cc, 115), 0)} and ${signedUsd(payoff.pnlAtExpiry(sp, 115), 0)}`, anchor: 'end', below: false }] }
```

```figure compare
{ caption: `Each bar is dollars over the 30 days, per 100 shares. Where the gap comes from: the put seller's bills earn about ${usd(intK)} of interest, the stock owner collects about ${usd(divS)} of dividends, and the difference, ${usd(intK - divS)}, matches the ${usd(Math.abs(gap))} gap to within the rounding of the premiums.`, alt: 'Bar chart: interest on the bills, dividends on the shares, their difference, and the gap between the two P&L columns.', fmt: 'usd', axisFmt: 'usd0', series: [{ name: 'Dollars over 30 days', tone: 'accent' }], groups: [{ label: 'Interest on $10,500', values: [intK] }, { label: 'Dividends on 100 shares', values: [divS] }, { label: 'Interest − dividends', values: [intK - divS] }, { label: 'Gap in the table', values: [Math.abs(gap)] }] }
```


This is more than a curiosity. When two positions are the same, you choose between them on cost: which has the tighter bid-ask spreads, fewer commissions, lower margin, simpler taxes. Professionals compare synthetics all the time; a beginner who thinks a covered call is "safer" than a short put has not yet seen this table. [Income and hedging strategies](#core-09) uses it again.

Try the synthetic long stock below: long the December 100 call and short the December 100 put. The expiration line is a straight diagonal through the strike, the same shape as owning 100 shares.

```tool position-builder
{ title: 'Synthetic long stock: long 100 call, short 100 put', legs: [{ kind: 'call', qty: 1, strike: 100, dte: 30 }, { kind: 'put', qty: -1, strike: 100, dte: 30 }], range: [80, 120] }
```

## American-style options

The Derivation needed both options to be exercisable only at expiration. ACME options are [[American-style|American-style option]]: the holder can exercise any day. That right can only add value, so an American option is worth at least as much as the matching European one, and parity becomes a pair of bounds rather than an equation. In practice the difference is small for most strikes, and ACME quotes sit within a few cents of the European equation. The exceptions are deep in-the-money puts, where early exercise to collect the strike sooner can be worth something when rates are high, and in-the-money calls just before an ex-dividend date. [Exercise, assignment and expiration](#core-07) works through both.

```figure compare
{ caption: `Each bar is an American December ACME put's price minus the matching European put's: what the right to exercise early adds, by strike (30% volatility). At the money it is ${usd(eePrem(100), 3)}; on the deep in-the-money 130 put it is ${usd(eePrem(130))}, because exercising there collects $130 a month sooner.`, alt: 'Bar chart of the early-exercise value of 30-day ACME puts at strikes 100, 110, 120 and 130, near zero at the money and largest deep in the money.', fmt: 'usd', axisFmt: 'usd', series: [{ name: 'American minus European put', tone: 'put' }], groups: [100, 110, 120, 130].map((k) => ({ label: `${k} put`, values: [eePrem(k)] })) }
```


:::rule Exercise style of US-listed options (as of 2026)
Options on individual US stocks and on ETFs are American-style and settle by delivery of shares. Most broad index options, including SPX and XSP, are European-style and cash-settled, so put-call parity holds for them as an equation, apart from trading costs.
:::

:::key
Put-call parity, \(C - P = S\,e^{-qT} - K\,e^{-rT}\), holds because a call plus cash and a put plus stock pay exactly the same at expiration. It needs no volatility and no forecast. Rearranged, it builds every option position from the others: long call + short put is long stock, a covered call is a short put, a protective put is a long call.
:::

```quiz
- q: >-
    An ACME call and put with the same strike and expiration have both risen in price this morning, and ACME has not moved. What must be true?
  choices:
    - >-
      The market has turned bullish and bearish at the same time
    - >-
      The implied volatility of both has risen, by about the same amount
    - >-
      Parity has broken and there is an arbitrage
  answer: 1
  explain: >-
    Parity fixes the *difference* \(C - P\) at \(S\,e^{-qT} - K\,e^{-rT}\), which has not changed. Both prices can still rise together, and that is what a rise in volatility does; parity forces the call and put at one strike to share the same implied volatility. No arbitrage is needed to explain it, because the difference between them is unchanged.
- q: >-
    Which combination is a synthetic long call (same strike and expiration throughout)?
  choices:
    - >-
      Long stock and short put
    - >-
      Long stock and long put
    - >-
      Short stock and long put
    - >-
      Long put and short call
  answer: 1
  explain: >-
    Rearranging parity gives \(C \approx S + P\): owning the stock with a put under it has the call's shape, limited loss below the strike and unlimited gain above it. Long stock with a short put doubles the downside instead of limiting it. Long put with short call is a synthetic *short* stock.
- q: >-
    With 30 days to go, ACME at $100, a 4% rate and a 2% yield, the parity value of the December 100 call minus the 100 put is {{ usd(sPv - kPv, 3) }}. The chain shows the call's mid {{ usd(midDiff, 3) }} above the put's. What should you conclude?
  choices:
    - >-
      There is an arbitrage of about two cents a share to collect
    - >-
      The quotes are consistent with parity once rounding and spreads are allowed for
    - >-
      The put is overpriced, so it is a good sale
  answer: 1
  explain: >-
    A difference of a cent or two is smaller than the bid-ask spread on either option, so you could not trade it: buying at the ask and selling at the bid would cost far more than the gap. The quotes agree with parity as closely as prices quoted in five-cent steps can. The next Lesson shows what an arbitrage trade would have to earn to be worth doing.
- q: >-
    A colleague says a covered call is safer than a cash-secured put at the same strike because "you own the stock." What is the best reply?
  choices:
    - >-
      Right: the stock protects you on the way down
    - >-
      Wrong: the cash-secured put loses less if the stock falls, because no stock is owned
    - >-
      They are the same position by put-call parity; they differ only by carry and costs
  answer: 2
  explain: >-
    Long stock plus a short call equals a short put. Both lose roughly a dollar for every dollar the stock falls below the strike, minus the premium, and both give up the gain above the strike. In the Worked Example their P&L differs by the same {{ usd(gap) }} at every price, which interest and dividends account for. Owning the stock does not change the downside; it is the same downside in a different wrapper.
```
