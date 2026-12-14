---
title: Protecting a gain you need in January
summary: Choose and manage a hedge on 500 shares through an earnings announcement, an ex-dividend date and expiration.
kind: scenario
---

```calc
const env = { r: RATE, q: ACME.q };
const jan = chain(ACME, { dte: 58 });
const r = (k) => jan.rows.find((x) => x.strike === k);
const p95 = r(95).put, c105 = r(105).call;
const n = 5; // contracts
const sh = 500;
const colNet = p95.ask - c105.bid; // + debit, − credit
const col = [
  { kind: 'stock', qty: sh, price: 100 },
  { kind: 'put', qty: n, strike: 95, premium: p95.ask, dte: 58, iv: p95.iv },
  { kind: 'call', qty: -n, strike: 105, premium: c105.bid, dte: 58, iv: c105.iv },
];
const pp = [{ kind: 'stock', qty: sh, price: 100 }, { kind: 'put', qty: n, strike: 95, premium: p95.ask }];
const cc = [{ kind: 'stock', qty: sh, price: 100 }, { kind: 'call', qty: -n, strike: 105, premium: c105.bid }];
const gap = 84;
// step 2: Dec 9, ACME at 112, 37 days to January expiration
const d2 = 37;
const c2 = bs.price({ S: 112, K: 105, T: d2 / 365, r: RATE, q: ACME.q, sigma: smileIV(ACME, 105, d2 / 365), type: 'call' });
const tv2 = c2 - 7;
// time value left after the ex-date: the January 105 put plus interest on $105 (core-07's test)
const tDiv = 0.5 / 365, T2a = d2 / 365 - tDiv;
const put2 = bs.price({ S: 112 - ACME.dividend, K: 105, T: T2a, r: RATE, q: 0, sigma: smileIV(ACME, 105, d2 / 365), type: 'put' });
const carry2 = 105 * (1 - Math.exp(-RATE * T2a));
const extr2 = put2 + carry2;
// step 3: Jan 14, ACME at 93, one day left
const p3 = bs.price({ S: 93, K: 95, T: 1 / 365, r: RATE, q: ACME.q, sigma: smileIV(ACME, 95, 1 / 365), type: 'put' });
const colAt93 = payoff.pnlAtExpiry(col, 93);
const credit = -colNet;
const needPerShare = 45000 / sh;
const shOnly = [{ kind: 'stock', qty: sh, price: 100 }];
const endVal = (l, x) => 50000 + payoff.pnlAtExpiry(l, x);
const gr = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const keepShares = (x) => x * sh + p3 * 100 * n;
const holdPuts = (x) => Math.max(x, 95) * sh;
const keepBreak = needPerShare - p3;
const earnLead = Math.round((Date.parse(expiryDate(58)) - Date.parse(ACME_EARNINGS)) / 864e5);
```

This exercise uses everything in the Module: covered calls, protective puts, collars, and early assignment around an ex-dividend date. The numbers come from the same ACME chain as the Lessons.

```figure timeline
{ caption: `The calendar the hedge has to cover. Between today and the January expiration (58 days) sit the ex-dividend date and, ${earnLead} days before expiration, an earnings report: a hedge that ends in December, or a stop order, leaves that report uncovered.`, alt: `Timeline from ${longDate(TODAY)} to ${longDate(expiryDate(58))}: today, ex-dividend date ${longDate(ACME_EX_DIVIDEND)}, earnings ${longDate(ACME_EARNINGS)}, January expiration ${longDate(expiryDate(58))}.`, start: TODAY, end: expiryDate(58), events: [{ date: TODAY, label: 'Today: ACME $100', tone: 'ink' }, { date: ACME_EX_DIVIDEND, label: 'Ex-dividend', tone: 's4' }, { date: ACME_EARNINGS, label: 'Earnings', tone: 'warn' }, { date: expiryDate(58), label: 'January expiration', tone: 'accent' }], spans: [{ from: TODAY, to: expiryDate(58), label: 'January options: 58 days' }] }
```

