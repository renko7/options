---
title: Hedge frequency, hedging error and costs
summary: Derive how the dispersion of a hedged position's P&L shrinks with the number of rebalances, weigh it against transaction costs, and use hedging bands to get more protection per dollar of costs.
builds_on: [advanced-05-hedged-pnl, advanced-05-gamma-rent, advanced-01]
---

```calc
const T = 30 / 365, perDay = 16, steps = 30 * perDay, N = 1000, iv = 0.30, c = 0.05;
const NP = 240;
const Ns = [1, 2, 4, 8, 15, 30, 60, 120, 240, 480];
const paths = Array.from({ length: NP }, (_, k) => sim.gbmPath({ S0: 100, sigma: iv, T, steps, seed: 4000 + k }));
const res = {};
for (const n of Ns) {
  const pnl = [], vol = [];
  for (const path of paths) {
    const r = sim.deltaHedge({ path, K: 100, T, iv, qty: N, hedgeEvery: steps / n });
    pnl.push(r.pnl);
    let v = 0;
    for (let i = 2; i < r.records.length; i++) v += Math.abs(r.records[i].shares - r.records[i - 1].shares);
    vol.push(v);
  }
  res[n] = { pnl, mean: statistics.mean(pnl), sd: statistics.stdev(pnl), cost: c * statistics.mean(vol), vol: statistics.mean(vol) };
}
const g0 = bs.greeks({ S: 100, K: 100, T, r: 0, q: 0, sigma: iv, type: 'call' });
const vegaN = N * g0.annual.vega;
const kd = Math.sqrt(Math.PI / 4);
const sdPi = (n) => kd * vegaN * iv / Math.sqrt(n);
const sdConst = (n) => vegaN * iv / Math.sqrt(2 * n);
const nd1 = Math.exp(-(g0.d1 ** 2) / 2) / Math.sqrt(2 * Math.PI);
const costF = (n) => c * N * Math.sqrt(2 / Math.PI) * nd1 * Math.sqrt(n);
const a = c * N * Math.sqrt(2 / Math.PI) * nd1, b = kd * vegaN * iv;
const nStar = b / a;
const show = [1, 4, 30, 120, 480];
const label = { 1: 'Never', 4: 'Weekly', 30: 'Daily', 120: '4× a day', 480: '16× a day' };
// histograms
const hlo = -3000, hhi = 3000, hb = 20;
const hist = (n) => statistics.histogram(res[n].pnl, hlo, hhi, hb).map((x) => [x.mid, x.count]);
// band hedging: check 16 times a day, trade back to target when delta drifts past the band
const bandRun = (path, band) => {
  const h = T / steps;
  const o = (s, i) => ({ S: s, K: 100, T: T - i * h, r: 0, q: 0, sigma: iv, type: 'call' });
  let sh = -N * bs.greeks(o(path[0], 0)).delta, cash = -N * bs.price(o(path[0], 0)) - sh * path[0], tr = 0, vol = 0;
  for (let i = 1; i < steps; i++) {
    const tg = -N * bs.greeks(o(path[i], i)).delta;
    if (Math.abs(tg - sh) > band) { vol += Math.abs(tg - sh); cash -= (tg - sh) * path[i]; sh = tg; tr++; }
  }
  const s = path[steps];
  return { pnl: cash + sh * s + N * Math.max(s - 100, 0), tr, vol };
};
const bands = [150, 100, 70, 50, 35];
const bres = bands.map((B) => {
  const rs = paths.slice(0, 160).map((p) => bandRun(p, B));
  return { B, sd: statistics.stdev(rs.map((x) => x.pnl)), trades: statistics.mean(rs.map((x) => x.tr)), cost: c * statistics.mean(rs.map((x) => x.vol)) };
});
const timeFront = [4, 8, 15, 30, 60, 120, 240].map((n) => [res[n].cost, res[n].sd]);
const bandFront = bres.map((x) => [x.cost, x.sd]);
const b70 = bres[2];
const clockAt = (cost) => { for (let i = 1; i < timeFront.length; i++) { const [c0, s0] = timeFront[i - 1], [c1, s1] = timeFront[i]; if (cost >= c0 && cost <= c1) return s0 + (s1 - s0) * (cost - c0) / (c1 - c0); } return NaN; };
const clock70 = clockAt(b70.cost);

const relErr = Math.max(...[4, 8, 15, 30, 60, 120, 240, 480].map((n) => Math.abs(res[n].sd / sdPi(n) - 1)));
const gPos = N * g0.gamma;
// a book of uncorrelated names
const nBook = 25;
```

