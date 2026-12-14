---
title: Butterflies and the iron butterfly
summary: Build a long call butterfly and an iron butterfly, see why they are the same trade, and use them to bet cheaply on a price at expiration.
---

```calc
const env = { r: RATE, q: ACME.q };
const T = 30 / 365;
const exp = expiryDate(30);
const dec = chain(ACME, { dte: 30 });
const R = (k) => dec.rows.find((r) => r.strike === k);
const fillD = (m) => Math.ceil((m + 0.02) * 20 - 1e-9) / 20;
const fillC = (m) => Math.floor((m - 0.02) * 20 + 1e-9) / 20;
const cpx = (K) => bs.price({ S: 100, K, T, r: RATE, q: ACME.q, sigma: smileIV(ACME, K, T), type: 'call' });
const dens = (K) => Math.exp(RATE * T) * (cpx(K - 0.05) - 2 * cpx(K) + cpx(K + 0.05)) / 0.0025;
const stats = (legs) => {
  let ev = 0, pw = 0, win = 0, pl = 0, loss = 0;
  for (let x = 50; x < 200; x += 0.05) {
    const f = dens(x) * 0.05, v = payoff.pnlAtExpiry(legs, x);
    ev += f * v;
    if (v > 0) { pw += f; win += f * v; } else { pl += f; loss += f * v; }
  }
  return { ev, pop: pw, avgWin: win / pw, avgLoss: loss / pl };
};
// long call butterfly 95/100/105
const flyMid = R(95).call.mid - 2 * R(100).call.mid + R(105).call.mid;
const flyNat = R(95).call.ask - 2 * R(100).call.bid + R(105).call.ask;
const flyFill = fillD(flyMid);
const fly = [
  { kind: 'call', qty: 1, strike: 95, premium: R(95).call.mid + (flyFill - flyMid), dte: 30, iv: R(95).call.iv },
  { kind: 'call', qty: -2, strike: 100, premium: R(100).call.mid, dte: 30, iv: R(100).call.iv },
  { kind: 'call', qty: 1, strike: 105, premium: R(105).call.mid, dte: 30, iv: R(105).call.iv },
];
const fs = payoff.summary(fly), fg = payoff.positionGreeks(fly, 100, 0, env), fst = stats(fly);
// iron butterfly: short 100 straddle, long 95 put and 105 call
const ifMid = R(100).call.mid + R(100).put.mid - R(95).put.mid - R(105).call.mid;
const ifFill = fillC(ifMid);
const ifly = [
  { kind: 'put', qty: 1, strike: 95, premium: R(95).put.mid, dte: 30, iv: R(95).put.iv },
  { kind: 'put', qty: -1, strike: 100, premium: R(100).put.mid + (ifFill - ifMid), dte: 30, iv: R(100).put.iv },
  { kind: 'call', qty: -1, strike: 100, premium: R(100).call.mid, dte: 30, iv: R(100).call.iv },
  { kind: 'call', qty: 1, strike: 105, premium: R(105).call.mid, dte: 30, iv: R(105).call.iv },
];
const is = payoff.summary(ifly), ig = payoff.positionGreeks(ifly, 100, 0, env), ist = stats(ifly);
const dfW = 5 * Math.exp(-RATE * T);
// a butterfly centered on a target: 100/105/110
const tMid = R(100).call.mid - 2 * R(105).call.mid + R(110).call.mid;
const tFill = fillD(tMid);
const tfly = [
  { kind: 'call', qty: 1, strike: 100, premium: R(100).call.mid + (tFill - tMid), dte: 30, iv: R(100).call.iv },
  { kind: 'call', qty: -2, strike: 105, premium: R(105).call.mid, dte: 30, iv: R(105).call.iv },
  { kind: 'call', qty: 1, strike: 110, premium: R(110).call.mid, dte: 30, iv: R(110).call.iv },
];
const ts = payoff.summary(tfly);
const gr = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const legLine = (legs, a, b) => gr(a, b).map((x) => [x, payoff.pnlAtExpiry(legs, x)]);
const bullV = [fly[0], { ...fly[1], qty: -1 }], bearV = [{ ...fly[1], qty: -1 }, fly[2]];
const shortStr = [{ kind: 'call', qty: -1, strike: 100, premium: R(100).call.mid }, { kind: 'put', qty: -1, strike: 100, premium: R(100).put.mid }];
const bc105Fill = fillD(R(100).call.mid - R(105).call.mid);
const bc105 = [{ kind: 'call', qty: 1, strike: 100, premium: R(105).call.mid + bc105Fill }, { kind: 'call', qty: -1, strike: 105, premium: R(105).call.mid }];
const ssS = payoff.summary(shortStr), bcS = payoff.summary(bc105);
const icMid = R(95).put.mid + R(105).call.mid - R(90).put.mid - R(110).call.mid, icFill = fillC(icMid);
const icL = [
  { kind: 'put', qty: 1, strike: 90, premium: R(90).put.mid, dte: 30, iv: R(90).put.iv },
  { kind: 'put', qty: -1, strike: 95, premium: R(95).put.mid + (icFill - icMid), dte: 30, iv: R(95).put.iv },
  { kind: 'call', qty: -1, strike: 105, premium: R(105).call.mid, dte: 30, iv: R(105).call.iv },
  { kind: 'call', qty: 1, strike: 110, premium: R(110).call.mid, dte: 30, iv: R(110).call.iv },
];
const icS = payoff.summary(icL), icSt = stats(icL);
```

