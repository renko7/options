---
title: The protective put
summary: Insure a stock position with a put, price that insurance per year, and choose the strike and expiration that fit what you are protecting against.
---

```calc
const env = { r: RATE, q: ACME.q };
const exp = expiryDate(30);
const tenorList = [30, 58, 121];
const chains = Object.fromEntries(tenorList.map((d) => [d, chain(ACME, { dte: d })]));
const put = (d, k) => chains[d].rows.find((r) => r.strike === k).put;
const p95 = put(30, 95);
const cost = p95.ask;
const pp = [{ kind: 'stock', qty: 100, price: 100 }, { kind: 'put', qty: 1, strike: 95, premium: cost, dte: 30, iv: p95.iv }];
const stock = [{ kind: 'stock', qty: 100, price: 100 }];
const s = payoff.summary(pp);
const g = payoff.positionGreeks(pp, 100, 0, env);
const ann = (d, k) => put(d, k).ask / 100 * 365 / d;
const crash = 85;
const gr = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const legLine = (legs, a, b) => gr(a, b).map((x) => [x, payoff.pnlAtExpiry(legs, x)]);
const putLeg = [pp[1]];
const c95 = chains[30].rows.find((r) => r.strike === 95).call;
const lc95 = [{ kind: 'call', qty: 1, strike: 95, premium: c95.ask }];
const d10stock = payoff.pnlAt(stock, crash, 10, env);
const d10pp = payoff.pnlAt(pp, crash, 10, env);
const d10ppV = payoff.pnlAt(pp, crash, 10, { ...env, ivShift: 0.10 });
const shPnl = (x) => payoff.pnlAtExpiry(stock, x);
const p85b = put(30, 85).bid;
const c105b = chains[30].rows.find((r) => r.strike === 105).call.bid;
const pspread = [...pp, { kind: 'put', qty: -1, strike: 85, premium: p85b }];
const collarL = [...pp, { kind: 'call', qty: -1, strike: 105, premium: c105b }];
const ext = (l) => payoff.extremes(l);
```

A stock position has no floor. If you own 100 ACME at $100, a bad quarter, a lawsuit or a market panic can take any amount off it, and a stop-loss order only sells at whatever price the market offers once it is triggered, which after an overnight gap may be far below your stop. A [[protective put]] gives you a floor that does not depend on the market being orderly: the right to sell at the strike, whatever happens.

```figure compare
{ caption: `Black bars are 100 shares with a stop-loss order at $95; green bars are 100 shares with the December 95 put. If ACME gaps overnight from $100 to $80, the stop sells near $80 and loses ${usd(-shPnl(80))}; the put still sells at $95, for a loss of ${usd(-payoff.pnlAtExpiry(pp, 80))} including its premium. After a gap to $70 the stop loses ${usd(-shPnl(70))} and the put still ${usd(-payoff.pnlAtExpiry(pp, 70))}.`, alt: `Grouped bars: after a gap to $80 and to $70, the stop-loss loses ${usd(-shPnl(80), 0)} and ${usd(-shPnl(70), 0)}; the protective put loses the same smaller amount in both, ${usd(-payoff.pnlAtExpiry(pp, 80), 0)}.`, series: [{ name: 'Stop-loss at $95', tone: 'ink' }, { name: 'Shares + 95 put', tone: 'accent' }], groups: [{ label: 'Gap to $80', values: [shPnl(80), payoff.pnlAtExpiry(pp, 80)] }, { label: 'Gap to $70', values: [shPnl(70), payoff.pnlAtExpiry(pp, 70)] }], fmt: 'signed' }
```


## The position

Own the shares, and buy one put for every 100 shares. When you buy the stock and the put on the same day, the pair is called a [[married put]]; the payoff is the same either way.

:::example Insuring 100 ACME with the December 95 put
You own 100 ACME at $100. The December 95 put is offered at {{ usd(cost) }}. You buy one for {{ usd(cost * 100) }}.

At expiration on {{ longDate(exp) }}:

