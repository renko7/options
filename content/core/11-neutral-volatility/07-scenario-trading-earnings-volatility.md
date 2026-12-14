---
title: Trading volatility around earnings
summary: Choose a structure for an earnings announcement from the implied move, manage it after the volatility crush, and set up the next trade from the term structure.
kind: scenario
---

```calc
const env = { r: RATE, q: ACME.q };
const earn = ACME_EARNINGS;
// Monday Jan 11, 2027: 4 days to the January 15 expiration; implied vol doubled for the event
const T1 = 4 / 365;
const evIV = (K) => smileIV(ACME, K, 30 / 365) * 2;
const px = (K, type) => bs.price({ S: 100, K, T: T1, r: RATE, q: ACME.q, sigma: evIV(K), type });
const L = (kind, qty, K) => ({ kind, qty, strike: K, premium: px(K, kind), dte: 4, iv: evIV(K) });
const strad = px(100, 'call') + px(100, 'put');
const decideDay = '2027-01-11', pastAvg = 0.04, pastMax = 0.09;
const earnToExp = Math.round((Date.parse(expiryDate(58)) - Date.parse(earn)) / 864e5);
const ic = [L('put', 1, 90), L('put', -1, 95), L('call', -1, 105), L('call', 1, 110)];
const ics = payoff.summary(ic);
const icCredit = -payoff.netPremium(ic);
const ifly = [L('put', 1, 95), L('put', -1, 100), L('call', -1, 100), L('call', 1, 105)];
const ifs = payoff.summary(ifly);
const ls = [L('call', 1, 100), L('put', 1, 100)];
const ss = [L('call', -2, 100), L('put', -2, 100)];
// Wednesday Jan 13: ACME opens at 103.50, implied vol back to normal, 2 days left
const S2 = 103.5;
const post = (legs, S) => legs.reduce((a, l) => a + l.qty * 100 * (bs.price({ S, K: l.strike, T: 2 / 365, r: RATE, q: ACME.q, sigma: smileIV(ACME, l.strike, 30 / 365), type: l.kind }) - l.premium), 0);
const icNow = post(ic, S2);
// Friday Feb 12: March (35 days) at 26% implied vol, June (126 days, contains April earnings) at 30%
const cal = [
  { kind: 'call', qty: -1, strike: 100, premium: bs.price({ S: 100, K: 100, T: 35 / 365, r: RATE, q: ACME.q, sigma: 0.26, type: 'call' }), dte: 35, iv: 0.26 },
  { kind: 'call', qty: 1, strike: 100, premium: bs.price({ S: 100, K: 100, T: 126 / 365, r: RATE, q: ACME.q, sigma: 0.30, type: 'call' }), dte: 126, iv: 0.30 },
];
const calG = payoff.positionGreeks(cal, 100, 0, env);
const sc = (legs, n) => legs.map((l) => ({ ...l, qty: l.qty * n }));
const ic2 = sc(ic, 2), if6 = sc(ifly, 6);
const at = (l, x) => payoff.pnlAtExpiry(l, x);
const ext = (l) => payoff.extremes(l), bes = (l) => payoff.breakevens(l);
const strangleMar = bs.price({ S: 100, K: 95, T: 35 / 365, r: RATE, q: ACME.q, sigma: 0.26, type: 'put' }) + bs.price({ S: 100, K: 105, T: 35 / 365, r: RATE, q: ACME.q, sigma: 0.26, type: 'call' });
const strJun = bs.price({ S: 100, K: 100, T: 126 / 365, r: RATE, q: ACME.q, sigma: 0.30, type: 'call' }) + bs.price({ S: 100, K: 100, T: 126 / 365, r: RATE, q: ACME.q, sigma: 0.30, type: 'put' });
const gr = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const holdTo = (x) => at(ic2, x);
const calAt = (S, shift) => payoff.pnlAt(cal, S, 35, { ...env, ivShift: shift });
const calDebit = payoff.netPremium(cal);
const strJunTheta = payoff.positionGreeks([
  { kind: 'call', qty: 1, strike: 100, premium: 0, dte: 126, iv: 0.30 },
  { kind: 'put', qty: 1, strike: 100, premium: 0, dte: 126, iv: 0.30 },
], 100, 0, env).theta;
```

This exercise follows one trader through ACME's earnings announcement on {{ longDate(earn) }} and the month after it. Prices in it are theoretical values at the implied volatilities given; real fills would be a little worse.

