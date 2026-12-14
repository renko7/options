---
title: The strangle
summary: Use out-of-the-money calls and puts to buy or sell volatility more cheaply than a straddle, and compare what you give up.
---

```calc
const env = { r: RATE, q: ACME.q };
const T = 30 / 365;
const dec = chain(ACME, { dte: 30 });
const R = (k) => dec.rows.find((r) => r.strike === k);
const fillD = (m) => Math.ceil((m + 0.02) * 20 - 1e-9) / 20;
const fillC = (m) => Math.floor((m - 0.02) * 20 + 1e-9) / 20;
const cpx = (K) => bs.price({ S: 100, K, T, r: RATE, q: ACME.q, sigma: smileIV(ACME, K, T), type: 'call' });
const pAbove = (K) => Math.exp(RATE * T) * (cpx(K - 0.01) - cpx(K + 0.01)) / 0.02;
const mk = (kp, kc, sign) => {
  const p = R(kp).put, c = R(kc).call;
  const mid = p.mid + c.mid;
  const fill = sign > 0 ? fillD(mid) : fillC(mid);
  const legs = [
    { kind: 'put', qty: sign, strike: kp, premium: p.mid, dte: 30, iv: p.iv },
    { kind: 'call', qty: sign, strike: kc, premium: fill - p.mid, dte: 30, iv: c.iv },
  ];
  const s = payoff.summary(legs);
  const g = payoff.positionGreeks(legs, 100, 0, env);
  const be = s.breakevens;
  const pIn = pAbove(be[0]) - pAbove(be[be.length - 1]);
  return { kp, kc, p, c, mid, fill, legs, s, g, pProfit: sign > 0 ? 1 - pIn : pIn };
};
const lstr = mk(100, 100, 1);
const lsg = mk(95, 105, 1);
const ssg = mk(95, 105, -1);
const ssg90 = mk(90, 110, -1);
const sstr = mk(100, 100, -1);
const gr = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const legLine = (legs, a, b) => gr(a, b).map((x) => [x, payoff.pnlAtExpiry(legs, x)]);
const up5 = { ...env, ivShift: 0.05 };
const at = (l, x) => payoff.pnlAtExpiry(l, x);
```

A [[straddle]] buys or sells the at-the-money options, the most expensive ones on the chain. A [[strangle]] uses out-of-the-money options instead: a put below the stock price and a call above it, same expiration. It is cheaper to buy, brings in less when sold, and needs a bigger move to matter.

## The long strangle

:::example Buying the December 95/105 strangle
ACME is at $100. Buy the December 95 put (mid {{ usd(lsg.p.mid, 3) }}) and the December 105 call (mid {{ usd(lsg.c.mid, 3) }}) together. You are filled at **{{ usd(lsg.fill) }}**, {{ usd(lsg.fill * 100) }} in total.

At expiration:

- **Anywhere from $95 to $105**: both options expire worthless. You lose {{ usd(-lsg.s.maxLoss) }}, the max loss.
- **Above $105**: the call pays. Break-even {{ usd(lsg.s.breakevens[1]) }}; at $115 you make {{ usd(payoff.pnlAtExpiry(lsg.legs, 115)) }}.
- **Below $95**: the put pays. Break-even {{ usd(lsg.s.breakevens[0]) }}; at $85 you make {{ usd(payoff.pnlAtExpiry(lsg.legs, 85)) }}.
:::

