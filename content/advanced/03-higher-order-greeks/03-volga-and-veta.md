---
title: Volga and veta
summary: Derive volga and veta, see why wing options are convex in volatility and why the market charges a vol-of-vol premium for them, and track how a calendar spread's vega changes as time passes.
builds_on: [advanced-03-greeks-as-derivatives, core-05-vega-and-rho, core-11-calendars-and-diagonals]
---

```calc
const r = RATE, q = ACME.q, T = 30 / 365;
const iv = (K, dte = 30) => smileIV(ACME, K, dte / 365);
const mk = (K, type, dte = 30, x = {}) => ({ S: 100, K, T: dte / 365, r, q, sigma: iv(K, dte), type, ...x });
const c115 = mk(115, 'call'), c100 = mk(100, 'call');
const g115 = bs.greeks(c115), g100 = bs.greeks(c100);
const volgaF = g115.annual.vega * g115.d1 * g115.d2 / c115.sigma;
const k = 0.0001;
const volgaBump = (bs.greeks({ ...c115, sigma: c115.sigma + k }).annual.vega - bs.greeks({ ...c115, sigma: c115.sigma - k }).annual.vega) / (2 * k);
const volgaPt = (g) => g.volga / 1e4 * 100; // $ of vega per vol point, per contract
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const vegaAtVol = (o, s) => bs.greeks({ ...o, sigma: s }).vega * 100;
const volgaK = (K, dte) => volgaPt(bs.greeks(mk(K, 'call', dte)));
// vega-matched straddle vs strangle
const env = { r, q };
const leg = (kind, qty, K) => ({ kind, qty, strike: K, dte: 30, iv: iv(K), premium: bs.price(mk(K, kind)) });
const strad = [leg('call', 10, 100), leg('put', 10, 100)];
const vStrad = payoff.positionGreeks(strad, 100, 0, env).vega;
const v1 = payoff.positionGreeks([leg('call', 1, 115), leg('put', 1, 85)], 100, 0, env).vega;
const nS = Math.round(vStrad / v1);
const strg = [leg('call', nS, 115), leg('put', nS, 85)];
const vStrg = payoff.positionGreeks(strg, 100, 0, env).vega;
const pv = (legs, s) => payoff.pnlAt(legs, 100, 0, { ...env, ivShift: s });
// vol-of-vol premium: expected volga gain over the life, ignoring stock moves
const vv = 0.015;
const premium = (K) => {
  const type = K < 100 ? 'put' : 'call';
  let sum = 0;
  for (let d = 0; d < 30; d++) sum += 0.5 * bs.greeks({ S: 100, K, T: (30 - d) / 365, r, q, sigma: iv(K), type }).volga * vv * vv;
  const g = bs.greeks(mk(K, type));
  return { sum, pts: sum / g.vega, daily: 0.5 * g.volga * vv * vv * 100, theta: g.theta * 100 };
};
const pK = [85, 90, 95, 100, 105, 110, 115].map((K) => ({ K, ...premium(K) }));
const p115 = premium(115), p100 = premium(100);
// veta
const dd1dT = (g, o) => (2 * (r - q) * o.T - g.d2 * o.sigma * Math.sqrt(o.T)) / (2 * o.T * o.sigma * Math.sqrt(o.T));
const vetaF = (o) => { const g = bs.greeks(o); return g.annual.vega * (q + g.d1 * dd1dT(g, o) - 1 / (2 * o.T)) / 365 / 100; };
const dec = mk(100, 'call', 30), jan = mk(100, 'call', 58);
const gDec = bs.greeks(dec), gJan = bs.greeks(jan);
const vDec = vetaF(dec), vJan = vetaF(jan);
const mDec = bs.moreGreeks(dec), mJan = bs.moreGreeks(jan);
const vegaAfter = (o, d) => bs.greeks({ ...o, T: o.T - d / 365 }).vega * 100;
const cal0 = vegaAfter(jan, 0) - vegaAfter(dec, 0), cal20 = vegaAfter(jan, 20) - vegaAfter(dec, 20);
const calVeta = (vJan - vDec) * 100;
```

Vega tells you what a one-point move in implied volatility is worth. It says nothing about what the next point is worth, or what a point will be worth next week. Those are volga, the change in vega as volatility moves, and veta, the change in vega as time passes. Volga explains why the wings of the smile are expensive. Veta explains why a calendar spread is not the same trade on day 20 as on day 1.

## Volga: vega that grows with volatility

