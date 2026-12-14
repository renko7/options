---
title: The straddle
summary: Buy or sell a call and a put at the same strike to trade the size of a move rather than its direction, and know exactly what each side is betting.
---

```calc
const env = { r: RATE, q: ACME.q };
const T = 30 / 365;
const exp = expiryDate(30);
const dec = chain(ACME, { dte: 30 });
const R = (k) => dec.rows.find((r) => r.strike === k);
const fillD = (m) => Math.ceil((m + 0.02) * 20 - 1e-9) / 20;
const fillC = (m) => Math.floor((m - 0.02) * 20 + 1e-9) / 20;
const c = R(100).call, p = R(100).put;
const mid = c.mid + p.mid, nat = c.ask + p.ask;
const longFill = fillD(mid), shortFill = fillC(mid);
const ls = [
  { kind: 'call', qty: 1, strike: 100, premium: longFill - p.mid, dte: 30, iv: c.iv },
  { kind: 'put', qty: 1, strike: 100, premium: p.mid, dte: 30, iv: p.iv },
];
const ss = [
  { kind: 'call', qty: -1, strike: 100, premium: shortFill - p.mid, dte: 30, iv: c.iv },
  { kind: 'put', qty: -1, strike: 100, premium: p.mid, dte: 30, iv: p.iv },
];
const lsum = payoff.summary(ls), ssum = payoff.summary(ss);
const lg = payoff.positionGreeks(ls, 100, 0, env);
const em = 0.8 * ACME.iv * Math.sqrt(T) * 100;
const cpx = (K) => bs.price({ S: 100, K, T, r: RATE, q: ACME.q, sigma: smileIV(ACME, K, T), type: 'call' });
const pAbove = (K) => Math.exp(RATE * T) * (cpx(K - 0.01) - cpx(K + 0.01)) / 0.02;
const pOutside = pAbove(lsum.breakevens[1]) + 1 - pAbove(lsum.breakevens[0]);
const marginShort = (c.mid + Math.max(0.20 * 100, 0.10 * 100)) * 100 + p.mid * 100;
const gr = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const legLine = (legs, a, b) => gr(a, b).map((x) => [x, payoff.pnlAtExpiry(legs, x)]);
const thetaAt = (d) => payoff.positionGreeks(ls, 100, d, env).theta;
const crush = { ...env, ivShift: -0.05 };
const sp1 = [{ kind: 'put', qty: -1, strike: 100, premium: p.bid }];
const sp1s = payoff.summary(sp1);
const L = (x) => payoff.pnlAtExpiry(ls, x), Sx = (x) => payoff.pnlAtExpiry(ss, x);
```

Every strategy in the last two Modules needed a view on direction. Sometimes the view is about size instead: "ACME is going to move a lot after this announcement, and I do not know which way," or "ACME is going to sit still." A [[straddle]] trades exactly that. It is a call and a put at the same strike and expiration, bought together or sold together.

## The long straddle

:::example Buying the December 100 straddle
ACME is at $100. Buy the December 100 call and the December 100 put (expiring {{ longDate(exp) }}) as one order. The natural price is {{ usd(nat) }}, the mid {{ usd(mid, 3) }}; you are filled at **{{ usd(longFill) }}**, {{ usd(longFill * 100) }} in total.

At expiration, exactly one of the two options can be worth anything:

- **ACME at $100**: both expire worthless. You lose the whole {{ usd(-lsum.maxLoss) }}, the max loss.
- **ACME at $110**: the call is worth $10, the put nothing. Profit {{ usd(payoff.pnlAtExpiry(ls, 110)) }}.
- **ACME at $90**: the put is worth $10, the call nothing. Profit {{ usd(payoff.pnlAtExpiry(ls, 90)) }}.
- **Break-evens**: $100 ± {{ usd(longFill) }}, that is **{{ usd(lsum.breakevens[0]) }}** and **{{ usd(lsum.breakevens[1]) }}**. You need ACME to finish more than {{ pct(longFill / 100, 1) }} away from $100, in either direction.
:::