```figure payoff
{ caption: `The long December 95/105 strangle at expiration: a flat loss of ${usd(-lsg.s.maxLoss)} anywhere from $95 to $105, break-evens at ${usd(lsg.s.breakevens[0])} and ${usd(lsg.s.breakevens[1])}, and profits beyond them: ${signedUsd(at(lsg.legs, 85))} at $85 and ${signedUsd(at(lsg.legs, 115))} at $115.`, alt: 'P&L of the long strangle at expiration: a flat-bottomed U with a floor from $95 to $105 and rising lines on each side.', legs: lsg.legs, range: [80, 120], spot: false, breakevens: false, marks: [{ x: lsg.s.breakevens[0], label: `Break-even ${usd(lsg.s.breakevens[0])}` }, { x: lsg.s.breakevens[1], label: `Break-even ${usd(lsg.s.breakevens[1])}` }], dots: [{ x: 85, y: at(lsg.legs, 85), label: `$85: ${signedUsd(at(lsg.legs, 85), 0)}`, tone: 'gain', below: false, anchor: 'start' }, { x: 100, y: lsg.s.maxLoss, label: `$95 to $105: ${signedUsd(lsg.s.maxLoss, 0)}`, tone: 'loss', below: false, anchor: 'middle' }, { x: 115, y: at(lsg.legs, 115), label: `$115: ${signedUsd(at(lsg.legs, 115), 0)}`, tone: 'gain', below: false, anchor: 'end' }, { x: lsg.s.breakevens[0], y: 0, tone: 'ink' }, { x: lsg.s.breakevens[1], y: 0, tone: 'ink' }] }
```


## Straddle or strangle?

The two structures make the same kind of bet. Here they are side by side, both long and filled a little worse than the mid:

| | Long 100 straddle | Long 95/105 strangle |
|---|---|---|
| Cost | {{ usd(lstr.fill * 100) }} | {{ usd(lsg.fill * 100) }} |
| Max loss | {{ usd(-lstr.s.maxLoss) }}, at exactly $100 | {{ usd(-lsg.s.maxLoss) }}, anywhere from $95 to $105 |
| Break-evens | {{ usd(lstr.s.breakevens[0]) }} / {{ usd(lstr.s.breakevens[1]) }} | {{ usd(lsg.s.breakevens[0]) }} / {{ usd(lsg.s.breakevens[1]) }} |
| Market-implied chance of profit | {{ pct(lstr.pProfit, 0) }} | {{ pct(lsg.pProfit, 0) }} |
| P&L if ACME ends at $112 | {{ usd(payoff.pnlAtExpiry(lstr.legs, 112)) }} | {{ usd(payoff.pnlAtExpiry(lsg.legs, 112)) }} |
| Gamma | {{ signed(lstr.g.gamma, 2) }} | {{ signed(lsg.g.gamma, 2) }} |
| Theta | {{ signedUsd(lstr.g.theta) }}/day | {{ signedUsd(lsg.g.theta) }}/day |
| Vega | {{ signedUsd(lstr.g.vega) }} | {{ signedUsd(lsg.g.vega) }} |

The strangle costs less than half as much, so it loses less when nothing happens. But it needs a larger move to pay at all, it wins less often, and on a moderate move such as $112 the straddle makes more. Per dollar of premium the strangle has more gamma and vega, and more theta too: it loses {{ pct(-lsg.g.theta / (lsg.fill * 100), 1) }} of its price a day to time decay at the start, against {{ pct(-lstr.g.theta / (lstr.fill * 100), 1) }} for the straddle.