At the money, vega barely changes with volatility: an at-the-money option is roughly linear in \(\sigma\). Out of the money, it is not. When volatility rises, a far out-of-the-money option moves closer, in standard deviations, to the money, where vega is largest, so its vega rises. When volatility falls, it drifts further out and its vega shrinks. Its value is a convex function of volatility, and [[volga]], \(\partial^2 V/\partial\sigma^2\), measures that convexity.

```figure line
{ caption: `Vega per contract against implied volatility. The December 100 call's vega is nearly flat (${usd(vegaAtVol(c100, 0.2))} at 20% and ${usd(vegaAtVol(c100, 0.4))} at 40%); the December 115 call's rises from ${usd(vegaAtVol(c115, 0.2))} to ${usd(vegaAtVol(c115, 0.4))} over the same range.`, alt: 'Two lines of vega against implied volatility: a nearly flat line for the at-the-money call and a rising curve for the out-of-the-money call.', x: { min: 0.15, max: 0.5, fmt: 'pct', label: 'Implied volatility' }, y: { fmt: 'usd0', label: 'Vega per contract', zero: true }, series: [{ name: 'December 100 call', flat: true, tone: 'call', points: grid(0.15, 0.5, 0.005).map((s) => [s, vegaAtVol(c100, s)]) }, { name: 'December 115 call', tone: 's4', points: grid(0.15, 0.5, 0.005).map((s) => [s, vegaAtVol(c115, s)]) }] }
```

