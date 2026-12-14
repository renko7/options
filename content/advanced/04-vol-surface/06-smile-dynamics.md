---
title: Smile dynamics and local volatility
summary: Predict how a smile moves when the stock moves under sticky-strike, sticky-delta and local-volatility rules, compute the different deltas each implies, and see what choosing the wrong one costs a hedged position.
builds_on: [advanced-04-reading-the-surface, advanced-04-no-arbitrage, advanced-03-vanna, advanced-05, core-05-delta]
---

```calc
const r = RATE, q = ACME.q, T = 30 / 365, T1 = 29 / 365;
const S0 = 100, S1 = 95, dS = S1 - S0, K = 100;
const slopeK = smileIV(ACME, 100.5, T) - smileIV(ACME, 99.5, T); // dσ/dK per $1 at the money
// the three rules: vol for strike Kx when spot is Sx, t years left
const ss = (Kx, Sx, t) => smileIV(ACME, Kx, t);
const sm = (Kx, Sx, t) => smileIV({ ...ACME, spot: Sx }, Kx, t);
const lv = (Kx, Sx, t) => smileIV(ACME, Kx, t) + slopeK * (Sx - S0);
const rules = [['Sticky strike', ss, 'call'], ['Sticky delta', sm, 's3'], ['Local-vol rule', lv, 'put']];
const price = (Sx, t, f) => bs.price({ S: Sx, K, T: t, r, q, sigma: f(K, Sx, t), type: 'call' });
const g0 = bs.greeks({ S: S0, K, T, r, q, sigma: smileIV(ACME, K, T), type: 'call' });
const vegaA = g0.annual.vega;
const dSS = g0.delta, dSM = g0.delta + vegaA * (-(K / S0) * slopeK), dLV = g0.delta + vegaA * slopeK;
const fd = (f) => price(S0 + 0.5, T, f) - price(S0 - 0.5, T, f);
const nC = 10;
const hedged = (f, m, delta = dSS) => (price(S0 + m, T1, f) - g0.price - delta * m) * 100 * nC;
const unhedged = (f, m) => (price(S0 + m, T1, f) - g0.price) * 100 * nC;
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
// local volatility from the surface (Gatheral form), December
const F = bs.forward({ S: S0, T, r, q });
const wkt = (k, t) => { const Ft = bs.forward({ S: S0, T: t, r, q }); const v = smileIV(ACME, Ft * Math.exp(k), t); return v * v * t; };
const locVol = (k) => {
  const h = 1e-3, dt = 1 / 365, w = wkt(k, T);
  const wT = (wkt(k, T + dt) - wkt(k, T - dt)) / (2 * dt);
  const w1 = (wkt(k + h, T) - wkt(k - h, T)) / (2 * h), w2 = (wkt(k + h, T) - 2 * w + wkt(k - h, T)) / (h * h);
  const g = (1 - k * w1 / (2 * w)) ** 2 - (w1 * w1 / 4) * (1 / w + 0.25) + w2 / 2;
  return Math.sqrt(wT / g);
};
const impVol = (k) => Math.sqrt(wkt(k, T) / T);
const Kof = (k) => F * Math.exp(k);
```

Every hedge a desk puts on rests on a forecast it may not know it is making: what the smile will do when the stock moves. A delta is the change in an option's value for a $1 move in the stock, and that change includes whatever happens to the option's implied volatility along the way. If ACME falls $5 and the December 100 call's volatility rises, falls or stays put, the call's price changes by different amounts, so it had a different delta. The way a smile moves with spot is called [[smile dynamics]]. This Lesson sets out the three standard assumptions, computes the delta and P&L each implies, and introduces the model that ties smile dynamics to the surface itself: local volatility.

## Three rules for a moving smile

Take ACME's December smile today, with ACME at $100, and suppose ACME opens tomorrow at $95. Nothing else has happened. What should each strike's volatility be?