- **ACME at $80.** Your shares lost $2,000, but you exercise the put and sell them at $95. Your total loss is {{ usd(-payoff.pnlAtExpiry(pp, 80)) }}: $5 a share from $100 down to the strike, plus the {{ usd(cost) }} premium. That is the [[max loss]], and it is the same at $80, $50 or zero.
- **ACME at $100.** The put expires worthless. You are down the premium, {{ usd(-payoff.pnlAtExpiry(pp, 100)) }}.
- **ACME at $120.** The shares gained $2,000; after the premium you keep {{ usd(payoff.pnlAtExpiry(pp, 120)) }}. Your upside is unlimited, starting from the break-even of {{ usd(s.breakevens[0]) }}.
:::

```figure line
{ caption: `Green is the protected position (100 shares plus the December 95 put) at expiration; dashed black is the shares alone; orange is the put on its own. Below $95 the put makes back every dollar the shares lose, so the green line stops at ${signedUsd(s.maxLoss)} however far ACME falls (at $80 the shares alone are down $2,000). At $100 you are down the premium; the break-even moves from $100 to ${usd(s.breakevens[0])}; at $120 you keep ${signedUsd(payoff.pnlAtExpiry(pp, 120))} against +$2,000.`, alt: 'Three lines: 100 shares, a long December 95 put, and their sum, flat below $95 and rising above.', height: 300, x: { min: 75, max: 131, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Shares + 95 put', tone: 'accent', points: legLine(pp, 75, 131) }, { name: '100 shares alone', tone: 'ink', dash: true, points: legLine(stock, 75, 131) }, { name: 'Long 95 put alone', tone: 'put', points: legLine(putLeg, 75, 131) }], dots: [{ x: 77, y: payoff.pnlAtExpiry(pp, 77), label: `Max loss ${signedUsd(s.maxLoss, 0)}`, tone: 'loss', below: false, anchor: 'start' }, { x: 100, y: payoff.pnlAtExpiry(pp, 100), label: `$100: ${signedUsd(payoff.pnlAtExpiry(pp, 100), 0)}`, tone: 'loss', below: true, anchor: 'start' }, { x: s.breakevens[0], y: 0, label: `Break-even ${usd(s.breakevens[0])}`, tone: 'accent', below: false, anchor: 'end' }, { x: 120, y: payoff.pnlAtExpiry(pp, 120), label: `$120: ${signedUsd(payoff.pnlAtExpiry(pp, 120), 0)}`, tone: 'gain', below: true, anchor: 'start' }] }
```


The language of insurance fits well. The premium is the insurance premium. The distance from the stock price to the strike, $5 here, is the deductible: the loss you absorb before the policy pays. The expiration is the policy term.

```figure ladder
{ caption: `The insurance terms on one line: the first $5 of a fall, from $100 to the $95 strike, is your deductible; below $95 the put pays for every dollar. The ${usd(cost)} premium moves the break-even up to ${usd(s.breakevens[0])}.`, alt: 'Price ladder from $85 to $110: insured zone below $95, deductible between $95 and $100, ACME at $100 and the break-even just above it.', min: 85, max: 110, fmt: 'usd', points: [{ x: 95, label: 'Strike', tone: 'put' }, { x: 100, label: 'ACME', tone: 'ink' }, { x: s.breakevens[0], label: 'Break-even', tone: 'accent' }], zones: [{ to: 95, label: 'Put pays', tone: 'gain' }, { from: 95, to: 100, label: 'Deductible $5', tone: 'loss' }] }
```


By [[put-call parity]], stock plus a put has the same payoff as a call plus cash. A protective put is a long call in disguise, with limited loss and unlimited gain, and its position Greeks show it: delta {{ num(g.delta, 0) }} shares instead of 100, positive gamma ({{ signed(g.gamma, 2) }} shares per $1), negative theta ({{ signedUsd(g.theta) }} a day) and positive vega ({{ signedUsd(g.vega) }} per vol point). You are now [[long premium]].

```figure line
{ caption: `Green is 100 shares plus the long December 95 put; dashed blue is one December 95 call bought on its own, both at expiration. They are the same shape: flat below $95, rising above. The call line sits ${usd(payoff.pnlAtExpiry(pp, 120) - payoff.pnlAtExpiry(lc95, 120))} lower at every price: interest, the dividend and the bid-ask spreads, which parity accounts for.`, alt: 'Two nearly identical hockey-stick lines: the protective put and a long December 95 call.', x: { min: 80, max: 120, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: '100 shares + long 95 put', tone: 'accent', points: legLine(pp, 80, 120) }, { name: 'Long 95 call', tone: 'call', dash: true, points: legLine(lc95, 80, 120) }], marks: [{ x: 95, label: 'Strike $95' }] }
```


