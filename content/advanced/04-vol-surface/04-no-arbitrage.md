---
title: What a surface may not do
summary: Derive the no-arbitrage conditions on a volatility surface (call prices falling and convex in strike, total variance rising with maturity), spot a quote or mark that breaks them, and build the trade that profits from it.
builds_on: [advanced-04-risk-neutral-density, advanced-04-building-the-surface, core-04-put-call-parity, core-11-butterflies, core-11-calendars-and-diagonals]
---

```calc
const S = ACME.spot, r = RATE, q = ACME.q, T1 = 30 / 365, T2 = 58 / 365;
const F1 = bs.forward({ S, T: T1, r, q });
const ch = chain(ACME, { dte: 30 });
const row = (K) => ch.rows.find((x) => x.strike === K);
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
// butterfly arbitrage on a bad 105 bid
const a100 = row(100).call.ask, a110 = row(110).call.ask;
const m100 = row(100).call.mid, m105 = row(105).call.mid, m110 = row(110).call.mid;
const chordMid = (m100 + m110) / 2;
const thr = (a100 + a110) / 2;
const bad = Math.ceil((thr + 0.05 - 1e-9) / 0.05) * 0.05;
const badIv = bs.impliedVol({ price: bad, S, K: 105, T: T1, r, q, type: 'call' });
const thrIv = bs.impliedVol({ price: thr, S, K: 105, T: T1, r, q, type: 'call' });
const credit = 2 * bad - a100 - a110;
const nFly = 50;
const flyLegs = [{ kind: 'call', qty: 1, strike: 100, premium: a100, dte: 30 }, { kind: 'call', qty: -2, strike: 105, premium: bad, dte: 30 }, { kind: 'call', qty: 1, strike: 110, premium: a110, dte: 30 }];
const flyMid = m100 - 2 * m105 + m110;
// calendar arbitrage on stale marks
const vDec = 0.46;
const K1 = 100, K2 = K1 * Math.exp((r - q) * (T2 - T1)), N2 = Math.exp(q * (T2 - T1));
const vJan = smileIV(ACME, K2, T2);
const wDec = vDec * vDec * T1, wJan = vJan * vJan * T2;
const vCrit = Math.sqrt(wJan / T1);
const P1 = bs.price({ S, K: K1, T: T1, r, q, sigma: vDec, type: 'put' });
const P2 = bs.price({ S, K: K2, T: T2, r, q, sigma: vJan, type: 'put' });
const calCredit = P1 - N2 * P2;
const P2s = bs.price({ S, K: 100, T: T2, r, q, sigma: smileIV(ACME, 100, T2), type: 'put' });
const calLegs = (janVol) => [{ kind: 'put', qty: -1, strike: K1, premium: P1, dte: 30, iv: vDec }, { kind: 'put', qty: N2, strike: K2, premium: P2, dte: 58, iv: janVol }];
const calPnl = (x, janVol) => payoff.pnlAt(calLegs(janVol), x, 30, { r, q });
const decShift = vDec - smileIV(ACME, 100, T1);
const kw = (dte, shift) => { const T = dte / 365, F = bs.forward({ S, T, r, q }); return grid(-0.3, 0.3, 0.01).map((k) => { const v = smileIV(ACME, F * Math.exp(k), T) + shift; return [k, v * v * T * 100]; }); };
// density formula check in (k, w) coordinates at k = -0.1
const wk = (k) => { const v = smileIV(ACME, F1 * Math.exp(k), T1); return v * v * T1; };
const k0 = -0.1, hk = 1e-3;
const w0 = wk(k0), wp = (wk(k0 + hk) - wk(k0 - hk)) / (2 * hk), wpp = (wk(k0 + hk) - 2 * w0 + wk(k0 - hk)) / (hk * hk);
const g0 = (1 - k0 * wp / (2 * w0)) ** 2 - (wp * wp / 4) * (1 / w0 + 0.25) + wpp / 2;
const dm0 = -k0 / Math.sqrt(w0) - Math.sqrt(w0) / 2;
const pK = g0 / Math.sqrt(2 * Math.PI * w0) * Math.exp(-dm0 * dm0 / 2) / (F1 * Math.exp(k0));
const Cs = (K) => bs.price({ S, K, T: T1, r, q, sigma: smileIV(ACME, K, T1), type: 'call' });
const K0 = F1 * Math.exp(k0);
const qBL = Math.exp(r * T1) * (Cs(K0 - 0.05) - 2 * Cs(K0) + Cs(K0 + 0.05)) / 0.0025;
```

