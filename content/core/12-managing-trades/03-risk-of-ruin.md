---
title: Risk of ruin
summary: See why a strategy with a real edge can still destroy an account if each trade risks too much, and choose a risk per trade that survives losing streaks.
---

```calc
const p = 0.72, q = 1 - p, W = 0.5, Lo = 1;
const ev = p * W - q * Lo;
const trades = 200, paths = 2000, ruinLevel = 0.5;
function study(f, seed) {
  const u = sim.rng(seed);
  let ruined = 0, streak4 = 0, streak5 = 0;
  const ends = [];
  for (let i = 0; i < paths; i++) {
    let eq = 1, hit = false, run = 0, maxRun = 0;
    for (let t = 0; t < trades; t++) {
      const win = u() < p;
      eq *= 1 + f * (win ? W : -Lo);
      run = win ? 0 : run + 1;
      if (run > maxRun) maxRun = run;
      if (eq <= ruinLevel) hit = true;
    }
    if (hit) ruined++;
    if (maxRun >= 4) streak4++;
    if (maxRun >= 5) streak5++;
    ends.push(eq);
  }
  ends.sort((a, b) => a - b);
  return { f, ruin: ruined / paths, median: ends[paths / 2], p10: ends[paths / 10], streak4: streak4 / paths, streak5: streak5 / paths };
}
const fs = [0.01, 0.02, 0.05, 0.10, 0.20, 0.30];
const res = fs.map((f) => study(f, 2026));
const r = (f) => res.find((x) => x.f === f);
const kelly = p / Lo - q / W;
const growth = (f) => p * Math.log(1 + f * W) + q * Math.log(1 - f * Lo);
const recover = (d) => 1 / (1 - d) - 1;
const six10 = 1 - Math.pow(0.9, 6);
const six2 = 1 - Math.pow(0.98, 6);
const start = 40000;
const ruinText = (x) => (x.ruin === 0 ? 'none of the accounts were' : `${pct(x.ruin, 1)} of accounts were`);
const ev68 = 0.68 * W - 0.32 * Lo;
const ev66 = 0.66 * W - 0.34 * Lo;
// figures
const ddGrid = Array.from({ length: 81 }, (_, i) => i / 100);
const evAt = (w) => w * W - (1 - w) * Lo;
const evZero = Lo / (W + Lo);
const fGrid = Array.from({ length: 81 }, (_, i) => i * 0.005);
const streakPath = (f) => Array.from({ length: 7 }, (_, i) => [i, start * Math.pow(1 - f, i)]);
const streakRuns = (() => {
  const u = sim.rng(2026), out = [];
  for (let i = 0; i < paths; i++) {
    let run = 0, maxRun = 0;
    for (let t = 0; t < trades; t++) { run = u() < p ? 0 : run + 1; if (run > maxRun) maxRun = run; }
    out.push(maxRun);
  }
  return out;
})();
const atLeast = (k) => streakRuns.filter((m) => m >= k).length / paths;
const bestMed = res.reduce((a, x) => (x.median > a.median ? x : a));
const row = (x) => `| ${pct(x.f, 0)} | ${pct(x.ruin, 1)} | ${usd(start * x.median, 0)} | ${usd(start * x.p10, 0)} |`;
```

The previous Lesson set a risk budget per trade without justifying the number. This Lesson does. The reason traders risk 1% or 2% of the account on a trade, and not 10% or 20%, is not timidity. It is arithmetic about sequences of trades, and the arithmetic is unforgiving even for a strategy that makes money on average.

## Losses and recoveries are not symmetric

A loss of a given percentage needs a larger percentage gain to undo it, because the gain is earned on a smaller account.

| Drawdown | Gain needed to get back to the start |
|---|---|
| 10% | {{ pct(recover(0.10)) }} |
| 25% | {{ pct(recover(0.25)) }} |
| 50% | {{ pct(recover(0.50)) }} |
| 75% | {{ pct(recover(0.75)) }} |

