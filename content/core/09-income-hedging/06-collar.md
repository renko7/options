---
title: The collar
summary: Pay for a protective put by selling a call, build a zero-cost collar, and understand exactly what you give up for free protection.
---

```calc
const env = { r: RATE, q: ACME.q };
const expJ = expiryDate(58);
const jan = chain(ACME, { dte: 58 });
const dec = chain(ACME, { dte: 30 });
const r = (ch, k) => ch.rows.find((x) => x.strike === k);
const p95 = r(jan, 95).put, c105 = r(jan, 105).call;
const net = p95.ask - c105.bid; // + debit, − credit
const col = [
  { kind: 'stock', qty: 100, price: 100 },
  { kind: 'put', qty: 1, strike: 95, premium: p95.ask, dte: 58, iv: p95.iv },
  { kind: 'call', qty: -1, strike: 105, premium: c105.bid, dte: 58, iv: c105.iv },
];
const s = payoff.summary(col);
const g = payoff.positionGreeks(col, 100, 0, env);
const pp = [{ kind: 'stock', qty: 100, price: 100 }, { kind: 'put', qty: 1, strike: 95, premium: p95.ask, dte: 58, iv: p95.iv }];
const pps = payoff.summary(pp);
const cost = (ch, kp, kc) => r(ch, kp).put.ask - r(ch, kc).call.bid;
const netTxt = (x) => (x > 0.005 ? `${usd(x)} debit` : x < -0.005 ? `${usd(-x)} credit` : 'even');
const T = 58 / 365;
const atmJ = smileIV(ACME, 100, T);
const flatPut = bs.price({ S: 100, K: 95, T, r: RATE, q: ACME.q, sigma: atmJ, type: 'put' });
const flatCall = bs.price({ S: 100, K: 105, T, r: RATE, q: ACME.q, sigma: atmJ, type: 'call' });
const gr = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const legLine = (legs, a, b) => gr(a, b).map((x) => [x, payoff.pnlAtExpiry(legs, x)]);
const shares = [{ kind: 'stock', qty: 100, price: 100 }];
const c95 = r(jan, 95).call;
const bcs = [{ kind: 'call', qty: 1, strike: 95, premium: c95.ask }, { kind: 'call', qty: -1, strike: 105, premium: c105.bid }];
const pairs = [[95, 105], [90, 110], [95, 110], [95, 115]];
const dPut = 100 * bs.greeks({ S: 100, K: 95, T, r: RATE, q: ACME.q, sigma: p95.iv, type: 'put' }).delta;
const dCall = -100 * bs.greeks({ S: 100, K: 105, T, r: RATE, q: ACME.q, sigma: c105.iv, type: 'call' }).delta;
const d10at110 = payoff.pnlAt(col, 110, 10, env), d10at85 = payoff.pnlAt(col, 85, 10, env);
const colL = (ch, kp, kc) => [{ kind: 'stock', qty: 100, price: 100 }, { kind: 'put', qty: 1, strike: kp, premium: r(ch, kp).put.ask }, { kind: 'call', qty: -1, strike: kc, premium: r(ch, kc).call.bid }];
const colX = (kp, kc) => payoff.extremes(colL(jan, kp, kc));
```