```figure timeline
{ caption: `The week of the trade. You decide on ${longDate(decideDay)}; ACME reports after the close on ${longDate(earn)}; the January options you trade expire ${earnToExp} days later, on ${longDate(expiryDate(58))}.`, alt: `Timeline from ${longDate(decideDay)} to ${longDate(expiryDate(58))}: decision on Monday, earnings after the close on Tuesday, January expiration on Friday.`, start: decideDay, end: expiryDate(58), events: [{ date: decideDay, label: 'Decide: ACME $100', tone: 'ink' }, { date: earn, label: 'Earnings after the close', tone: 'warn' }, { date: expiryDate(58), label: 'January expiration', tone: 'accent' }] }
```

```figure compare
{ caption: `The numbers the decision turns on: the January straddle implies a move of about ${pct(strad / 100, 1)}, against ACME's average reaction of ${pct(pastAvg, 0)} over its last eight reports and its largest, ${pct(pastMax, 0)}.`, alt: 'Three bars: the implied move from the straddle price, the average past earnings move, and the largest past move.', series: [{ name: 'Size of the move', tone: 'accent' }], groups: [{ label: 'Implied by the straddle', values: [strad / 100] }, { label: 'Average past reaction', values: [pastAvg] }, { label: 'Largest past reaction', values: [pastMax] }], fmt: 'pct1', axisFmt: 'pct' }
```


```scenario
setup: >-
  It is Monday, January 11, 2027. ACME is at $100 and reports earnings after the close on Tuesday, {{ longDate(earn) }}. The January 15 options have four days left, and their at-the-money implied volatility has risen to {{ pct(evIV(100), 0) }} for the event. The January 100 straddle costs about {{ usd(strad) }}: the market expects a move of about {{ pct(strad / 100, 1) }}. Over its last eight reports ACME moved 4% on average, and 9% at most. You have a $50,000 account, no view on the direction of the news, and a rule of risking no more than $1,000 on any one trade.