Past about half the account, recovery stops being a matter of patience. That is why this Lesson defines **ruin** as the account falling to half its starting value at any point. [[Risk of ruin]] is the probability of that happening over a run of trades.

```figure line
{ caption: `Teal is the gain needed to get back to the starting balance after each drawdown; dashed grey is a gain equal to the loss, which is what intuition expects. The two part quickly: ${pct(recover(0.10), 1)} after a 10% loss, ${pct(recover(0.25), 0)} after 25%, ${pct(recover(0.50), 0)} after 50% and ${pct(recover(0.75), 0)} after 75%.`, alt: 'Curve of the gain needed to recover against the size of the drawdown, rising steeply past 50 percent, with a dashed line where the gain equals the loss.', x: { min: 0, max: 0.8, fmt: 'pct', label: 'Drawdown' }, y: { fmt: 'pct', zero: true, label: 'Gain needed' }, series: [{ name: 'Gain needed to recover', tone: 'accent', points: ddGrid.map((d) => [d, recover(d)]) }, { name: 'Gain equal to the loss', tone: 'muted', dash: true, points: [[0, 0], [0.8, 0.8]] }], dots: [{ x: 0.10, y: recover(0.10), label: `10% → ${pct(recover(0.10), 1)}`, tone: 'ink', below: false, anchor: 'end' }, { x: 0.25, y: recover(0.25), label: `25% → ${pct(recover(0.25), 0)}`, tone: 'ink', below: false, anchor: 'end' }, { x: 0.5, y: recover(0.5), label: `50% → ${pct(recover(0.5), 0)}`, tone: 'ink', below: false, anchor: 'end' }, { x: 0.75, y: recover(0.75), label: `75% → ${pct(recover(0.75), 0)}`, tone: 'ink', below: false, anchor: 'end' }] }
```


## A strategy with a real edge

Take a simple, stylized strategy. Each trade risks a fixed fraction \( f \) of the current account. It wins {{ pct(p, 0) }} of the time, and a win earns half of what was risked; it loses {{ pct(q, 0) }} of the time, and a loss costs everything that was risked. In units of the amount risked, the expected value per trade is

\[ {{ num(p) }} \times {{ num(W, 1) }} - {{ num(q) }} \times {{ num(Lo, 0) }} = {{ num(ev) }}. \]

That is a genuine edge: on average each trade makes {{ pct(ev, 0) }} of what it risks. Many credit-spread traders would be pleased with it. The only open question is \( f \).

```figure stack
{ caption: `Per 100 trades, measured in units of the amount risked: ${int(p * 100)} wins earn ${num(p * 100 * W, 0)} units and ${int(q * 100)} losses cost ${num(q * 100 * Lo, 0)}, a net ${num(ev * 100, 0)} units, or ${num(ev)} per trade.`, alt: `Two bars: wins earning ${num(p * 100 * W, 0)} units and losses costing ${num(q * 100 * Lo, 0)} units per hundred trades.`, fmt: 'num0', bars: [{ label: `${int(p * 100)} wins × ${num(W, 1)}`, parts: [{ label: 'Earned', value: p * 100 * W, tone: 'gain' }], total: `+${num(p * 100 * W, 0)}` }, { label: `${int(q * 100)} losses × ${num(Lo, 0)}`, parts: [{ label: 'Lost', value: q * 100 * Lo, tone: 'loss' }], total: `−${num(q * 100 * Lo, 0)}` }] }
```


:::example Two thousand accounts, two hundred trades each
Start 2,000 accounts at {{ usd(start, 0) }}. Each runs the strategy for 200 trades, with wins and losses drawn at random at the rates above. The only difference between groups is the fraction risked per trade.

| Risk per trade | Accounts that fell to half | Median ending account | Ending account of the unluckiest 10% |
|---|---|---|---|
{{ res.map(row).join('\n') }}