## What insurance costs per year

One month of protection looks cheap. Insurance is not a one-month decision, though; if you want to stay protected, you have to keep buying it. Annualizing the cost makes the comparison honest:

\[ \text{annualized cost} = \frac{P}{S} \times \frac{365}{D} \]

where \(P\) is the put's premium, \(S\) the stock price and \(D\) the days to expiration.

| Put (ask) | December, 30 days | January, 58 days | March, 121 days |
|---|---|---|---|
| 90 strike | {{ usd(put(30, 90).ask) }} ({{ pct(ann(30, 90), 1) }} a year) | {{ usd(put(58, 90).ask) }} ({{ pct(ann(58, 90), 1) }}) | {{ usd(put(121, 90).ask) }} ({{ pct(ann(121, 90), 1) }}) |
| 95 strike | {{ usd(put(30, 95).ask) }} ({{ pct(ann(30, 95), 1) }} a year) | {{ usd(put(58, 95).ask) }} ({{ pct(ann(58, 95), 1) }}) | {{ usd(put(121, 95).ask) }} ({{ pct(ann(121, 95), 1) }}) |
| 100 strike | {{ usd(put(30, 100).ask) }} ({{ pct(ann(30, 100), 1) }} a year) | {{ usd(put(58, 100).ask) }} ({{ pct(ann(58, 100), 1) }}) | {{ usd(put(121, 100).ask) }} ({{ pct(ann(121, 100), 1) }}) |

Two patterns stand out.

1. **Near the money, longer protection is cheaper per year.** The time value of an at-the-money option grows roughly with the square root of time, so four months of protection costs much less than four times one month. Rolling one-month 95 puts all year would cost about {{ pct(ann(30, 95), 0) }} of the position, more than most stocks return in a year; buying four-month 95 puts costs about {{ pct(ann(121, 95), 0) }}. Far from the money the pattern fades or reverses: a 10% fall within one month is unlikely, so the one-month 90 put is very cheap, while over four months that fall is much more plausible and the 90 put costs {{ pct(ann(121, 90), 1) }} a year against {{ pct(ann(30, 90), 1) }}.
2. **A bigger deductible is much cheaper.** The 90 put costs a fraction of the at-the-money put. Out-of-the-money puts protect against disasters, not against ordinary bad months.