```figure line
{ caption: `Green is the long 100 straddle at expiration, purple the long 95/105 strangle. The strangle loses less in the middle (${usd(-lsg.s.maxLoss)} against ${usd(-lstr.s.maxLoss)}) but its break-evens sit further out, ${usd(lsg.s.breakevens[0])} and ${usd(lsg.s.breakevens[1])} against ${usd(lstr.s.breakevens[0])} and ${usd(lstr.s.breakevens[1])}, so on a moderate move to $112 the straddle shows ${signedUsd(at(lstr.legs, 112))} and the strangle ${signedUsd(at(lsg.legs, 112))}.`, alt: 'Two P&L lines: the 100 straddle, a V, and the 95/105 strangle, a flat-bottomed U sitting above the V in the middle and below it on the wings.', height: 280, x: { min: 80, max: 120, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Long 100 straddle', tone: 'accent', points: legLine(lstr.legs, 80, 120) }, { name: 'Long 95/105 strangle', tone: 's4', points: legLine(lsg.legs, 80, 120) }], dots: [{ x: 112, y: at(lstr.legs, 112), label: `Straddle ${signedUsd(at(lstr.legs, 112), 0)}`, tone: 'accent', below: false, anchor: 'end' }, { x: 112, y: at(lsg.legs, 112), label: `Strangle ${signedUsd(at(lsg.legs, 112), 0)}`, tone: 's4', below: true, anchor: 'start' }, { x: 100, y: lstr.s.maxLoss, label: `Straddle worst ${signedUsd(lstr.s.maxLoss, 0)}`, tone: 'accent', below: true, anchor: 'middle' }, { x: 100, y: lsg.s.maxLoss, label: `Strangle ${signedUsd(lsg.s.maxLoss, 0)}`, tone: 's4', below: false, anchor: 'middle' }, { x: lstr.s.breakevens[0], y: 0, tone: 'accent' }, { x: lstr.s.breakevens[1], y: 0, tone: 'accent' }, { x: lsg.s.breakevens[0], y: 0, tone: 's4' }, { x: lsg.s.breakevens[1], y: 0, tone: 's4' }] }
```


As a rule: a straddle fits a view that the stock will move a fair amount; a strangle fits a view that a large move is possible and you want to pay less for being wrong. Strangle buyers are buying a cheaper lottery ticket on a big move.

## The long strangle before expiration

Because both options start out of the money, the long strangle's value is all time value, and it is very sensitive to time and to implied volatility. Ten days in, with ACME unchanged, it shows {{ usd(payoff.pnlAt(lsg.legs, 100, 10, env)) }}, already a large share of its {{ usd(lsg.fill * 100) }} cost. A quick move helps far more than a slow one: a jump to $110 in ten days shows {{ usd(payoff.pnlAt(lsg.legs, 110, 10, env)) }}, and the same jump with implied volatility 5 points higher shows {{ usd(payoff.pnlAt(lsg.legs, 110, 10, { ...env, ivShift: 0.05 })) }}. If ACME drifts to $110 only on expiration day, the strangle makes {{ usd(payoff.pnlAtExpiry(lsg.legs, 110)) }}.

```figure compare
{ caption: `Speed matters more than distance. Unchanged after ten days the strangle shows ${signedUsd(payoff.pnlAt(lsg.legs, 100, 10, env))}; a jump to $110 in ten days shows ${signedUsd(payoff.pnlAt(lsg.legs, 110, 10, env))}, or ${signedUsd(payoff.pnlAt(lsg.legs, 110, 10, up5))} with implied volatility 5 points higher; the same $110 reached only at expiration, ${signedUsd(payoff.pnlAtExpiry(lsg.legs, 110))}.`, alt: 'Four bars of long strangle P&L: unchanged after ten days is a loss, a fast jump to $110 is a gain, larger with higher volatility, and a slow drift to $110 is a smaller gain.', series: [{ name: 'Long 95/105 strangle', tone: 's4' }], groups: [{ label: 'Day 10, $100', values: [payoff.pnlAt(lsg.legs, 100, 10, env)] }, { label: 'Day 10, $110', values: [payoff.pnlAt(lsg.legs, 110, 10, env)] }, { label: 'Day 10, $110, IV +5', values: [payoff.pnlAt(lsg.legs, 110, 10, up5)] }, { label: 'Expiry, $110', values: [payoff.pnlAtExpiry(lsg.legs, 110)] }], fmt: 'signed' }
```


So a strangle buyer is really betting on a fast move, ideally one that also lifts implied volatility, such as a takeover rumor or a market shock. Buying strangles before scheduled events has the same problem as buying straddles: the event is already in the price, and implied volatility falls once it has passed.

## The short strangle

The short strangle is one of the most widely traded premium-selling structures. It gives the stock room to move before losing anything.