At {{ pct(0.02, 0) }} per trade, {{ ruinText(r(0.02)) }} ruined and the median account grew to {{ usd(start * r(0.02).median, 0) }}. At {{ pct(0.10, 0) }}, the median account did better, {{ usd(start * r(0.10).median, 0) }}, but {{ pct(r(0.10).ruin, 1) }} of the accounts were cut in half along the way. At {{ pct(0.30, 0) }} the median account finished at {{ usd(start * r(0.30).median, 0) }} and {{ pct(r(0.30).ruin, 0) }} of accounts were ruined.

The same edge, the same win rate, the same sequence of luck. Only the size changed.
:::

```figure line
{ caption: `The teal line is the share of the 2,000 simulated accounts that fell to half their ${usd(start, 0)} start at some point in 200 trades, for each risk per trade in the table: ${pct(r(0.02).ruin, 1)} at 2%, ${pct(r(0.10).ruin, 0)} at 10% and ${pct(r(0.30).ruin, 0)} at 30%.`, alt: 'Line of the share of accounts ruined against the fraction risked per trade, near zero up to 5 percent and climbing steeply after.', x: { min: 0, max: 0.3, fmt: 'pct', label: 'Risk per trade' }, y: { fmt: 'pct', zero: true, label: 'Accounts halved' }, series: [{ name: 'Accounts halved', tone: 'accent', points: res.map((x) => [x.f, x.ruin]) }], dots: res.filter((x) => [0.02, 0.1, 0.3].includes(x.f)).map((x) => ({ x: x.f, y: x.ruin, label: `${pct(x.f, 0)}: ${pct(x.ruin, x.ruin < 0.1 ? 1 : 0)}`, tone: 'ink', below: false, anchor: x.f === 0.02 ? 'start' : 'end' })) }
```


Look at the last column. It is what an unlucky but entirely ordinary trader would experience: not the worst account out of 2,000, just the tenth percentile. At 1%, 2% and 5% that trader still made money. At 10% and above, that trader lost money with a winning strategy.