A volatility surface is a set of prices, and prices can be wrong in a way that hands someone free money. A surface fitted carelessly, a stale mark left in a system after a big move, or one broker's fat-fingered quote can each create an [[arbitrage]]: a trade that costs nothing or pays you up front and can never lose. This Lesson derives the conditions that rule that out, shows what a violation looks like in volatility terms, and builds the trade that exploits each one, because the desk that does not check its own surface is the one that gets picked off.

There are two families of conditions. Across strikes, for one expiration, call prices must fall as the strike rises, but not too fast, and they must be convex. Across expirations, total variance at a fixed log-moneyness must not fall. Breaking the first is [[butterfly arbitrage]]; breaking the second is [[calendar arbitrage]].

## Conditions across strikes

All three strike conditions come from one principle: **if one portfolio pays at least as much as another in every outcome, it cannot cost less.** If it did, you would buy it, sell the other, pocket the difference today and owe nothing later.

:::derivation The three strike conditions
**Assumptions.** European calls on one expiration \( T \), strikes \( K_1 < K_2 < K_3 \), interest rate \( r \), no transaction costs.

**1. Monotone.** A [[vertical spread]] long the \( K_1 \) call and short the \( K_2 \) call pays \( (S_T - K_1)^+ - (S_T - K_2)^+ \). Below \( K_1 \) that is 0; between the strikes it is \( S_T - K_1 > 0 \); above \( K_2 \) it is \( K_2 - K_1 > 0 \). It is never negative, so its price is never negative:

\[ C(K_1) \ge C(K_2). \]

**2. Bounded slope.** The same spread never pays more than \( K_2 - K_1 \), and a sure payment of \( K_2 - K_1 \) at \( T \) is worth \( e^{-rT}(K_2 - K_1) \) today. So

\[ C(K_1) - C(K_2) \le e^{-rT}(K_2 - K_1). \]

**3. Convex.** Let \( \lambda = (K_3 - K_2)/(K_3 - K_1) \), so \( 0 < \lambda < 1 \) and \( K_2 = \lambda K_1 + (1 - \lambda) K_3 \). Hold \( \lambda \) calls at \( K_1 \), \( (1 - \lambda) \) calls at \( K_3 \), and short one call at \( K_2 \). The payoff of a call, \( (s - K)^+ \), is a convex function of \( K \) for each \( s \): the maximum of two straight lines, \( 0 \) and \( s - K \). For a convex function, the value at a weighted average of two points is at most the same weighted average of the values:

\[ (s - K_2)^+ \le \lambda (s - K_1)^+ + (1 - \lambda)(s - K_3)^+ \quad\text{for every } s. \]

So the portfolio's payoff is never negative, and neither is its price: \( C(K_2) \le \lambda C(K_1) + (1 - \lambda) C(K_3) \). With equally spaced strikes, \( \lambda = \tfrac12 \) and this says the [[butterfly spread]] \( C(K_1) - 2C(K_2) + C(K_3) \ge 0 \).

**In the limit.** Letting the strikes close in, the three conditions become \( \partial C/\partial K \le 0 \), \( \partial C/\partial K \ge -e^{-rT} \) and \( \partial^2 C/\partial K^2 \ge 0 \). By Breeden-Litzenberger (Lesson 3) these say exactly that \( \mathbb{Q}(S_T > K) \) lies between 0 and 1 and the density \( q(K) \) is never negative. A surface that passes them describes a genuine probability distribution.
:::