:::derivation Volga
Start from vega, \(\text{vega} = S e^{-qT} n(d_1)\sqrt{T}\), derived in [the building blocks](#advanced-03-greeks-as-derivatives). Only \(n(d_1)\) depends on \(\sigma\). Differentiate with the chain rule, then use Fact 4 (\(n'(x) = -x\,n(x)\)) and Fact 2 (\(\partial d_1/\partial\sigma = -d_2/\sigma\)):
\[ \text{volga} = \frac{\partial\,\text{vega} }{\partial\sigma} = S e^{-qT}\sqrt{T}\;n'(d_1)\,\frac{\partial d_1}{\partial\sigma} = S e^{-qT}\sqrt{T}\,\bigl(-d_1 n(d_1)\bigr)\left(-\frac{d_2}{\sigma}\right) . \]
The two minus signs cancel, and \(S e^{-qT}\sqrt{T}\,n(d_1)\) is vega again:
\[ \text{volga} = \text{vega}\cdot\frac{d_1 d_2}{\sigma} . \]
Vega is the same for calls and puts, so volga is too.

**Sign.** Vega and \(\sigma\) are positive, so volga has the sign of \(d_1 d_2\). Far from the money on either side, \(d_1\) and \(d_2\) have the same sign and volga is positive. Only in the narrow band of strikes where \(d_1 > 0 > d_2\) (between the strike where \(d_2 = 0\) and the one where \(d_1 = 0\), a band \(\sigma^2 T\) wide in log-strike) is it slightly negative.

**Units.** This is per share per (1.00 of vol)². Divide by \(100^2\) for the change in vega per vol point for each vol point; per contract, multiply by 100.
:::

:::example Volga of the December 115 call
The December 115 call has vega {{ num(g115.annual.vega, 4) }} per 1.00 of vol, \(d_1\) = {{ num(g115.d1, 4) }}, \(d_2\) = {{ num(g115.d2, 4) }} and \(\sigma\) = {{ num(c115.sigma, 4) }}. Then

\[ \text{volga} = {{ num(g115.annual.vega, 4) }} \times \frac{ ({{ num(g115.d1, 4) }}) \times ({{ num(g115.d2, 4) }}) }{ {{ num(c115.sigma, 4) }} } = {{ num(volgaF, 4) }} , \]

the library's {{ num(g115.volga, 4) }}. Bumping vega in volatility gives {{ num(volgaBump, 4) }}. Per contract: each vol point adds {{ usd(volgaPt(g115), 3) }} of vega to its {{ usd(g115.vega * 100) }}. The December 100 call, by contrast, has volga {{ signed(volgaPt(g100), 4) }} per contract: essentially zero.
:::

Across strikes, volga is a pair of humps, one on each side of the money, with a shallow dip at the money. The humps sit further out than vanna's, around the 5 to 10 delta options, and grow with time to expiry.

```figure line
{ caption: `Volga per contract ($ of vega per vol point, per vol point) across strikes. Near zero at the money (${signed(volgaK(100, 30), 3)} for the December 100), it is ${num(volgaK(85, 30), 3)} at the December 85 and ${num(volgaK(115, 30), 3)} at the December 115.`, alt: 'Two curves across strikes with humps on both wings and a dip to about zero at the money; the longer expiration has higher, wider humps.', x: { min: 70, max: 135, fmt: 'strike', label: 'Strike' }, y: { fmt: 'num', label: 'Vega change per vol point', zero: true }, series: [{ name: 'December (30 days)', tone: 'call', points: grid(70, 135, 0.5).map((K) => [K, volgaK(K, 30)]) }, { name: 'January (58 days)', tone: 's4', points: grid(70, 135, 0.5).map((K) => [K, volgaK(K, 58)]) }], marks: [{ x: 85, label: '85' }, { x: 100, label: '100' }, { x: 115, label: '115' }] }
```

## Long volga: winning on vol moves either way

Two positions can have the same vega and very different volga. The difference shows when volatility moves a lot.

:::example A straddle and a strangle with the same vega
Position A is 10 long December 100 straddles: vega {{ usd(vStrad, 0) }} per vol point and almost no volga. Position B is {{ int(nS) }} long December 85/115 [[strangles|strangle]], sized to the same vega, {{ usd(vStrg, 0) }}. With ACME unchanged and no time passing, shift every implied volatility:

| Vol shift | Straddles (A) | Strangles (B) |
|---|---|---|
| −10 points | {{ signedUsd(pv(strad, -0.1), 0) }} | {{ signedUsd(pv(strg, -0.1), 0) }} |
| −5 points | {{ signedUsd(pv(strad, -0.05), 0) }} | {{ signedUsd(pv(strg, -0.05), 0) }} |
| +5 points | {{ signedUsd(pv(strad, 0.05), 0) }} | {{ signedUsd(pv(strg, 0.05), 0) }} |
| +10 points | {{ signedUsd(pv(strad, 0.1), 0) }} | {{ signedUsd(pv(strg, 0.1), 0) }} |

The straddles are linear: a 10-point move up or down is worth the same in either direction. The strangles make more on the way up and lose less on the way down. That asymmetry is \(\tfrac12\,\text{volga}\,d\sigma^2\), the same shape gamma gives in the stock price, but in volatility.
:::

```figure line
{ caption: `P&L of the vega-matched straddles and strangles as implied volatility shifts. At +10 points the strangles make ${signedUsd(pv(strg, 0.1), 0)} against ${signedUsd(pv(strad, 0.1), 0)}; at −10 points they lose ${usd(-pv(strg, -0.1), 0)} against ${usd(-pv(strad, -0.1), 0)}.`, alt: 'Two P&L lines against the volatility shift: a straight line for the straddles and a convex curve for the strangles that lies above it on both sides.', x: { min: -10, max: 10, fmt: 'num0', label: 'Shift in implied volatility (vol points)' }, y: { fmt: 'usd0', label: 'P&L', zero: true }, series: [{ name: 'Straddles (low volga)', tone: 'call', points: grid(-10, 10, 0.25).map((s) => [s, pv(strad, s / 100)]) }, { name: 'Strangles (high volga)', tone: 's4', points: grid(-10, 10, 0.25).map((s) => [s, pv(strg, s / 100)]) }] }
```

## Why the wings carry a vol-of-vol premium

Black-Scholes assumes volatility is constant. Implied volatility in fact moves every day, and the movement of volatility itself is called **vol of vol**. If an option's value is convex in volatility, the holder gains \(\tfrac12\,\text{volga}\,d\sigma^2\) from every vol move, up or down, the same way a gamma holder gains from stock moves. Sellers of wing options are short that convexity, and they charge for it the only way a quote can: with a higher implied volatility.

You can estimate the size. Suppose ACME's implied volatility moves about 1.5 points a day, up or down, and set aside stock moves. Each day the expected volga gain is \(\tfrac12\,\text{volga}\times(0.015)^2\). Add it up over the 30 days, with volga recomputed as expiration approaches, and divide by vega to express it in vol points.

:::example The vol-of-vol premium across December strikes
For one December 115 call contract the expected volga gain is {{ usd(p115.daily, 2) }} on the first day, against theta of {{ usd(-p115.theta, 2) }} a day. Over the whole life it adds up to {{ usd(p115.sum * 100) }} per contract, worth {{ num(p115.pts, 2) }} vol points of the option's vega. A seller who believes volatility will move like this needs the 115 call's implied volatility about {{ num(p115.pts, 1) }} points above the level a constant-vol model would use. For the at-the-money 100 call the same sum is {{ usd(p100.sum * 100) }}: no premium at all.
:::

```figure compare
{ caption: `Extra implied volatility justified by 1.5-point daily vol moves, by December strike: about ${num(pK[0].pts, 1)} points at the 85 put, ${num(pK[3].pts, 1)} at the money and ${num(pK[6].pts, 1)} at the 115 call. Volga alone draws a smile.`, alt: 'Bar chart by strike of the vol-of-vol premium in vol points: tall bars at the wings, near zero at the money.', series: [{ name: 'Vol-of-vol premium (vol points)', tone: 's4' }], groups: pK.map((p) => ({ label: `${p.K} ${p.K < 100 ? 'put' : 'call'}`, values: [p.pts] })), fmt: 'num', axisFmt: 'num' }
```

That is, to a first approximation, the curvature of the [[volatility smile]]: the market charging for volga. The slope of the smile, the [[volatility skew|skew]], comes from the spot–vol correlation acting through [vanna](#advanced-03-vanna). The vanna-volga method, standard on FX option desks, builds a first estimate of a wing's volatility exactly this way, from the at-the-money volatility plus the cost of its vanna and volga. Equity desks more often fit a parametric smile to the whole chain, as [The volatility surface](#advanced-04) does.

:::warning Short wings are short volga
Selling far out-of-the-money options for "small, steady premium" is short volga as well as short vega. On a quiet day the position looks small. When volatility jumps 10 points, its vega has grown on the way up, so the loss is larger than vega predicted, and the rise in vega is largest exactly when you would want to cut the position.
:::

## Veta: how vega decays

[[Veta]] is the change in vega as one day passes, \(\partial\,\text{vega}/\partial t\). Vega is proportional to \(\sqrt{T}\) times a density term, so it falls as expiration approaches, and it falls faster the closer expiration is.

:::derivation Veta
Use the log-derivative from [the building blocks](#advanced-03-greeks-as-derivatives). Take logs of vega:
\[ \ln \text{vega} = \ln S - qT + \ln n(d_1) + \tfrac12 \ln T . \]
Since \(\ln n(x) = -\tfrac12 x^2 - \tfrac12\ln 2\pi\), its derivative in \(T\) is \(-d_1\,\partial d_1/\partial T\). So
\[ \frac{\partial \ln \text{vega} }{\partial T} = -q - d_1\frac{\partial d_1}{\partial T} + \frac{1}{2T} , \]
with \(\partial d_1/\partial T = \dfrac{2(r-q)T - d_2\sigma\sqrt{T} }{2T\sigma\sqrt{T} }\) from Fact 3. Time passing lowers \(T\), so veta per year is minus this derivative times vega:
\[ \text{veta} = -\frac{\partial\,\text{vega} }{\partial T} = \text{vega}\left[q + d_1\frac{\partial d_1}{\partial T} - \frac{1}{2T}\right] . \]
Divide by 365 for veta per day (and use vega per vol point to get veta in the same units). At the money \(d_1\) is small, so the bracket is close to \(-1/(2T)\): an at-the-money option loses about \(1/(2T)\) of its vega per year, which is \(1/(2 \times \text{days left})\) of it per day.
:::

:::example Veta of the December and January 100 calls
The December 100 call (30 days) has vega {{ usd(gDec.vega, 4) }} per share. The formula gives veta {{ num(vDec, 5) }} per day; the library's {{ num(mDec.veta, 5) }}. The rule of thumb \(1/(2 \times 30)\) of vega is {{ num(gDec.vega / 60, 5) }}.

The January 100 call (58 days) has vega {{ usd(gJan.vega, 4) }} and veta {{ num(vJan, 5) }} per day (library: {{ num(mJan.veta, 5) }}). It has more vega but loses it more slowly.
:::

## Veta and calendar spreads

A long [[calendar spread]] (buy the January 100 call, sell the December 100 call) is long vega, because the longer option has more of it. Veta makes that vega change over time. The short December call loses vega faster than the long January call, so the spread's net vega *rises* as days pass, even with the stock and volatility unchanged.

```figure line
{ caption: `Vega per contract as days pass with ACME at $100 and volatility unchanged. The calendar's net vega grows from ${usd(cal0)} today to ${usd(cal20)} after 20 days, because the December call's vega decays faster than the January call's.`, alt: 'Three lines over days passed: the December vega falling steeply, the January vega falling slowly, and the calendar net vega rising.', x: { min: 0, max: 28, fmt: 'num0', label: 'Days passed' }, y: { fmt: 'usd0', label: 'Vega per contract', zero: true }, series: [{ name: 'Short December 100 call', tone: 'put', points: grid(0, 28, 0.5).map((d) => [d, vegaAfter(dec, d)]) }, { name: 'Long January 100 call', tone: 'call', points: grid(0, 28, 0.5).map((d) => [d, vegaAfter(jan, d)]) }, { name: 'Calendar net vega', tone: 's4', points: grid(0, 28, 0.5).map((d) => [d, vegaAfter(jan, d) - vegaAfter(dec, d)]) }] }
```

Per contract, the calendar's veta today is {{ signedUsd(calVeta, 3) }} of vega per day. Two practical consequences:

- **The vega you hedge on day 1 is not the vega you have on day 20.** A desk that set its vega limit with the calendar on day 1 is over it later without trading.
- **Front-month vega is not back-month vega.** Short-dated implied volatility typically moves more than long-dated volatility, so a calendar with zero net vega can still lose when the front month's volatility jumps. Desks bucket vega by expiry and weight it; [Volatility trading](#advanced-06) treats term-structure trades.

## Try it

Plot vega against the stock price for the December and January expirations, then move implied volatility. Near the strike the curves barely change; in the wings they rise with volatility. That is volga. Shorten the expirations and watch vega fall: that is veta.

```tool greeks-explorer
{ greek: 'vega', type: 'call', K: 100, iv: 0.30, dtes: [30, 58], x: 'spot' }
```

:::key
Volga, \(\text{vega}\cdot d_1d_2/\sigma\), is the convexity of an option's value in volatility: near zero at the money, positive in the wings. Long wing options gain \(\tfrac12\,\text{volga}\,d\sigma^2\) whichever way volatility moves, so sellers charge a vol-of-vol premium, and that premium is the curvature of the smile. Veta is vega's time decay; short-dated vega decays fastest, so a long calendar's vega grows as time passes.
:::

```quiz
- q: >-
    Two positions each have +$2,000 of vega and no other Greeks except that one has volga of +$150 of vega per vol point and the other zero. Implied volatility drops 6 points. Roughly how much better does the long-volga position do?
  choices:
    - >-
      About $450 better
    - >-
      About $2,700 better
    - >-
      About $900 better
    - >-
      Worse, because volga hurts when volatility falls
  answer: 1
  explain: >-
    The volga term is \(\tfrac12 \times 150 \times 6^2 = 2{,}700\) dollars, positive whatever the sign of the move, because \(d\sigma^2\) is positive. $900 is \(150 \times 6\), treating volga like vega; $450 is \(\tfrac12 \times 150 \times 6\), dropping the square. Volga does not hurt on a vol drop: the long-volga position's vega shrinks as volatility falls, so it loses less than vega predicted.
- q: >-
    Using the volga formula \(\text{vega}\cdot d_1 d_2/\sigma\), which option has the largest volga per unit of vega?
  choices:
    - >-
      The at-the-money option, where vega is largest
    - >-
      A far out-of-the-money option, where \(d_1\) and \(d_2\) are both large and have the same sign
    - >-
      Any option; volga per unit of vega is the same everywhere
  answer: 1
  explain: >-
    Volga divided by vega is \(d_1 d_2/\sigma\), which grows as the strike moves away from the money in either direction. At the money \(d_1\) and \(d_2\) are near zero with opposite signs, so volga is about zero even though vega is largest there.
- q: >-
    You are long one January 100 call and short one December 100 call, with ACME at $100. Ten days pass with nothing changed. What happened to the spread's vega?
  choices:
    - >-
      It fell, because both options lost vega
    - >-
      It rose, because the short December call lost vega faster than the long January call
    - >-
      It stayed the same, because the strikes are the same
  answer: 1
  explain: >-
    Both options lost vega, but veta is larger for the shorter-dated option, and you are short that one. Net vega went from {{ usd(cal0) }} to {{ usd(vegaAfter(jan, 10) - vegaAfter(dec, 10)) }} per spread. Looking only at each leg's vega falling misses that the spread is the difference of the two.
- q: >-
    Why would a market maker quote the December 115 call at a higher implied volatility than the at-the-money call, even with no view on direction?
  choices:
    - >-
      Because out-of-the-money options have more vega
    - >-
      Because selling it makes the market maker short volga, and implied volatility itself moves, so the seller expects to lose \(\tfrac12\,\text{volga}\,d\sigma^2\) over time
    - >-
      Because the 115 call has more theta
  answer: 1
  explain: >-
    The 115 call's value is convex in volatility, so its holder gains from vol moves in either direction; with vol moving about 1.5 points a day that is worth about {{ num(p115.pts, 1) }} vol points over its life, and the seller charges it. The 115 call has less vega and less theta than the at-the-money call, so neither explains a higher implied volatility.
```