:::example Selling the December 95/105 strangle
Sell the December 95 put and the December 105 call, filled at a credit of **{{ usd(ssg.fill) }}** ({{ usd(ssg.fill * 100) }}).

- **Max profit**: {{ usd(ssg.s.maxProfit) }}, anywhere between $95 and $105.
- **Break-evens**: {{ usd(ssg.s.breakevens[0]) }} and {{ usd(ssg.s.breakevens[1]) }}. The market-implied chance of finishing between them is about {{ pct(ssg.pProfit, 0) }}.
- **Max loss**: unlimited above, and {{ usd(-payoff.pnlAtExpiry(ssg.legs, 0)) }} at zero. A move to $85 costs {{ usd(-payoff.pnlAtExpiry(ssg.legs, 85)) }}; to $120, {{ usd(-payoff.pnlAtExpiry(ssg.legs, 120)) }}.

Position Greeks at entry: delta {{ signed(ssg.g.delta, 1) }} shares, gamma {{ signed(ssg.g.gamma, 2) }} shares per $1, theta {{ signedUsd(ssg.g.theta) }} a day, vega {{ signedUsd(ssg.g.vega) }} per vol point.
:::

Compared with the [short straddle](#core-11-straddle), which brings in {{ usd(sstr.fill * 100) }}, the short strangle collects less but keeps its full credit across a $10 range instead of at a single price. The tail is the same shape: beyond the break-evens, it loses as fast as a naked option, because that is what each leg is.

```figure line
{ caption: `Purple is the short 95/105 strangle at expiration, dashed green the short 100 straddle. The straddle collects more (${usd(sstr.fill * 100)} against ${usd(ssg.fill * 100)}) but keeps it all only at $100; the strangle keeps its ${usd(ssg.s.maxProfit)} anywhere from $95 to $105 and breaks even at ${usd(ssg.s.breakevens[0])} and ${usd(ssg.s.breakevens[1])}. Past the break-evens both fall at the same rate: ${signedUsd(at(ssg.legs, 85))} for the strangle at $85, ${signedUsd(at(ssg.legs, 120))} at $120.`, alt: 'Two P&L lines: the short straddle, an inverted V peaking at $100, and the short strangle, a flat-topped plateau between $95 and $105; both fall steeply outside.', height: 280, x: { min: 75, max: 125, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true, max: 1200 }, series: [{ name: 'Short 95/105 strangle', tone: 's4', points: legLine(ssg.legs, 75, 125) }, { name: 'Short 100 straddle', tone: 'accent', dash: true, points: legLine(sstr.legs, 75, 125) }], marks: [{ x: ssg.s.breakevens[0], label: `Break-even ${usd(ssg.s.breakevens[0])}` }, { x: ssg.s.breakevens[1], label: `Break-even ${usd(ssg.s.breakevens[1])}` }], dots: [{ x: 100, y: sstr.s.maxProfit, label: `Straddle max ${signedUsd(sstr.s.maxProfit, 0)}`, tone: 'accent', below: false, anchor: 'middle' }, { x: 100, y: ssg.s.maxProfit, label: `Strangle ${signedUsd(ssg.s.maxProfit, 0)}`, tone: 's4', below: true, anchor: 'middle', dy: 6 }, { x: 85, y: at(ssg.legs, 85), label: `$85: ${signedUsd(at(ssg.legs, 85), 0)}`, tone: 'loss', below: false, anchor: 'end' }, { x: 120, y: at(ssg.legs, 120), label: `$120: ${signedUsd(at(ssg.legs, 120), 0)}`, tone: 'loss', below: true, anchor: 'end' }] }
```


Before expiration, the short strangle earns its theta slowly and loses quickly on a move or a rise in implied volatility. Ten days in, with ACME unchanged, it shows {{ usd(payoff.pnlAt(ssg.legs, 100, 10, env)) }}. If ACME has jumped to $108 instead, it shows {{ usd(payoff.pnlAt(ssg.legs, 108, 10, env)) }}, and with implied volatility 5 points higher, {{ usd(payoff.pnlAt(ssg.legs, 108, 10, { ...env, ivShift: 0.05 })) }}.

```figure compare
{ caption: `The short strangle ten days in. Quiet, it has earned ${signedUsd(payoff.pnlAt(ssg.legs, 100, 10, env))}; a jump to $108 turns that into ${signedUsd(payoff.pnlAt(ssg.legs, 108, 10, env))}, and ${signedUsd(payoff.pnlAt(ssg.legs, 108, 10, up5))} if implied volatility rises 5 points too.`, alt: 'Three bars: a small gain with ACME unchanged, a loss after a jump to $108, and a larger loss with higher volatility.', series: [{ name: 'Short 95/105 strangle', tone: 's4' }], groups: [{ label: 'Day 10, $100', values: [payoff.pnlAt(ssg.legs, 100, 10, env)] }, { label: 'Day 10, $108', values: [payoff.pnlAt(ssg.legs, 108, 10, env)] }, { label: 'Day 10, $108, IV +5', values: [payoff.pnlAt(ssg.legs, 108, 10, up5)] }], fmt: 'signed' }
```


:::rule Margin for short strangles (as of 2026)
Both legs of a short strangle are naked. As with the short straddle, the standard minimum is the naked requirement on the side with the larger requirement plus the premium of the other side, and it rises as the stock moves toward either strike. Short strangles need the highest options approval level at most brokers and a margin account; they are not allowed in IRAs.
:::

:::practice How premium sellers choose strangle strikes
Professional premium sellers usually choose strikes by delta rather than by dollar distance. A common choice is roughly the 16-delta put and call, about one standard deviation away, or tighter (25 to 30 delta, like the 95/105 here) for more credit and less room. Wider strikes, such as the 90/110 strangle for {{ usd(ssg90.fill) }}, win more often and collect much less. They also size the position by its loss in a large move, not by its credit, and usually close or adjust it well before expiration. Management is covered in [Managing trades](#core-12).
:::

```figure line
{ caption: `Purple is the short 95/105 strangle at expiration, green the short 90/110. Wider strikes trade credit for room: the 90/110 collects ${usd(ssg90.fill * 100)} and keeps it across $20, breaking even at ${usd(ssg90.s.breakevens[0])} and ${usd(ssg90.s.breakevens[1])} and winning about ${pct(ssg90.pProfit, 0)} of the time at the market's odds; the 95/105 collects ${usd(ssg.fill * 100)} across $10, breaks even at ${usd(ssg.s.breakevens[0])} and ${usd(ssg.s.breakevens[1])}, and wins about ${pct(ssg.pProfit, 0)}.`, alt: 'Two short-strangle P&L lines: 95/105 with a higher, narrower plateau and 90/110 with a lower, wider one.', height: 260, x: { min: 80, max: 120, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Short 95/105 strangle', tone: 's4', points: legLine(ssg.legs, 80, 120) }, { name: 'Short 90/110 strangle', tone: 'accent', points: legLine(ssg90.legs, 80, 120) }], dots: [{ x: 100, y: ssg.s.maxProfit, label: `95/105: ${signedUsd(ssg.s.maxProfit, 0)}, wins ${pct(ssg.pProfit, 0)}`, tone: 's4', below: false, anchor: 'middle' }, { x: 100, y: ssg90.s.maxProfit, label: `90/110: ${signedUsd(ssg90.s.maxProfit, 0)}, wins ${pct(ssg90.pProfit, 0)}`, tone: 'accent', below: true, anchor: 'middle' }, { x: ssg.s.breakevens[0], y: 0, tone: 's4' }, { x: ssg.s.breakevens[1], y: 0, tone: 's4' }, { x: ssg90.s.breakevens[0], y: 0, tone: 'accent' }, { x: ssg90.s.breakevens[1], y: 0, tone: 'accent' }], marks: [{ x: ssg90.s.breakevens[0], label: `90/110 break-even ${usd(ssg90.s.breakevens[0])}` }, { x: ssg90.s.breakevens[1], label: `${usd(ssg90.s.breakevens[1])}` }] }
```


:::warning The tails are real
A short strangle on a stock that gaps 20% on news loses many months of credits in one day. Single stocks gap on earnings, takeovers, lawsuits and regulatory news. Traders who sell strangles systematically tend to avoid earnings dates, keep each position small, or switch to the defined-risk version, the [iron condor](#core-11-iron-condor).
:::

```tool position-builder
{ title: 'Short the December 95/105 strangle', legs: ssg.legs, range: [80, 120] }
```

:::key
A strangle is an out-of-the-money put plus an out-of-the-money call. Long, it is a cheaper, lower-probability bet on a large move than a straddle. Short, it collects less than a straddle but keeps its full credit across a range of prices, with the same unlimited tails. Choose the strikes by delta and size by the loss in a large move.
:::

```quiz
- q: >-
    You buy the December 95/105 strangle for {{ usd(lsg.fill) }}. ACME finishes at $103. What is your P&L?
  choices:
    - >-
      {{ usd(payoff.pnlAtExpiry(lsg.legs, 103)) }}
    - >-
      {{ usd(payoff.pnlAtExpiry(lsg.legs, 103) + 300) }}
    - >-
      {{ usd(payoff.pnlAtExpiry(lstr.legs, 103)) }}
  answer: 0
  explain: >-
    At $103 both options are out of the money, so the strangle is worthless and you lose the full {{ usd(lsg.fill * 100) }}. {{ usd(payoff.pnlAtExpiry(lsg.legs, 103) + 300) }} treats the $3 gain above $100 as if you owned a call struck at $100; {{ usd(payoff.pnlAtExpiry(lstr.legs, 103)) }} is the result of the 100 straddle, whose call would be worth $3.