A [[butterfly spread]] pays most if the stock finishes at one particular price, and loses a small, fixed amount anywhere else. It is the cheapest way to bet that a stock will be *there* on expiration day, and it is the defined-risk cousin of the short straddle.

## The long call butterfly

A butterfly uses three equally spaced strikes in one expiration: buy one call at the lowest strike, sell two at the middle strike (the body), and buy one at the highest strike. The outer options are the [[wings]].

:::example The December 95/100/105 call butterfly
ACME is at $100. Buy one December 95 call, sell two December 100 calls, buy one December 105 call. The natural price is {{ usd(flyNat) }}, the mid {{ usd(flyMid, 3) }}; you are filled at a debit of **{{ usd(flyFill) }}**, {{ usd(flyFill * 100) }}.

At expiration on {{ longDate(exp) }}:

- **At $100**: the 95 call is worth $5 and everything else is worthless. Profit ($5 − {{ usd(flyFill) }}) × 100 = **{{ usd(fs.maxProfit) }}**, the max profit.
- **At or below $95, or at or above $105**: the position is worth nothing (above $105, the two short calls exactly cancel the two long ones). You lose the debit, {{ usd(-fs.maxLoss) }}.
- **Break-evens**: $95 + {{ usd(flyFill) }} = {{ usd(fs.breakevens[0]) }} and $105 − {{ usd(flyFill) }} = {{ usd(fs.breakevens[1]) }}.
:::

```figure line
{ caption: `Green is the 95/100/105 call butterfly at expiration; dashed blue is its 95/100 bull call spread and dashed grey its 100/105 bear call spread, each on its own. Their sum is the tent: ${signedUsd(fs.maxProfit)} at $100, zero at the break-evens ${usd(fs.breakevens[0])} and ${usd(fs.breakevens[1])}, and the ${usd(-fs.maxLoss)} debit lost at or beyond $95 and $105.`, alt: 'Three lines: a 95/100 bull call spread, a 100/105 bear call spread, and their sum, a tent peaking at $100.', height: 280, x: { min: 88, max: 112, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: '95/100/105 butterfly', tone: 'accent', points: legLine(fly, 88, 112) }, { name: '95/100 bull call spread', tone: 'call', dash: true, points: legLine(bullV, 88, 112) }, { name: '100/105 bear call spread', tone: 'muted', dash: true, points: legLine(bearV, 88, 112) }], marks: [{ x: fs.breakevens[0], label: `Break-even ${usd(fs.breakevens[0])}` }, { x: fs.breakevens[1], label: `Break-even ${usd(fs.breakevens[1])}` }], dots: [{ x: 100, y: fs.maxProfit, label: `$100: ${signedUsd(fs.maxProfit, 0)}`, tone: 'gain', below: false, anchor: 'middle' }, { x: 91, y: fs.maxLoss, label: `${signedUsd(fs.maxLoss, 0)}`, tone: 'loss', below: true, anchor: 'middle' }, { x: 109, y: fs.maxLoss, label: `${signedUsd(fs.maxLoss, 0)}`, tone: 'loss', below: true, anchor: 'middle' }, { x: fs.breakevens[0], y: 0, tone: 'ink' }, { x: fs.breakevens[1], y: 0, tone: 'ink' }] }
```