The [protective put](#core-09-protective-put) Lesson ended with a problem: insurance is expensive if you keep buying it. A [[collar]] pays for the put by selling a call. You give up the stock's upside above one strike in exchange for protection below another. If the call brings in as much as the put costs, the protection is "free", and the structure is called a zero-cost collar.

## The position

Long 100 shares, long one put below the stock price, short one call above it, both in the same expiration. Below the put strike you are protected; above the call strike you are capped; in between, you own the stock.

```figure ladder
{ caption: 'The collar splits the price line into three zones: below the $95 put strike your losses stop, above the $105 call strike your gains stop, and in the $10 between you simply own the stock.', alt: 'Price ladder from $85 to $115 with the put strike at $95, ACME at $100 and the call strike at $105; zones labelled protected, own the stock, and capped.', min: 85, max: 115, points: [{ x: 95, label: 'Put strike', tone: 'put' }, { x: 100, label: 'ACME', tone: 'ink' }, { x: 105, label: 'Call strike', tone: 'call' }], zones: [{ to: 95, label: 'Protected', tone: 'put' }, { from: 95, to: 105, label: 'Own the stock', tone: 'neutral' }, { from: 105, label: 'Capped', tone: 'call' }] }
```


:::example A January 95/105 collar on 100 ACME
You own 100 ACME at $100. In the January expiration ({{ longDate(expJ) }}, 58 days), the 95 put is offered at {{ usd(p95.ask) }} and the 105 call is bid at {{ usd(c105.bid) }}. You enter both as one order and the net is {{ netTxt(net) }} per share.

At expiration:

- **Below $95**: the put lets you sell at $95. Your loss is capped at {{ usd(-s.maxLoss) }}.
- **Between $95 and $105**: both options expire worthless and you have the stock's gain or loss, adjusted by the small net premium. The break-even is {{ usd(s.breakevens[0]) }}.
- **Above $105**: your shares are called away at $105. Your gain is capped at {{ usd(s.maxProfit) }}.

Compare the protective put on its own (the same January 95 put, no call): its max loss is {{ usd(-pps.maxLoss) }} and its break-even {{ usd(pps.breakevens[0]) }}, with unlimited upside. The collar improved both the worst case and the break-even by {{ usd(c105.bid) }} a share, the premium of the call you sold, and paid for that with everything above $105.
:::

```figure line
{ caption: `Green is the January 95/105 collar at expiration; orange is the protective put, the same shares and 95 put with no call sold; dashed black is the shares alone. The call's ${usd(c105.bid * 100)} lifts the collar above the protective put up to $105: worst case ${signedUsd(s.maxLoss, 0)} against ${signedUsd(pps.maxLoss, 0)}, break-even ${usd(s.breakevens[0])} against ${usd(pps.breakevens[0])}. Above $105 the collar stops at ${signedUsd(s.maxProfit, 0)}; at $125 the shares make ${signedUsd(payoff.pnlAtExpiry(shares, 125), 0)}.`, alt: 'Three P&L lines: shares, a straight line; the protective put, flat below $95 and rising; the collar, flat below $95, rising to $105 and flat above.', height: 280, x: { min: 80, max: 126, fmt: 'strike', label: 'ACME price at January expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Collar 95/105', tone: 'accent', points: legLine(col, 80, 126) }, { name: 'Protective 95 put', tone: 'put', points: legLine(pp, 80, 126) }, { name: 'Shares only', tone: 'ink', dash: true, points: legLine(shares, 80, 126) }], dots: [{ x: 82, y: s.maxLoss, label: `Floors ${signedUsd(s.maxLoss, 0)} and ${signedUsd(pps.maxLoss, 0)}`, tone: 'accent', below: false, anchor: 'start', dx: -14 }, { x: 82, y: pps.maxLoss, tone: 'put' }, { x: s.breakevens[0], y: 0, label: `Collar break-even ${usd(s.breakevens[0])}`, tone: 'accent', below: false, anchor: 'end' }, { x: pps.breakevens[0], y: 0, label: `Put break-even ${usd(pps.breakevens[0])}`, tone: 'put', below: true, anchor: 'start' }, { x: 121, y: s.maxProfit, label: `Cap ${signedUsd(s.maxProfit, 0)}`, tone: 'gain', below: true, anchor: 'middle' }, { x: 125, y: payoff.pnlAtExpiry(shares, 125), label: `Shares ${signedUsd(payoff.pnlAtExpiry(shares, 125), 0)}`, tone: 'ink', below: false, anchor: 'end' }] }
```


The collar's payoff has a shape you will meet again in [Directional spreads](#core-10): flat, a rising slope between two strikes, flat again. That is a bull call spread. By [[put-call parity]], stock plus a long put plus a short call has the same payoff as a long 95 call plus a short 105 call plus cash. A collared stock is no longer really a stock position; it is a limited-risk, limited-reward bet that ACME finishes higher within a $10 band.

```figure line
{ caption: `Green is the collared stock (100 shares, long January 95 put, short January 105 call); dashed blue is a January 95/105 bull call spread (long the 95 call, short the 105 call) with no shares, both at expiration. Both are flat below $95, rise to $105 and are flat above: the collar from ${signedUsd(s.maxLoss, 0)} to ${signedUsd(s.maxProfit, 0)}, the spread from ${signedUsd(payoff.extremes(bcs).maxLoss, 0)} to ${signedUsd(payoff.extremes(bcs).maxProfit, 0)}. The two lines run in parallel, ${usd(Math.abs(payoff.pnlAtExpiry(bcs, 120) - payoff.pnlAtExpiry(col, 120)))} apart: the interest, dividend and spreads that parity leaves.`, alt: 'Two parallel lines with the same shape, flat, rising between $95 and $105, flat: the collar and the bull call spread.', x: { min: 85, max: 115, fmt: 'strike', label: 'ACME price at January expiration' }, y: { fmt: 'usd0', zero: true, min: -800 }, series: [{ name: 'Collar: shares + 95 put − 105 call', tone: 'accent', points: legLine(col, 85, 115) }, { name: '95/105 bull call spread', tone: 'call', dash: true, points: legLine(bcs, 85, 115) }], marks: [{ x: 95, label: '$95' }, { x: 105, label: '$105' }], dots: [{ x: 88, y: s.maxLoss, label: `Collar ${signedUsd(s.maxLoss, 0)}`, tone: 'accent', below: false, anchor: 'start' }, { x: 88, y: payoff.extremes(bcs).maxLoss, label: `Spread ${signedUsd(payoff.extremes(bcs).maxLoss, 0)}`, tone: 'call', below: true, anchor: 'start' }, { x: 110, y: s.maxProfit, label: `Collar ${signedUsd(s.maxProfit, 0)}`, tone: 'accent', below: false, anchor: 'start' }, { x: 110, y: payoff.extremes(bcs).maxProfit, label: `Spread ${signedUsd(payoff.extremes(bcs).maxProfit, 0)}`, tone: 'call', below: true, anchor: 'start' }] }
```


## Choosing the strikes

The two strikes trade off against each other. A tighter floor costs more; a lower cap pays more. Here are some January and December collars on 100 ACME at $100 (put bought at the ask, call sold at the bid):

| Put / call strikes | December (30 days) | January (58 days) |
|---|---|---|
| 95 / 105 | {{ netTxt(cost(dec, 95, 105)) }} | {{ netTxt(cost(jan, 95, 105)) }} |
| 90 / 110 | {{ netTxt(cost(dec, 90, 110)) }} | {{ netTxt(cost(jan, 90, 110)) }} |
| 95 / 110 | {{ netTxt(cost(dec, 95, 110)) }} | {{ netTxt(cost(jan, 95, 110)) }} |
| 95 / 115 | {{ netTxt(cost(dec, 95, 115)) }} | {{ netTxt(cost(jan, 95, 115)) }} |

The symmetric collars, $5 or $10 either side, are close to zero cost. Keeping more upside with the same floor (95/110, 95/115) costs real money, because the call you sell is further out of the money and worth less.

```figure payoffs
{ caption: `The four collars in the table, each drawn as 100 ACME shares plus the January put and minus the January call, profit or loss at expiration from $80 to $125. The first line under each title is the net cost per share (December, then January). The floor sets the loss, the cap sets the gain: widening the cap from $105 to $115 with the same 95 floor adds ${usd(colX(95, 115).maxProfit - colX(95, 105).maxProfit, 0)} of upside and costs ${usd(cost(jan, 95, 115) - cost(jan, 95, 105))} a share more.`, alt: 'Four small payoff charts of collars on 100 ACME: 95/105, 90/110, 95/110 and 95/115, each flat below the put strike, rising, and flat above the call strike.', cols: 2, panels: pairs.map(([p, c], i) => ({ title: `${p} / ${c} collar`, tone: ['accent', 's4', 'ink', 's3'][i], legs: colL(jan, p, c), range: [80, 125], notes: [`Cost: Dec ${netTxt(cost(dec, p, c))}, Jan ${netTxt(cost(jan, p, c))}`, `January: floor ${signedUsd(colX(p, c).maxLoss, 0)}, cap ${signedUsd(colX(p, c).maxProfit, 0)}`] })) }
```


## How skew prices a collar

Equity puts trade at higher implied volatility than calls the same distance away (the [[volatility skew]]). In January, the 95 put is priced at {{ pct(p95.iv, 1) }} implied volatility and the 105 call at {{ pct(c105.iv, 1) }}. If both were priced at the January at-the-money volatility of {{ pct(atmJ, 1) }}, the put would be worth {{ usd(flatPut) }} and the call {{ usd(flatCall) }}; with the skew, their theoretical values are {{ usd(p95.theo) }} and {{ usd(c105.theo) }}. The skew makes the protection you buy dearer and the upside you sell cheaper, so a zero-cost collar has to give up more upside than it would in a market without skew. The call still comes out slightly ahead here because ACME's forward price sits above $100 (the interest rate is higher than the dividend yield), which makes calls a little more valuable than puts equally far from spot.

```figure compare
{ caption: `What the skew does to the two legs. Grey bars are each option's value if it were priced at the January at-the-money volatility; green bars are its value at its own, skewed volatility. At the flat ${pct(atmJ, 1)} volatility the 95 put would be worth ${usd(flatPut)}; at its skewed ${pct(p95.iv, 1)} it is ${usd(p95.theo)}. The 105 call drops from ${usd(flatCall)} to ${usd(c105.theo)}.`, alt: 'Grouped bars: the January 95 put is worth more with skew than at a flat volatility; the 105 call is worth less.', series: [{ name: 'Flat at-the-money vol', tone: 'muted' }, { name: 'With the skew', tone: 'accent' }], groups: [{ label: 'January 95 put (you buy)', values: [flatPut, p95.theo] }, { label: 'January 105 call (you sell)', values: [flatCall, c105.theo] }], fmt: 'usd', axisFmt: 'usd' }
```


:::warning "Zero cost" is not free
A zero-cost collar costs no cash, but it is paid for: you have sold every dollar of ACME above $105 until January. If ACME rallies to $125, the collar makes {{ usd(payoff.pnlAtExpiry(col, 125)) }} where the shares alone would make $2,500. Whether that is a good trade depends on how much you value the protection, not on the cash price of zero.
:::

## Greeks and behavior before expiration

With ACME at $100 the collar's [[position delta]] is {{ num(g.delta, 0) }} shares, against 100 for the shares alone: the put and the call each take away part of it. Its theta ({{ signedUsd(g.theta) }} a day) and vega ({{ signedUsd(g.vega) }} per vol point) are close to zero, because the long put and the short call largely cancel. You are neither long nor short volatility to any meaningful degree; you have simply traded a range of outcomes for certainty at the ends.

```figure compare
{ caption: `Where the collar's delta comes from: 100 from the shares, ${num(dPut, 0)} from the long put and ${num(dCall, 0)} from the short call, leaving ${num(g.delta, 0)} shares.`, alt: 'Bars of delta in shares: shares +100, long 95 put negative, short 105 call negative, collar total in between.', series: [{ name: 'Delta (shares)', tone: 'accent' }], groups: [{ label: '100 shares', values: [100] }, { label: 'Long 95 put', values: [dPut] }, { label: 'Short 105 call', values: [dCall] }, { label: 'Collar', values: [g.delta] }], fmt: 'num0', axisFmt: 'num0' }
```


That has a practical consequence: a collar responds slowly before expiration. Ten days in, at $110 the position shows {{ usd(payoff.pnlAt(col, 110, 10, env)) }} (not the full {{ usd(s.maxProfit) }}), and at $85 it shows {{ usd(payoff.pnlAt(col, 85, 10, env)) }} (not the full {{ usd(s.maxLoss) }}). The edges of the payoff are only reached at expiration.

```figure line
{ caption: `The collar's profit or loss day by day with ACME held still: green at $110, purple at $85. It creeps toward its edges. At $110 it shows ${usd(d10at110)} on day 10 and reaches ${usd(s.maxProfit)} only on day 58; at $85 it shows ${usd(d10at85)} on day 10 and reaches ${usd(s.maxLoss)} at expiration.`, alt: 'Two curves of collar P&L against days passed: ACME held at $110 rising slowly toward the cap, ACME held at $85 falling slowly toward the floor.', x: { min: 0, max: 58, fmt: 'num0', label: 'Days since entering the collar' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'ACME held at $110', tone: 'accent', points: gr(0, 58).map((d) => [d, payoff.pnlAt(col, 110, d, env)]) }, { name: 'ACME held at $85', tone: 's4', points: gr(0, 58).map((d) => [d, payoff.pnlAt(col, 85, d, env)]) }], dots: [{ x: 10, y: d10at110, label: `Day 10: ${usd(d10at110, 0)}`, tone: 'accent', below: false, anchor: 'start' }, { x: 10, y: d10at85, label: `Day 10: ${usd(d10at85, 0)}`, tone: 's4', below: false, anchor: 'start' }] }
```


## Early assignment and expiration

The short call can be assigned early, most likely the day before an [[ex-dividend date]] if ACME has rallied well above $105 (see [Choosing the call](#core-09-choosing-the-call)). If that happens your shares are delivered at $105 and you are left holding a put on stock you no longer own. Sell it; leaving it open turns a hedge into a speculative bet that ACME falls.

```figure flow
{ caption: 'An early assignment on the short call breaks the collar apart: the shares go out at $105, and the 95 put left behind is no longer a hedge but a bet on a fall. Close it.', alt: 'Flow: ACME rallies above $105 before an ex-dividend date; the short call is assigned; shares delivered at $105; you hold a lone 95 put; sell it.', steps: [{ label: 'ACME well above $105 before an ex-date', sub: 'dividend beats the call\'s time value', tone: 'ink' }, { label: 'Short 105 call assigned early', sub: 'notice the next morning', tone: 'warn' }, { label: 'Shares delivered at $105', sub: `you receive ${usd(105 * 100, 0)}`, tone: 'ink' }, { label: 'A lone 95 put is left: sell it', sub: 'kept, it is a bet on a fall', tone: 'put' }], perRow: 4 }
```


At expiration, exactly one of the three outcomes occurs: the put is exercised (shares sold at $95), the call is assigned (shares sold at $105), or both expire and you keep the shares. To keep the hedge in place, roll the collar to a later expiration before it expires, usually as one order that closes the old options and opens new ones.

```figure flow
{ caption: `What happens to the January 95/105 collar on ${longDate(expJ)}. The left box is the position you hold; each branch is one of the three outcomes, with what happens to the shares and the result for the whole collar.`, alt: `Flow with three branches from the collar at January expiration: below $95 the put is exercised and the shares are sold at $95, ${signedUsd(s.maxLoss, 0)}; between $95 and $105 both options expire and you keep the shares; above $105 the call is assigned and the shares go at $105, ${signedUsd(s.maxProfit, 0)}.`, steps: [{ label: 'January expiry', sub: '100 shares, long 95 put, short 105 call', tone: 'ink' }], branches: [{ label: 'Put exercised', sub: `shares sold at $95: ${signedUsd(s.maxLoss, 0)}`, tone: 'put', edge: 'below $95' }, { label: 'Both expire', sub: 'keep the shares; P&L moves with ACME', tone: 'ink', edge: '$95 to $105' }, { label: 'Call assigned', sub: `shares sold at $105: ${signedUsd(s.maxProfit, 0)}`, tone: 'call', edge: 'above $105' }] }
```

:::practice Who uses collars
Collars are the standard hedge for concentrated stock positions: an executive whose wealth is mostly company stock, or an investor sitting on a large unrealized gain who does not want to sell yet. They are typically placed 3 to 12 months out, often zero-cost, with the put strike chosen from the loss the holder can tolerate and the call strike from whatever makes the cost zero. Company insiders face additional trading restrictions and should check them before hedging.
:::

```tool position-builder
{ title: 'Zero-cost collar: 100 ACME, long January 95 put, short January 105 call', legs: col, range: [80, 120] }
```

:::rule Collars and taxes (as of 2026)
A collar with a very narrow band between the strikes can be treated as a constructive sale of appreciated stock under section 1259 of the Internal Revenue Code, triggering the tax on the gain as if you had sold. The IRS has not issued final regulations saying how narrow is too narrow. Stock held with a long put is a tax straddle whatever the call, so losses can be deferred, and the put can restart the holding period of shares held one year or less (see [The protective put](#core-09-protective-put)); the qualified covered call exception does not cover a collar. This is not tax advice; see [US taxes](#core-14).
:::

:::key
A collar is stock plus a protective put paid for by a short call: losses capped below the put strike, gains capped above the call strike. Its payoff equals a bull call spread plus cash. A zero-cost collar costs no cash but is paid for with upside, and skew makes that protection cost more upside than it would at a flat volatility.
:::

```quiz
- q: >-
    You hold the January 95/105 collar on 100 ACME bought at $100, entered at {{ netTxt(net) }} per share. ACME is at $88 at expiration. What is your P&L?
  choices:
    - >-
      {{ usd(payoff.pnlAtExpiry(col, 88)) }}
    - >-
      −$1,200.00
    - >-
      {{ usd(payoff.pnlAtExpiry(col, 95)) }} plus the put's value
  answer: 0
  explain: >-
    The put lets you sell at $95, so you lose $5 a share on the stock, adjusted by the small net premium: {{ usd(payoff.pnlAtExpiry(col, 88)) }}. −$1,200 is the unhedged stock loss, which the put prevents. The put's value at expiration is already counted when you exercise it to sell at $95.