```figure line
{ caption: `The table's last two columns as profit or loss on the ${usd(start, 0)} start after 200 trades, by risk per trade. Dashed grey is the median account; teal is the tenth-percentile account, an unlucky but ordinary trader. The median peaks at ${pct(bestMed.f, 0)} risk (${signedUsd(start * bestMed.median - start, 0)}) and then falls, but the unlucky trader is positive only at 1%, 2% and 5% (${signedUsd(start * r(0.05).p10 - start, 0)} at 5%) and loses money from 10% up (${signedUsd(start * r(0.10).p10 - start, 0)} at 10%, ${signedUsd(start * r(0.30).p10 - start, 0)} at 30%), with a winning strategy.`, alt: 'Two lines against the risk per trade: the median account’s profit rising to a peak and falling, and the tenth-percentile account’s profit, slightly positive up to 5 percent and negative from 10 percent up.', x: { min: 0, max: 0.3, fmt: 'pct', label: 'Risk per trade' }, y: { fmt: 'usd0', zero: true, label: 'Profit after 200 trades' }, series: [{ name: 'Median account', tone: 'muted', dash: true, points: res.map((x) => [x.f, start * x.median - start]) }, { name: 'Unluckiest 10%', tone: 'accent', points: res.map((x) => [x.f, start * x.p10 - start]) }], dots: [{ x: bestMed.f, y: start * bestMed.median - start, label: `Median at ${pct(bestMed.f, 0)}: ${signedUsd(start * bestMed.median - start, 0)}`, tone: 'muted', below: true, anchor: 'end', dy: 10 }, { x: 0.05, y: start * r(0.05).p10 - start, label: `5%: ${signedUsd(start * r(0.05).p10 - start, 0)}`, tone: 'accent', below: true, anchor: 'end' }, { x: 0.10, y: start * r(0.10).p10 - start, label: `10%: ${signedUsd(start * r(0.10).p10 - start, 0)}`, tone: 'loss', below: false, anchor: 'start' }, { x: 0.30, y: start * r(0.30).p10 - start, label: `30%: ${signedUsd(start * r(0.30).p10 - start, 0)}`, tone: 'loss', below: false, anchor: 'end' }] }
```


## Losing streaks are normal

A {{ pct(q, 0) }} loss rate sounds low. But over 200 trades, {{ pct(r(0.02).streak4, 0) }} of the accounts above hit a streak of four or more losses in a row at some point, and {{ pct(r(0.02).streak5, 0) }} hit five or more. Streaks feel like evidence that something is broken; at this loss rate, they are just what 200 trades look like.

```figure compare
{ caption: `Each bar is the share of the 2,000 accounts that hit a losing streak of at least that length somewhere in their 200 trades, at this strategy's ${pct(q, 0)} loss rate. Three in a row is almost certain (${pct(atLeast(3), 0)}); ${pct(atLeast(4), 0)} saw four or more and ${pct(atLeast(5), 0)} five or more; even six or more happened to ${pct(atLeast(6), 0)} of the accounts.`, alt: 'Bars of the share of accounts with a losing streak of at least 3, 4, 5, 6, 7 and 8 trades, falling from nearly all to a small share.', fmt: 'pct', axisFmt: 'pct', series: [{ name: 'Accounts with such a streak', tone: 'warn' }], xLabel: 'Longest losing streak in the 200 trades, at least', groups: [3, 4, 5, 6, 7, 8].map((k) => ({ label: `${k} in a row`, values: [atLeast(k)] })) }
```

What a streak does depends entirely on size. Even a rarer streak of six straight losses at 2% per trade costs {{ pct(six2, 1) }} of the account. Six straight losses at 10% per trade cost {{ pct(six10, 1) }}, a drawdown that needs a gain of {{ pct(recover(six10), 0) }} to repair.

```figure line
{ caption: `Six straight losses on ${usd(start, 0)}: at 2% per trade the account ends at ${usd(start * Math.pow(0.98, 6), 0)}; at 10% it ends at ${usd(start * Math.pow(0.9, 6), 0)}, down ${pct(six10, 0)}.`, alt: 'Two lines of account value over six consecutive losses, one nearly flat at 2 percent risk and one falling steeply at 10 percent.', x: { min: 0, max: 6, fmt: 'int', label: 'Losses in a row' }, y: { fmt: 'usd0', min: 15000, max: 42000 }, series: [{ name: '2% per trade', tone: 'accent', points: streakPath(0.02) }, { name: '10% per trade', tone: 's4', points: streakPath(0.10) }], dots: [{ x: 6, y: start * Math.pow(0.98, 6), label: `2%: −${pct(six2, 1)}`, tone: 'accent', below: false, anchor: 'end' }, { x: 6, y: start * Math.pow(0.9, 6), label: `10%: −${pct(six10, 1)}`, tone: 's4', below: true, anchor: 'end' }] }
```


## The most you should ever risk: the Kelly fraction

There is a fraction that maximizes the long-run growth rate of the account. It is called the Kelly fraction. For a trade that wins a multiple \( W \) of the amount risked with probability \( p \) and loses a multiple \( L \) with probability \( q = 1 - p \), the expected growth of the account's logarithm per trade is

\[ g(f) = p \ln(1 + fW) + q \ln(1 - fL). \]

Setting the derivative to zero,

\[ \frac{pW}{1 + fW} = \frac{qL}{1 - fL} \;\Longrightarrow\; pW(1 - fL) = qL(1 + fW) \;\Longrightarrow\; f^{*} = \frac{p}{L} - \frac{q}{W}, \]

using \( p + q = 1 \). Here \( f^{*} = {{ num(p) }} - {{ num(q) }} / {{ num(W, 1) }} = {{ num(kelly) }} \), that is {{ pct(kelly, 0) }} of the account.

Kelly is a ceiling, not a target. At the full Kelly fraction the account grows fastest in the very long run, yet the swings are brutal: in the table, risking {{ pct(0.20, 0) }}, a little above Kelly, halved {{ pct(r(0.20).ruin, 0) }} of the accounts. Near twice Kelly the growth rate falls to almost nothing: the expected log-growth per trade is {{ signed(growth(kelly), 4) }} at Kelly, {{ signed(growth(0.30), 4) }} at {{ pct(0.30, 0) }}, and {{ signed(growth(0.35), 4) }} at {{ pct(0.35, 0) }}. Beyond about twice Kelly, a trader loses money in the long run *with a winning strategy*.

```figure line
{ caption: `The curve is g(f), the expected growth of the account's logarithm per trade, for each fraction risked with this strategy's ${pct(p, 0)} win rate. It peaks at the Kelly fraction, ${pct(kelly, 0)} (${pct(growth(kelly), 2)} a trade), falls to almost nothing at ${pct(0.30, 0)} and turns negative beyond about twice Kelly.`, alt: 'Hump-shaped curve of growth per trade against the fraction risked, peaking at the Kelly fraction and crossing zero near twice Kelly.', x: { min: 0, max: 0.4, fmt: 'pct', label: 'Fraction of the account risked per trade' }, y: { fmt: 'pct1', zero: true, label: 'Growth per trade' }, series: [{ name: 'g(f)', tone: 'accent', points: fGrid.map((f) => [f, growth(f)]) }], marks: [{ x: kelly, label: `Kelly ${pct(kelly, 0)}` }], dots: [{ x: kelly, y: growth(kelly), label: `Peak ${pct(growth(kelly), 2)}`, tone: 'ink', below: true, anchor: 'end' }, { x: 0.30, y: growth(0.30), label: `${pct(0.30, 0)}: almost none`, tone: 'warn', below: false, anchor: 'start' }, { x: 0.35, y: growth(0.35), label: `${pct(0.35, 0)}: account shrinks`, tone: 'loss', below: true, anchor: 'end' }] }
```


:::warning Your edge is an estimate
Kelly assumes you know \( p \) exactly. You do not; you have a journal of a few dozen trades. If the true win rate is 68% instead of 72%, the expected value per trade falls from {{ num(ev) }} to {{ num(ev68) }} of the amount risked. At 66% it is {{ num(ev66) }}: the edge is gone. Sizing as if the optimistic estimate were certain is the fastest route to ruin, which is why professionals who use Kelly at all use a small fraction of it.
:::

```figure line
{ caption: `The teal line is the expected value per unit risked for each true win rate, with wins of ${num(W, 1)} and losses of ${num(Lo, 0)} times the amount risked; the dots are the estimate and the two lower win rates in the warning. The edge depends on the win rate more than it looks: ${num(ev)} per unit risked at 72%, ${num(ev68)} at 68% and zero at about ${pct(evZero, 0)}.`, alt: `Line of expected value per unit risked against the win rate from 60 to 80 percent, crossing zero near ${pct(evZero, 0)}.`, x: { min: 0.6, max: 0.8, fmt: 'pct', label: 'True win rate' }, y: { fmt: 'num', zero: true, label: 'Expected value per unit risked' }, series: [{ name: 'Expected value', tone: 'accent', points: [[0.6, evAt(0.6)], [0.8, evAt(0.8)]] }], dots: [{ x: p, y: ev, label: `Estimate ${pct(p, 0)}`, tone: 'ink', below: false, anchor: 'end' }, { x: 0.68, y: ev68, label: '68%', tone: 'warn', below: true, anchor: 'start' }, { x: 0.66, y: ev66, label: '66%: no edge', tone: 'loss', below: false, anchor: 'end' }] }
```


## Why real trading is worse than the simulation

The simulation is kind in three ways.

- **Losses are capped at the amount risked.** That is true of a [[defined risk]] spread held to expiration. For [[undefined risk]] short premium, a gap can cost several times the "normal" loss, which is why the previous Lesson sized those positions by a stress loss.
- **Trades are independent.** Real losses cluster: a market sell-off hits every bullish position at once, and a volatility spike hits every short-premium position at once.
- **The trader follows the rules.** Real traders often raise size after a streak of wins and again after losses, to "make it back". Both raise the effective \( f \) at the worst times.

Each of these pushes the true risk of ruin above the table's numbers. Small, fixed fractions are the only defense that works against all three.

:::practice What professionals do
Risk per trade of 0.5% to 2% of capital for defined-risk positions, a separate limit on the total risk open at once, a cap on correlated positions, and a rule for cutting size after a drawdown (for example, halve the risk per trade after a 10% drawdown until it is recovered). None of these increases the edge. All of them keep the trader alive long enough for the edge to show up.
:::

:::key
The expected value per trade says whether a strategy makes money; the fraction risked per trade decides whether you survive to collect it. Losses need larger gains to recover, losing streaks are routine, and above roughly the Kelly fraction more size means less growth and a high chance of ruin. Risk a small, fixed fraction, because your edge is an estimate and real losses cluster.
:::

```quiz
- q: >-
    Your account falls 50% from its starting value. What gain do you need to get back to where you started?
  choices:
    - >-
      50%
    - >-
      {{ pct(recover(0.50), 0) }}
    - >-
      75%
  answer: 1
  explain: >-
    After a 50% loss, $1 has become $0.50, and $0.50 must double to return to $1, a {{ pct(recover(0.50), 0) }} gain. A 50% gain on $0.50 only brings it to $0.75. That asymmetry is why ruin is defined well short of zero.