```figure line
{ caption: `What a December 100/105 call spread can pay: between $0 and $5 a share. So it must cost between $0 and ${usd(5 * Math.exp(-r * T1), 3)}, five dollars discounted; at the mids it costs ${usd(m100 - m105, 3)}.`, alt: 'Payoff of a 100/105 call spread at expiration against ACME price: zero below 100, rising to 5 at 105 and flat after, with dashed horizontal lines at 0 and 5.', x: { min: 90, max: 115, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd', label: 'Payoff per share', min: -0.5, max: 6 }, series: [{ name: 'Call spread payoff', tone: 'call', points: [[90, 0], [100, 0], [105, 5], [115, 5]] }, { name: 'Upper bound, the width', tone: 'muted', dash: true, points: [[90, 5], [115, 5]] }], marks: [{ x: 100, label: 'Long 100' }, { x: 105, label: 'Short 105' }] }
```

The same conditions hold for puts with the inequalities in the other direction for the first two (put prices *rise* with strike, by at most \( e^{-rT} \) per dollar) and the same convexity. ACME's options are American. Desks apply these conditions to European-equivalent prices and volatilities, which is what the surface holds, and each trade below is checked against early assignment as part of the example.

## A quote that breaks convexity

On the December chain, 30 days out, the 100, 105 and 110 calls have mids of {{ usd(m100, 3) }}, {{ usd(m105, 3) }} and {{ usd(m110, 3) }}. The butterfly costs {{ usd(flyMid, 3) }} at the mids: positive, as it must be. In price terms, convexity says the 105 call must sit on or below the straight line from the 100 call to the 110 call, which passes {{ usd(chordMid, 3) }} at 105.

:::example Butterfly arbitrage on a bad 105 bid
A voice broker calls: a customer will buy {{ int(2 * nFly) }} December 105 calls at {{ usd(bad) }}. The screen shows the 100 calls offered at {{ usd(a100) }} and the 110 calls at {{ usd(a110) }}.

The butterfly you could assemble costs \( a_{100} - 2\,b_{105} + a_{110} \) = {{ usd(a100) }} − 2 × {{ usd(bad) }} + {{ usd(a110) }} = {{ signedUsd(-credit) }} a share: you are *paid* {{ usd(credit) }} to own it. Sell all {{ int(2 * nFly) }} of the 105 calls to the broker and buy {{ int(nFly) }} 100 calls and {{ int(nFly) }} 110 calls on the screen. You collect {{ usd(credit * 100 * nFly) }} up front. At expiration the {{ int(nFly) }} butterflies pay a tent that is never negative and reaches $5 a share at $105. The worst case is keeping the {{ usd(credit * 100 * nFly) }}; the best is {{ usd((credit + 5) * 100 * nFly) }}.