```figure compare
{ caption: `Annualized cost of protection by expiration: each put's ask as a share of the $100 stock price, scaled to a year. Orange bars are the 100 put, green the 95, purple the 90. The 100 and 95 puts get cheaper per year the longer they run (${pct(ann(30, 95), 1)} to ${pct(ann(121, 95), 1)} for the 95); the 90 put goes the other way, ${pct(ann(30, 90), 1)} to ${pct(ann(121, 90), 1)}.`, alt: 'Grouped bars of annualized put cost for the 100, 95 and 90 strikes in December, January and March: the 100 and 95 bars shrink with longer expirations, the 90 bars grow.', series: [{ name: '100 put', tone: 'put' }, { name: '95 put', tone: 'accent' }, { name: '90 put', tone: 's4' }], groups: tenorList.map((d, i) => ({ label: `${['December', 'January', 'March'][i]} (${d} days)`, values: [ann(d, 100), ann(d, 95), ann(d, 90)] })), fmt: 'pct1', axisFmt: 'pct' }
```


:::warning Permanent insurance is a losing trade
Buying puts on everything, all the time, at these prices would consume most of a stock portfolio's expected return. Out-of-the-money puts also carry the higher implied volatility of the [[volatility skew]], so you pay extra for exactly the protection people want most. Insurance makes sense for a specific risk, a specific period or a position you cannot afford to lose, not as a habit.
:::

## Choosing the strike and the expiration

Start from what you are protecting against.

- **A known event**, such as an [[earnings announcement]] or a court ruling: buy the shortest expiration that covers the event, and accept that implied volatility will be high going in. The put will lose much of its value once the event has passed, whatever the stock does.
- **A drawdown you cannot tolerate**, such as a concentrated position that funds a house purchase: choose the strike from the loss you can live with (a 95 put caps a 100-share loss at $5 a share plus the premium), and the expiration from how long the risk lasts. Longer near-the-money puts are cheaper per year and need fewer decisions.
- **General unease about the market**: a protective put on one stock is an expensive way to hedge it. Index puts, covered in [Index options and 0DTE](#core-13), are usually cheaper per dollar protected. A smaller position can also be the cheapest hedge of all.

:::practice How professionals cheapen protection
They rarely buy outright puts and hold them. Common alternatives: buy a put and sell a lower-strike put against it (a put spread, see [Directional spreads](#core-10)), which protects a band of losses for less; sell a call to pay for the put (the [collar](#core-09-collar), next Lesson); or buy longer-dated puts and sell them back while they still have time value, rather than holding them to expiration.
:::

```figure payoffs
{ caption: `The ways to protect 100 ACME shares from the practice note, as profit or loss at expiration from $75 to $125, all with December options. Each step cheapens the protection and gives something back: the put spread stops protecting below $85; the collar caps the gain at $105.`, alt: 'Four small payoff charts: shares alone, shares plus a 95 put, shares plus a 95/85 put spread, and a collar with the 95 put and the 105 call.', cols: 2, panels: [
  { title: '100 shares, unprotected', tone: 'ink', legs: stock, range: [75, 125], notes: ['Cost: nothing', 'No floor, no cap'], openTop: true },
  { title: 'Shares + 95 put', tone: 'accent', legs: pp, range: [75, 125], notes: [`Cost ${usd(cost * 100, 0)}`, `Floor ${signedUsd(ext(pp).maxLoss, 0)} at any price`], openTop: true },
  { title: 'Shares + 95/85 put spread', tone: 'put', legs: pspread, range: [75, 125], notes: [`Cost ${usd((cost - p85b) * 100, 0)}`, `Protects only from $95 to $85`], openTop: true },
  { title: 'Collar: + 95 put, − 105 call', tone: 's4', legs: collarL, range: [75, 125], notes: [`Net cost ${signedUsd((cost - c105b) * 100, 0)}`, `Floor ${signedUsd(ext(collarL).maxLoss, 0)}, cap ${signedUsd(ext(collarL).maxProfit, 0)}`] }] }