- q: >-
    A strategy wins 60% of the time, earning the full amount risked, and loses 40% of the time, losing the full amount risked. What is its Kelly fraction?
  choices:
    - >-
      {{ pct(0.6 / 1 - 0.4 / 1, 0) }}
    - >-
      {{ pct(0.6, 0) }}
    - >-
      {{ pct(0.4, 0) }}
  answer: 0
  explain: >-
    With \( W = L = 1 \), \( f^{*} = p - q = 0.6 - 0.4 = {{ num(0.2, 1) }} \), that is {{ pct(0.2, 0) }} of the account. Betting the win rate, 60%, is a common confusion: it is three times Kelly, which in the long run shrinks the account even though each trade has a positive expected value. 40% is the loss rate, which has no special meaning for sizing.
- q: >-
    You risk 10% of the account per trade and hit six losses in a row. Roughly how much of the account is gone?
  choices:
    - >-
      60%
    - >-
      {{ pct(six10, 0) }}
    - >-
      {{ pct(six2, 0) }}
  answer: 1
  explain: >-
    Each loss takes 10% of what is left, so six losses leave \( 0.9^6 \) of the account and cost {{ pct(six10, 1) }}. It is less than 60% because each loss is on a smaller balance, but it still needs a gain of {{ pct(recover(six10), 0) }} to recover. {{ pct(six2, 0) }} is what the same streak costs at 2% per trade.
- q: >-
    Your journal suggests your credit spreads win 72% of the time with the payoffs in this Lesson. Why size well below the Kelly fraction of {{ pct(kelly, 0) }}?
  choices:
    - >-
      Because Kelly maximizes the probability of profit, not growth
    - >-
      Because the 72% is an estimate: at 66% the edge disappears, and real losses cluster and can exceed the amount risked
    - >-
      Because the Kelly fraction is only valid for long options
  answer: 1
  explain: >-
    Kelly is the growth-maximizing fraction only if the inputs are exactly right and trades are independent. A few dozen trades cannot pin the win rate down to within a few points, and at 66% the expected value is {{ num(ev66) }} per unit risked. Kelly is about growth, not the probability of profit, and it applies to any repeated bet, not only long options.
```