- **[[Sticky strike]].** Each strike keeps its own volatility. The 100 strike stays at {{ pct(ss(100, S1, T1), 2) }}. The at-the-money strike is now 95, which already carried {{ pct(ss(95, S1, T1), 2) }}, so at-the-money volatility *rises* by sliding down the existing skew.
- **[[Sticky delta]]** (also called sticky moneyness). Volatility belongs to moneyness, \( K/S \), not to the strike, so the whole smile slides sideways with the stock. At-the-money volatility stays at {{ pct(sm(95, S1, T1), 2) }}; the 100 strike, now 5% out of the money, drops to {{ pct(sm(100, S1, T1), 2) }}. For one expiration a fixed delta is a fixed moneyness, which is where the name comes from.
- **The local-volatility rule.** The model introduced at the end of this Lesson implies that, to first order, every strike's volatility moves by the skew slope times the move in spot: \( \Delta\sigma(K) \approx (\partial\sigma/\partial K)\,\Delta S \). With a slope of {{ num(slopeK * 100, 3) }} vol points per dollar, a $5 fall lifts every strike by {{ num(slopeK * dS * 100, 2) }} points: the 100 strike to {{ pct(lv(100, S1, T1), 2) }} and the new at-the-money strike to {{ pct(lv(95, S1, T1), 2) }}.

