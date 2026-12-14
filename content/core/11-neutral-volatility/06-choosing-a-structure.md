---
title: Long premium, short premium and choosing a structure
summary: Classify any position as long or short premium from its Greeks, and choose a structure from a view on direction, volatility and time.
---

```calc
const env = { r: RATE, q: ACME.q };
const T = 30 / 365;
const dec = chain(ACME, { dte: 30 });
const jan = chain(ACME, { dte: 58 });
const D = (k) => dec.rows.find((r) => r.strike === k);
const J = (k) => jan.rows.find((r) => r.strike === k);
const fillD = (m) => Math.ceil((m + 0.02) * 20 - 1e-9) / 20;
const fillC = (m) => Math.floor((m - 0.02) * 20 + 1e-9) / 20;
const leg = (kind, qty, k, dte = 30, prem) => {
  const q = (dte === 30 ? D(k) : J(k))[kind];
  return { kind, qty, strike: k, premium: prem ?? q.mid, dte, iv: q.iv };
};
const cpx = (K) => bs.price({ S: 100, K, T, r: RATE, q: ACME.q, sigma: smileIV(ACME, K, T), type: 'call' });
const dens = (K) => Math.exp(RATE * T) * (cpx(K - 0.05) - 2 * cpx(K) + cpx(K + 0.05)) / 0.0025;
const stats = (legs) => {
  let pw = 0, win = 0, pl = 0, loss = 0;
  for (let x = 50; x < 200; x += 0.05) {
    const f = dens(x) * 0.05, v = payoff.pnlAtExpiry(legs, x);
    if (v > 0) { pw += f; win += f * v; } else { pl += f; loss += f * v; }
  }
  return { pop: pw, avgWin: win / pw, avgLoss: loss / pl };
};
const book = [
  ['Long 100 call', [leg('call', 1, 100)]],
  ['100/105 bull call spread', [leg('call', 1, 100), leg('call', -1, 105)]],
  ['Short 95 put', [leg('put', -1, 95)]],
  ['Long 100 straddle', [leg('call', 1, 100), leg('put', 1, 100)]],
  ['Short 95/105 strangle', [leg('put', -1, 95), leg('call', -1, 105)]],
  ['90/95/105/110 iron condor', [leg('put', 1, 90), leg('put', -1, 95), leg('call', -1, 105), leg('call', 1, 110)]],
  ['95/100/105 call butterfly', [leg('call', 1, 95), leg('call', -2, 100), leg('call', 1, 105)]],
  ['Dec/Jan 100 call calendar', [leg('call', -1, 100), leg('call', 1, 100, 58)]],
].map(([name, legs]) => ({ name, legs, g: payoff.positionGreeks(legs, 100, 0, env), net: payoff.netPremium(legs) }));
const netTxt = (x) => (x >= 0 ? `${usd(x)} debit` : `${usd(-x)} credit`);
const lstr = book[3], sstg = book[4];
const ls = stats(lstr.legs), ss = stats(sstg.legs);
const ic = book[5];
const gr = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const short = ['Call', 'Bull spread', 'Short put', 'Straddle', 'Strangle', 'Condor', 'Butterfly', 'Calendar'];
const atmG = (d) => payoff.positionGreeks([leg('call', 1, 100), leg('put', 1, 100)].map((l) => ({ ...l, dte: d })), 100, 0, env);
const fam = ['Long premium', 'Mixed', 'Short premium', 'Long premium', 'Short premium', 'Short premium', 'Short premium'];
const legLine = (legs, a, b) => gr(a, b).map((x) => [x, payoff.pnlAtExpiry(legs, x)]);
const at = (l, x) => payoff.pnlAtExpiry(l, x);
```

The last three Modules built more than twenty structures. They are easier to hold in your head than they look, because every one of them answers the same three questions: which way, how much movement, and by when. This Lesson organizes them around those questions and the two families every options trader sorts positions into.

## Long premium and short premium

A position is [[long premium]] if it owns more option value than it has sold: it pays to hold the position, loses a little every day to time decay, and profits from movement and from rising implied volatility. A position is [[short premium]] if it has sold more option value than it owns: it collects time decay and is hurt by movement and rising implied volatility.