```figure ladder
{ caption: `What the 500 shares must fetch. You need ${usd(needPerShare * sh, 0)}, which is ${usd(needPerShare)} a share; ACME is at $100, so the cushion before the sale falls short is ${usd(100 - needPerShare)} a share, less than one bad earnings gap.`, alt: 'Price ladder from $55 to $110: cost basis $60, the $90 a share you need, ACME at $100; the zone below $90 is shaded as not enough.', min: 55, max: 110, fmt: 'usd', points: [{ x: 60, label: 'Bought at', tone: 'muted' }, { x: needPerShare, label: 'Need at least', tone: 'loss' }, { x: 100, label: 'ACME today', tone: 'ink' }], zones: [{ to: needPerShare, label: 'Sale raises too little', tone: 'loss' }, { from: needPerShare, to: 100, label: 'Cushion', tone: 'neutral' }] }
```


```scenario
setup: >-
  It is Wednesday, November 18. You own 500 ACME shares, bought years ago at $60; ACME is at $100, so the position is worth $50,000. You plan to sell all 500 shares in mid-January to fund a purchase, and you cannot afford for the sale to raise less than $45,000. ACME goes ex-dividend for its $0.50 quarterly dividend on Thursday, December 10, and reports earnings after the close on Tuesday, {{ longDate(ACME_EARNINGS) }}, three days before the January expiration. In the January expiration (Jan 15, 58 days), the 95 put is offered at {{ usd(p95.ask) }} and the 105 call is bid at {{ usd(c105.bid) }}.
steps:
  - prompt: >-
      How do you protect the $45,000 you need through mid-January?
    choices:
      - text: >-
          Sell five January 105 calls against the shares for {{ usd(c105.bid * 100 * n) }}.
        grade: poor
        feedback: >-
          Covered calls give income, not protection. The premium cushions only {{ usd(c105.bid) }} a share. If earnings send ACME to ${{ int(gap) }}, the position loses {{ usd(-payoff.pnlAtExpiry(cc, gap)) }} and the shares are worth {{ usd(gap * sh) }}, below the $45,000 you need.
      - text: >-
          Place a stop-loss order to sell the shares at $92.
        grade: poor
        feedback: >-
          A stop becomes a market order once triggered. Earnings are announced after the close, so if ACME opens at ${{ int(gap) }} the stop sells near ${{ int(gap) }}, for about {{ usd(gap * sh) }}. A stop protects against slides, not gaps, and an earnings date is exactly when gaps happen.
      - text: >-
          Buy five January 95 puts for {{ usd(p95.ask * 100 * n) }}.
        grade: acceptable
        feedback: >-
          This works: you can always sell at $95, so the sale raises at least $47,500, less the {{ usd(p95.ask * 100 * n) }} premium. You keep all the upside. The cost is real, though, about {{ pct(p95.ask / 100, 1) }} of the position for two months, and you were planning to sell in January anyway, so the upside you are paying to keep is short-lived.
      - text: >-
          Put on a January 95/105 collar: buy five 95 puts and sell five 105 calls as one order, for a net {{ colNet < 0 ? usd(-colNet) + ' credit' : usd(colNet) + ' debit' }} per share.
        grade: best
        feedback: >-
          The collar guarantees you can sell at $95 or better, so the sale raises at least $47,500, and it costs nothing: the net is a {{ colNet < 0 ? usd(-colNet * sh) + ' credit' : usd(colNet * sh) + ' debit' }} on 500 shares. You give up gains above $105, but you were selling in January in any case. Your worst case is {{ usd(payoff.pnlAtExpiry(col, 50)) }} against today's value; the best is {{ usd(payoff.pnlAtExpiry(col, 130)) }}. One tax caveat: stock plus a long put is a tax straddle, and a tight collar on stock with a large unrealized gain like this one can raise constructive-sale questions; check them before you trade (see [US taxes](#core-14)).
  - prompt: >-
      You put on the collar. In early December ACME rallies on a well-received product launch. On Wednesday, December 9, the day before the ex-dividend date, it is at $112. Your January 105 calls are worth about {{ usd(c2) }}: $7.00 of intrinsic value and {{ usd(tv2) }} of time value. A friend warns that your calls are about to be assigned for the dividend. What do you do?
    choices:
      - text: >-
          Buy back the five calls at once to prevent assignment.
        grade: acceptable
        feedback: >-
          It removes the cap and the assignment risk, but it costs about {{ usd(c2 * 100 * n) }} to buy back calls you sold for {{ usd(c105.bid * 100 * n) }}, and it was unnecessary. Your goal is a floor, not upside; buying back the calls spends money to change something you did not need changed.
      - text: >-
          Do nothing. The time value the calls will keep after the ex-date is larger than the dividend, so early exercise is unlikely; and if it happened, you would simply sell at $105 a little early.
        grade: best
        feedback: >-
          Right. A holder who exercises today collects $0.50 but gives up the time value the call would still have after the ex-date: about the January 105 put ({{ usd(put2) }}) plus the interest on $105 to expiration ({{ usd(carry2) }}), {{ usd(extr2) }} in all. That is a bad trade, so rational holders will not exercise. With 37 days left, early assignment is unlikely. Even if some calls were assigned, you would sell at $105, which is better than the price you need. Compare the dividend with the same-strike put plus the interest on the strike; do not react to the dividend date alone.
      - text: >-
          Sell the 500 shares in the market at $112 and keep the options open.
        grade: poor
        feedback: >-
          That leaves you short five January 105 calls with no shares behind them: naked calls, with unlimited risk if ACME keeps rising, and a margin requirement you may not have approval for. If you want out at $112, close the whole collar and the shares together.
  - prompt: >-
      The rally fades into earnings, and on January 12 ACME reports a disappointing quarter. On Thursday, January 14, the day before expiration, ACME is at $93. Your 105 calls are worthless; your 95 puts are worth about {{ usd(p3) }}. You still need to sell the shares this week. What do you do?
    choices:
      - text: >-
          Hold the puts through expiration; they are in the money and will be exercised automatically, selling your 500 shares at $95.
        grade: best
        feedback: >-
          The puts do what you bought them for. Exercise sells the shares at $95 for $47,500. Measured from $100 in November, the whole position lost {{ usd(-colAt93) }} including the collar's credit, against {{ usd((100 - 93) * sh) }} unhedged. Check that your broker will exercise automatically, and that no instruction tells it not to.
      - text: >-
          Sell the shares at $93 and sell the puts for about {{ usd(p3) }} as one order.
        grade: acceptable
        feedback: >-
          This gets you to about the same place, $93 plus {{ usd(p3) }} a share, and it removes any risk of something going wrong with the automatic exercise. It costs two sets of bid-ask spreads and commissions instead of one exercise.
      - text: >-
          Sell the puts for {{ usd(p3 * 100 * n) }} and keep the shares a little longer in case ACME bounces.
        grade: poor
        feedback: >-
          This removes the floor at the moment you need it. Your shares are worth {{ usd(93 * sh) }} plus the {{ usd(p3 * 100 * n) }} from the puts, and from here every further dollar ACME falls comes out of money you need. Waiting for a bounce turns a hedge into a speculation.
wrap: >-
  A hedge starts from what you need, not from what is cheapest or most popular. Here the need was a floor under a sale already planned, so a zero-cost collar fit: it bought protection with upside you were never going to keep. Covered calls and stop orders looked like protection but would have failed in the earnings gap that the January expiration had to cover. When the stock rallied, the right check was the dividend against the time value the calls would keep after the ex-date (the put plus interest on the strike), not the calendar alone. And at the end, the put was simply the tool for the job it was bought for.
```