```figure line
{ caption: `Green is the long December 100 straddle at expiration; dashed blue is its 100 call and dashed orange its 100 put, each on its own. Only one leg can pay, so the straddle is a V: it loses the full ${usd(-lsum.maxLoss)} at $100, breaks even at ${usd(lsum.breakevens[0])} and ${usd(lsum.breakevens[1])}, and shows ${signedUsd(L(110))} at $110 and ${signedUsd(L(90))} at $90. Each leg alone costs less but pays in one direction only.`, alt: 'Three lines: a long 100 call, a long 100 put, and their sum, a V shape with its low point at $100.', height: 280, x: { min: 80, max: 120, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true, min: -1100 }, series: [{ name: 'Long straddle', tone: 'accent', points: legLine(ls, 80, 120) }, { name: 'Long 100 call', tone: 'call', dash: true, points: legLine([ls[0]], 80, 120) }, { name: 'Long 100 put', tone: 'put', dash: true, points: legLine([ls[1]], 80, 120) }], dots: [{ x: 90, y: L(90), label: `$90: ${signedUsd(L(90), 0)}`, tone: 'gain', below: true, anchor: 'end' }, { x: 100, y: lsum.maxLoss, label: `$100: ${signedUsd(lsum.maxLoss, 0)}`, tone: 'loss', below: true, anchor: 'middle' }, { x: 110, y: L(110), label: `$110: ${signedUsd(L(110), 0)}`, tone: 'gain', below: true, anchor: 'start' }, { x: lsum.breakevens[0], y: 0, tone: 'ink' }, { x: lsum.breakevens[1], y: 0, tone: 'ink' }], marks: [{ x: lsum.breakevens[0], label: `Break-even ${usd(lsum.breakevens[0])}` }, { x: lsum.breakevens[1], label: `Break-even ${usd(lsum.breakevens[1])}` }] }
```


The upside is unlimited and the downside profit is large (up to {{ usd(payoff.pnlAtExpiry(ls, 0)) }} if ACME went to zero), but the loss in the middle is certain if nothing happens.

## The straddle price is the market's expected move

An at-the-money straddle's price is a direct reading of how far the market expects the stock to move by expiration. A standard rule of thumb is

\[ \text{ATM straddle} \approx 0.8 \times \sigma \sqrt{T} \times S \]