```figure exchange
{ caption: `The two families as cash flows with you (left) and the market (right), using this Lesson's two examples. Long premium: you pay ${usd(lstr.net)} for the December 100 straddle, then give up about ${usd(-lstr.g.theta)} of time value each day ACME sits still, and are paid by a large move. Short premium: you collect ${usd(-sstg.net)} for the 95/105 strangle, earn about ${usd(sstg.g.theta)} a quiet day, and owe whatever a large move costs.`, alt: `Exchange diagram with two rows. Long premium: you pay ${usd(lstr.net)} and receive the straddle; each quiet day about ${usd(-lstr.g.theta)} of time value flows from you. Short premium: you receive ${usd(-sstg.net)} and deliver the strangle; each quiet day about ${usd(sstg.g.theta)} flows to you.`, left: 'You', right: 'Market', leftSub: ['buyer or', 'seller'], rightSub: ['the other side'], repeatTitles: true, boxWidth: 92, rows: [
  { label: 'Long', tone: 'accent', stages: [{ title: 'Open: buy the 100 straddle', flows: [{ dir: 'right', label: `premium ${usd(lstr.net, 0)}`, kind: 'cash' }, { dir: 'left', label: 'straddle', kind: 'option' }], foot: ['Long gamma and vega'] }, { title: 'Each quiet day', flows: [{ dir: 'right', label: `time value ${usd(-lstr.g.theta, 0)}`, kind: 'other' }], foot: ['Paid by a large move'], footTone: 'gain' }] },
  { label: 'Short', tone: 's4', stages: [{ title: 'Open: sell the 95/105 strangle', flows: [{ dir: 'left', label: `premium ${usd(-sstg.net, 0)}`, kind: 'cash' }, { dir: 'right', label: 'strangle', kind: 'option' }], foot: ['Short gamma and vega'] }, { title: 'Each quiet day', flows: [{ dir: 'left', label: `time value ${usd(sstg.g.theta, 0)}`, kind: 'other' }], foot: ['Owes a large move'], footTone: 'loss' }] }] }