- q: >-
    What is the main cost of a zero-cost collar?
  choices:
    - >-
      None: the call pays for the put
    - >-
      The upside above the call strike that you have sold
    - >-
      The time decay of the put
  answer: 1
  explain: >-
    No cash changes hands, but you have sold the stock's gains above the call strike. In a strong rally that is a large cost: at $125 the collar makes {{ usd(payoff.pnlAtExpiry(col, 125)) }} against $2,500 for the shares alone. The put's time decay is roughly offset by the short call's, which is why the collar's theta is close to zero.
- q: >-
    Which position has the same payoff at expiration as a collared stock (long stock, long 95 put, short 105 call)?
  choices:
    - >-
      A long 95/105 bull call spread plus cash
    - >-
      A short 95/105 strangle
    - >-
      A covered call on the 105 strike
  answer: 0
  explain: >-
    Stock plus a long put equals a long call plus cash (put-call parity), so stock + long 95 put + short 105 call equals long 95 call + short 105 call + cash, a bull call spread. A covered call has no floor, and a short strangle has losses on both sides.
- q: >-
    Why does equity volatility skew make zero-cost collars less generous?
  choices:
    - >-
      It makes the put you buy more expensive and the call you sell cheaper
    - >-
      It makes the call you sell more expensive
    - >-
      It only affects index options
  answer: 0
  explain: >-
    Downside puts carry higher implied volatility than upside calls, so the protection costs more than it would at a flat volatility and the call you sell brings in relatively less. To make the cost zero, you must sell a call closer to the money, giving up more upside. Skew is strongest in index options but present in most single stocks too.
```