steps:
  - prompt: >-
      What do you trade in the January 15 expiration?
    choices:
      - text: >-
          Buy one January 100 straddle for about {{ usd(strad * 100) }}.
        grade: poor
        feedback: >-
          You would pay for a {{ pct(strad / 100, 1) }} move when ACME's typical reaction is 4%. A long straddle needs the move to beat the implied move and survive the volatility crush. By your own history, the odds are against it.
      - text: >-
          Sell two January 100 straddles for about {{ usd(strad * 200) }}.
        grade: poor
        feedback: >-
          The view is right (sell rich volatility), but the structure cannot respect your risk rule, because its loss has no limit. A repeat of ACME's largest 9% move costs about {{ usd(-payoff.pnlAtExpiry(ss, 109)) }}, just inside your limit; a surprise 15% gap costs {{ usd(-payoff.pnlAtExpiry(ss, 115)) }}, about double it. Earnings are exactly when gaps beyond history happen.
      - text: >-
          Sell two January 90/95/105/110 iron condors for about {{ usd(icCredit) }} each.
        grade: best
        feedback: >-
          This sells the rich event volatility with a defined risk: two condors can lose at most {{ usd(-2 * ics.maxLoss) }}, inside your rule. They profit if ACME finishes between {{ usd(ics.breakevens[0]) }} and {{ usd(ics.breakevens[1]) }}, a move of up to about {{ pct(ics.breakevens[1] / 100 - 1, 1) }}, which covers ACME's typical reaction with room to spare. The price of that room is a small credit.
      - text: >-
          Sell six January 95/100/105 iron butterflies for about {{ usd(-payoff.netPremium(ifly)) }} each.
        grade: acceptable
        feedback: >-
          It is defined-risk (six can lose at most {{ usd(-6 * ifs.maxLoss) }}) and collects far more, but it profits only between {{ usd(ifs.breakevens[0]) }} and {{ usd(ifs.breakevens[1]) }}. ACME's average 4% move would land outside that range. The butterfly sells the volatility more aggressively and needs a smaller move than history suggests.
  - prompt: >-
      You sold the two condors. ACME reports a mixed quarter and opens Wednesday at {{ usd(S2) }}, a {{ pct(S2 / 100 - 1, 1) }} move. Implied volatility has collapsed back to normal. With two days left, each condor shows a profit of about {{ usd(icNow) }} out of a possible {{ usd(icCredit) }}, and ACME sits {{ usd(105 - S2) }} below your short 105 call. What do you do?
    choices:
      - text: >-
          Buy back both condors now and take about {{ usd(2 * icNow) }}.
        grade: best
        feedback: >-
          The trade was a bet on the event, and the event is over. You have captured about {{ pct(icNow / icCredit, 0) }} of the maximum. The remaining {{ usd(2 * (icCredit - icNow)) }} would require ACME to stay below $105 for two more days, while the position's gamma is at its highest and the short strike is close. Taking most of the profit once the edge is gone is standard practice.
      - text: >-
          Hold to expiration to collect the last {{ usd(2 * (icCredit - icNow)) }}.
        grade: acceptable
        feedback: >-
          It often works, but you are now risking a loss of up to {{ usd(-2 * ics.maxLoss) }} to make {{ usd(2 * (icCredit - icNow)) }} more, with ACME close to a short strike and two days of large gamma ahead, plus pin risk at $105 on Friday. The volatility you sold has already collapsed; what is left is mostly gamma risk.
      - text: >-
          Close the condors and buy the January 100 straddle, since implied volatility is now cheap.
        grade: poor
        feedback: >-
          Implied volatility is back to normal, not cheap, and there is no catalyst left in the January expiration. A long straddle with two days left pays heavy theta for moves that no event is likely to bring. For comparison, the straddle you could have bought on Monday shows about {{ usd(post(ls, S2)) }} this morning after a {{ pct(S2 / 100 - 1, 1) }} move.
  - prompt: >-
      It is Friday, February 12. ACME is at $100. The March options (35 days) trade at 26% implied volatility, unusually low. The June options (126 days), which contain ACME's April earnings, trade at 30%. You expect ACME to be quiet for the next month, and implied volatility to rise as April earnings approach. Which structure fits?
    choices:
      - text: >-
          A March/June 100 call calendar: sell the March 100 call, buy the June 100 call, for about {{ usd(payoff.netPremium(cal)) }}.
        grade: best
        feedback: >-
          It matches both parts of the view. The calendar is short gamma near term (it wants a quiet month) and long vega (it gains if implied volatility rises): theta {{ signedUsd(calG.theta) }} a day, vega {{ signedUsd(calG.vega) }} per vol point at entry. Its risk is capped at roughly the debit. Plan to close it before the June option sits through April's earnings and its own volatility crush.
      - text: >-
          Sell the March 95/105 strangle for about {{ usd(strangleMar * 100) }}.
        grade: poor
        feedback: >-
          It fits the quiet-month half of the view but fights the other half: it is short vega, so a rise in implied volatility hurts it, and you would be selling volatility at an unusually low price. It also carries undefined risk in both directions.
      - text: >-
          Buy the June 100 straddle for about {{ usd(strJun * 100) }}.
        grade: acceptable
        feedback: >-
          It is long vega and would gain if implied volatility rises into April, but it also pays about {{ usd(-strJunTheta) }} a day in theta and needs movement, while you expect a quiet month. The calendar gets the vega exposure while being paid, rather than charged, for the quiet month.
wrap: >-
  Each decision started from volatility, not direction. Before earnings, implied volatility priced a bigger move than ACME usually makes, so the trade was to sell it, with a structure whose worst case fit the risk rule. After the announcement the edge was gone and only gamma risk remained, so the trade was to close. A month later, cheap near-term volatility and richer event volatility further out called for the one structure that is short gamma and long vega: the calendar.
```

The first decision in pictures: each panel is one of the four answers, sized as in the question, as profit or loss at the January 15 expiration, with the $1,000 risk rule and ACME's past moves (4% on average, 9% at most) in mind.

```figure payoffs
{ caption: `The four answers to the first decision, from $85 to $115 at January 15 expiration. The first line under each title is the premium paid or collected; the second is the worst case and the range where it profits. Only the two panels on the right sell the rich event volatility with a worst case inside the $1,000 rule; of those, the condors profit across ACME's usual 4% move and the butterflies do not.`, alt: 'Four small payoff charts: one long January 100 straddle, two short straddles, two 90/95/105/110 iron condors, and six 95/100/105 iron butterflies.', cols: 2, panels: [
  { title: 'Buy one 100 straddle', tone: 'accent', legs: ls, range: [85, 115], notes: [`Pay ${usd(strad * 100, 0)}`, `Profits only beyond ${usd(bes(ls)[0])} / ${usd(bes(ls)[1])}`], openTop: true },
  { title: 'Two iron condors', tone: 's4', legs: ic2, range: [85, 115], notes: [`Collect ${usd(2 * icCredit, 0)}; worst ${signedUsd(ext(ic2).maxLoss, 0)}`, `Profits from ${usd(ics.breakevens[0])} to ${usd(ics.breakevens[1])}`] },
  { title: 'Sell two 100 straddles', tone: 's3', legs: ss, range: [85, 115], notes: [`Collect ${usd(strad * 200, 0)}; no floor`, `At $109: ${signedUsd(at(ss, 109), 0)}; at $115: ${signedUsd(at(ss, 115), 0)}`] },
  { title: 'Six iron butterflies', tone: 'ink', legs: if6, range: [85, 115], notes: [`Collect ${usd(-6 * payoff.netPremium(ifly), 0)}; worst ${signedUsd(ext(if6).maxLoss, 0)}`, `Profits from ${usd(ifs.breakevens[0])} to ${usd(ifs.breakevens[1])}`] }] }