That worst case assumes no early assignment: ACME options are American and the stock goes ex-dividend on {{ longDate(ACME_EX_DIVIDEND) }}, so if ACME rallies the short 105 calls can be assigned the night before and leave you short shares that owe the $0.50 dividend, a risk the same trade on puts (as in this Module's [Scenario](#advanced-04-scenario-marking-after-a-gap)) or on HBR, whose options are European, does not carry.

:::

```figure line
{ caption: `December call prices against strike. The mids (solid) fall and bend upward, as they must. The broker's ${usd(bad)} bid at 105 sits above the dashed line joining the 100 and 110 offers, ${usd(thr, 3)} at 105: the price curve is no longer convex there.`, alt: 'A falling, upward-bending line of call mids from strike 90 to 115, a dashed straight line from the 100 offer to the 110 offer, and a dot for the 105 bid lying above the dashed line.', x: { min: 90, max: 115, fmt: 'strike', label: 'December strike' }, y: { fmt: 'usd', label: 'Call price', min: 0 }, series: [{ name: 'Call mids', tone: 'call', points: [90, 95, 100, 105, 110, 115].map((K) => [K, row(K).call.mid]) }, { name: '100 offer to 110 offer', tone: 'muted', dash: true, points: [[100, a100], [110, a110]] }], dots: [{ x: 105, y: bad, label: `105 bid ${usd(bad)}`, tone: 'loss', anchor: 'start' }] }
```

```figure payoff
{ caption: `P&L at expiration of one butterfly built from the bad bid: never below ${usd(credit * 100)} a contract-set, up to ${usd((credit + 5) * 100)} at $105. For ${int(nFly)} sets the floor is ${usd(credit * 100 * nFly)}.`, alt: 'Payoff of a long 100/105/110 call butterfly entered for a credit: a flat profit outside 100 to 110, rising to a peak at 105, never below zero.', legs: flyLegs, range: [92, 118], spot: false, breakevens: false, marks: [{ x: 100, label: '100' }, { x: 105, label: '105' }, { x: 110, label: '110' }] }
```

In volatility terms, the {{ usd(bad) }} bid is {{ pct(badIv, 1) }} on a strike whose neighbours put it near {{ pct(row(105).call.iv, 1) }}. The arbitrage only appears once the bid crosses {{ usd(thr, 3) }}, the average of the two offers, which is {{ pct(thrIv, 1) }}: a kink smaller than that sits inside the bid-ask spread and cannot be traded. On a volatility plot, butterfly arbitrage looks like a spike: one strike far above the line through its neighbours.

```figure line
{ caption: `The December smile, with the broker's 105 bid at ${pct(badIv, 1)}. Any 105 bid above ${pct(thrIv, 1)} (dashed level) turns the 100/105/110 butterfly into a credit.`, alt: 'Implied volatility against strike from 90 to 115, a gently falling smile near 29 to 32 percent, with a single dot at 105 well above it and a dashed horizontal segment marking the arbitrage threshold.', x: { min: 90, max: 115, fmt: 'strike', label: 'December strike' }, y: { fmt: 'pct', label: 'Implied volatility', max: 0.37 }, series: [{ name: 'December smile', tone: 'call', points: [90, 95, 100, 105, 110, 115].map((K) => [K, row(K)[K < 100 ? 'put' : 'call'].iv]) }, { name: 'Arbitrage threshold at 105', tone: 'muted', dash: true, points: [[102, thrIv], [108, thrIv]] }], dots: [{ x: 105, y: badIv, label: `105 bid ${pct(badIv, 1)}`, tone: 'warn', anchor: 'end', below: false }] }
```

Two practical points. First, size: the trade is riskless only for the quantity you can actually fill on all three legs, so you lift the 100s and 110s on the screen before or as you sell to the broker. Second, early assignment: if a 105 call you sold is assigned before expiration, exercise a 100 call (buy at $100, deliver at $105); if both are, buy the second delivery for no more than $110, with the 110 call or in the market, which gives back at most the $5 the first pair made. Without a dividend, neither case can turn the floor negative. ACME's dividend can: it goes ex-dividend on {{ longDate(ACME_EX_DIVIDEND) }}, inside the December expiration, and an in-the-money call whose remaining time value is below the $0.50 dividend is exercised the day before. You learn of the assignment only on the ex-date, short stock that owes the dividend, which is more than the {{ usd(credit) }} credit. So the desk checks, before trading, how far ACME would have to rally for the 105 calls to be exercised for the dividend, and treats that as the trade's one remaining risk. The calendar trade below uses puts for the same reason.

Try it below. The legs are loaded at the prices in the example; move the stock and the days and the P&L never drops below the credit at expiration.

```tool position-builder
{ title: 'December 100/105/110 call butterfly, entered for a credit', legs: flyLegs, range: [90, 120], editable: true, showToday: true }
```

Desks check every slice for these conditions after each fit. In the coordinates of Lesson 1, the density condition has a closed form. Writing \( w(k) \) for total variance at log-moneyness \( k \) and primes for derivatives in \( k \), the density of the log-price is

\[ p(k) = \frac{g(k)}{\sqrt{2\pi w(k)} } \exp\!\left(-\tfrac12 d_2(k)^2\right), \qquad g(k) = \left(1 - \frac{k\,w'}{2w}\right)^2 - \frac{w'^2}{4}\left(\frac{1}{w} + \frac14\right) + \frac{w''}{2}, \]

with \( d_2(k) = -k/\sqrt{w} - \sqrt{w}/2 \) as in Lesson 1. It comes from differentiating Lesson 1's normalized call price twice in \( K \) and collecting terms; the algebra is long but has no new ideas, so it is stated here. Everything except \( g \) is positive, so **a slice is free of butterfly arbitrage exactly when \( g(k) \ge 0 \) for every \( k \)**, provided call prices also fall to zero as the strike goes to infinity (\( d_1(k) \to -\infty \) as \( k \to \infty \)), which any right wing with slope below 2 in the bound below guarantees. For ACME's December slice at \( k \) = {{ num(k0, 2) }}, \( g \) = {{ num(g0, 4) }}, and the formula gives a density of {{ num(pK, 6) }} per dollar at the strike {{ usd(K0, 2) }}; a butterfly on the smooth surface gives {{ num(qBL, 6) }}. The SVI density check in the next Lesson evaluates exactly this \( g \).

One more condition limits the wings. As \( |k| \) grows, total variance can grow at most linearly, with slope no more than 2 (Roger Lee's moment formula). A smile whose wings curve upward forever eventually breaks the strike conditions above: far enough out, it makes out-of-the-money options so expensive that call prices stop falling with strike on the right, and put prices stop being convex on the left. This is why surface models use smiles with straight-line wings.

## Conditions across expirations

The second family compares expirations. The intuition from Lesson 1 is that total variance accumulates: it cannot be less for a longer horizon than for a shorter one. The precise statement compares options at the same log-moneyness, not the same strike, and the trade that enforces it is a ratio [[calendar spread]].

:::derivation Total variance cannot fall with maturity
**Assumptions.** European puts; constant \( r \) and \( q \); two expirations \( T_1 < T_2 \) with forwards \( F_i = S e^{(r-q)T_i} \); write \( \tau = T_2 - T_1 \). Fix a log-moneyness \( k \) and set \( K_1 = F_1 e^{k} \) and \( K_2 = F_2 e^{k} \), so \( K_2 = K_1 e^{(r-q)\tau} \).

**Step 1: the trade.** Sell one \( T_1 \) put at \( K_1 \). Buy \( n = e^{q\tau} \) puts expiring at \( T_2 \) with strike \( K_2 \).

**Step 2: value at \( T_1 \).** The short put costs \( (K_1 - S_{T_1})^+ \). The long puts still have \( \tau \) to run. A European put is worth at least zero and, by put-call parity with a call worth at least zero, at least \( K_2 e^{-r\tau} - S_{T_1} e^{-q\tau} \). Multiply that lower bound by \( n = e^{q\tau} \):

\[ e^{q\tau}\left(K_1 e^{(r-q)\tau} e^{-r\tau} - S_{T_1} e^{-q\tau}\right) = K_1 - S_{T_1}. \]

So the long puts are worth at least \( \max(0, K_1 - S_{T_1}) = (K_1 - S_{T_1})^+ \): at least what the short put costs, in every outcome. The position can never lose at \( T_1 \), so its price today is not negative: \( n\,P(T_2, K_2) \ge P(T_1, K_1) \).

**Step 3: translate into total variance.** Lesson 1 showed that a price divided by \( e^{-rT}F \) depends only on \( k \) and \( w \); for a put it is \( p(k, w) = e^{k} N(-d_2) - N(-d_1) \). Since \( e^{-rT_i}F_i = S e^{-qT_i} \), the inequality reads \( e^{q\tau} S e^{-qT_2}\, p(k, w_2) \ge S e^{-qT_1}\, p(k, w_1) \). The exponentials cancel (\( q\tau - qT_2 = -qT_1 \)), leaving

\[ p(k, w_2) \ge p(k, w_1). \]

**Step 4: use vega.** \( p \) increases with \( w \) (more variance, more option value: vega is positive), so the last line holds if and only if

\[ w(k, T_2) \ge w(k, T_1). \]

Total implied variance at a fixed log-moneyness must be non-decreasing in maturity. On a plot of \( w \) against \( k \), slices may touch but never cross.
:::

The ratio \( e^{q\tau} \) and the strike shift \( e^{(r-q)\tau} \) are small corrections; between December and January both are {{ num(N2, 5) }}, the same number only because ACME's \( r - q \) happens to equal its \( q \). In practice the same-strike calendar spread does nearly the same job, but the condition a surface must pass is the one on \( w \).

:::example Calendar arbitrage on stale marks
After a sharp move, a trader re-marks ACME's December smile up by {{ num(decShift * 100, 1) }} points, to {{ pct(vDec, 1) }} at the 100 strike, and leaves January where it was, {{ pct(vJan, 2) }} at the forward-matched strike {{ usd(K2, 2) }}. Total variance: December {{ num(wDec, 5) }}, January {{ num(wJan, 5) }}. December's is larger: a calendar violation. December would have to be below {{ pct(vCrit, 1) }} for these two marks to be consistent.

The trade from the Derivation, at the desk's own marks: sell one December 100 put at {{ usd(P1, 3) }} and buy {{ num(N2, 4) }} January {{ num(K2, 2) }} puts at {{ usd(P2, 3) }}. Net credit {{ usd(calCredit, 3) }} a share, {{ usd(calCredit * 100) }} per contract. At December expiration the January puts are worth at least the December put's payoff wherever ACME is, so the position is worth at least the credit. A counterparty who sees these marks (a client asking for prices on both expirations, or another desk) takes that credit from you. With listed strikes the plain same-strike calendar, short the December 100 put and long the January 100 put, would collect {{ usd((P1 - P2s) * 100) }} per contract at the same marks.
:::

```figure line
{ caption: `Total variance against log-moneyness for the re-marked December slice and the stale January slice. December now lies above January across the whole range (at the forward, ${num(wDec * 100, 2)} against ${num(wJan * 100, 2)}), which no arbitrage-free surface allows.`, alt: 'Two curves of total variance times 100 against log-moneyness from minus 0.3 to plus 0.3; the shorter-dated December curve lies above the longer-dated January curve everywhere.', x: { min: -0.3, max: 0.3, fmt: 'num', label: 'Log-moneyness k' }, y: { fmt: 'num', label: 'Total variance w × 100' }, series: [{ name: `December, re-marked +${num(decShift * 100, 0)} pts`, tone: 'warn', points: kw(30, decShift) }, { name: 'January, stale', tone: 's4', points: kw(58, 0) }, { name: 'December, before', tone: 'muted', dash: true, points: kw(30, 0) }], marks: [{ x: 0, label: 'Forward' }] }
```

```figure line
{ caption: `P&L at December expiration of the calendar trade, per contract: never below the ${usd(calCredit * 100)} credit, whether January's volatility stays at ${pct(vJan, 0)} or collapses to 10%.`, alt: 'Two P&L curves against ACME price from 60 to 140 at December expiration, both flat at the credit far from 100 and peaking near 100; the low-volatility curve is lower but never below the credit.', x: { min: 60, max: 140, fmt: 'strike', label: 'ACME price at December expiration' }, y: { fmt: 'usd0', label: 'P&L per contract', zero: true }, series: [{ name: `January at ${pct(vJan, 0)}`, tone: 'accent', points: grid(60, 140, 0.5).map((x) => [x, calPnl(x, vJan)]) }, { name: 'January at 10%', tone: 's4', dash: true, points: grid(60, 140, 0.5).map((x) => [x, calPnl(x, 0.10)]) }], marks: [{ x: 100, label: 'Strike $100' }] }
```

Using puts matters for ACME. If the short December put is assigned early, you are long stock bought at $100 and you can exercise a January put to sell it at {{ usd(K2, 2) }}, which is never worse. With calls, early assignment before the {{ longDate(ACME_EX_DIVIDEND) }} ex-dividend date would leave you short stock and owing the dividend, which could exceed the arbitrage credit.

:::warning A violation is usually your own mistake
Real markets rarely show tradable arbitrage for long; someone takes it within seconds. Where violations live is inside a desk's own systems: a smile refitted to a noisy quote, one expiration re-marked after news while its neighbour is left stale, an extrapolated wing that curves up too fast. Each will be priced to a client or used to mark positions before anyone notices. Run the butterfly check on every slice and the calendar check on every pair of neighbouring slices after every refit, and treat a failure as a bug to fix, not a trade to celebrate.
:::

:::key
Across strikes, call prices must fall with strike, by no more than \( e^{-rT} \) per dollar, and be convex; equivalently every butterfly has a non-negative price and the implied density is never negative. Across expirations, total implied variance at a fixed log-moneyness must not fall. Each violation has a trade that is paid up front and cannot lose: a butterfly bought for a credit, or a ratio calendar sold for a credit.
:::

```quiz
- q: >-
    December ACME calls are offered at {{ usd(a100) }} (100 strike) and {{ usd(a110) }} (110 strike). Above what bid for the December 105 call does a riskless butterfly appear?
  choices:
    - >-
      {{ usd(thr, 3) }}, the average of the two offers
    - >-
      {{ usd(m105, 3) }}, the 105 call's current mid
    - >-
      {{ usd(a100 - a110, 2) }}, the difference between the two offers
  answer: 0
  explain: >-
    Buying one 100 and one 110 call and selling two 105s costs \( a_{100} + a_{110} - 2b_{105} \), which turns into a credit once the 105 bid exceeds ({{ usd(a100) }} + {{ usd(a110) }})/2 = {{ usd(thr, 3) }}. The mid, {{ usd(m105, 3) }}, is where the 105 fairly trades, so a bid near it is just a good price, not an arbitrage. The difference of the offers is the cost of a call spread, which bounds the price gap between the 100 and 110 calls, not the 105 call.
- q: >-
    Your desk marks a 30-day slice at 40% and a 58-day slice at 29% at the forward. Is there calendar arbitrage?
  choices:
    - >-
      No: the longer expiration only needs a lower volatility than the shorter one
    - >-
      Yes: total variance is {{ num(0.4 * 0.4 * 30 / 365, 5) }} at 30 days and {{ num(0.29 * 0.29 * 58 / 365, 5) }} at 58 days, so it falls with maturity
    - >-
      No: total variance is {{ num(0.4 * 0.4 * 30 / 365, 5) }} at 30 days and {{ num(0.29 * 0.29 * 58 / 365, 5) }} at 58 days, so it rises with maturity
  answer: 2
  explain: >-
    Compare total variance, not volatility: 0.40² × 30/365 = {{ num(0.4 * 0.4 * 30 / 365, 5) }} and 0.29² × 58/365 = {{ num(0.29 * 0.29 * 58 / 365, 5) }}. The longer slice has more total variance, so the marks pass, even though the volatility falls by {{ num((0.40 - 0.29) * 100, 0) }} points. An inverted term structure is allowed; what is ruled out is total variance falling. The forward volatility between the two is \( \sqrt{(w_2 - w_1)/(T_2 - T_1)} \) = {{ pct(Math.sqrt((0.29 * 0.29 * 58 / 365 - 0.4 * 0.4 * 30 / 365) / (28 / 365)), 1) }}, low but real.
- q: >-
    In the calendar-arbitrage trade, why buy \( e^{q\tau} \) long-dated puts at strike \( K_1 e^{(r-q)\tau} \) instead of one put at \( K_1 \)?
  choices:
    - >-
      To make the long puts' guaranteed minimum value at the first expiration exactly equal the short put's payoff in every outcome
    - >-
      To collect more premium
    - >-
      Because listed strikes are spaced that way
  answer: 0
  explain: >-
    At \( T_1 \) the long puts are worth at least \( n(K_2 e^{-r\tau} - S e^{-q\tau}) \). With \( n = e^{q\tau} \) and \( K_2 = K_1 e^{(r-q)\tau} \) this is exactly \( K_1 - S \), the short put's payoff when it is in the money, so the long puts' floor covers the short put in every outcome. The adjustment buys slightly more puts at a slightly higher strike, which costs a little more premium, not less. Listed strikes are fixed $5 apart and do not follow the forward.
- q: >-
    A fitted 30-day slice shows a negative value of \( g(k) \) near \( k = -0.6 \), far below any quoted strike. What should the desk do?
  choices:
    - >-
      Nothing: no options trade there
    - >-
      Fix the fit: the slice implies a negative density there, so some butterfly priced off it has a negative value, and the surface will price far out-of-the-money options and anything that depends on the tail wrongly
    - >-
      Sell the butterfly at that strike to clients, since the market is wrong
  answer: 1
  explain: >-
    \( g(k) < 0 \) means negative density, so a butterfly priced from the desk's own surface at that strike has a negative price. Even if nothing is quoted there today, the surface is used to quote odd strikes to clients and to price tail-sensitive products, so the error will reach a price. "No options trade there" is the tempting reasoning, and it is how bad wings survive until someone asks for a quote. The mispricing is the desk's, not the market's, so it is not a trading opportunity.
```