```figure line
{ caption: `ACME's December smile before (sticky strike leaves it exactly here) and after a fall to $95 under the other two rules. At the 100 strike: ${pct(ss(100, S1, T1), 1)} under sticky strike, ${pct(sm(100, S1, T1), 1)} under sticky delta, ${pct(lv(100, S1, T1), 1)} under the local-vol rule.`, alt: 'Three implied volatility curves against strike from 80 to 120: the sticky-strike curve is today\'s smile, the sticky-delta curve is the same shape shifted five dollars left, the local-vol curve is today\'s smile shifted up by about one point.', x: { min: 80, max: 120, fmt: 'strike', label: 'December strike' }, y: { fmt: 'pct', label: 'Implied volatility' }, series: rules.map(([n, f, t]) => ({ name: n, tone: t, dash: n === 'Sticky delta', points: grid(80, 120, 0.5).map((Kx) => [Kx, f(Kx, S1, T1)]) })), marks: [{ x: 95, label: 'ACME $95' }, { x: 100, label: 'Strike 100' }] }
```

The three rules disagree most about at-the-money volatility, the number every trader watches:

```figure compare
{ caption: `At-the-money volatility the morning after ACME falls from $100 to $95: unchanged at ${pct(sm(95, S1, T1), 1)} under sticky delta, up ${num((ss(95, S1, T1) - ss(100, S0, T1)) * 100, 1)} points under sticky strike, up ${num((lv(95, S1, T1) - ss(100, S0, T1)) * 100, 1)} under the local-vol rule.`, alt: 'Bar chart of the change in at-the-money implied volatility under three rules after the fall: zero for sticky delta, about one point for sticky strike, about two points for the local-vol rule.', series: [{ name: 'Change in ATM implied volatility (points)', tone: 'accent' }], groups: [{ label: 'Sticky delta', values: [(sm(95, S1, T1) - ss(100, S0, T1)) * 100] }, { label: 'Sticky strike', values: [(ss(95, S1, T1) - ss(100, S0, T1)) * 100] }, { label: 'Local-vol rule', values: [(lv(95, S1, T1) - ss(100, S0, T1)) * 100] }], fmt: 'num', axisFmt: 'num', xLabel: 'Change in at-the-money volatility, vol points' }
```

Under the local-vol rule the at-the-money volatility rises about twice as much as under sticky strike. That "twice the skew" result is the signature of local volatility, and the last section explains where it comes from.

## The delta each rule implies

:::derivation Smile-adjusted delta
**Setup.** Price the call with Black-Scholes at the volatility the smile assigns to its strike, and let that volatility depend on spot: \( C(S) = C_{BS}\big(S, K, T, \sigma(K; S)\big) \).

**Step 1: chain rule.** Differentiating in \( S \), with \( \Delta_{BS} = \partial C_{BS}/\partial S \) and \( \mathcal{V} = \partial C_{BS}/\partial\sigma \) the vega per 1.00 of volatility:

\[ \frac{dC}{dS} = \Delta_{BS} + \mathcal{V}\,\frac{\partial \sigma}{\partial S}. \]

Everything depends on \( \partial\sigma/\partial S \), the rule for how the smile moves.

**Step 2: sticky strike.** \( \sigma \) depends on \( K \) alone, so \( \partial\sigma/\partial S = 0 \) and the delta is the plain Black-Scholes delta.

**Step 3: sticky delta.** \( \sigma = f(K/S) \) for some function \( f \). Then \( \partial\sigma/\partial K = f'(K/S)/S \) and \( \partial\sigma/\partial S = -f'(K/S)\,K/S^2 \). Eliminating \( f' \):

\[ \frac{\partial \sigma}{\partial S} = -\frac{K}{S}\,\frac{\partial \sigma}{\partial K}, \qquad \Delta_{SD} = \Delta_{BS} - \mathcal{V}\,\frac{K}{S}\,\frac{\partial \sigma}{\partial K}. \]

With a downward skew (\( \partial\sigma/\partial K < 0 \)) the correction is positive: the stock rising carries each strike toward lower moneyness, which is higher on the smile.

**Step 4: the local-vol rule.** \( \Delta\sigma(K) \approx (\partial\sigma/\partial K)\,\Delta S \), so \( \partial\sigma/\partial S \approx \partial\sigma/\partial K \) and

\[ \Delta_{LV} \approx \Delta_{BS} + \mathcal{V}\,\frac{\partial \sigma}{\partial K}. \]

With a downward skew this correction is negative, the opposite sign from sticky delta.
:::

:::example Three deltas for the December 100 call
With ACME at $100, the December 100 call has \( \Delta_{BS} \) = {{ num(dSS, 4) }} and \( \mathcal{V} \) = {{ num(vegaA, 2) }} (per 1.00 of volatility, so {{ num(vegaA / 100, 4) }} per point). The smile's slope at 100 is {{ num(slopeK, 5) }} per dollar.

- Sticky strike: {{ num(dSS, 4) }}.
- Sticky delta: {{ num(dSS, 4) }} − {{ num(vegaA, 2) }} × (100/100) × ({{ num(slopeK, 5) }}) = **{{ num(dSM, 4) }}**.
- Local-vol rule: {{ num(dSS, 4) }} + {{ num(vegaA, 2) }} × ({{ num(slopeK, 5) }}) = **{{ num(dLV, 4) }}**.

Check by brute force: reprice the call at $100.50 and $99.50 with each rule's volatilities and divide the difference by $1. The results are {{ num(fd(ss), 4) }}, {{ num(fd(sm), 4) }} and {{ num(fd(lv), 4) }}. For {{ int(nC) }} contracts, the hedges differ by {{ int((dSM - dLV) * 100 * nC) }} shares between the two extremes.
:::

```figure compare
{ caption: `Delta of one December 100 call under each rule, as shares per contract above or below the Black-Scholes ${num(dSS * 100, 1)}: ${signed((dLV - dSS) * 100, 1)} under the local-vol rule, ${signed((dSM - dSS) * 100, 1)} under sticky delta. Same option, same surface; the difference is the forecast of how the smile moves.`, alt: 'Bar chart of the hedge difference in shares per contract: negative for the local-vol rule, zero for sticky strike, positive for sticky delta.', series: [{ name: 'Hedge relative to Black-Scholes', tone: 'call' }], groups: [{ label: 'Local-vol rule', values: [(dLV - dSS) * 100] }, { label: 'Sticky strike', values: [0] }, { label: 'Sticky delta', values: [(dSM - dSS) * 100] }], fmt: 'num', axisFmt: 'num', xLabel: 'Shares per contract above or below the Black-Scholes hedge' }
```

The correction term is vega times a slope, and it is the same mechanism as [vanna](#advanced-03-vanna): delta depends on volatility, so if volatility moves with spot, delta does too. For a short-dated at-the-money option the correction is a few percent of delta. For a large book of long-dated options, where vega is large, it is thousands of shares.

## What the wrong rule costs

Suppose you buy {{ int(nC) }} December 100 calls and hedge them with the Black-Scholes delta, selling {{ int(dSS * 100 * nC) }} shares, which is the right hedge if the smile is sticky strike. The next morning ACME has moved. Your P&L depends on which rule the market actually followed:

| ACME tomorrow | {{ [-10, -5, 5, 10].map((m) => usd(S0 + m, 0)).join(' | ') }} |
|---|---|---|---|---|
{{ rules.map(([n, f]) => `| ${n} | ${[-10, -5, 5, 10].map((m) => signedUsd(hedged(f, m), 0)).join(' | ')} |`).join('\n') }}

Every row is positive: a hedged long call gains from a move of either size, which is its gamma (see [Delta hedging and gamma scalping](#advanced-05)). But the rows differ in a pattern. If the market is sticky delta, you gain more on the way up and less on the way down than you expected; if it follows the local-vol rule, the reverse. The gap is the delta you did not hedge: for the $5 fall under the local-vol rule, ({{ num(dLV, 4) }} − {{ num(dSS, 4) }}) × (−5) × {{ int(100 * nC) }} = {{ signedUsd((dLV - dSS) * -5 * 100 * nC, 0) }}, close to the {{ signedUsd(hedged(lv, -5) - hedged(ss, -5), 0) }} difference in the table.

```figure compare
{ caption: `P&L of ${int(nC)} long December 100 calls hedged with the Black-Scholes delta, one day later. A $5 fall earns ${signedUsd(hedged(sm, -5), 0)} if the smile is sticky delta and ${signedUsd(hedged(lv, -5), 0)} under the local-vol rule; a $5 rise reverses the order.`, alt: 'Grouped bars for a five-dollar fall and a five-dollar rise, each with three bars for the three rules; all positive, with the local-vol bar tallest on the fall and the sticky-delta bar tallest on the rise.', series: rules.map(([n, f, t]) => ({ name: n, tone: t })), groups: [-5, 5].map((m) => ({ label: `ACME ${usd(S0 + m, 0)} tomorrow`, values: rules.map(([n, f]) => hedged(f, m)) })), fmt: 'signed', axisFmt: 'usd0' }
```

A few hundred dollars on ten contracts looks small. It is a directional position the trader never chose, it scales with vega, and it is always on: a desk long a large amount of long-dated vega and hedged with the wrong delta runs a hidden stock position equal to vega times skew slope. The table also shows why the choice is not academic for a delta-hedger: hedging with each rule's own delta flattens the asymmetry, but only if that rule is the one the market follows.

Move the volatility slider below between {{ pct(sm(100, S1, T1), 1) }} and {{ pct(lv(100, S1, T1), 1) }} with ACME at $95 and 29 days left: that range is the December 100 call's value tomorrow across the three rules.

```tool pricer
{ S: 95, K: 100, dte: 29, iv: ss(100, S1, T1), type: 'call' }
```

:::practice Which rule do markets follow?
None exactly, and it changes with the regime. Over a quiet day or two, equity smiles often behave roughly sticky strike. In sell-offs, index at-the-money volatility usually rises faster than sticky strike predicts, closer to the local-vol rule or beyond it, because realized volatility and fear jump together. Sticky delta is common in currency markets and is a poor description of equity indexes on down moves. Desks measure the relationship directly, regressing daily changes in at-the-money volatility on daily log returns (the "spot-vol beta"), and use it to set a smile-adjusted delta. Most end up between the sticky-strike and local-vol deltas for equity indexes. For a call, that means hedging with less than the Black-Scholes delta.
:::

## Local volatility

The local-vol rule came from a specific model. In 1994 Bruno Dupire, and separately Emanuel Derman and Iraj Kani, asked: is there a single model of the stock, with no extra randomness, that reproduces every option price on the surface at once? Black-Scholes cannot, because it has one volatility. Their answer lets volatility depend on the stock price and time:

\[ \frac{dS_t}{S_t} = (r - q)\,dt + \sigma_{\text{loc} }(S_t, t)\, dW_t, \]

with \( W_t \) a Brownian motion as in [Math Foundations](#advanced-01). The [[local volatility]] function \( \sigma_{\text{loc} }(S, t) \) is the instantaneous volatility the stock would have if it were at price \( S \) at time \( t \). Dupire showed that, given call prices for every strike and expiration, there is exactly one such function, and stated it:

\[ \sigma_{\text{loc} }^2(K, T) = \frac{\dfrac{\partial C}{\partial T} + (r - q) K \dfrac{\partial C}{\partial K} + q\, C}{\tfrac12 K^2 \dfrac{\partial^2 C}{\partial K^2} }. \]

Written in Lesson 1's coordinates, with \( k \) the log-moneyness of \( K \) at expiration \( T \), the same formula becomes

\[ \sigma_{\text{loc} }^2 = \frac{\partial w/\partial T}{g(k)}, \]

where \( g \) is exactly the density factor of Lesson 4. The derivation applies the Fokker-Planck equation to the density from Lesson 3 and is beyond this Module; what matters for a trader is how to read it. The numerator is the rate at which total variance grows with maturity at fixed \( k \): it is non-negative exactly when there is no calendar arbitrage. The denominator is non-negative exactly when there is no butterfly arbitrage. So **an arbitrage-free surface defines a valid local volatility at every point, and an arbitrage in the surface shows up as a negative local variance.** That is one more reason desks check both conditions: a local-vol pricer will fail on a surface that does not pass them.

```figure flow
{ caption: 'How the arbitrage checks and local volatility fit together: each no-arbitrage condition guarantees one half of Dupire\'s formula, and the resulting model reprices every vanilla and dictates how the smile moves.', alt: 'Boxes in sequence: arbitrage-free surface; calendar check gives a non-negative numerator; butterfly check gives a positive denominator; local variance equals their ratio; a local-volatility model reproduces every vanilla; its smile dynamics follow from the model.', steps: [{ label: 'Arbitrage-free surface', sub: 'passes both checks' }, { label: 'Calendar check', sub: '∂w/∂T ≥ 0: numerator' }, { label: 'Butterfly check', sub: 'g(k) > 0: denominator' }, { label: 'Local variance', sub: 'σ²_loc = (∂w/∂T) ÷ g' }, { label: 'Reprices every vanilla', sub: 'one model, whole surface' }, { label: 'Smile dynamics follow', sub: 'ATM moves ≈ 2 × skew', tone: 'accent' }], perRow: 3 }
```

**Why "twice the skew".** Implied volatility for strike \( K \) is, roughly, the average of local volatility along the paths that take the stock from \( S \) to \( K \). If local volatility is close to a straight line in price, that average is about the midpoint: \( \sigma_{\text{imp} }(K; S) \approx \tfrac12\big[\sigma_{\text{loc} }(S) + \sigma_{\text{loc} }(K)\big] \). Two consequences follow. First, the implied skew is half the local skew: \( \partial\sigma_{\text{imp} }/\partial K \approx \tfrac12 \sigma_{\text{loc} }' \). Second, moving spot moves the first term: \( \partial\sigma_{\text{imp} }/\partial S \approx \tfrac12\sigma_{\text{loc} }' \approx \partial\sigma_{\text{imp} }/\partial K \), which is the local-vol rule used above. At the money both terms move together, \( \sigma_{\text{imp} }(S; S) = \sigma_{\text{loc} }(S) \), so at-the-money volatility moves at the full local slope, twice the implied skew.

:::example ACME's December local volatility
Evaluating the total-variance form on ACME's surface, using the change in \( w \) between neighbouring days for \( \partial w/\partial T \) and \( g \) as in Lesson 4:

| Strike | {{ [-0.2, -0.1, 0, 0.1].map((k) => usd(Kof(k), 2)).join(' | ') }} |
|---|---|---|---|---|
| Implied volatility | {{ [-0.2, -0.1, 0, 0.1].map((k) => pct(impVol(k), 2)).join(' | ') }} |
| Local volatility | {{ [-0.2, -0.1, 0, 0.1].map((k) => pct(locVol(k), 2)).join(' | ') }} |

Between the forward and {{ usd(Kof(-0.1), 2) }}, implied volatility rises {{ num((impVol(-0.1) - impVol(0)) * 100, 2) }} points and local volatility {{ num((locVol(-0.1) - locVol(0)) * 100, 2) }}: {{ num((locVol(-0.1) - locVol(0)) / (impVol(-0.1) - impVol(0)), 1) }} times as much, close to the factor of two. Local volatility at the forward, {{ pct(locVol(0), 2) }}, sits above the {{ pct(impVol(0), 2) }} implied level because ACME's term structure slopes up: the local volatility at 30 days is the volatility of the next instant at that horizon, which is a forward volatility, not an average.
:::

```figure line
{ caption: `December implied and local volatility against strike. Local volatility is about twice as steep: from the forward to ${usd(Kof(-0.2), 0)} it rises ${num((locVol(-0.2) - locVol(0)) * 100, 1)} points against ${num((impVol(-0.2) - impVol(0)) * 100, 1)} for implied.`, alt: 'Two falling curves of volatility against strike from 80 to 115: the local volatility curve is steeper and lies above the implied curve throughout, far above on the left and only slightly above on the right.', x: { min: 80, max: 115, fmt: 'strike', label: 'December strike' }, y: { fmt: 'pct', label: 'Volatility' }, series: [{ name: 'Implied', tone: 'accent', points: grid(-0.22, 0.13, 0.005).map((k) => [Kof(k), impVol(k)]) }, { name: 'Local', tone: 'put', dash: true, points: grid(-0.22, 0.13, 0.005).map((k) => [Kof(k), locVol(k)]) }], marks: [{ x: F, label: 'Forward' }] }
```

Local volatility is the standard model for pricing path-dependent equity exotics consistently with the vanilla surface, and its smile dynamics are a useful reference. Its weakness is the flip side of its strength: because it fits today's surface exactly with no extra randomness, it predicts that future smiles will be much flatter than today's, which real smiles are not. Models with stochastic volatility (Heston, SABR) or a mixture of the two ("stochastic local volatility") fix that at the cost of more parameters. For a vanilla trader the practical lesson is narrower: your delta encodes a view of smile dynamics, so choose it on purpose.

:::key
When spot moves, sticky strike keeps each strike's volatility, sticky delta keeps each moneyness's volatility, and the local-volatility rule moves every strike by the skew slope times the move, so at-the-money volatility rises about twice the skew on a fall. The delta is \( \Delta_{BS} + \mathcal{V}\,\partial\sigma/\partial S \): plain Black-Scholes, above it, or below it for a call under a downward skew. Dupire's local volatility, \( \sigma_{\text{loc} }^2 = (\partial w/\partial T)/g(k) \), is well defined exactly when the surface passes both no-arbitrage checks.
:::

```quiz
- q: >-
    ACME falls from $100 to $95. Under sticky delta, what happens to the volatility of the December 100 call?
  choices:
    - >-
      Nothing: it keeps its strike's volatility
    - >-
      It falls, to about {{ pct(sm(100, S1, T1), 1) }}, because the 100 strike is now 5% out of the money and takes that moneyness's lower volatility
    - >-
      It rises, to about {{ pct(lv(100, S1, T1), 1) }}, because volatility rises when stocks fall
  answer: 1
  explain: >-
    Sticky delta ties volatility to moneyness, so the smile slides $5 to the left with the stock and the 100 strike now reads the volatility that a 105 strike had yesterday, about {{ pct(sm(100, S1, T1), 1) }}. Keeping the strike's own volatility is sticky strike. A rise is what the local-vol rule predicts; it is the more common equity experience, which makes it tempting, but it is not what sticky delta says.