The hedged-P&L formula assumed you could rebalance after every small step. In practice you rebalance a few times a day at most (the [[hedge frequency]]), and every rebalance costs money. Between rebalances the hedge is stale, and the P&L picks up noise that has nothing to do with whether realized volatility beat implied. This Lesson measures that noise, the [[hedging error]], derives how it shrinks as you hedge more often, and sets it against the cost of the extra trades.

## Hedging at intervals

Take the 1,000 ACME calls from the earlier Lessons, bought at 30%, and suppose the stock realizes exactly the volatility it was priced at. With continuous hedging the P&L would be zero on every path. Hedge at intervals instead, and each interval contributes its own result.

Over an interval of length \(\Delta t\), the hedged-P&L formula gives

\[ e = \tfrac12\,\Gamma S^2\left[\left(\frac{\delta S}{S}\right)^{2} - \sigma^2\,\Delta t\right] . \]

With realized volatility equal to implied, \(\sigma\), write the interval's return as \(\delta S/S = \sigma\sqrt{\Delta t}\,Z\) with \(Z\) standard normal (the drift over a short interval is negligible next to this). Then

\[ e = \tfrac12\,\Gamma S^2\sigma^2\,\Delta t\,\big(Z^2 - 1\big) . \]

The interval loses its rent when the stock barely moves (\(Z\) near 0) and earns three times the rent on a two-standard-deviation move (\(Z = \pm 2\)). On average it earns nothing. That is the hedging error of one interval: zero on average, but not zero.

:::derivation How hedging error scales with the number of rebalances
**Step 1: one interval.** \(E[Z^2] = 1\), so \(E[e] = 0\). For a standard normal, \(E[Z^4] = 3\), so \(\text{Var}(Z^2) = E[Z^4] - (E[Z^2])^2 = 2\) and

\[ \text{Var}(e) = \left(\tfrac12\,\Gamma S^2\sigma^2\Delta t\right)^2 \times 2 = \tfrac12\left(\Gamma S^2\sigma^2\Delta t\right)^2 . \]

**Step 2: many intervals.** Each interval's \(Z\) is new and independent of everything before it, and each error has mean zero given the past, so the errors are uncorrelated and their variances add. Over \(N\) rebalancing intervals with \(\Delta t = T/N\):

\[ \text{Var}(\text{total}) = \sum_{k=1}^{N} \tfrac12\,E\!\left[\left(\Gamma_k S_k^2\sigma^2\Delta t\right)^2\right] . \]

**Step 3: constant gamma.** If \(\Gamma S^2\) stayed at its starting value, every term would be the same and

\[ \text{Var} = N \times \tfrac12\left(\Gamma S^2\sigma^2\,\frac{T}{N}\right)^2 = \frac{\left(\Gamma S^2\sigma T\right)^2\sigma^2}{2N} . \]