```

The second decision weighs what is left in the condors against what holding them risks; the third matches a structure to a quiet month followed by rising implied volatility.

```figure line
{ caption: `The second decision on Wednesday morning, ACME at ${usd(S2)}. Dashed grey is closing both condors now for about ${signedUsd(2 * icNow, 0)}; green is holding them to Friday's expiration, by where ACME ends. Holding adds at most ${usd(2 * (icCredit - icNow), 0)} (the full ${signedUsd(2 * icCredit, 0)} if ACME stays below $105), and turns into a loss above ${usd(ics.breakevens[1])}, down to ${signedUsd(ext(ic2).maxLoss, 0)} from $110 up.`, alt: 'A line of the two condors\' P&L at Friday expiration from $98 to $112, flat at the full credit below $105 and falling to the maximum loss at $110, against a flat dashed line for closing now.', x: { min: 98, max: 112, fmt: 'strike', label: 'ACME price at January 15 expiration' }, y: { fmt: 'usd0', zero: true, min: -1000 }, series: [{ name: 'Hold two condors to Friday', tone: 'accent', points: gr(98, 112).map((x) => [x, holdTo(x)]) }, { name: 'Close now', tone: 'muted', dash: true, points: [[98, 2 * icNow], [112, 2 * icNow]] }], marks: [{ x: S2, label: `ACME now ${usd(S2)}` }], dots: [{ x: 100, y: 2 * icCredit, label: `Below $105: ${signedUsd(2 * icCredit, 0)}`, tone: 'gain', below: false, anchor: 'middle' }, { x: 99, y: 2 * icNow, label: `Close now: ${signedUsd(2 * icNow, 0)}`, tone: 'ink', below: true, anchor: 'start' }, { x: 111, y: ext(ic2).maxLoss, label: `From $110: ${signedUsd(ext(ic2).maxLoss, 0)}`, tone: 'loss', below: true, anchor: 'end' }] }
```

```figure line
{ caption: `The third decision: the March/June 100 call calendar on March expiration day (35 days from February 12), bought for ${usd(calDebit)}. Green has June implied volatility unchanged at 30%; light green has it 5 points higher as April earnings approach. A quiet month pays: at $100 the calendar shows ${signedUsd(calAt(100, 0))}, or ${signedUsd(calAt(100, 0.05))} if implied volatility has risen. A large move costs most of the debit (${signedUsd(calAt(85, 0))} at $85 with volatility unchanged).`, alt: 'Two rounded tent-shaped P&L curves for the March/June calendar on March expiration day, peaking at $100; the curve with higher June implied volatility sits above the other.', x: { min: 82, max: 118, fmt: 'strike', label: 'ACME price on March expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'June IV +5 points', tone: 's3', points: gr(82, 118).map((x) => [x, calAt(x, 0.05)]) }, { name: 'June IV unchanged', tone: 'accent', points: gr(82, 118).map((x) => [x, calAt(x, 0)]) }], dots: [{ x: 100, y: calAt(100, 0.05), label: `$100: ${signedUsd(calAt(100, 0.05), 0)} / ${signedUsd(calAt(100, 0), 0)}`, tone: 's3', below: false, anchor: 'start', dx: 2 }, { x: 100, y: calAt(100, 0), tone: 'accent' }, { x: 85, y: calAt(85, 0), label: `$85: ${signedUsd(calAt(85, 0), 0)}`, tone: 'loss', below: true, anchor: 'start' }] }
```

The builder holds one of the condors from the best answer; set ACME to $103.50 and two days passed to see the second decision.

```tool position-builder
{ title: 'January 90/95/105/110 iron condor before earnings', legs: ic, range: [85, 115] }
```