- q: >-
    A desk hedges a long call with the Black-Scholes delta, but the market moves according to the local-vol rule. With a downward skew, what happens on a sharp fall in the stock?
  choices:
    - >-
      The position makes more than expected, because the call's true delta was lower than the hedge assumed, so the desk was effectively short stock
    - >-
      The position makes less than expected, because volatility falls
    - >-
      No difference: delta-hedged positions do not depend on the smile
  answer: 0
  explain: >-
    Under the local-vol rule the call's delta is {{ num(dLV, 3) }} rather than {{ num(dSS, 3) }}, so selling the Black-Scholes delta in shares over-hedges: the desk is short about {{ int((dSS - dLV) * 100 * nC) }} extra shares on {{ int(nC) }} contracts, which gains on a fall. On a $5 fall the P&L is {{ signedUsd(hedged(lv, -5), 0) }} instead of {{ signedUsd(hedged(ss, -5), 0) }}. Volatility rises on the fall under this rule, not falls. A hedged position is only neutral to the moves its delta was built for.
- q: >-
    The December smile's slope at the money is {{ num(slopeK * 100, 3) }} vol points per dollar. Using the local-volatility "twice the skew" rule, roughly how much should at-the-money volatility rise if ACME falls $5?
  choices:
    - >-
      About {{ num(2 * slopeK * dS * 100, 1) }} points
    - >-
      About {{ num(slopeK * dS * 100 / 2, 1) }} points
    - >-
      Zero: at-the-money volatility is fixed by definition
  answer: 0
  explain: >-
    Implied skew is about half the local skew, and at-the-money implied volatility moves with local volatility at spot, so it moves at twice the implied slope: 2 × {{ num(-slopeK * 100, 3) }} × 5 = {{ num(2 * slopeK * dS * 100, 1) }} points. Halving the slope instead of doubling it is the common slip. A fixed at-the-money volatility is the sticky-delta assumption, not a definition.
- q: >-
    Dupire's formula, written as \( \sigma_{\text{loc} }^2 = (\partial w/\partial T)/g(k) \), returns a negative local variance at one point of a desk's surface. What does that tell the desk?
  choices:
    - >-
      The surface contains a calendar or butterfly arbitrage at that point, because the numerator is negative only under calendar arbitrage and the denominator only under butterfly arbitrage
    - >-
      Volatility is expected to fall there
    - >-
      Local volatility models cannot handle skew
  answer: 0
  explain: >-
    The numerator is the growth of total variance with maturity at fixed log-moneyness, non-negative unless the surface has calendar arbitrage; the denominator is Lesson 4's \( g(k) \), positive unless it has butterfly arbitrage. A negative ratio therefore points to an arbitrage in the surface itself, which must be fixed before any pricing. Reading it as a forecast of falling volatility is tempting but meaningless: a variance cannot be negative. Local volatility handles skew by design; that is what it is for.
```
