---
title: Shares or options
summary: Decide whether a bullish view on a stock is better expressed with shares, a call, a call spread or a LEAPS call, by weighing your time horizon, the size and speed of the move you expect, implied volatility, dividends, capital and the chance of profit.
---

```calc
const T30 = 30 / 365;
const dec = chain(ACME, { dte: 30 });
const row = (k) => dec.rows.find((r) => r.strike === k);
const c100 = row(100).call;
const prem = c100.ask;
const callLegs = [{ kind: 'call', qty: 1, strike: 100, premium: prem, dte: 30, iv: c100.iv }];
const sharesLegs = [{ kind: 'stock', qty: 100, price: 100 }];
const be = payoff.breakevens(callLegs)[0];
const cross = 100 - prem;
const above = (x) => bs.probITM({ S: 100, K: x, T: T30, r: RATE, q: ACME.q, sigma: smileIV(ACME, x, T30), type: 'call' });
const pShares = above(100);
const pCall = above(be);
const straddle = row(100).call.mid + row(100).put.mid;
const g = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);

// Worked Example 1: a steady 8% rise over 180 days
const D = 180;
const path = (t) => 100 * Math.pow(1.08, t / D);
const jun = chain(ACME, { dte: 212 }).rows.find((r) => r.strike === 100).call;
const junPrem = jun.ask;
const junBid = (t) => chain(ACME, { dte: 212 - t, spot: path(t), strikes: [100] }).rows[0].call.bid;
const junExit = junBid(D);
const junPnl = (junExit - junPrem) * 100;
const shareGain = (path(D) - 100) * 100;
const divs = 2 * ACME.dividend * 100;
const sharesPnl = shareGain + divs;
const freed = 10000 - junPrem * 100;
const interest = freed * (Math.exp(RATE * D / 365) - 1);
const rolls = [0, 1, 2, 3, 4, 5].map((i) => {
  const S0 = path(30 * i), S1 = path(30 * (i + 1));
  const K = Math.round(S0 / 5) * 5;
  const ask = chain(ACME, { dte: 30, spot: S0, strikes: [K] }).rows[0].call.ask;
  const back = Math.max(S1 - K, 0);
  return { S0, S1, K, ask, back, pnl: (back - ask) * 100 };
});
const rollPnl = rolls.reduce((a, r) => a + r.pnl, 0);
const rollPaid = rolls.reduce((a, r) => a + r.ask * 100, 0);
const rollBack = rolls.reduce((a, r) => a + r.back * 100, 0);
const rollAt = (t) => {
  if (t >= D) return rollPnl;
  const i = Math.floor(t / 30), j = t - 30 * i, r = rolls[i];
  const done = rolls.slice(0, i).reduce((a, x) => a + x.pnl, 0);
  const v = chain(ACME, { dte: 30 - j, spot: path(t), strikes: [r.K] }).rows[0].call.bid;
  return done + (v - r.ask) * 100;
};
const days = g(0, D, 2);

// Worked Example 2: ACME to $110 in 14 days
const exitBid = (S) => chain(ACME, { dte: 16, spot: S, strikes: [100] }).rows[0].call.bid;
const callAt = (S) => (exitBid(S) - prem) * 100;
const up = callAt(110), flat = callAt(100), down = callAt(90);
const upRet = up / (prem * 100);
const move2w = 100 * c100.iv * Math.sqrt(14 / 365);
const eqShares = 2 * c100.delta * 100;
const sh = (S) => payoff.pnlAtExpiry(sharesLegs, S);

// Implied volatility: the January 100 call and 100/110 call spread
const T58 = 58 / 365;
const jp = (K, bump) => bs.price({ S: 100, K, T: T58, r: RATE, q: ACME.q, sigma: smileIV(ACME, K, T58) + bump, type: 'call' });
const ivN = smileIV(ACME, 100, T58), ivH = ivN + 0.15;
const callN = jp(100, 0), callH = jp(100, 0.15);
const sprN = jp(100, 0) - jp(110, 0), sprH = jp(100, 0.15) - jp(110, 0.15);

// Leverage
const nMax = Math.floor(10000 / (prem * 100));
```

You think ACME, now $100, is going up. You can buy 100 shares, or you can buy a [[call]]. Both make money if you are right. They differ in what else has to go right: how far the stock moves, how soon, and what you paid for the option. This Lesson takes each of those factors in turn and ends with a short decision procedure.