With \(\sigma\) = 30%, \(T\) = 30/365 and \(S\) = $100 that gives {{ usd(em) }}, close to the {{ usd(mid, 3) }} mid. (The 0.8 is \(\sqrt{2/\pi}\), the average size of a normally distributed move measured in standard deviations.) This is the [[expected move]] from [Implied volatility](#core-06).

```figure ladder
{ caption: `The straddle's price laid on the price line. The rule of thumb gives an expected move of about ${usd(em)} either way, ${usd(100 - em)} to ${usd(100 + em)}; the straddle you buy at ${usd(longFill)} breaks even just outside that, at ${usd(lsum.breakevens[0])} and ${usd(lsum.breakevens[1])}.`, alt: 'Price ladder from $85 to $115: ACME at $100, the expected-move band around it, and the two break-evens just outside the band.', min: 85, max: 115, fmt: 'usd', points: [{ x: lsum.breakevens[0], label: 'Break-even', tone: 'put' }, { x: 100, label: 'ACME', tone: 'ink' }, { x: lsum.breakevens[1], label: 'Break-even', tone: 'call' }], zones: [{ from: 100 - em, to: 100 + em, label: `Expected move ±${usd(em)}`, tone: 'neutral' }] }
```


So buying the straddle at {{ usd(longFill) }} is a bet that ACME's move by December will be larger than the market's estimate. At the market's own odds, read from the chain's prices, ACME finishes outside the break-evens only about {{ pct(pOutside, 0) }} of the time. The long straddle loses more often than it wins; when it wins, it can win big. It makes money over time only if you are better than the market at spotting stocks that are about to move more than their options imply.

```figure stack
{ caption: `At the market's own odds, ACME finishes between the break-evens ${pct(1 - pOutside, 0)} of the time, where the long straddle loses, and outside them ${pct(pOutside, 0)} of the time, where it profits.`, alt: `One bar split into the chance of finishing inside the break-evens, ${pct(1 - pOutside, 0)}, and outside, ${pct(pOutside, 0)}.`, fmt: 'pct', labelWidth: 150, bars: [{ label: 'December outcomes', parts: [{ label: 'Inside: lose', value: 1 - pOutside, tone: 'loss' }, { label: 'Outside: win', value: pOutside, tone: 'gain' }], total: '100%' }] }
```


## Greeks: long gamma, short theta

| Greek | Long straddle at entry | Meaning |
|---|---|---|
| Delta | {{ signed(lg.delta, 1) }} shares | Almost no direction |
| Gamma | {{ signed(lg.gamma, 2) }} shares per $1 | Delta grows in whichever direction ACME moves |
| Theta | {{ signedUsd(lg.theta) }} a day | The cost of waiting |
| Vega | {{ signedUsd(lg.vega) }} per vol point | Gains if implied volatility rises |

This is the purest [[long premium]] position: large positive [[gamma]] and [[vega]], paid for with large negative [[theta]]. Every day ACME does not move costs about {{ usd(-lg.theta) }}, more as expiration approaches.

```figure line
{ caption: `The line is the long straddle's theta, what one more day of waiting costs, with ACME pinned at $100: ${usd(-thetaAt(0))} a day at entry, ${usd(-thetaAt(20))} a day with 10 days left, and more than ${usd(-thetaAt(27))} a day in the final days.`, alt: 'Daily theta of the long straddle against days passed, becoming steeply more negative near expiration.', x: { min: 0, max: 29, fmt: 'num0', label: 'Days since buying the straddle' }, y: { fmt: 'usd0', label: 'Theta ($ per day)' }, series: [{ name: 'Theta, ACME at $100', tone: 's4', points: gr(0, 29).map((d) => [d, thetaAt(d)]) }], dots: [{ x: 0, y: thetaAt(0), label: `Day 0: ${usd(thetaAt(0), 0)}`, tone: 's4', below: true, anchor: 'start', dy: 6 }, { x: 20, y: thetaAt(20), label: `Day 20: ${usd(thetaAt(20), 0)}`, tone: 's4', below: true, anchor: 'end' }] }
```


## Before expiration: the vol crush

Straddles are often bought before an [[earnings announcement]], when implied volatility is high because the market knows a jump is coming. After the announcement, implied volatility falls sharply (the [[volatility crush]]), even if the stock moves.

| ACME ten days later | Implied vol unchanged | Implied vol 5 points lower |
|---|---|---|
| $90 | {{ usd(payoff.pnlAt(ls, 90, 10, env)) }} | {{ usd(payoff.pnlAt(ls, 90, 10, { ...env, ivShift: -0.05 })) }} |
| $95 | {{ usd(payoff.pnlAt(ls, 95, 10, env)) }} | {{ usd(payoff.pnlAt(ls, 95, 10, { ...env, ivShift: -0.05 })) }} |
| $100 | {{ usd(payoff.pnlAt(ls, 100, 10, env)) }} | {{ usd(payoff.pnlAt(ls, 100, 10, { ...env, ivShift: -0.05 })) }} |
| $105 | {{ usd(payoff.pnlAt(ls, 105, 10, env)) }} | {{ usd(payoff.pnlAt(ls, 105, 10, { ...env, ivShift: -0.05 })) }} |
| $110 | {{ usd(payoff.pnlAt(ls, 110, 10, env)) }} | {{ usd(payoff.pnlAt(ls, 110, 10, { ...env, ivShift: -0.05 })) }} |

A $5 move in ten days barely covers the time decay, and a drop in implied volatility turns it into a loss. A straddle buyer needs the move to beat both the passage of time and any fall in implied volatility.

```figure line
{ caption: `The long straddle's profit or loss ten days in, across prices: green with implied volatility unchanged, dashed purple with it 5 points lower. A $5 move to $105 shows ${signedUsd(payoff.pnlAt(ls, 105, 10, env))} with implied volatility unchanged and ${signedUsd(payoff.pnlAt(ls, 105, 10, crush))} after a 5-point fall. The whole curve drops with the crush.`, alt: 'Two U-shaped P&L curves ten days after buying the straddle: one with implied volatility unchanged, and a lower one with implied volatility 5 points lower.', x: { min: 85, max: 115, fmt: 'strike', label: 'ACME price ten days later' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'IV unchanged', tone: 'accent', points: gr(85, 115).map((x) => [x, payoff.pnlAt(ls, x, 10, env)]) }, { name: 'IV 5 points lower', tone: 's4', dash: true, points: gr(85, 115).map((x) => [x, payoff.pnlAt(ls, x, 10, crush)]) }], dots: [{ x: 105, y: payoff.pnlAt(ls, 105, 10, env), label: `${signedUsd(payoff.pnlAt(ls, 105, 10, env), 0)}`, tone: 'accent', below: false, anchor: 'end' }, { x: 105, y: payoff.pnlAt(ls, 105, 10, crush), label: `${signedUsd(payoff.pnlAt(ls, 105, 10, crush), 0)}`, tone: 's4', below: true, anchor: 'start' }] }
```


:::warning Earnings straddles are priced for the jump
Before a known event, the straddle already prices the typical size of the reaction. Buying it is a bet that this reaction will be bigger than usual. Many traders learn this by watching a stock move 5% on earnings while their straddle, bought at an implied move of 7%, loses money.
:::

## The short straddle

Selling the straddle is the opposite bet: ACME will move less than the market expects.

:::example Selling the December 100 straddle
Sell the December 100 call and put, filled at a credit of **{{ usd(shortFill) }}** ({{ usd(shortFill * 100) }}).

- Max profit: {{ usd(ssum.maxProfit) }}, only if ACME finishes exactly at $100.
- Break-evens: {{ usd(ssum.breakevens[0]) }} and {{ usd(ssum.breakevens[1]) }}.
- Max loss: unlimited on the upside, and {{ usd(-payoff.pnlAtExpiry(ss, 0)) }} if ACME went to zero. At $120 you lose {{ usd(-payoff.pnlAtExpiry(ss, 120)) }}.
:::

```figure line
{ caption: `Green is the short December 100 straddle at expiration; dashed orange is the 100 put sold on its own. The straddle collects ${usd(ssum.maxProfit)} against ${usd(sp1s.maxProfit)} for the put alone and keeps it all only at exactly $100. It breaks even at ${usd(ssum.breakevens[0])} and ${usd(ssum.breakevens[1])}, and the call it adds opens a second, unlimited loss on the upside: at $120 the straddle shows ${signedUsd(Sx(120))} while the put alone keeps ${signedUsd(payoff.pnlAtExpiry(sp1, 120))}.`, alt: 'Two P&L lines at expiration: the short straddle, an inverted V peaking at $100 and falling on both sides, and the short 100 put alone, flat above $100 and falling below.', height: 280, x: { min: 76, max: 124, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true, max: 1300 }, series: [{ name: 'Short straddle', tone: 'accent', points: legLine(ss, 76, 124) }, { name: 'Short 100 put alone', tone: 'put', dash: true, points: legLine(sp1, 76, 124) }], dots: [{ x: 100, y: ssum.maxProfit, label: `Max ${signedUsd(ssum.maxProfit, 0)} at $100`, tone: 'gain', below: false, anchor: 'end' }, { x: 122, y: sp1s.maxProfit, label: `Put alone keeps ${signedUsd(sp1s.maxProfit, 0)}`, tone: 'put', below: false, anchor: 'end' }, { x: 120, y: Sx(120), label: `$120: ${signedUsd(Sx(120), 0)}`, tone: 'loss', below: true, anchor: 'end' }], marks: [{ x: ssum.breakevens[0], label: `Break-even ${usd(ssum.breakevens[0])}` }, { x: ssum.breakevens[1], label: `Break-even ${usd(ssum.breakevens[1])}` }] }
```


The short straddle collects the largest possible premium for a neutral view, and it is the purest [[short premium]] position: positive theta, negative gamma, negative vega. Its failure mode is any large move, especially a gap: there is no strike beyond which the losses stop. After any move, one leg is in the money, so assignment risk is constant: a deep in-the-money put can be exercised early, and an in-the-money call the day before an ex-dividend date.

:::rule Margin for short straddles (as of 2026)
Both legs are naked. The standard minimum is the naked requirement on the side with the larger requirement plus the premium of the other side. For the ACME 100 straddle that is roughly {{ usd(marginShort, 0) }} at today's prices, and it rises with every dollar the stock moves. Short straddles need the highest options approval level at most brokers and are not allowed in IRAs.
:::

```tool position-builder
{ title: 'Long the December 100 straddle', legs: ls, range: [80, 120] }
```

:::key
A straddle is a call and a put at the same strike. Its price is the market's expected move; the long straddle profits if the actual move is larger, the short straddle if it is smaller. Long straddles are long gamma and vega and pay theta every day; short straddles collect theta and carry unlimited risk. Neither has an edge unless your forecast of the move beats the market's.
:::

```quiz
- q: >-
    You buy the December 100 straddle for {{ usd(longFill) }}. ACME finishes at $96. What is your P&L?
  choices:
    - >-
      {{ usd(payoff.pnlAtExpiry(ls, 96)) }}
    - >-
      {{ usd(400) }}
    - >-
      {{ usd(-longFill * 100) }}
  answer: 0
  explain: >-
    The put is worth $4, the call nothing, so you recover $400 of the {{ usd(longFill * 100) }} you paid: {{ usd(payoff.pnlAtExpiry(ls, 96)) }}. $400 forgets the cost of the straddle. You lose the whole premium only at exactly $100.