```


The Greeks make the sort exact. Here is every major structure from these Modules, one contract each, December expiration, ACME at $100, priced at the mid:

:::example The same chain, eight structures
| Structure | Opens for | Delta | Gamma | Theta ($/day) | Vega ($/vol pt) |
|---|---|---|---|---|---|
{{ book.map((b) => `| ${b.name} | ${netTxt(b.net)} | ${signed(b.g.delta, 1)} | ${signed(b.g.gamma, 2)} | ${signedUsd(b.g.theta)} | ${signedUsd(b.g.vega)} |`).join('\n') }}

Read the gamma and theta columns together. Wherever gamma is positive, theta is negative, and the other way round: in this table, every position that gains from movement pays for it in time. That trade between gamma and theta is the central exchange of options trading. Vega usually has the same sign as gamma; the calendar is the exception, short gamma but long vega, because it is short the near month and long the far one.
:::

```figure payoffs
{ caption: `Seven of the eight structures in the table as profit or loss at December expiration, from $80 to $120, all at the mids. The long-premium shapes (long call, long straddle) lose a little in the middle and gain on a move; the short-premium shapes (short put, strangle, condor, butterfly) gain a little in the middle and lose on a move. The calendar is left out: its two expirations mean it can only be drawn on the December expiration day, as in its own Lesson.`, alt: 'Seven small payoff charts: long 100 call, 100/105 bull call spread, short 95 put, long 100 straddle, short 95/105 strangle, iron condor and call butterfly.', cols: 2, panels: book.slice(0, 7).map((b, i) => ({ title: b.name, tone: fam[i] === 'Long premium' ? 'accent' : fam[i] === 'Mixed' ? 'call' : 's4', legs: b.legs, range: [80, 120], notes: [`${fam[i]}: opens for ${netTxt(b.net)}`, `Theta ${signedUsd(b.g.theta)}/day, gamma ${signed(b.g.gamma, 2)}`], openTop: i === 0 || i === 3, openBottom: false })) }
```

```figure compare
{ caption: `Gamma and theta for the eight structures, side by side. In every pair the bars point opposite ways: the straddle has ${signed(book[3].g.gamma, 2)} shares per $1 of gamma and ${signedUsd(book[3].g.theta)} a day of theta, the short strangle ${signed(book[4].g.gamma, 2)} and ${signedUsd(book[4].g.theta)}.`, alt: 'Grouped bars for eight structures: gamma in shares per dollar and theta in dollars per day; in each group one bar is positive and the other negative.', series: [{ name: 'Gamma (shares per $1)', tone: 'accent' }, { name: 'Theta ($ per day)', tone: 's4' }], groups: book.map((b, i) => ({ label: short[i], values: [b.g.gamma, b.g.theta] })), fmt: 'num', axisFmt: 'num0', height: 280 }
```


The two families also win in different ways. At the market's own odds, read from the chain's prices:

| | Long 100 straddle (long premium) | Short 95/105 strangle (short premium) |
|---|---|---|
| Chance of profit at expiration | {{ pct(ls.pop, 0) }} | {{ pct(ss.pop, 0) }} |
| Average win | {{ usd(ls.avgWin) }} | {{ usd(ss.avgWin) }} |
| Average loss | {{ usd(ls.avgLoss) }} | {{ usd(ss.avgLoss) }} |

Long premium loses more often and wins bigger; short premium wins more often and loses bigger. At fair prices both have an expected value near zero before costs. Neither family is better. What decides your results is whether the stock moves more or less than its implied volatility predicted, and whether you sized the position to survive its bad outcomes: a long-premium trader's long run of small losses, or a short-premium trader's occasional large one.

```figure compare
{ caption: `How the two families win. The long straddle wins ${pct(ls.pop, 0)} of the time, averaging ${signedUsd(ls.avgWin)}, and otherwise loses an average ${usd(-ls.avgLoss)}; the short strangle wins ${pct(ss.pop, 0)} of the time, averaging ${signedUsd(ss.avgWin)}, and otherwise loses an average ${usd(-ss.avgLoss)}.`, alt: 'Grouped bars of average win and average loss for the long straddle and the short strangle: the straddle has a larger average win and smaller average loss, the strangle the reverse.', series: [{ name: 'Long 100 straddle', tone: 'accent' }, { name: 'Short 95/105 strangle', tone: 's4' }], groups: [{ label: 'Average win', values: [ls.avgWin, ss.avgWin] }, { label: 'Average loss', values: [ls.avgLoss, ss.avgLoss] }], fmt: 'signed' }
```


:::warning Know which family you are in
Many traders believe they are trading direction when most of their P&L comes from volatility. A trader who sells puts, covered calls and iron condors is running a short-premium book, whatever views they hold on individual stocks. When volatility rises sharply, all of those positions lose together.
:::

## Choosing a structure

Start from three questions.

1. **Direction**: up, down, or no view?
2. **Volatility**: do you expect the stock to move *more* than its implied volatility predicts (buy premium) or *less* (sell premium)? Is implied volatility high or low compared with its own history ([[IV rank]])?
3. **Time**: when do you expect the move or the calm, and how long will the view take?

Then read across:

| Direction | Expected movement vs implied | Structure | Family |
|---|---|---|---|
| Up | More (a large rally) | Long call; [call backspread](#core-10-ratio-spreads-and-backspreads) | Long premium |
| Up | To a target | [Bull call spread](#core-10-debit-spreads); call butterfly centered on the target | Mixed |
| Up | Less (slow drift, rich premium) | [Bull put spread](#core-10-credit-spreads); [cash-secured put](#core-09-cash-secured-put); [covered call](#core-09-covered-call) | Short premium |
| Up, stock-like exposure at low cost | Any | [Risk reversal](#core-10-risk-reversals) | Roughly neutral |
| Down | More (a large fall) | Long put; put backspread | Long premium |
| Down | To a target | Bear put spread; put butterfly | Mixed |
| Down | Less | Bear call spread | Short premium |
| None | More | [Long straddle](#core-11-straddle) or [strangle](#core-11-strangle) | Long premium |
| None | Less | Short strangle; [iron condor](#core-11-iron-condor); [iron butterfly](#core-11-butterflies) | Short premium |
| None, a precise price | Less, then a pin | [Butterfly](#core-11-butterflies) | Short premium |
| None near term; implied vol to hold or rise | Less now, more later | [Calendar](#core-11-calendars-and-diagonals) | Short gamma, long vega |
| Protect stock you own | — | [Protective put](#core-09-protective-put); [collar](#core-09-collar) | Long premium; neutral |

```figure flow
{ caption: 'The table as a decision. The first two boxes are the questions you answer; each branch is the family that answer puts you in, with the structures from these Modules that fit each direction. Time then picks the expiration, and your risk limits pick defined or undefined risk.', alt: 'Flow: your view on direction and time; then whether the stock will move more or less than implied volatility predicts; branches: more leads to long premium, less leads to short premium, less now and more later leads to a calendar.', steps: [{ label: 'Your view', sub: 'direction, and by when', tone: 'ink' }, { label: 'Movement vs implied vol?', sub: 'decides the family', tone: 'warn' }], branches: [{ label: 'Long premium', sub: 'up: long call, backspread; none: straddle, strangle; down: long put', tone: 'accent', edge: 'more' }, { label: 'Short premium', sub: 'up: bull put, covered call; none: condor, iron fly; down: bear call', tone: 's4', edge: 'less' }, { label: 'Calendar', sub: 'still now; implied vol to hold or rise', tone: 'call', edge: 'less, then more' }] }
```

Then let time choose the expiration. A view about a specific catalyst wants the first expiration after it. A slow thesis wants more time, accepting lower gamma and higher cost. Short-premium trades are usually opened 30 to 45 days out, where time decay is meaningful but gamma is not yet extreme. Long-premium trades bought for a move need enough time for the move to happen, because their theta grows as expiration nears.

```figure line
{ caption: `An at-the-money ACME straddle's gamma and daily theta by days to expiration, with time passing from left to right: green is gamma in shares per $1, purple the theta it costs in dollars a day. Both are modest at 60 days and climb steeply inside 30: at 45 days theta is ${usd(-atmG(45).theta)} a day and gamma ${num(atmG(45).gamma, 1)}; at 10 days, ${usd(-atmG(10).theta)} and ${num(atmG(10).gamma, 1)}.`, alt: 'Two curves against days to expiration for an at-the-money straddle: gamma and the daily cost of theta, both rising sharply as expiration nears; the 30 to 45 day zone is marked.', x: { min: 90, max: 5, fmt: 'num0', label: 'Days to expiration' }, y: { fmt: 'num0', zero: true, label: 'Gamma (shares per $1) / theta cost ($ per day)' }, series: [{ name: 'Gamma (shares per $1)', tone: 'accent', points: gr(5, 90).map((d) => [d, atmG(d).gamma]) }, { name: 'Theta cost ($ per day)', tone: 's4', points: gr(5, 90).map((d) => [d, -atmG(d).theta]) }], marks: [{ x: 45, label: '45 days' }, { x: 30, label: '30 days' }], dots: [{ x: 45, y: -atmG(45).theta, label: `${usd(-atmG(45).theta)} a day`, tone: 's4', below: false, anchor: 'end' }, { x: 45, y: atmG(45).gamma, label: `gamma ${num(atmG(45).gamma, 1)}`, tone: 'accent', below: true, anchor: 'end' }, { x: 10, y: -atmG(10).theta, label: `10 days: ${usd(-atmG(10).theta)} a day, gamma ${num(atmG(10).gamma, 1)}`, tone: 's4', below: false, anchor: 'end' }, { x: 10, y: atmG(10).gamma, tone: 'accent' }] }
```


Finally, choose between defined and undefined risk. Every short-premium structure has a defined-risk version (iron condor for short strangle, iron butterfly for short straddle, credit spread for naked put). The defined-risk version costs some premium; in exchange, it survives the move that would otherwise end the account.

```figure line
{ caption: `Purple dashed is the short 95/105 strangle at expiration, green the 90/95/105/110 iron condor: the same neutral view with and without defined risk. The condor gives up ${usd(-sstg.net + payoff.netPremium(ic.legs))} of credit in the middle (${signedUsd(at(ic.legs, 100), 0)} against ${signedUsd(at(sstg.legs, 100), 0)}). After a 20% move the strangle loses ${usd(-at(sstg.legs, 80))} at $80 and ${usd(-at(sstg.legs, 120))} at $120; the condor loses ${usd(-at(ic.legs, 120))} either way.`, alt: 'Two P&L lines: the short strangle, falling without limit on both sides, and the iron condor, slightly lower in the middle and flat beyond its wings.', height: 280, x: { min: 78, max: 122, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Short 95/105 strangle', tone: 's4', dash: true, points: legLine(sstg.legs, 78, 122) }, { name: '90/95/105/110 iron condor', tone: 'accent', points: legLine(ic.legs, 78, 122) }], dots: [{ x: 80, y: at(sstg.legs, 80), label: `$80: strangle ${signedUsd(at(sstg.legs, 80), 0)}`, tone: 's4', below: true, anchor: 'start' }, { x: 120, y: at(sstg.legs, 120), label: `$120: strangle ${signedUsd(at(sstg.legs, 120), 0)}`, tone: 's4', below: true, anchor: 'end' }, { x: 116, y: at(ic.legs, 120), label: `Condor floor ${signedUsd(at(ic.legs, 120), 0)}`, tone: 'accent', below: false, anchor: 'middle' }, { x: 100, y: at(sstg.legs, 100), label: `Strangle ${signedUsd(at(sstg.legs, 100), 0)}`, tone: 's4', below: false, anchor: 'middle' }, { x: 100, y: at(ic.legs, 100), label: `Condor ${signedUsd(at(ic.legs, 100), 0)}`, tone: 'accent', below: true, anchor: 'middle' }] }
```


:::practice How professionals make the choice
Experienced traders reverse the usual order. They start from volatility: is implied volatility cheap or rich against what the stock is likely to realize? That decides long or short premium. Then direction decides which side to lean. Then the account's risk limits decide defined or undefined risk and size. Only at the end do they pick strikes, usually by delta. [Managing trades](#core-12) covers what happens after the order is filled.
:::

```tool position-builder
{ title: 'Start from the iron condor and change the legs', legs: ic.legs, range: [82, 118] }
```

:::key
Every structure is long or short premium: long premium is long gamma and vega and pays theta; short premium is the reverse. Long premium wins less often and bigger; short premium wins more often and loses bigger; at fair prices neither has an edge. Choose a structure from direction, expected movement against implied volatility, and time, then choose defined or undefined risk from what your account can survive.
:::

```quiz
- q: >-
    ACME's implied volatility is unusually high before a court ruling. You think the ruling will be a non-event and you have no view on direction. Which structure fits?
  choices:
    - >-
      An iron condor (or short strangle if you accept undefined risk)
    - >-
      A long straddle
    - >-
      A bull call spread
  answer: 0
  explain: >-
    No direction plus an expectation of less movement than implied is a short-premium, neutral view: an iron condor sells the rich premium with a capped loss. A long straddle is the opposite bet and would suffer the volatility crush after a non-event. A bull call spread needs ACME to rise.
- q: >-
    Which position is short gamma but long vega?
  choices:
    - >-
      The December/January 100 call calendar
    - >-
      The long 100 straddle
    - >-
      The short 95/105 strangle
  answer: 0
  explain: >-
    The calendar is short the near-month option, which carries more gamma, and long the far-month option, which carries more vega. The long straddle is long both; the short strangle is short both.
- q: >-
    You expect ACME to rise sharply after a product announcement in two weeks, and its options look cheap. Which choice fits best?
  choices:
    - >-
      Long calls or a call backspread in the first expiration after the announcement
    - >-
      A bull put spread 45 days out
    - >-
      A covered call
  answer: 0
  explain: >-
    A sharp move that options underprice calls for long premium with upside exposure, timed to the catalyst. A bull put spread is short premium and earns at most its credit however far ACME rises; a covered call caps the upside at the strike.
- q: >-
    A trader's book holds short puts, covered calls and iron condors on ten different stocks. What happens if market volatility jumps?
  choices:
    - >-
      Most positions lose together, because the whole book is short premium
    - >-
      The positions offset each other, because the stocks are different
    - >-
      The book gains, because it collects time decay
  answer: 0
  explain: >-
    All three structures are short gamma and short vega, so a broad rise in volatility and large moves hurts them at the same time. Different underlyings diversify direction, not volatility. Time decay is slow and cannot offset a sudden rise in implied volatility.
```