## What the premium buys and what it costs

Take the simplest pair: 100 shares for $10,000, or one December 100 call for {{ usd(prem) }} a share, {{ usd(prem * 100, 0) }} a contract, expiring in 30 days. The call caps your loss at {{ usd(prem * 100, 0) }} and leaves the rest of the $10,000 free. In exchange it needs ACME above {{ usd(be) }} at expiration just to get your money back. That [[break-even]] is the cost of the protection, and every comparison below comes back to it.

```figure line
{ caption: `Blue is your profit or loss on one December 100 call at expiration; dashed black is 100 shares bought at $100. Below ${usd(cross)} the call loses less, because its loss stops at ${usd(prem * 100, 0)}. Above that the shares are ahead, and once both are in profit the gap stays at ${usd(prem * 100, 0)}, the premium: at $110 the shares make ${signedUsd(sh(110), 0)} and the call ${signedUsd(payoff.pnlAtExpiry(callLegs, 110), 0)}.`, alt: `Two profit-and-loss lines at expiration. The call is flat at a loss of ${usd(prem * 100, 0)} up to $100 and rises $100 per dollar after; the shares are a straight line through zero at $100. They cross at ${usd(cross)}.`, x: { min: 90, max: 112, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'One December 100 call', tone: 'call', points: g(90, 112).map((x) => [x, payoff.pnlAtExpiry(callLegs, x)]) }, { name: '100 shares bought at $100', tone: 'ink', dash: true, points: g(90, 112).map((x) => [x, payoff.pnlAtExpiry(sharesLegs, x)]) }], dots: [{ x: 90.4, y: -prem * 100, label: `Worst case ${signedUsd(-prem * 100, 0)}`, tone: 'call', below: false, anchor: 'start' }, { x: cross, y: -prem * 100, label: `Lines cross at ${usd(cross)}`, tone: 'ink', below: true, anchor: 'start' }, { x: be, y: 0, label: `Call break-even ${usd(be)}`, tone: 'call', below: true, anchor: 'start' }, { x: 110, y: sh(110), label: `Shares ${signedUsd(sh(110), 0)}`, tone: 'ink', below: false, anchor: 'end' }, { x: 110, y: payoff.pnlAtExpiry(callLegs, 110), label: `Call ${signedUsd(payoff.pnlAtExpiry(callLegs, 110), 0)}`, tone: 'call', below: true, anchor: 'end' }] }
```

That gap between $100 and {{ usd(be) }} is where the two choices part ways on probability. The shares profit on any rise; option prices imply about a {{ pct(pShares, 0) }} chance that ACME finishes December above $100. The call profits only above {{ usd(be) }}, with an implied chance of about {{ pct(pCall, 0) }}. The shares profit more often; the call loses less when the stock falls far.

```figure ladder
{ caption: `The four price zones at December expiration for 100 shares against one December 100 call. Below ${usd(cross)} both lose and the call loses less; between ${usd(cross)} and $100 both lose and the shares lose less; between $100 and ${usd(be)} the shares profit while the call still loses; above ${usd(be)} both profit and the shares stay ${usd(prem * 100, 0)} ahead.`, alt: `Price line from $92 to $108 with marks at ${usd(cross)}, $100 and ${usd(be)}, dividing it into four zones that say which choice does better.`, min: 92, max: 108, points: [{ x: cross, label: 'Lines cross', tone: 'ink' }, { x: 100, label: 'Today', tone: 'muted' }, { x: be, label: 'Call break-even', tone: 'call' }], zones: [{ to: cross, label: 'Call loses less', tone: 'call' }, { from: cross, to: 100, label: 'Shares lose less', tone: 'neutral' }, { from: 100, to: be, label: 'Only shares profit', tone: 'warn' }, { from: be, label: 'Both profit; shares ahead', tone: 's3' }] }
```

## Time: a slow move favours shares

An option is a wasting asset. Every day the stock does not move, part of its time value disappears ([[time decay]]). Shares have no deadline: if ACME takes a year to do what you expected in a month, you still collect the whole move. The longer and slower your view, the more the clock costs an option buyer.

:::example A steady 8% rise over six months
You expect ACME to climb steadily to $108 over the next six months ({{ int(D) }} days). Three ways to own the view:

- **100 shares** for $10,000. At $108 they are up {{ usd(shareGain, 0) }}, plus two $0.50 dividends ({{ usd(divs, 0) }}): **{{ signedUsd(sharesPnl, 0) }}**.
- **One June 100 call**, the first listed expiration past six months, at {{ usd(junPrem) }} ({{ usd(junPrem * 100, 0) }}). After six months, with 32 days left and ACME at $108, it bids {{ usd(junExit) }}: **{{ signedUsd(junPnl, 0) }}**. The {{ usd(freed, 0) }} it left in cash would earn about {{ usd(interest, 0) }} of interest at 4%, which still leaves it far behind the shares.
- **A one-month at-the-money call, rolled six times.** Each month you buy the 30-day call at the strike nearest the stock and hold it to expiration. You pay {{ usd(rollPaid, 0) }} in premiums and collect {{ usd(rollBack, 0) }} at the six expirations: **{{ signedUsd(rollPnl, 0) }}**.
:::

```figure line
{ caption: `Profit or loss over six months as ACME rises steadily from $100 to $108. Dashed black is 100 shares (price gain only; the two dividends add ${usd(divs, 0)} more). Blue is one June 100 call bought for ${usd(junPrem * 100, 0)}, valued at the bid: it ends at ${signedUsd(junPnl, 0)}. Purple is a one-month call rolled each month: it ends at ${signedUsd(rollPnl, 0)}. The move happened, but too slowly for either option.`, alt: 'Three lines over 180 days. The shares line rises steadily to a gain of $800. The June call line stays close to zero and ends slightly negative. The rolled one-month call line falls in steps to a large loss.', x: { min: 0, max: D, fmt: 'days', label: 'Days from today' }, y: { fmt: 'usd0', zero: true, min: -1800 }, series: [{ name: '100 shares', tone: 'ink', dash: true, points: days.map((t) => [t, (path(t) - 100) * 100]) }, { name: 'One June 100 call', tone: 'call', flat: true, points: days.map((t) => [t, (junBid(t) - junPrem) * 100]) }, { name: 'One-month call, rolled', tone: 's4', points: days.map((t) => [t, rollAt(t)]) }], dots: [{ x: D, y: shareGain, label: `Shares ${signedUsd(shareGain, 0)}`, tone: 'ink', below: false, anchor: 'end' }, { x: D, y: junPnl, label: `June call ${signedUsd(junPnl, 0)}`, tone: 'call', below: false, anchor: 'end' }, { x: D, y: rollPnl, label: `Rolled calls ${signedUsd(rollPnl, 0)}`, tone: 's4', below: true, anchor: 'end' }] }
```

The rolled calls lose the most because each month buys a fresh slice of time value, and a rise of {{ pct(Math.pow(1.08, 1 / 6) - 1, 1) }} a month never pays for it. Each month's premium is larger than what that call is worth at its expiration:

```figure compare
{ caption: `The six one-month calls in the example. Amber is the premium paid at the start of each month; blue is what that call was worth at its expiration, with ACME a little higher each time. Every month loses; in total ${usd(rollPaid, 0)} paid against ${usd(rollBack, 0)} collected, ${signedUsd(rollPnl, 0)}.`, alt: 'Six pairs of bars, one per month, each showing a premium paid larger than the value at expiration.', fmt: 'usd0', axisFmt: 'usd0', series: [{ name: 'Premium paid', tone: 'warn' }, { name: 'Value at expiration', tone: 'call' }], groups: rolls.map((r, i) => ({ label: `Month ${i + 1} (${r.K})`, values: [r.ask * 100, r.back * 100] })) }
```