From the [hedged-P&L Lesson](#advanced-05-hedged-pnl), \(\Gamma S^2\sigma T = \text{vega}\) (per 1.00 of volatility), so the standard deviation is \(\text{vega}\,\sigma/\sqrt{2N}\).

**Step 4: gamma that moves.** For an at-the-money option with no rates or dividends, \(\Gamma S^2 = S\,n(d_1)/(\sigma\sqrt{\tau})\), with \(\tau = T - t\) the time left. So \(\Gamma S^2\sigma^2\Delta t = S\,n(d_1)\,\sigma\,\Delta t/\sqrt{\tau}\). Near the strike \(S \approx K\), and \(d_1 \approx x/(\sigma\sqrt{\tau})\) with \(x = \ln(S_t/K)\), which at time \(t\) is roughly normal with mean 0 and variance \(\sigma^2 t\). Then

\[ n(d_1)^2 = \frac{1}{2\pi}\,e^{-x^2/(\sigma^2\tau)} , \qquad E\!\left[e^{-x^2/(\sigma^2\tau)}\right] = \frac{1}{\sqrt{1 + 2\sigma^2 t/(\sigma^2\tau)} } = \sqrt{\frac{\tau}{\tau + 2t} } , \]

using \(E[e^{-a x^2}] = 1/\sqrt{1 + 2a s^2}\) for \(x\) normal with variance \(s^2\). So

\[ E\!\left[\left(\Gamma S^2\sigma^2\Delta t\right)^2\right] \approx \frac{K^2\sigma^2\Delta t^2}{2\pi\,\tau}\sqrt{\frac{\tau}{\tau+2t} } = \frac{K^2\sigma^2\Delta t^2}{2\pi\sqrt{(T-t)(T+t)} } = \frac{K^2\sigma^2\Delta t^2}{2\pi\sqrt{T^2 - t^2} } . \]

**Step 5: sum as an integral.** Replace the sum over intervals by \(\frac{1}{\Delta t}\int_0^T dt\), and use \(\int_0^T dt/\sqrt{T^2 - t^2} = \arcsin(t/T)\big|_0^T = \pi/2\):

\[ \text{Var} \approx \tfrac12 \times \frac{K^2\sigma^2\Delta t}{2\pi}\times\frac{\pi}{2} = \frac{K^2\sigma^2\,\Delta t}{8} = \frac{K^2\sigma^2 T}{8N} . \]

**Step 6: back to vega.** At the money, \(\text{vega} = K\,n(0)\sqrt{T} = K\sqrt{T}/\sqrt{2\pi}\), so \(K^2 T = 2\pi\,\text{vega}^2\) and

\[ \text{Var} \approx \frac{2\pi\,\text{vega}^2\sigma^2}{8N} = \frac{\pi}{4}\,\frac{\text{vega}^2\sigma^2}{N} , \qquad \boxed{\;\text{sd} \approx \sqrt{\frac{\pi}{4} }\;\frac{\text{vega}\times\sigma}{\sqrt{N} }\;} \]

The constant is \(\sqrt{\pi/4}\) = {{ num(kd, 3) }} instead of Step 3's {{ num(1 / Math.SQRT2, 3) }}: gamma grows near expiration for paths that stay near the strike, and that outweighs the paths that wander off. This is the result published by Kamal and Derman (1999).
:::

The important part is the \(\sqrt{N}\). Hedging error is noise from sampling the variance at \(N\) points, so like any sampling error it falls with the square root of the sample size. Hedge four times as often and the error halves; hedge a hundred times as often and it falls by a factor of ten.

:::example 240 months at every frequency
Run 1,000 ACME calls bought at 30% through 240 seeded paths that realize 30%, and hedge each path at every frequency from never (one hedge at the start) to 16 times a day. Vega is {{ usd(vegaN) }} per 1.00 of volatility, so the formula predicts a standard deviation of {{ usd(b, 0) }} divided by \(\sqrt{N}\).

| Hedging | Intervals \(N\) | Average P&L | Standard deviation | Formula \(\sqrt{\pi/4}\,\text{vega}\,\sigma/\sqrt N\) |
|---|---|---|---|---|
{{ show.map((n) => `| ${label[n]} | ${int(n)} | ${signedUsd(res[n].mean, 0)} | ${usd(res[n].sd, 0)} | ${usd(sdPi(n), 0)} |`).join('\n') }}

The averages scatter around zero at every frequency: hedging error adds no expected profit or loss. From weekly hedging onward the standard deviations are within {{ pct(relErr, 0) }} of the formula (with no rebalancing at all the formula overstates, because its approximations assume many short intervals), and they roughly halve with every fourfold increase in hedging: {{ usd(res[30].sd, 0) }} daily, {{ usd(res[120].sd, 0) }} four times a day, {{ usd(res[480].sd, 0) }} sixteen times a day.
:::

```figure compare
{ caption: `Standard deviation of the hedged P&L on 1,000 calls, simulated and from the formula: ${usd(res[1].sd, 0)} with no rebalancing, ${usd(res[30].sd, 0)} daily, ${usd(res[480].sd, 0)} at 16 times a day.`, alt: 'Grouped bars for five hedging frequencies, simulated standard deviation next to the formula, both falling as hedging becomes more frequent.', series: [{ name: 'Simulated', tone: 'accent' }, { name: 'Formula', tone: 's4' }], groups: show.map((n) => ({ label: label[n], values: [res[n].sd, sdPi(n)] })), fmt: 'usd0', axisFmt: 'usd0' }
```

Plotted against \(1/\sqrt{N}\), the square-root law becomes a straight line through the origin, and the simulated points sit along it.

```figure line
{ caption: `Standard deviation against 1/√N for ten frequencies. Apart from N = 1, where the formula's short-interval approximations fail, the points lie on a straight line, the signature of the square-root law; its slope is about ${usd(b, 0)}, the formula's √(π/4) × vega × σ.`, alt: 'Ten dots of simulated standard deviation against one over the square root of the number of rebalances, lying close to a straight line through the origin, except the point for a single hedge, which falls below it.', x: { min: 0, max: 1, fmt: 'num', label: '1 / √N' }, y: { fmt: 'usd0', zero: true, label: 'Standard deviation' }, series: [{ name: 'Formula', tone: 's4', dash: true, points: [[0, 0], [1, b]] }], dots: Ns.map((n) => ({ x: 1 / Math.sqrt(n), y: res[n].sd, tone: 'accent' })) }
```

```figure line
{ caption: `Distributions of the final P&L on the 240 paths. Weekly hedging spreads outcomes widely (standard deviation ${usd(res[4].sd, 0)}); daily narrows them (${usd(res[30].sd, 0)}); 16 times a day leaves a tight spike (${usd(res[480].sd, 0)}). All three are centred near zero.`, alt: 'Three histograms drawn as lines over P&L from minus 3,000 to plus 3,000 dollars: a wide flat one, a medium one and a tall narrow spike, all centred at zero.', x: { min: hlo, max: hhi, fmt: 'usd0', label: 'Final P&L' }, y: { fmt: 'num0', zero: true, label: 'Paths' }, series: [{ name: 'Weekly', tone: 's3', points: hist(4) }, { name: 'Daily', tone: 's4', points: hist(30) }, { name: '16× a day', tone: 'accent', points: hist(480) }] }
```

Put the error next to what the position is trying to earn. A five-point edge on these calls is worth about vega × 0.05 = {{ usd(vegaN * 0.05, 0) }}. Hedged daily, the error's standard deviation of {{ usd(res[30].sd, 0) }} is {{ num(res[30].sd / (vegaN * 0.05), 1) }} times that: on a single position for a single month, the noise is nearly as large as the edge itself. Professionals make volatility edges pay by hedging often, by holding many positions whose errors partly cancel, and by repeating the trade over many months.

## What hedging costs

Every rebalance trades the change in delta since the last one. Over an interval, delta moves by about \(\Gamma\,\delta S = \Gamma S\sigma\sqrt{\Delta t}\,Z\) per option, and \(E|Z| = \sqrt{2/\pi}\). With a cost of \(c\) per share traded (half the stock's bid-ask spread, plus fees and market impact), the expected cost of one rebalance on \(n\) options is \(c\,n\,\Gamma S\sigma\sqrt{\Delta t}\sqrt{2/\pi}\). At the money \(\Gamma S\sigma\sqrt{T} = n(d_1)\), and \(\sqrt{\Delta t} = \sqrt{T/N}\), so \(N\) rebalances cost about

\[ \text{cost} \approx N \times c\,n\,\frac{n(d_1)}{\sqrt{T} }\sqrt{\frac{T}{N} }\sqrt{\frac{2}{\pi} } = c\,n\,n(d_1)\sqrt{\frac{2}{\pi} }\;\sqrt{N} . \]

Costs *grow* with the square root of the number of rebalances, while the error *falls* with it. Doubling the frequency buys {{ pct(1 - Math.SQRT1_2, 0) }} less error for {{ pct(Math.SQRT2 - 1, 0) }} more cost.

:::example The trade-off at five cents a share
Take \(c\) = {{ usd(c) }} per share: a mid-cap stock where half the spread, fees and the impact of each hedge add up to that. For the 1,000 calls the formula gives a cost of {{ usd(a, 2) }} × \(\sqrt{N}\), and the simulation agrees: daily hedging costs {{ usd(res[30].cost, 0) }} on average (formula {{ usd(costF(30), 0) }}), four times a day {{ usd(res[120].cost, 0) }} (formula {{ usd(costF(120), 0) }}).

If a dollar of expected cost and a dollar of standard deviation count the same, minimize \(a\sqrt{N} + b/\sqrt{N}\) with \(a\) = {{ usd(a, 2) }} and \(b\) = {{ usd(b, 0) }}. Setting the derivative to zero, \(a/(2\sqrt{N}) = b/(2N^{3/2})\), gives \(N^* = b/a\) = {{ int(nStar) }} rebalances over the month, about {{ num(nStar / 30, 0) }} a day. At that point the cost and the error are equal: both about {{ usd(a * Math.sqrt(nStar), 0) }}.
:::

```figure line
{ caption: `Cost rises and error falls with the number of rebalances. At five cents a share they cross near N = ${int(nStar)}, about ${num(nStar / 30, 0)} a day, where both are about ${usd(a * Math.sqrt(nStar), 0)}.`, alt: 'Two curves against the number of rebalances from 1 to 480: expected cost rising like a square root, standard deviation falling steeply, crossing at the marked optimum.', x: { min: 1, max: 480, fmt: 'num0', label: 'Rebalances over 30 days (N)' }, y: { fmt: 'usd0', zero: true, label: 'Dollars' }, series: [{ name: 'Standard deviation (simulated)', tone: 'accent', points: Ns.map((n) => [n, res[n].sd]) }, { name: 'Expected cost (simulated)', tone: 's4', points: Ns.map((n) => [n, res[n].cost]) }], marks: [{ x: nStar, label: `N* ≈ ${int(nStar)}` }] }
```

The weighting is a choice. A desk that cares more about P&L stability than about costs weights the error more heavily and hedges more often; \(N^*\) grows in proportion to that weight, and in proportion to \(1/c\), so a liquid name with a one-cent cost supports five times as many rebalances. The formula also says \(N^*\) grows with \(\sqrt{T}\), so the *rate* of rebalancing, \(N^*/T\), rises as \(1/\sqrt{T}\): short-dated options need to be hedged more often per day.

:::practice Why a book hedges each name less often
Hedging errors on different stocks are largely independent, so across a book of {{ int(nBook) }} uncorrelated names they add like random noise: the book's error grows with \(\sqrt{25}\) = 5, while its costs grow with 25. Minimizing the book's cost plus error gives \(N^* = b/(a\sqrt{25})\), one fifth of the single-name answer. This is one reason market makers can run thousands of option positions without hedging each one continuously: the noise diversifies, the costs do not. Moves shared across the book (an index sell-off) do not diversify, which is why books hedge their index exposure separately and more often.
:::

## Hedging bands

Rebalancing on a clock is crude. It trades when nothing has happened and waits when a lot has. The alternative is a band: check the position often, and trade only when its delta has drifted more than a set number of shares from neutral, then trade back to neutral.

```figure flow
{ caption: `A delta band in practice. With a band of ${int(b70.B)} shares on this position (gamma ${num(gPos, 0)} shares per $1), the hedge trades after a move of roughly ${usd(b70.B / gPos)} in ACME.`, alt: 'Flow: check delta 16 times a day; if the drift is inside the band do nothing; if outside, trade back to delta-neutral.', steps: [{ label: 'Check delta', sub: '16 times a day' }, { label: `Drift beyond ±${int(b70.B)} shares?`, sub: 'if not, do nothing', tone: 'warn' }, { label: 'Trade back to neutral', tone: 'accent' }], perRow: 3, edges: ['', 'yes'] }
```

A band in shares is also a band in the stock price: delta drifts by about \(\Gamma\,\delta S\), so a band of \(B\) shares is a move of \(B/\Gamma\). Traders often set the band as a multiple of the [[break-even move]] or of the daily standard deviation for that reason.

:::example Bands against the clock
On 160 of the same paths, hedge with a band checked 16 times a day, for band widths from {{ int(bands[0]) }} down to {{ int(bands[bands.length - 1]) }} shares, and compare with clock hedging:

| Band (shares) | Trades | Expected cost | Standard deviation |
|---|---|---|---|
{{ bres.map((x) => `| ${int(x.B)} | ${num(x.trades, 0)} | ${usd(x.cost, 0)} | ${usd(x.sd, 0)} |`).join('\n') }}

A band of {{ int(b70.B) }} shares trades about {{ num(b70.trades, 0) }} times and costs {{ usd(b70.cost, 0) }}, with a standard deviation of {{ usd(b70.sd, 0) }}. Spending the same {{ usd(b70.cost, 0) }} on clock hedging, somewhere between twice a day ({{ usd(res[60].cost, 0) }}) and four times a day ({{ usd(res[120].cost, 0) }}), leaves a standard deviation of about {{ usd(clock70, 0) }}.
:::

```figure line
{ caption: `Error against cost for both rules. The band curve sits below the clock curve: for ${usd(b70.cost, 0)} of costs a ${int(b70.B)}-share band leaves ${usd(b70.sd, 0)} of error, the clock about ${usd(clock70, 0)}.`, alt: 'Two curves of standard deviation against expected cost: the band-hedging curve lies below the clock-hedging curve everywhere.', x: { min: 50, max: Math.max(...timeFront.map((p) => p[0]), ...bandFront.map((p) => p[0])) * 1.02, fmt: 'usd0', label: 'Expected cost' }, y: { fmt: 'usd0', label: 'Standard deviation' }, series: [{ name: 'Clock hedging', tone: 's4', points: timeFront.filter((p) => p[0] >= 50) }, { name: 'Band hedging', tone: 'accent', points: bandFront }] }
```

Bands win, here by about {{ pct(1 - b70.sd / clock70, 0) }} less error for the same cost, because they spend trades where the hedge has actually gone stale. Theory agrees: Whalley and Wilmott's analysis of the optimal band, for small costs, puts its width in delta proportional to the cube root of the cost per share and to gamma to the two-thirds power. Wider when trading is expensive; wider, in shares, when gamma is large, though not in proportion.

:::warning Hedging more cannot fix a bad price
Frequent hedging only removes noise around the expected P&L. It does not change the expected P&L, which is set by realized against implied variance. Hedging a long option every few minutes because "the position keeps losing" spends money on costs and leaves the cause, an implied volatility that was too high, untouched.
:::

## Try it

The simulator below runs 200 paths at each setting and reports their standard deviation under the distribution. Keep implied and realized at 30%, and switch the hedge from "Weekly" to "Daily" to "4× a day": the average stays near zero and the spread narrows, by about {{ num(Math.sqrt(7), 1) }} times from weekly to daily (seven times the rebalances) and by about half from daily to four times a day, as \(\sqrt{N}\) predicts. Then move realized volatility away from implied: the whole distribution shifts, whatever the frequency.

```tool hedge-sim
{ K: 100, dte: 30, iv: 0.30, realized: 0.30, hedge: 'weekly', side: 'long', seed: 11 }
```

:::key
Hedging at \(N\) intervals adds an error with mean zero and standard deviation of about \(\sqrt{\pi/4}\,\text{vega}\,\sigma/\sqrt{N}\) for an at-the-money option: four times the hedging halves it. Transaction costs grow with \(\sqrt{N}\), so the best frequency balances the two, rising with the weight you give to stability and with liquidity. Bands, which trade only when delta has drifted, buy more error reduction per dollar than a clock, and errors across many names diversify while costs do not.
:::

```quiz
- q: >-
    A position hedged daily has a hedging error with a standard deviation of {{ usd(res[30].sd, 0) }}. Roughly what does it become if you hedge four times a day instead?
  choices:
    - >-
      About {{ usd(res[30].sd / 4, 0) }}
    - >-
      About {{ usd(res[30].sd / 2, 0) }}
    - >-
      Still about {{ usd(res[30].sd, 0) }}; frequency only changes the average
  answer: 1
  explain: >-
    The error scales with \(1/\sqrt{N}\), so four times the rebalances halves it; the simulation gave {{ usd(res[120].sd, 0) }}. Dividing by four treats the error as proportional to \(1/N\), which would be true for a bias, not for sampling noise. And frequency changes the spread, not the average.
- q: >-
    Why does more frequent hedging not raise the expected P&L of a long option position?
  choices:
    - >-
      Because each interval's hedging error has mean zero: it is noise around the P&L set by realized versus implied variance
    - >-
      Because transaction costs exactly cancel the extra gains
    - >-
      It does: hedging more often captures more of the moves
  answer: 0
  explain: >-
    Each interval earns \(\tfrac12\Gamma S^2\sigma^2\Delta t(Z^2-1)\) when realized equals implied, and \(E[Z^2] = 1\), so the expectation is zero at any frequency. The tempting idea that frequent hedging "captures more moves" is wrong: a move missed by one hedge is still in the squared return of the longer interval. Costs are separate; they lower the average, they do not explain why it is unchanged before costs.
- q: >-
    Your cost per share falls from $0.05 to $0.0125 (a quarter). By the balance rule in this Lesson, how should your hedging frequency change?
  choices:
    - >-
      Hedge 4 times as often
    - >-
      Hedge 2 times as often
    - >-
      Hedge 16 times as often
  answer: 0
  explain: >-
    \(N^* = b/a\) and \(a\) is proportional to the cost per share, so a quarter of the cost gives four times the rebalances. Twice or sixteen times as often comes from misplacing the square roots: cost grows like \(c\sqrt{N}\) and error falls like \(1/\sqrt{N}\), so the balance point \(c\sqrt{N} = b'/\sqrt{N}\) gives \(N\) proportional to \(1/c\).
- q: >-
    A desk runs the same trade on 25 unrelated stocks instead of one. Compared with the single-name trade, how should it hedge each name?
  choices:
    - >-
      More often, because there is more risk in total
    - >-
      Less often, because hedging errors across names partly cancel while costs add up
    - >-
      Exactly as before; each name is independent
  answer: 1
  explain: >-
    The book's hedging error grows with \(\sqrt{25}\) = 5 while costs grow with 25, so the balance shifts toward fewer trades per name: one fifth of the single-name frequency under the same weighting. "Each name is independent" is the reason the errors diversify, not a reason to ignore it. More total risk does not mean more error per dollar of cost.
```