A butterfly is a bull call spread (95/100) plus a bear call spread (100/105). Its payoff is a tent: zero on both sides, rising to a peak of the wing width at the body. Paying {{ usd(flyFill) }} for a chance at {{ usd(5) }} tells you the market thinks finishing near $100 is fairly unlikely: at the market's odds, the butterfly makes money only {{ pct(fst.pop, 0) }} of the time.

```figure stack
{ caption: `Paying ${usd(flyFill)} for a chance at $5: at the market's odds the butterfly finishes between its break-evens ${pct(fst.pop, 0)} of the time and loses the rest, ${pct(1 - fst.pop, 0)}.`, alt: `One bar: ${pct(fst.pop, 0)} chance of a profit, ${pct(1 - fst.pop, 0)} chance of a loss.`, fmt: 'pct', labelWidth: 150, bars: [{ label: 'December outcomes', parts: [{ label: 'Profit', value: fst.pop, tone: 'gain' }, { label: 'Loss', value: 1 - fst.pop, tone: 'loss' }], total: '100%' }] }
```


## The iron butterfly

Sell the at-the-money straddle and buy an out-of-the-money put and call as wings, and you have an [[iron butterfly]]: an iron condor whose two short strikes are the same.

:::example The December 95/100/105 iron butterfly
Sell the December 100 call and 100 put; buy the December 95 put and 105 call. The mid is a {{ usd(ifMid, 3) }} credit; you are filled at **{{ usd(ifFill) }}**, {{ usd(ifFill * 100) }}.

- **Max profit**: the credit, {{ usd(is.maxProfit) }}, at exactly $100.
- **Max loss**: ($5 − {{ usd(ifFill) }}) × 100 = {{ usd(-is.maxLoss) }}, at or beyond either wing.
- **Break-evens**: {{ usd(is.breakevens[0]) }} and {{ usd(is.breakevens[1]) }}.
:::

```figure line
{ caption: `Green is the 95/100/105 iron butterfly at expiration; dashed purple is the short 100 straddle it is built on, without the wings. The iron butterfly collects ${usd(ifFill * 100)} against the straddle's ${usd(-payoff.netPremium(shortStr))} and breaks even a little inside it (${usd(is.breakevens[0])} and ${usd(is.breakevens[1])} against ${usd(ssS.breakevens[0])} and ${usd(ssS.breakevens[1])}). In exchange its loss stops at ${signedUsd(is.maxLoss)} beyond $95 and $105, where the straddle's keeps growing (${signedUsd(payoff.pnlAtExpiry(shortStr, 113))} at $113).`, alt: 'Two P&L lines: the short 100 straddle, an inverted V falling without limit, and the iron butterfly, the same peak shape slightly lower with flat floors beyond the wings.', height: 280, x: { min: 85, max: 115, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Iron butterfly 95/100/105', tone: 'accent', points: legLine(ifly, 85, 115) }, { name: 'Short 100 straddle', tone: 's4', dash: true, points: legLine(shortStr, 85, 115) }], marks: [{ x: 95, label: 'Wing $95' }, { x: 105, label: 'Wing $105' }], dots: [{ x: 100, y: ssS.maxProfit, label: `Straddle ${signedUsd(ssS.maxProfit, 0)}`, tone: 's4', below: false, anchor: 'start' }, { x: 100, y: is.maxProfit, label: `Fly ${signedUsd(is.maxProfit, 0)}`, tone: 'accent', below: true, anchor: 'middle', dy: 26 }, { x: 89, y: is.maxLoss, label: `Floor ${signedUsd(is.maxLoss, 0)}`, tone: 'loss', below: false, anchor: 'middle' }, { x: 111, y: is.maxLoss, label: `Floor ${signedUsd(is.maxLoss, 0)}`, tone: 'loss', below: false, anchor: 'middle' }, { x: 113, y: payoff.pnlAtExpiry(shortStr, 113), label: `Straddle ${signedUsd(payoff.pnlAtExpiry(shortStr, 113), 0)}`, tone: 's4', below: true, anchor: 'end' }] }
```


Compare the two examples: same strikes, same max profit, same max loss, same break-evens. The long call butterfly costs {{ usd(flyFill) }}; the iron butterfly collects {{ usd(ifFill) }}; and {{ usd(flyFill) }} + {{ usd(ifFill) }} = {{ usd(flyFill + ifFill) }}, the wing width. At the mids the sum is {{ usd(flyMid + ifMid, 3) }}, within a couple of cents of the width discounted to today, {{ usd(dfW, 3) }}. This is the same [[put-call parity]] argument as for [vertical spreads](#core-10): a butterfly is two verticals, and each call vertical has a put twin with the same payoff. As with verticals, choose the version whose options are easier to trade; the iron butterfly uses only out-of-the-money and at-the-money options, which is why it is popular.

```figure payoffs
{ caption: `The two examples side by side, profit or loss at expiration from $88 to $112: same strikes, same tent, same break-evens. The call butterfly (left) pays ${usd(flyFill)} up front; the iron butterfly (right) collects ${usd(ifFill)}. Parity ties them: ${usd(flyFill)} + ${usd(ifFill)} = ${usd(flyFill + ifFill)}, the wing width; at the mids the sum is ${usd(flyMid + ifMid, 3)}, against ${usd(dfW, 3)} for $5 discounted to today.`, alt: 'Two small payoff charts with the same tent shape: the 95/100/105 call butterfly and the 95/100/105 iron butterfly.', cols: 2, panels: [
  { title: 'Call butterfly (debit)', tone: 'call', legs: fly, range: [88, 112], notes: [`Pay ${usd(flyFill * 100, 0)}; calls only`, `Break-evens ${usd(fs.breakevens[0])} / ${usd(fs.breakevens[1])}`] },
  { title: 'Iron butterfly (credit)', tone: 'accent', legs: ifly, range: [88, 112], notes: [`Receive ${usd(ifFill * 100, 0)}; puts and calls`, `Break-evens ${usd(is.breakevens[0])} / ${usd(is.breakevens[1])}`] }] }
```


## Greeks: a short straddle with a floor

| | Long call butterfly | Iron butterfly |
|---|---|---|
| Delta | {{ signed(fg.delta, 1) }} shares | {{ signed(ig.delta, 1) }} shares |
| Gamma | {{ signed(fg.gamma, 2) }} | {{ signed(ig.gamma, 2) }} |
| Theta | {{ signedUsd(fg.theta) }}/day | {{ signedUsd(ig.theta) }}/day |
| Vega | {{ signedUsd(fg.vega) }} | {{ signedUsd(ig.vega) }} |

With ACME at the body, both versions are [[short premium]]: short gamma, short vega, collecting theta. They are short straddles whose wings cap the loss. Compared with a short straddle, the Greeks start much smaller and grow as expiration approaches, because the tent only takes its sharp shape in the final days:

| ACME | After 10 days | After 25 days | After 29 days |
|---|---|---|---|
{{ [95, 100, 105].map((S) => `| $${S} | ${usd(payoff.pnlAt(fly, S, 10, env))} | ${usd(payoff.pnlAt(fly, S, 25, env))} | ${usd(payoff.pnlAt(fly, S, 29, env))} |`).join('\n') }}

Even with ACME pinned at $100, the butterfly has made only {{ usd(payoff.pnlAt(fly, 100, 10, env)) }} after ten days. A butterfly is a slow trade until the last week, and then a very fast one: near expiration, small moves swing it between large gains and losses. That is when the [pin risk](#core-10) on the short body options matters most.

```figure line
{ caption: `The call butterfly's profit or loss at four moments: dashed grey after 10 days, dashed purple after 25, light green after 29, dark green at expiration. The tent forms late. With ACME at $100 the butterfly shows ${usd(payoff.pnlAt(fly, 100, 10, env))} after 10 days, ${usd(payoff.pnlAt(fly, 100, 25, env))} after 25 and ${usd(payoff.pnlAt(fly, 100, 29, env))} after 29, on its way to ${usd(fs.maxProfit)}; the curve sharpens fastest in the final days.`, alt: 'Four P&L curves for the call butterfly: after 10 days nearly flat, after 25 days a low hump, after 29 days a sharper peak, and at expiration the full tent.', x: { min: 88, max: 112, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Expiration', tone: 'accent', points: legLine(fly, 88, 112) }, { name: 'Day 29', tone: 's3', points: gr(88, 112, 0.25).map((x) => [x, payoff.pnlAt(fly, x, 29, env)]) }, { name: 'Day 25', tone: 's4', dash: true, points: gr(88, 112).map((x) => [x, payoff.pnlAt(fly, x, 25, env)]) }, { name: 'Day 10', tone: 'muted', dash: true, points: gr(88, 112).map((x) => [x, payoff.pnlAt(fly, x, 10, env)]) }] }
```


## Two ways to use a butterfly

**A neutral, short-volatility trade.** Centered at the money, a butterfly is a cheap, defined-risk version of the short straddle. Compared with the [iron condor](#core-11-iron-condor), it pays more at the center and wins less often: the market gives the iron butterfly a {{ pct(ist.pop, 0) }} chance of profit, with an average win of {{ usd(ist.avgWin) }} and an average loss of {{ usd(ist.avgLoss) }}. Its expected P&L at the market's odds is {{ signedUsd(ist.ev) }}, again just the cost of trading. As always, the edge must come from your forecast.

```figure payoffs
{ caption: `The iron butterfly (left) against the December 90/95/105/110 iron condor from the previous Lesson (right), profit or loss at expiration from $85 to $115. Under each title: the credit and worst case, then the market's chance of profit, the average win and loss, and the expected P&L. The butterfly collects ${usd(ifFill * 100, 0)} against ${usd(icFill * 100, 0)} but wins ${pct(ist.pop, 0)} of the time against ${pct(icSt.pop, 0)}; both expect about zero, ${signedUsd(ist.ev)} and ${signedUsd(icSt.ev)}.`, alt: 'Two small payoff charts: the 95/100/105 iron butterfly, a sharp tent at $100, and the 90/95/105/110 iron condor, a lower, flat-topped plateau from $95 to $105.', cols: 2, panels: [
  { title: 'Iron butterfly 95/100/105', tone: 'accent', legs: ifly, range: [85, 115], notes: [`Credit ${usd(ifFill * 100, 0)}, worst ${signedUsd(is.maxLoss, 0)}`, `Wins ${pct(ist.pop, 0)}: avg ${signedUsd(ist.avgWin, 0)} / ${signedUsd(ist.avgLoss, 0)}`, `Expected ${signedUsd(ist.ev)}`] },
  { title: 'Iron condor 90/95/105/110', tone: 's4', legs: icL, range: [85, 115], notes: [`Credit ${usd(icFill * 100, 0)}, worst ${signedUsd(icS.maxLoss, 0)}`, `Wins ${pct(icSt.pop, 0)}: avg ${signedUsd(icSt.avgWin, 0)} / ${signedUsd(icSt.avgLoss, 0)}`, `Expected ${signedUsd(icSt.ev)}`] }] }
```

**A cheap bet on a target price.** Center the butterfly where you think the stock will be. If you expect ACME at $105 on December expiration, the 100/105/110 call butterfly costs {{ usd(tFill) }} and pays up to {{ usd(ts.maxProfit) }} at exactly $105, a reward of about {{ num(ts.maxProfit / -ts.maxLoss, 1) }} times the risk. It is right only in a narrow range ({{ usd(ts.breakevens[0]) }} to {{ usd(ts.breakevens[1]) }}), so it is a high-payoff, low-probability expression of a precise view.

```figure line
{ caption: `Green is the 100/105/110 call butterfly at expiration, centered on a $105 target; dashed blue is the 100/105 bull call spread. The butterfly costs ${usd(tFill * 100)} and pays ${signedUsd(ts.maxProfit)} at $105, but only between ${usd(ts.breakevens[0])} and ${usd(ts.breakevens[1])}. The spread pays ${signedUsd(payoff.pnlAtExpiry(bc105, 105))} at $105 but costs ${usd(bc105Fill * 100)}, breaks even at ${usd(bcS.breakevens[0])} and keeps paying above $105, where you expect nothing.`, alt: 'Two P&L lines: the 100/105/110 butterfly, a narrow tent peaking at $105, and the 100/105 bull call spread, rising to $105 and flat above.', height: 270, x: { min: 95, max: 115, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true, max: 560 }, series: [{ name: '100/105/110 butterfly', tone: 'accent', points: legLine(tfly, 95, 115) }, { name: '100/105 bull call spread', tone: 'call', dash: true, points: legLine(bc105, 95, 115) }], dots: [{ x: 105, y: ts.maxProfit, label: `Target $105: ${signedUsd(ts.maxProfit, 0)}`, tone: 'gain', below: false, anchor: 'end' }, { x: 112, y: ts.maxLoss, label: `Fly ${signedUsd(ts.maxLoss, 0)}`, tone: 'accent', below: false, anchor: 'middle' }, { x: 97, y: bcS.maxLoss, label: `Spread ${signedUsd(bcS.maxLoss, 0)}`, tone: 'call', below: false, anchor: 'middle' }, { x: 113, y: bcS.maxProfit, label: `Spread ${signedUsd(bcS.maxProfit, 0)}`, tone: 'call', below: true, anchor: 'middle' }, { x: ts.breakevens[0], y: 0, tone: 'accent' }, { x: ts.breakevens[1], y: 0, tone: 'accent' }], marks: [{ x: ts.breakevens[0], label: `Fly break-even ${usd(ts.breakevens[0])}` }, { x: ts.breakevens[1], label: `${usd(ts.breakevens[1])}` }] }
```


:::practice How traders set up butterflies
Traders choose the wing width from how precise their view is: narrow wings pay a larger multiple of the cost but need a precise finish; wide wings forgive more and cost more. They often buy butterflies one to three weeks before expiration, when the tent begins to form, and close them before the final day rather than hold through the pin. A butterfly whose wings are not equally spaced (a broken-wing butterfly) tilts the payoff toward one side, at the cost of extra risk on that side.
:::

```tool position-builder
{ title: 'December 95/100/105 call butterfly', legs: fly, range: [88, 112] }
```

:::key
A butterfly is a long wing, two short options at the body, and a long wing, equally spaced. It costs a small debit (or, as an iron butterfly, collects a credit equal to the width minus that debit) and pays most at the body. Its Greeks are those of a short straddle with the loss capped, and they stay small until the last days. Use it for a neutral short-volatility view with defined risk, or as a cheap bet on a specific price.
:::

```quiz
- q: >-
    You buy the December 95/100/105 call butterfly for {{ usd(flyFill) }}. ACME finishes at $102. What is your P&L?
  choices:
    - >-
      {{ usd(payoff.pnlAtExpiry(fly, 102)) }}
    - >-
      {{ usd(fs.maxProfit) }}
    - >-
      {{ usd(-flyFill * 100) }}
  answer: 0
  explain: >-
    The 95 call is worth $7, the two short 100 calls cost $2 each, and the 105 call is worthless: 7 − 4 = $3 a share, less the {{ usd(flyFill) }} debit, {{ usd(payoff.pnlAtExpiry(fly, 102)) }}. The max profit needs ACME at exactly $100; losing the debit happens only at or beyond the wings.
- q: >-
    The 95/100/105 call butterfly costs {{ usd(flyFill) }}. About what should the 95/100/105 iron butterfly collect?
  choices:
    - >-
      About {{ usd(5 - flyFill) }}
    - >-
      About {{ usd(flyFill) }}
    - >-
      About $5.00
  answer: 0
  explain: >-
    The two have the same payoff shape, so the call butterfly's debit plus the iron butterfly's credit must equal the $5 width (discounted slightly for time). If the iron butterfly collected only {{ usd(flyFill) }}, its max loss would be far larger than the call butterfly's for the same payoff.
- q: >-
    Ten days into the call butterfly, ACME is exactly at $100. Why is the profit still small?
  choices:
    - >-
      The tent only takes its full shape near expiration; with 20 days left, the options still carry time value that offsets most of it
    - >-
      Butterflies lose money when the stock is at the body
    - >-
      Implied volatility must have risen
  answer: 0
  explain: >-
    A butterfly's value approaches the full tent only as expiration nears; with 20 days left it shows {{ usd(payoff.pnlAt(fly, 100, 10, env)) }}, and the bulk of the gain comes in the final week. The body is where the butterfly makes the most, not where it loses. Nothing about implied volatility is needed to explain it.
- q: >-
    You expect ACME to be very close to $105 on December expiration. Which trade expresses that most cheaply?
  choices:
    - >-
      The 100/105/110 call butterfly for {{ usd(tFill) }}
    - >-
      The 100/105 bull call spread
    - >-
      The short 105 straddle
  answer: 0
  explain: >-
    The butterfly centered at $105 costs {{ usd(tFill) }} and pays up to {{ usd(ts.maxProfit) }} at $105, with no more than the debit at risk. The bull call spread also pays at $105 but keeps paying above it, which you are not forecasting, and costs more. The short straddle at 105 pays most at $105 too, but its loss is unlimited.
```