The first decision in pictures: each panel is one of the four answers on the 500 shares, as profit or loss at January expiration measured from $100, with what the shares and options would bring in after an earnings gap to ${{ int(gap) }}.

```figure payoffs
{ caption: `The four hedges from the first decision, on 500 ACME shares from $75 to $125. A stop order leaves you with the shares alone after an overnight gap (top left). Only the panels with puts keep the January sale above the $45,000 you need when ACME opens at $${gap}: ${usd(endVal(pp, gap), 0)} with the puts, ${usd(endVal(col, gap), 0)} with the collar.`, alt: 'Four small payoff charts on 500 shares: shares alone (what a stop gives after a gap), covered calls, protective puts, and the 95/105 collar.', cols: 2, panels: [
  { title: 'Stop at $92: shares alone after a gap', tone: 'ink', legs: shOnly, range: [75, 125], notes: [`Gap to $${gap}: the stop sells near $${gap}`, `Sale raises about ${usd(endVal(shOnly, gap), 0)}: too little`], openTop: true },
  { title: '500 shares + five short 105 calls', tone: 's4', legs: cc, range: [75, 125], notes: [`Premium in ${usd(c105.bid * 100 * n, 0)}; no floor`, `At $${gap}: about ${usd(endVal(cc, gap), 0)}: too little`] },
  { title: '500 shares + five long 95 puts', tone: 's3', legs: pp, range: [75, 125], notes: [`Cost ${usd(p95.ask * 100 * n, 0)}; floor at $95`, `At $${gap}: ${usd(endVal(pp, gap), 0)}`], openTop: true },
  { title: '95/105 collar', tone: 'accent', legs: col, range: [75, 125], notes: [`Net ${colNet < 0 ? usd(-colNet * sh, 0) + ' credit' : usd(colNet * sh, 0) + ' debit'}; floor $95, cap $105`, `At $${gap}: ${usd(endVal(col, gap), 0)}`] }] }
```