- q: >-
    ACME's December 100 straddle trades at {{ usd(mid, 2) }}. What is the market saying?
  choices:
    - >-
      ACME is expected to move roughly {{ usd(mid, 2) }} in one direction or the other by expiration
    - >-
      ACME is expected to rise by {{ usd(mid, 2) }}
    - >-
      There is a 50% chance ACME finishes between {{ usd(lsum.breakevens[0]) }} and {{ usd(lsum.breakevens[1]) }}
  answer: 0
  explain: >-
    The at-the-money straddle is the market's expected size of the move, with no direction. The market-implied chance of finishing inside the break-evens is about {{ pct(1 - pOutside, 0) }}, not 50%: the average move is pulled up by occasional large ones, so the stock usually moves less than the average.
- q: >-
    You bought the straddle ten days ago. ACME is at $105 and implied volatility has fallen 5 points. Why is the position losing money?
  choices:
    - >-
      Ten days of time decay and the drop in implied volatility outweigh the gain from a $5 move
    - >-
      The put lost more than the call gained, because puts have higher implied volatility
    - >-
      Straddles only make money at expiration
  answer: 0
  explain: >-
    The long straddle pays about {{ usd(-lg.theta) }} a day in theta and loses {{ usd(lg.vega) }} for every vol point of implied volatility, roughly. A $5 move in ten days is not enough to cover both, so the position shows {{ usd(payoff.pnlAt(ls, 105, 10, { ...env, ivShift: -0.05 })) }}. Straddles can make money before expiration; this one just has not moved enough.
- q: >-
    Which statement about the short straddle is true?
  choices:
    - >-
      It has the largest credit of any neutral structure but no limit on its loss above the strike
    - >-
      Its maximum loss is the credit received
    - >-
      It is long gamma
  answer: 0
  explain: >-
    Selling both at-the-money options collects the most premium, {{ usd(shortFill * 100) }} here, and above the strike the short call's loss is unlimited. The credit is the maximum profit, not the maximum loss. Being short options makes it short gamma: every move works against it.
```
