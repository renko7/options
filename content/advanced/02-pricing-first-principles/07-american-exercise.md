---
title: American exercise
summary: Price American options in a tree, prove that calls are exercised early only around dividends, find the American put's early exercise boundary, and measure what the early exercise right is worth.
builds_on: [advanced-02-discrete-dividends, advanced-02-binomial-trees, core-07-early-exercise]
---

```calc
const T = 30 / 365;
const sig = smileIV(ACME, 100, T);
// two-step American put on the December tree
const base2 = { S: 100, K: 100, T, r: RATE, q: ACME.q, sigma: sig, type: 'put', steps: 2, keepTree: true };
const eu2 = binomial.price({ ...base2, american: false });
const am2 = binomial.price({ ...base2, american: true });
const S2 = (i, j) => 100 * am2.u ** j * am2.d ** (i - j);
const disc2 = Math.exp(-RATE * am2.dt);
const contDown = disc2 * (am2.p * am2.tree[2][1] + (1 - am2.p) * am2.tree[2][0]);
const exDown = 100 - S2(1, 0);
const treePts = [[0, 100], [15, S2(1, 1)], [30, S2(2, 2)], [15, S2(1, 1)], [30, S2(2, 1)], [15, S2(1, 1)], [0, 100], [15, S2(1, 0)], [30, S2(2, 1)], [15, S2(1, 0)], [30, S2(2, 0)]];
// calls with no dividend: lower bound
const TL = 394 / 365;
const sigL = smileIV(ACME, 100, TL);
const lb = 100 * (1 - Math.exp(-RATE * TL));
const callGrid = Array.from({ length: 71 }, (_, i) => 70 + i);
const amNoDiv = binomial.price({ S: 100, K: 100, T: TL, r: RATE, q: 0, sigma: sigL, type: 'call', american: true, steps: 1000 }).price;
const euNoDiv = bs.price({ S: 100, K: 100, T: TL, r: RATE, q: 0, sigma: sigL, type: 'call' });
// calls around ACME's December dividend
const D = ACME.dividend;
const tDiv = ((Date.parse(ACME_EX_DIVIDEND) - Date.parse(TODAY)) / 864e5 - 0.5) / 365;
const PV = D * Math.exp(-RATE * tDiv);
const ks = [90, 95, 100, 105, 110];
const decCall = (K) => {
  const sigma = smileIV(ACME, K, T);
  const euro = bs.price({ S: 100 - PV, K, T, r: RATE, q: 0, sigma, type: 'call' });
  const amer = binomial.price({ S: 100, K, T, r: RATE, q: 0, sigma, type: 'call', american: true, steps: 800, dividends: [{ t: tDiv, amount: D }] }).price;
  return { K, euro, amer, prem: amer - euro };
};
const DC = Object.fromEntries(ks.map((k) => [k, decCall(k)]));
// critical ACME price at the close on Dec 9 (8.5 days to expiration after the ex-date open), by bisection
const tau = (30 - 21.5) / 365;
const crit = (K) => {
  const sigma = smileIV(ACME, K, 9 / 365);
  let lo = K, hi = 2 * K;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; const hold = bs.price({ S: m - D, K, T: tau, r: RATE, q: 0, sigma, type: 'call' }); if (hold > m - K) lo = m; else hi = m; }
  return lo;
};
const cr = Object.fromEntries([90, 95, 100, 105].map((k) => [k, crit(k)]));
const keep90 = bs.price({ S: 100 - D, K: 90, T: tau, r: RATE, q: 0, sigma: smileIV(ACME, 90, 9 / 365), type: 'put' }) + 90 * (1 - Math.exp(-RATE * tau));
// the American put: boundary and premium
const oP = { S: 100, K: 100, T: TL, r: RATE, q: ACME.q, sigma: sigL, type: 'put' };
const bnd = binomial.exerciseBoundary({ ...oP, steps: 1500 });
const bndPts = bnd.filter((_, i) => i % 10 === 0 || i === bnd.length - 1).map((b) => [(TL - b.t) * 365, b.S]);
const amP = (S, n = 400) => binomial.price({ ...oP, S, american: true, steps: n }).price;
let lo = 40, hi = 100;
for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (amP(m) - (100 - m) < 1e-7) lo = m; else hi = m; }
const sStar = lo;
lo = 40; hi = 100;
for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (bs.price({ ...oP, S: m }) - (100 - m) < 0) lo = m; else hi = m; }
const sCross = lo;
const putGrid = Array.from({ length: 31 }, (_, i) => 50 + i * 2);
const amCurve = putGrid.map((S) => [S, amP(S)]);
const euCurve = putGrid.map((S) => [S, bs.price({ ...oP, S })]);
const amAtm = binomial.price({ ...oP, american: true, steps: 1000 }).price;
const euAtm = bs.price(oP);
const bnd60 = bnd.reduce((best, b) => (Math.abs((TL - b.t) * 365 - 60) < Math.abs((TL - best.t) * 365 - 60) ? b : best), bnd[0]);
// fitting a European model to an American price
const s130 = smileIV(ACME, 130, TL);
const am130 = binomial.price({ S: 100, K: 130, T: TL, r: RATE, q: ACME.q, sigma: s130, type: 'put', american: true, steps: 800 }).price;
const ivEu130 = bs.impliedVol({ price: am130, S: 100, K: 130, T: TL, r: RATE, q: ACME.q, type: 'put' });
// quiz
const at70 = amP(70), eu70 = bs.price({ ...oP, S: 70 });
```