- q: >-
    You expect a moderate move in ACME, about $10 either way, by December expiration. Which long position makes more if you are right?
  choices:
    - >-
      The 100 straddle
    - >-
      The 95/105 strangle
    - >-
      They make the same
  answer: 0
  explain: >-
    At $110 the straddle makes {{ usd(payoff.pnlAtExpiry(lstr.legs, 110)) }} and the strangle {{ usd(payoff.pnlAtExpiry(lsg.legs, 110)) }}. The strangle is cheaper, but its call only starts paying at $105, so a moderate move is worth less to it. It does better only when ACME stays between the strikes (it loses less). On a very large move it earns a bigger return on its smaller cost, but in dollars the straddle makes more on any move beyond either strike.
- q: >-
    Which is true of the short 95/105 strangle compared with the short 100 straddle?
  choices:
    - >-
      It collects less premium but keeps all of it anywhere between $95 and $105
    - >-
      It has limited risk because both options are out of the money
    - >-
      It collects more premium because it has two strikes
  answer: 0
  explain: >-
    Out-of-the-money options are cheaper, so the strangle brings in {{ usd(ssg.fill * 100) }} against {{ usd(sstr.fill * 100) }} for the straddle, but its full credit is kept across a $10 range. Both legs are still naked, so its risk is unlimited above $105 and large below $95.
- q: >-
    A trader sells the 95/105 strangle and ACME jumps to $108 ten days later while implied volatility rises. Which Greeks explain the loss?
  choices:
    - >-
      Negative gamma (delta turned against the move) and negative vega (higher implied volatility)
    - >-
      Positive theta
    - >-
      Positive vega
  answer: 0
  explain: >-
    A short strangle is short gamma, so as ACME rises its delta becomes more and more negative, and short vega, so the rise in implied volatility adds to the loss: the position shows {{ usd(payoff.pnlAt(ssg.legs, 108, 10, { ...env, ivShift: 0.05 })) }}. Theta is positive and works in its favor, but slowly.
```