```

## Before expiration

A protective put pays off before expiration as well. If ACME falls to ${{ int(crash) }} ten days after you buy the put, the position shows {{ usd(payoff.pnlAt(pp, crash, 10, env)) }} against {{ usd(payoff.pnlAt(stock, crash, 10, env)) }} for the shares alone. If implied volatility jumps 10 points in the sell-off, as it often does, the put is worth more and the position shows {{ usd(payoff.pnlAt(pp, crash, 10, { ...env, ivShift: 0.10 })) }}. The put can be sold, the shares kept, and new protection bought at a lower strike.

```figure compare
{ caption: `Profit or loss ten days in with ACME at $${crash}, before expiration: black is the shares alone, green the shares with the December 95 put, purple the same with implied volatility 10 points higher. The shares alone show ${signedUsd(d10stock)}, the protected position ${signedUsd(d10pp)}, and ${signedUsd(d10ppV)} if implied volatility has jumped 10 points.`, alt: 'Three bars of P&L ten days after a fall to $85: shares alone lose most, the protective put loses less, and less still with higher implied volatility.', series: [{ name: 'Shares alone', tone: 'ink' }, { name: 'Shares + put', tone: 'accent' }, { name: 'Shares + put, IV +10', tone: 's4' }], groups: [{ label: `ACME $${crash}, day 10`, values: [d10stock, d10pp, d10ppV] }], fmt: 'signed' }
```


The failure mode is a slow drift down that never reaches the strike. If ACME ends December at $96, the put expires worthless and you lose {{ usd(-payoff.pnlAtExpiry(pp, 96)) }}: {{ usd(400) }} on the stock and the whole premium. Protection pays only below the strike.

```figure stack
{ caption: `The loss at $96 is almost the maximum loss. Ending at $96 costs ${usd(-shPnl(96), 0)} on the shares plus the ${usd(cost * 100)} premium, ${usd(-payoff.pnlAtExpiry(pp, 96))}; a crash to $80 costs only ${usd(payoff.pnlAtExpiry(pp, 96) - payoff.pnlAtExpiry(pp, 80))} more.`, alt: `Two bars of loss: at $96, a ${usd(-shPnl(96), 0)} stock loss plus the premium; at $80, a ${usd(-shPnl(95), 0)} stock loss to the strike plus the premium.`, fmt: 'usd0', labelWidth: 140, bars: [{ label: 'ACME ends at $96', parts: [{ label: 'Shares', value: -shPnl(96), tone: 'ink' }, { label: 'Premium', value: cost * 100, tone: 'put' }] }, { label: 'ACME ends at $80', parts: [{ label: 'Shares to $95', value: -shPnl(95), tone: 'ink' }, { label: 'Premium', value: cost * 100, tone: 'put' }] }] }
```


Long puts carry no assignment risk; only option writers can be assigned. If you hold the put to expiration and it is in the money, it is exercised automatically and your shares are sold at the strike, unless you instruct your broker otherwise.

```tool position-builder
{ title: 'Protective put: 100 ACME plus the December 95 put', legs: pp, range: [75, 125] }
```

:::rule Puts and the holding period of your shares (as of 2026)
Under IRS rules, buying a put on stock you have held for one year or less is generally treated like a short sale: the stock's holding period is wiped out and starts again only when the put is sold, exercised or expires. A married put, where you buy the stock and the put on the same day and identify the stock as the shares to be delivered on exercise, is an exception; if that put expires unexercised, its cost is added to the stock's basis. This is not tax advice; see [US taxes](#core-14).
:::

:::key
A protective put sets a floor under a stock position: the most you can lose is the distance to the strike plus the premium. It behaves like a long call. Price it per year, because insurance you keep renewing is expensive; lower strikes cost less, near-the-money protection costs less per year in longer expirations, and the right choice depends on what specific risk you are insuring.
:::

```quiz
- q: >-
    You own 100 ACME at $100 and buy the December 95 put for {{ usd(cost) }}. What is the most you can lose by expiration?
  choices:
    - >-
      {{ usd(cost * 100) }}
    - >-
      {{ usd(-s.maxLoss) }}
    - >-
      $500.00
  answer: 1
  explain: >-
    You absorb the $5 a share between $100 and the $95 strike, and you paid {{ usd(cost) }} a share for the put: ({{ usd(5) }} + {{ usd(cost) }}) × 100 = {{ usd(-s.maxLoss) }}. The premium alone is the loss only if ACME stays at or above $100. Leaving out the premium understates the loss.
- q: >-
    Which is cheaper per year of protection on the 95 strike?
  choices:
    - >-
      Buying the December put and rolling it every month
    - >-
      Buying the March put
    - >-
      They cost the same per year
  answer: 1
  explain: >-
    The March put costs about {{ pct(ann(121, 95), 1) }} a year against {{ pct(ann(30, 95), 1) }} for the December put, because time value grows more slowly than time. Rolling short-dated puts also adds spreads and commissions each month.
- q: >-
    You own 100 ACME plus the December 95 put. What does the combination behave like?
  choices:
    - >-
      A long call
    - >-
      A short put
    - >-
      A covered call
  answer: 0
  explain: >-
    Stock plus a put pays like a call plus cash (put-call parity): limited loss below the strike and unlimited gain above. Its Greeks match: positive gamma and vega, negative theta. A covered call and a short put have the opposite shape, with limited gain and large loss.
- q: >-
    ACME drifts to $96 at December expiration. How did the protective put work out?
  choices:
    - >-
      It paid off, because the stock fell
    - >-
      It expired worthless; you lost {{ usd(-payoff.pnlAtExpiry(pp, 96)) }} including the premium
    - >-
      You were assigned on the put
  answer: 1
  explain: >-
    The put pays only below $95. At $96 it expires worthless, so you lose $400 on the shares and the {{ usd(cost * 100) }} premium. A buyer of a put cannot be assigned; only writers are.
```