An American option adds one choice to a European one: at any moment, the holder may stop and take the intrinsic value. Owning a choice is never worth less than not owning it, so an American option is worth at least its European twin. The questions a desk needs answered are when the choice is used, what it is worth, and how to price it. A tree answers all three, and two short arguments explain the answers.

## The tree with a choice at every node

In a European tree each node is worth the discounted risk-neutral average of its two successors, the *continuation value*. An American tree compares that with exercising on the spot and keeps the larger:
\[ V = \max\Bigl(\underbrace{e^{-r\Delta t}\bigl[p V_u + (1-p) V_d\bigr]}_{\text{continuation} },\; \underbrace{\text{intrinsic value} }_{\text{exercise} }\Bigr) . \]
This is still replication: the writer of an American option must hold enough to cover the holder's best choice at every node, and the maximum is exactly that.

:::example The December 100 put on a two-step American tree
Use the two-step December tree from [Binomial trees](#advanced-02-binomial-trees). At expiration the put pays {{ usd(am2.tree[2][0]) }} at {{ usd(S2(2, 0)) }} and nothing at the other two nodes.

At the down node after 15 days (ACME at {{ usd(S2(1, 0)) }}), holding is worth
\[ {{ num(disc2, 6) }} \times \bigl({{ num(am2.p, 4) }} \times 0 + {{ num(1 - am2.p, 4) }} \times {{ num(am2.tree[2][0], 4) }}\bigr) = {{ num(contDown, 4) }}, \]
but exercising pays \(100 - {{ num(S2(1, 0), 4) }}\) = {{ num(exDown, 4) }}. Exercise wins. Rolling back with {{ num(exDown, 4) }} in place of {{ num(contDown, 4) }}, the American put is worth **{{ usd(am2.price, 4) }}** today, against {{ usd(eu2.price, 4) }} for the European put on the same tree.

Two steps exaggerate the effect, but the mechanism is the one every American pricer uses.
:::

```figure line
{ caption: `The two-step American put: at the down node (the darker dot), exercising pays ${usd(exDown)}, more than the ${usd(contDown)} that holding is worth, so the tree exercises there. That lifts the value today from ${usd(eu2.price)} (European) to ${usd(am2.price)}.`, alt: 'A two-step tree with put values at each node; the lower node after 15 days is marked as an exercise node.', x: { min: -5, max: 35, fmt: 'num0', label: 'Day' }, y: { fmt: 'usd0', label: 'ACME', min: 84, max: 118 }, series: [{ name: 'Tree', tone: 'muted', points: treePts }], dots: [{ x: 0, y: 100, label: usd(am2.price), tone: 'put' }, { x: 15, y: S2(1, 1), label: usd(am2.tree[1][1]), tone: 'put', below: false }, { x: 15, y: S2(1, 0), label: usd(am2.tree[1][0]), tone: 'warn', below: true }, { x: 30, y: S2(2, 2), label: usd(am2.tree[2][2]), tone: 'put', below: false }, { x: 30, y: S2(2, 0), label: usd(am2.tree[2][0]), tone: 'put', below: true }, { x: 30, y: S2(2, 1), label: usd(am2.tree[2][1]), tone: 'put', below: false, anchor: 'start' }], height: 270 }
```

## Calls: never early without a dividend

The first argument shows that for a call on a stock that pays nothing before expiration, the choice is worthless.

:::derivation An American call on a non-dividend stock is never exercised early
**Assumptions.** No dividends before expiration; \(r > 0\); no arbitrage. \(C_A\) and \(C_E\) are the American and European call prices with strike \(K\) and time \(T\) left, \(P_E\) the European put.

**Step 1: a lower bound for the European call.** Put-call parity with no dividend says \(C_E = P_E + S - K e^{-rT}\). A put is never worth less than zero, so
\[ C_E \ge S - K e^{-rT} . \]

**Step 2: compare with exercise.** With \(r > 0\) and \(T > 0\), \(K e^{-rT} < K\), so
\[ C_A \ge C_E \ge S - K e^{-rT} > S - K . \]
The first inequality holds because the American call has every right the European one has.

**Step 3: conclude.** The call is always worth strictly more alive than the \(S - K\) that exercise pays. Selling it beats exercising it, so a rational holder never exercises early, and the early exercise right adds nothing: \(C_A = C_E\).
:::

The inequality has a plain reading. Exercising a call early means paying the strike sooner, which gives up interest on \(K\), and throwing away the put-like protection inside the call (the \(P_E\) term). With no dividend to collect in exchange, there is nothing to gain.

:::example A year-long call with no dividend
Take a 394-day ACME 100 call priced with no dividend, at the LEAPS volatility of {{ pct(sigL, 1) }}. Black-Scholes gives {{ usd(euNoDiv, 4) }}; a 1,000-step tree that allows early exercise gives {{ usd(amNoDiv, 4) }}, the same price to within the tree's convergence error. Even at the money, the call is worth {{ usd(euNoDiv) }} against {{ usd(0) }} of intrinsic value, and the lower bound \(S - Ke^{-rT}\) alone is {{ usd(lb) }} above intrinsic.
:::

```figure line
{ caption: `A 394-day ACME 100 call with no dividend, against two lines: intrinsic value S − K, and the no-arbitrage floor S − K e^(−rT), which sits ${usd(lb)} higher. The call is above both at every price, so exercising early never pays.`, alt: 'Call value curve above a straight floor line, which is itself parallel to and above the intrinsic value line, for ACME prices from $70 to $140.', x: { min: 70, max: 140, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'usd0', label: 'Value per share', zero: true }, series: [{ name: 'Call value', tone: 'call', points: callGrid.map((S) => [S, bs.price({ S, K: 100, T: TL, r: RATE, q: 0, sigma: sigL, type: 'call' })]) }, { name: 'S − K e^(−rT)', tone: 's4', dash: true, points: callGrid.map((S) => [S, S - 100 * Math.exp(-RATE * TL)]) }, { name: 'Intrinsic S − K', tone: 'ink', dash: true, points: callGrid.map((S) => [S, Math.max(S - 100, 0)]) }] }
```

## Calls around a dividend

A cash dividend breaks Step 1. With a dividend \(D\) paid before expiration, parity becomes \(C_E = P_E + S - \text{PV}(D) - K e^{-rT}\), and the floor \(S - \text{PV}(D) - Ke^{-rT}\) can lie below \(S - K\) when the dividend is larger than the interest on the strike. Early exercise can then pay. The same argument applied between dividends shows *when*: between two ex-dates nothing is gained by exercising before the last moment, so the only candidate times are the close just before each ex-dividend date, and expiration itself. The decision rule at that close, derived in [the Core Lesson on early exercise](#core-07-early-exercise), is to exercise when the dividend exceeds what the call would keep after the drop: roughly the matching put plus the interest on the strike until expiration.

For each strike there is a critical ACME price at the Dec 9 close above which that rule says exercise. Find it by asking at what price holding through the ex-date (a call on \(S - D\) with {{ num(tau * 365, 1) }} days left) is worth exactly the \(S - K\) that exercise pays.

:::example Which December calls get exercised on Dec 9
At the close on Wednesday, Dec 9, exercise is optimal when ACME is above:

| December strike | Critical ACME price on Dec 9 |
|---|---|
| 90 | {{ usd(cr[90]) }} |
| 95 | {{ usd(cr[95]) }} |
| 100 | {{ usd(cr[100]) }} |
| 105 | {{ usd(cr[105]) }} |

If ACME is still at $100 that afternoon, the 90 calls should be exercised (after the drop they would keep only about {{ usd(keep90, 3) }} of extrinsic value, less than the $0.50 dividend), the 95s only barely, and the 100s and 105s not at all.
:::

```figure ladder
{ caption: `Critical ACME prices at the Dec 9 close for exercising December calls ahead of the $0.50 dividend. With ACME at $100, the 90 and 95 calls are past their thresholds (${usd(cr[90])} and ${usd(cr[95])}); the 100 call would need ACME above ${usd(cr[100])}.`, alt: 'A price line from $90 to $112 with the critical exercise prices for the 90, 95, 100 and 105 calls, and ACME at $100 marked.', min: 90, max: 112, fmt: 'usd', points: [{ x: cr[90], label: '90 call', tone: 'call' }, { x: cr[95], label: '95 call', tone: 'call' }, { x: 100, label: 'ACME', tone: 'ink', hideValue: true }, { x: cr[100], label: '100 call', tone: 'call' }, { x: cr[105], label: '105 call', tone: 'call' }] }
```

Seen from November 18, the right to exercise on Dec 9 is worth most for the deepest calls, because they are the ones most likely to be past their critical price by then.

```figure compare
{ caption: `Value of the early exercise right on the December calls, American minus escrowed European, in cents per share: ${num(DC[90].prem * 100, 1)} cents at the 90 strike, falling to ${num(DC[110].prem * 100, 1)} at 110.`, alt: 'Bars for December strikes 90 to 110 showing the early exercise premium falling as the strike rises.', series: [{ name: 'Early exercise premium', tone: 'call' }], groups: ks.map((k) => ({ label: `${k} call`, values: [DC[k].prem * 100] })), fmt: 'num', axisFmt: 'num0' }
```

The Course's chain prices ACME with a continuous yield. A continuous dividend is paid at every instant, so in that model a deep enough call can be worth exercising at any time; the same logic, spread thin. With ACME's 2% yield below the 4% rate, the threshold is far above any price ACME is likely to reach, which is one more reason the yield is a poor model for the timing of call exercise.

## Puts: the early exercise boundary

Puts are different. Exercising a put collects the strike now, and cash now earns interest; nothing like Step 1 protects the put.

:::derivation A deep in-the-money European put is worth less than intrinsic value
**Assumptions.** As before, with a continuous yield \(q\) and \(r > 0\).

**Step 1.** Parity gives \(P_E = C_E - S e^{-qT} + K e^{-rT}\).

**Step 2.** As \(S\) falls toward zero, the call becomes worthless, \(C_E \to 0\), and \(S e^{-qT} \to 0\), so \(P_E \to K e^{-rT}\).

**Step 3.** Exercise pays \(K - S \to K\). Since \(K e^{-rT} < K\), for small enough \(S\) the European put is worth less than its intrinsic value. An American put can be exercised at any time, so it is worth at least \(K - S\), strictly more than the European put at those prices: the right to exercise early has value, so there are prices at which using it is optimal. Deep enough in the money, waiting gains almost nothing, because the put is almost certain to finish in the money and pay \(K - S_T\) either way, while it costs the interest on \(K\); there the holder exercises.
:::

So for each time \(t\) there is a price \(S^*(t)\) below which exercising the American put is optimal and above which holding is. The curve \(S^*(t)\) is the put's [[early exercise boundary]]. It lies below the strike, and it rises toward the strike as expiration approaches (when \(r \ge q\), as for ACME), because with less time left there is less optionality to give up. On the boundary the put is worth exactly \(K - S^*\) (*value matching*), and its slope is exactly \(-1\), the slope of intrinsic value (*smooth pasting*): the put's value curve meets the exercise line tangentially, not at an angle.

```figure line
{ caption: `The early exercise boundary of a 394-day ACME 100 put. Below the line, exercise; above it, hold. With a year left the boundary is near ${usd(bnd[0].S, 0)}; with ${int((TL - bnd60.t) * 365)} days left it has risen to ${usd(bnd60.S, 0)}, and it approaches the $100 strike at expiration. The steps are the tree's grid of prices.`, alt: 'A rising curve of the critical stock price against days to expiration, from about $59 a year out to near $100 at expiration.', x: { min: 394, max: 0, fmt: 'num0', label: 'Days to expiration' }, y: { fmt: 'usd0', label: 'Critical ACME price S*' }, series: [{ name: 'Exercise boundary', tone: 'put', points: bndPts }] }
```

:::example Where the 394-day 100 put should be exercised
With {{ pct(sigL, 1) }} volatility, 4% rates and the 2% yield, the tree's boundary today is about **{{ usd(sStar) }}**: below that, the American put is worth exactly \(100 - S\) and the holder should exercise. The European put is worth less than intrinsic value at any price below {{ usd(sCross) }}, well above the boundary. Between the two, the European holder would wish to exercise but cannot, while the American holder still prefers to wait: the right to exercise later is itself worth something.

At the money the early exercise right is worth {{ usd(amAtm - euAtm, 4) }} a share: {{ usd(amAtm, 4) }} American against {{ usd(euAtm, 4) }} European.
:::

```figure line
{ caption: `The 394-day 100 put, American and European, against intrinsic value. The European put dips below intrinsic under ${usd(sCross)}; the American put never does, and touches the intrinsic line at the boundary, ${usd(sStar)}.`, alt: 'American put curve meeting the intrinsic value line tangentially near $59; European put curve crossing below intrinsic near $71.', x: { min: 50, max: 110, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'usd0', label: 'Value per share', zero: true }, series: [{ name: 'American put', tone: 'put', points: amCurve }, { name: 'European put', tone: 's3', dash: true, points: euCurve }, { name: 'Intrinsic K − S', tone: 'ink', dash: true, points: putGrid.map((S) => [S, Math.max(100 - S, 0)]) }], marks: [{ x: sStar, label: 'Boundary' }, { x: sCross, label: 'European < intrinsic' }] }
```

Dividends push the put boundary the other way from calls. A dividend ahead lowers the stock on the ex-date, which helps the put, so put holders rarely exercise just before an ex-date; they wait for the drop. That is why the Core Lesson's deep in-the-money put example is set on the morning after ACME goes ex-dividend.

## What the right is worth, and what it does to implied volatility

The early exercise premium, American minus European, is small for most listed options and large for a few: deep in-the-money puts with a long life and high rates, and in-the-money calls with a dividend shortly before expiration. Ignoring it is cheap at the money and expensive in the corners.

The bigger risk is in implied volatility. If you back out implied volatility from an American price with the European formula, the formula attributes the early exercise premium to volatility. The 394-day 130 put, priced as American at its {{ pct(s130, 2) }} smile volatility, is worth {{ usd(am130, 3) }}; the European formula needs {{ pct(ivEu130, 2) }} volatility to match that price, {{ num((ivEu130 - s130) * 100, 1) }} points too high. Desks therefore compute implied volatilities for American options with the tree (or a fast approximation to it), and calibrate their surfaces to those, so that the surface describes volatility and not exercise rights.

:::practice What desks run every day
American pricers on equity desks are trees or finite-difference solvers of the Black-Scholes PDE with an exercise check at each time step, usually with discrete dividends. Before each ex-date the desk runs an exercise report on every in-the-money call it is long, and an assignment forecast on every one it is short. Deep in-the-money puts get the same check against interest whenever rates are high.
:::

The pricer is European, which makes it useful for seeing where the American right matters. Set it to the 394-day 100 put and drag ACME down: below about {{ usd(sCross, 0) }} the price falls under intrinsic value, the region where an American holder would rather have the strike in cash.

```tool pricer
{ S: 100, K: 100, dte: 394, iv: sigL, r: RATE, q: ACME.q, type: 'put' }
```

:::key
An American tree takes the larger of continuation and exercise at every node. A call on a stock with no dividend before expiration is never exercised early, because \(C \ge S - Ke^{-rT} > S - K\); with a cash dividend, exercise can pay, but only at the close before an ex-date, when the dividend exceeds the call's remaining extrinsic value. A put has an early exercise boundary \(S^*(t)\) below the strike, rising to the strike at expiration; below it the put is worth exactly \(K - S\). Back out implied volatility for American options with an American model, or the exercise premium shows up as fake volatility.
:::

```quiz
- q: >-
    A colleague exercises an in-the-money ACME LEAPS call in January, with no dividend due before it expires, "to lock in the gain". What does the Derivation say?
  choices:
    - >-
      Fine if the call is deep in the money, because then it is worth only intrinsic value
    - >-
      It loses money: the call is worth at least \(S - Ke^{-rT}\), more than the \(S - K\) exercise pays; selling the call or hedging it locks in more
    - >-
      Fine, because exercise and sale give the same result for American options
  answer: 1
  explain: >-
    With no dividend ahead, \(C \ge S - Ke^{-rT} > S - K\): even a very deep call is worth at least intrinsic value plus the interest on the strike, {{ usd(lb) }} a share for a 394-day 100 call. Exercise captures only \(S - K\). Deep in the money narrows the gap, but never closes it while \(r > 0\).
- q: >-
    It is the close on Dec 9 and ACME is at $100, with the $0.50 dividend going ex tomorrow. Which December calls should a holder exercise?
  choices:
    - >-
      The 90 and 95 calls
    - >-
      All in-the-money calls, including the 100s if ACME ticks above $100
    - >-
      None; calls are never exercised early
  answer: 0
  explain: >-
    The critical prices are {{ usd(cr[90]) }} for the 90s and {{ usd(cr[95]) }} for the 95s, both below $100, so both should be exercised (the 95s by a small margin). The 100 call needs ACME above {{ usd(cr[100]) }}: just in the money is not enough, because its remaining extrinsic value after the drop is larger than the dividend. The "never early" rule holds only with no dividend ahead.
- q: >-
    The 394-day ACME 100 put has an exercise boundary of about {{ usd(sStar) }} today. ACME falls to $70. What should the holder do?
  choices:
    - >-
      Exercise, because the European put is now worth less than intrinsic value
    - >-
      Hold: $70 is above the boundary, so the American put ({{ usd(at70, 3) }}) is worth more than the $30 exercise pays
    - >-
      Exercise, because any in-the-money put should be exercised once rates are 4%
  answer: 1
  explain: >-
    Above the boundary, holding beats exercising: the tree values the put at {{ usd(at70, 3) }} against $30.00 of intrinsic value. The European put is indeed below intrinsic at $70 ({{ usd(eu70, 3) }}), but the American holder keeps the right to exercise later, which is worth more than exercising now. Rates matter, but they set where the boundary is, not that every in-the-money put goes.
- q: >-
    You back out a volatility from the 394-day 130 put's American price, {{ usd(am130, 2) }}, using the European Black-Scholes formula. What do you get?
  choices:
    - >-
      {{ pct(ivEu130, 1) }}, too high, because the formula reads the early exercise premium as volatility
    - >-
      {{ pct(s130, 1) }}, the true volatility, since implied volatility is model-free
    - >-
      Something below {{ pct(s130, 1) }}, because American options are cheaper to hedge
  answer: 0
  explain: >-
    The European formula has no exercise right, so the only way it can reach the American price is with more volatility: {{ pct(ivEu130, 1) }} against the {{ pct(s130, 1) }} used to price it. Implied volatility is defined through a model, and the wrong model gives the wrong number. American options are worth more than European ones, never less, so a lower reading is impossible.
```