For a horizon of a year or more, the option alternative is a [[LEAPS]] call: a deep in-the-money call with more than a year left, which moves almost like the shares for a fraction of the capital and with little time value per day. [LEAPS calls as a stock replacement](#core-10-leaps) works through one on ACME.

## Size and speed: a fast move favours the call

A call needs the move to be big enough to clear the premium and soon enough that time decay has not eaten it. A useful yardstick is the move the market already prices. The December at-the-money call and put together cost about {{ usd(straddle) }}, so the market expects ACME to finish December roughly that far from $100 in one direction or the other (the [[expected move]]). If you expect less than that, the option is priced for more than you expect. If you expect more, and sooner, the call is the better tool.

:::example A fast 10% move in two weeks
You expect ACME to reach $110 within two weeks, and its implied volatility is at its usual 30%. A 30% volatility prices a two-week move of about {{ usd(move2w) }}, so you are expecting much more than the market prices. You buy one December 100 call at {{ usd(prem) }} ({{ usd(prem * 100, 0) }}).

Two weeks later, with 16 days left, you sell at the bid:

- **ACME at $110:** the call bids {{ usd(exitBid(110)) }}, a profit of **{{ signedUsd(up, 0) }}**, {{ pct(upRet, 0) }} on the premium. The shares made {{ usd(sh(110), 0) }} on $10,000, 10%.
- **ACME unchanged at $100:** the call bids {{ usd(exitBid(100)) }}, {{ signedUsd(flat, 0) }}. The shares are flat.
- **ACME at $90:** the call bids {{ usd(exitBid(90)) }}, {{ signedUsd(down, 0) }}. The shares lost {{ usd(-sh(90), 0) }}.

One call makes fewer dollars than 100 shares on the way up, because it starts with a [[delta]] of {{ num(c100.delta) }}. Two calls start out moving like about {{ int(eqShares) }} shares, cost {{ usd(2 * prem * 100, 0) }}, and would have made {{ usd(2 * up, 0) }} at $110 and lost {{ usd(-2 * down, 0) }} at $90.
:::

```figure payoff
{ caption: `One December 100 call bought for ${usd(prem * 100, 0)}. The solid line is its P&L at expiration; dashed purple is its P&L two weeks from now, with 16 days left. Dots mark the three outcomes in the example, sold at the bid: ${signedUsd(up, 0)} at $110, ${signedUsd(flat, 0)} at $100 and ${signedUsd(down, 0)} at $90. At expiration it would need ${usd(be)} to break even.`, alt: 'Payoff of a long December 100 call with a curve for two weeks later; dots mark a large gain at $110, a small loss at $100 and a loss of nearly the whole premium at $90.', legs: callLegs, range: [88, 114], today: 14, dots: [{ x: 110, y: up, label: `$110: ${signedUsd(up, 0)}`, tone: 'gain', below: false, anchor: 'end' }, { x: 100, y: flat, label: `$100: ${signedUsd(flat, 0)}`, tone: 'loss', below: false, anchor: 'end', dy: -6 }, { x: 90, y: down, label: `$90: ${signedUsd(down, 0)}`, tone: 'loss', below: false, anchor: 'start' }] }
```

```figure compare
{ caption: `Profit or loss two weeks from now for 100 shares (black), one December 100 call (blue) and two calls (purple), in the three outcomes of the example. One call earns ${signedUsd(up, 0)} with ${usd(prem * 100, 0)} committed against the shares' ${signedUsd(sh(110), 0)} on $10,000; two calls beat the shares on the rise and lose ${usd(-2 * down, 0)} instead of ${usd(-sh(90), 0)} on the fall.`, alt: 'Grouped bars at ACME $110, $100 and $90 for shares, one call and two calls.', fmt: 'signed', axisFmt: 'usd0', series: [{ name: '100 shares', tone: 'ink' }, { name: 'One call', tone: 'call' }, { name: 'Two calls', tone: 's4' }], groups: [{ label: 'ACME $110', values: [sh(110), up, 2 * up] }, { label: 'ACME $100', values: [sh(100), flat, 2 * flat] }, { label: 'ACME $90', values: [sh(90), down, 2 * down] }] }
```

## Implied volatility: what the option costs

The premium depends on [[implied volatility]]. When it is high, as it usually is in the days before an [[earnings announcement]], the call costs more, the break-even moves out, and the extra value tends to drain away right after the report ([[volatility crush]], covered in [Implied volatility](#core-06)). High implied volatility tips the choice toward shares, or toward a [[bull call spread]]: buy the call and sell a higher-strike call, so the option you sell is just as overpriced as the one you buy.

```figure compare
{ caption: `Theoretical cost per contract of the January 100 call (blue) and the January 100/110 call spread (purple) at today's implied volatility, about ${pct(ivN, 0)}, and with implied volatility 15 points higher, about ${pct(ivH, 0)}, as before an earnings report. The call's cost rises ${pct(callH / callN - 1, 0)}, from ${usd(callN * 100, 0)} to ${usd(callH * 100, 0)}, moving its break-even from ${usd(100 + callN)} to ${usd(100 + callH)}; the spread's rises only ${pct(sprH / sprN - 1, 0)}, from ${usd(sprN * 100, 0)} to ${usd(sprH * 100, 0)}.`, alt: 'Grouped bars comparing the cost of a call and a call spread at normal and high implied volatility; the call gets much more expensive, the spread only a little.', fmt: 'usd0', axisFmt: 'usd0', series: [{ name: 'January 100 call', tone: 'call' }, { name: 'January 100/110 call spread', tone: 's4' }], groups: [{ label: `IV about ${pct(ivN, 0)} (normal)`, values: [callN * 100, sprN * 100] }, { label: `IV about ${pct(ivH, 0)} (before earnings)`, values: [callH * 100, sprH * 100] }] }
```

The spread gives up everything above $110 in exchange for that discount. When implied volatility is low compared with its own history, the opposite holds: options are cheap, and buying them outright is at its most attractive.

## Dividends, capital and risk

**Dividends.** Shareholders collect ACME's $0.50 on December 10, {{ usd(ACME.dividend * 100, 0) }} per 100 shares; a call holder collects nothing, and calls are priced lower to reflect that. Over a long holding period the dividends add up, which is another reason long horizons favour shares.

**Capital and defined risk.** A long call is [[defined risk]]: the premium is the most you can lose, and the cash you did not spend stays free. That is the main reason to prefer the call when a large fall is possible, for example ahead of news: your worst case is known before you trade. The price of that cap is the lower chance of profit shown at the start of this Lesson.

:::warning Spending the share money on calls
The capital a call frees is not a budget for more calls. {{ usd(10000, 0) }} buys {{ int(nMax) }} December 100 calls. They lose every dollar if ACME is at or below $100 at expiration, an outcome with an implied chance of about {{ pct(1 - pShares, 0) }}. Size option positions by the shares of exposure you want, not by the cash you have.
:::

**Taxes.** How long you hold shares or options can change how a gain is taxed; [Taxes](#core-14) covers this, and none of it is tax advice.

## Putting it together

Go through three questions in order:

1. **How long is your view?** A year or more points to shares or a LEAPS call; weeks to a few months leaves the shorter options in play.
2. **Is the move you expect larger and sooner than the expected move?** If not, the premium costs more than the move is likely to pay: buy shares.
3. **Is implied volatility high or normal?** Normal or low: buy the call. High: use a call spread, or buy shares.

```figure flow
{ caption: 'The decision in this Lesson for a bullish view. Start with your horizon, compare the move you expect with the move the options price (the at-the-money call plus put), then check implied volatility. The number on each arrow is the question that sends you there: a horizon of a year or more ends at a LEAPS call or shares, a slow or small move at shares, a big fast move with normal implied volatility at a call, and the same move with high implied volatility at a call spread.', alt: 'Flowchart: horizon, then your move compared with the implied move, then the implied volatility level, forking into four outcomes: a LEAPS call or shares for a horizon of a year or more, shares for a slow or small move, a call for a big fast move with normal implied volatility, and a call spread for a big fast move with high implied volatility.', steps: [{ label: '1. Horizon', sub: 'weeks, months, or a year or more?' }, { label: '2. Your move vs the implied move', sub: 'bigger and sooner than the straddle?' }, { label: '3. Implied volatility', sub: 'normal or high?' }], branches: [{ label: 'LEAPS call or shares', sub: 'deep in the money; little decay per day', tone: 'accent', edge: '1: a year or more' }, { label: 'Buy shares', sub: 'any rise pays; no deadline; dividends', tone: 'ink', edge: '2: slow or small' }, { label: 'Buy a call', sub: 'risk only the premium', tone: 'call', edge: '3: IV normal' }, { label: 'Call spread', sub: 'sell back some of the rich IV', tone: 's4', edge: '3: IV high' }] }
```

:::practice How professionals make this choice
Traders rarely ask "shares or options?" in the abstract. They ask what they are paying for. If the thesis is "this company compounds for years", they own the shares. If it is "this stock reprices before a known date", they buy options expiring after that date, and they check the price of the move first: when the options already imply the move they expect, they use a spread or pass.
:::

## Try it

The builder holds the December 100 call. Drag "Days passed" to 14 and read the P&L at $110 and at $100. Then add a stock leg of 100 shares at $100 and set the call quantity to 0 to compare the two positions on the same chart.

```tool position-builder
{ title: 'Shares or a call: the December 100 call', legs: [{ kind: 'call', qty: 1, strike: 100, premium: prem, dte: 30, iv: c100.iv }], range: [85, 115] }
```

:::key
A call beats shares when the move is big, fast and not already priced into the option: it risks only the premium and returns far more on the money committed. Shares beat a call when the move is slow, small or far off, because they have no break-even to clear, no deadline and they collect dividends. Check the horizon, compare your move with the expected move, then check implied volatility.
:::

```quiz
- q: >-
    ACME finishes December at $103. You compare 100 shares bought at $100 with one December 100 call bought for {{ usd(prem) }}. Which is right?
  choices:
    - >-
      Both made money, the call more in percentage terms
    - >-
      The shares made {{ usd(payoff.pnlAtExpiry(sharesLegs, 103), 0) }}; the call lost {{ usd(-payoff.pnlAtExpiry(callLegs, 103), 0) }}
    - >-
      Both lost, because ACME stayed under the call's break-even
  answer: 1
  explain: >-
    The shares profit on any rise: {{ usd(payoff.pnlAtExpiry(sharesLegs, 103), 0) }} on a $3 move (plus the {{ usd(ACME.dividend * 100, 0) }} dividend). The call is worth $3 at expiration but cost {{ usd(prem) }}, so it lost {{ usd(-payoff.pnlAtExpiry(callLegs, 103), 0) }}: $103 is below its break-even of {{ usd(be) }}. Being right on direction is not enough for the call; the move has to clear the premium.
- q: >-
    You expect ACME to rise about 8% over the next year, gradually, and you want to own the move with defined risk. Which fits best?
  choices:
    - >-
      Buy a December call each month and roll it
    - >-
      Buy a LEAPS call, or buy the shares if you can commit the capital
    - >-
      Buy a deep out-of-the-money December call because it is cheap
  answer: 1
  explain: >-
    A slow move over a long horizon is where short-dated options do worst: each month you pay for fresh time value that a small monthly rise does not repay. In the six-month example the rolled one-month calls lost {{ usd(-rollPnl, 0) }} while the shares made {{ usd(sharesPnl, 0) }}. A LEAPS call carries little time decay per day; shares carry none and pay dividends. The out-of-the-money December call needs a large move within 30 days and expires worthless if it does not come.
- q: >-
    Two days before ACME's earnings report, its implied volatility has jumped well above normal. You expect a large rise after the report. Which structure keeps the most of your view while paying the least for the high volatility?
  choices:
    - >-
      A call spread: buy the 100 call, sell the 110 call
    - >-
      Two at-the-money calls instead of one
    - >-
      A cheap out-of-the-money 115 call
  answer: 0
  explain: >-
    In the spread you sell a call that carries the same inflated volatility, so its cost rises much less: with implied volatility 15 points higher, the January 100 call costs {{ pct(callH / callN - 1, 0) }} more, the 100/110 spread only {{ pct(sprH / sprN - 1, 0) }} more. Buying more calls doubles your exposure to the volatility crush after the report. A cheap out-of-the-money call is almost all time value bought at the inflated volatility, so the crush after the report can leave it worth little even if ACME rises.
- q: >-
    You have {{ usd(10000, 0) }} and spend all of it on December 100 calls at {{ usd(prem) }}. What is the implied chance that you lose the whole {{ usd(nMax * prem * 100, 0) }} by December expiration?
  choices:
    - >-
      About {{ pct(1 - pShares, 0) }}
    - >-
      About {{ pct(1 - pCall, 0) }}
    - >-
      Zero, because a long call is defined risk
  answer: 0
  explain: >-
    The calls expire worthless whenever ACME finishes at or below the $100 strike, which option prices put at about {{ pct(1 - pShares, 0) }}. About {{ pct(1 - pCall, 0) }} is the chance of finishing below the {{ usd(be) }} break-even, which includes partial losses. Defined risk means the loss is capped at what you paid; with {{ int(nMax) }} contracts, that cap is nearly your whole {{ usd(10000, 0) }}.
```