The second decision turns on one comparison, and the third on what the puts are still doing for the sale.

```figure stack
{ caption: `The call holder's choice on December 9, per share, with ACME at $112. Exercising collects the ${usd(ACME.dividend)} dividend; keeping the call keeps the time value it will still have after the ex-date, about the January 105 put (${usd(put2)}) plus the interest on $105 to expiration (${usd(carry2)}), ${usd(extr2)} in all. Keeping is worth more, so early assignment is unlikely.`, alt: `Two bars per share: exercise and collect the dividend, ${usd(ACME.dividend)}; keep the call, about ${usd(extr2)} made of the 105 put and interest on the strike.`, fmt: 'usd', labelWidth: 170, bars: [{ label: 'Exercise: dividend', parts: [{ label: 'Dividend', value: ACME.dividend, tone: 'accent' }] }, { label: 'Keep: value after ex', parts: [{ label: '105 put', value: put2, tone: 'put' }, { label: 'Interest', value: carry2, tone: 's4' }], total: usd(extr2) }] }
```

```figure line
{ caption: `What the 500 shares raise at the January sale, by where ACME ends; dashed grey is the ${usd(45000, 0)} you need. Green holds the puts to exercise: the shares go at $95, ${usd(holdPuts(93), 0)}, however far ACME falls. Purple sells the puts on January 14 for ${usd(p3 * 100 * n, 0)} and keeps the shares: ${usd(keepShares(93), 0)} at $93, and below ${usd(keepBreak)} the sale falls short.`, alt: `Two lines of sale proceeds against ACME's price from $85 to $100: holding the puts is flat at ${usd(holdPuts(93), 0)} below $95; selling the puts and keeping the shares falls in a straight line and crosses the ${usd(45000, 0)} need at ${usd(keepBreak)}.`, x: { min: 85, max: 100, fmt: 'strike', label: 'ACME price at the sale' }, y: { fmt: 'usd0' }, series: [{ name: 'Hold the puts to exercise', tone: 'accent', points: gr(85, 100).map((x) => [x, holdPuts(x)]) }, { name: 'Sell the puts, keep the shares', tone: 's4', points: gr(85, 100).map((x) => [x, keepShares(x)]) }, { name: 'What you need', tone: 'muted', dash: true, points: [[85, 45000], [100, 45000]] }], dots: [{ x: 93, y: holdPuts(93), label: `ACME $93: hold ${usd(holdPuts(93), 0)}, sell puts ${usd(keepShares(93), 0)}`, tone: 'ink', below: false, anchor: 'end', dy: -12 }, { x: keepBreak, y: 45000, label: `Short of ${usd(45000, 0)} below ${usd(keepBreak)}`, tone: 'loss', below: true, anchor: 'start' }] }
```

The builder holds the collar from the best answer; move the price to $84, $93 and $112 to retrace the three decisions.

```tool position-builder
{ title: 'The January 95/105 collar on 500 ACME', legs: col, range: [80, 120] }
```
