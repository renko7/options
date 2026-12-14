---
title: The Black-Scholes formula
summary: Read the Black-Scholes formula term by term, compute a price with it, interpret N(d1) and N(d2), and know where its assumptions break.
---

```calc
const T = 30 / 365;
const row = chain(ACME, { dte: 30 }).rows.find((x) => x.strike === 105);
const sig = row.call.iv;
const o = { S: 100, K: 105, T, r: RATE, q: ACME.q, sigma: sig };
const lnSK = Math.log(100 / 105);
const drift = (RATE - ACME.q + sig * sig / 2) * T;
const volT = sig * Math.sqrt(T);
const g = bs.greeks({ ...o, type: 'call' });
const Nd1 = normal.cdf(g.d1), Nd2 = normal.cdf(g.d2);
const sTerm = 100 * Math.exp(-ACME.q * T) * Nd1;
const kTerm = 105 * Math.exp(-RATE * T) * Nd2;
const put = bs.price({ ...o, type: 'put' });
const pRN = bs.probITM({ ...o, type: 'call' });
const pRW = bs.probITM({ ...o, r: 0.10, type: 'call' });
const iv120 = smileIV(ACME, 120, 394 / 365);
const o120 = { S: 100, K: 120, T: 394 / 365, r: RATE, q: ACME.q, sigma: iv120, type: 'call' };
const lRN = bs.probITM(o120), lRW = bs.probITM({ ...o120, r: 0.10 });
const iv130 = smileIV(ACME, 130, 394 / 365);
const amer = binomial.price({ S: 100, K: 130, T: 394 / 365, r: RATE, q: ACME.q, sigma: iv130, type: 'put', american: true, steps: 500 }).price;
const euro = bs.price({ S: 100, K: 130, T: 394 / 365, r: RATE, q: ACME.q, sigma: iv130, type: 'put' });
const iv95 = smileIV(ACME, 95, T);
const amer95 = binomial.price({ S: 100, K: 95, T, r: RATE, q: ACME.q, sigma: iv95, type: 'put', american: true, steps: 500 }).price;
const euro95 = bs.price({ S: 100, K: 95, T, r: RATE, q: ACME.q, sigma: iv95, type: 'put' });
const zGrid = Array.from({ length: 121 }, (_, i) => -3 + i * 0.05);
const mRN = (RATE - ACME.q - sig * sig / 2) * T, vRN = sig * sig * T;
const rnPdf = (s) => Math.exp(-((Math.log(s / 100) - mRN) ** 2) / (2 * vRN)) / (s * Math.sqrt(2 * Math.PI * vRN));
const sG = Array.from({ length: 121 }, (_, i) => 80 + i * 0.4);
const cAt = (s) => bs.price({ ...o, S: s, type: 'call' });
const dG = Array.from({ length: 80 }, (_, i) => 3 + i * 5).filter((d) => d <= 394).concat([394]);
const dAt = (d) => bs.greeks({ ...o, T: d / 365, type: 'call' }).delta;
const pAt = (d) => bs.probITM({ ...o, T: d / 365, type: 'call' });
```

In 1973 Fischer Black and Myron Scholes, with a key extension by Robert Merton, published a formula that turns the six inputs into a price. The [[Black-Scholes model]] is the reason a modern options chain can show thousands of consistent quotes, and it is the language every options desk speaks, even though every trader on that desk knows its assumptions are wrong. This Lesson states the formula, computes one price with it by hand, explains what its pieces mean, and lists where it breaks. The Derivation needs calculus, so it is in the [Advanced Track](#advanced-02); here you use it.

## The formula

For a stock with a continuous dividend yield (the version this Course uses), the price of a European call and put are

\[ C = S\,e^{-qT}\,N(d_1) - K\,e^{-rT}\,N(d_2) \]

\[ P = K\,e^{-rT}\,N(-d_2) - S\,e^{-qT}\,N(-d_1) \]

where

\[ d_1 = \frac{\ln(S/K) + \left(r - q + \tfrac{1}{2}\sigma^2\right)T}{\sigma\sqrt{T} }, \qquad d_2 = d_1 - \sigma\sqrt{T} . \]

The inputs are the six you already know: \(S\) the stock price, \(K\) the strike, \(T\) the time to expiration in years, \(\sigma\) the volatility per year, \(r\) the continuously compounded risk-free rate and \(q\) the continuous dividend yield, all as decimals. Two pieces are new:

- \(\ln\) is the natural logarithm. \(\ln(S/K)\) measures how far the stock is from the strike in percentage terms: zero at the money, positive when \(S > K\).
- \(N(x)\) is the standard normal cumulative distribution: the probability that a bell-curve random number with mean 0 and standard deviation 1 comes out below \(x\). \(N(0) = 0.5\), \(N\) of a large positive number is close to 1, and \(N(-x) = 1 - N(x)\). Any spreadsheet computes it (NORM.S.DIST(x, TRUE) in Excel or Google Sheets).

```figure line
{ caption: `The function \\(N(x)\\): an S-curve from 0 to 1, exactly 0.5 at zero. For the December 105 call in the Worked Example below, \\(d_1\\) = ${num(g.d1, 2)} and \\(d_2\\) = ${num(g.d2, 2)} land on the lower part of the curve, at ${num(Nd1, 2)} and ${num(Nd2, 2)}.`, alt: 'S-shaped curve of the standard normal cumulative distribution from minus 3 to 3, with two dots marking d1 and d2 for the December 105 call.', x: { min: -3, max: 3, fmt: 'num', label: 'x' }, y: { fmt: 'num', label: 'N(x)', min: 0, max: 1 }, series: [{ name: 'N(x)', tone: 'accent', points: zGrid.map((z) => [z, normal.cdf(z)]) }], dots: [{ x: g.d1, y: Nd1, label: `d1: N = ${num(Nd1, 2)}`, anchor: 'start', below: true }, { x: g.d2, y: Nd2, label: `d2: N = ${num(Nd2, 2)}`, anchor: 'end', below: false }] }
```


The \(d_1\) and \(d_2\) look intimidating but measure one thing: how many standard deviations the strike is from where the stock is expected to be, adjusted slightly for the shape of the distribution.

## One price by hand

:::example Pricing the December 105 call
ACME is at $100. The December 105 call has 30 days to run (\(T = 30/365\)), and the chain prices it at a volatility of {{ pct(sig, 2) }}. The rate is 4% and the yield 2%.

**Step 1: the pieces of \(d_1\).**

- \(\ln(100/105)\) = {{ num(lnSK, 4) }}
- \(\left(r - q + \tfrac12\sigma^2\right)T\) = {{ num(drift, 4) }}
- \(\sigma\sqrt{T}\) = {{ num(volT, 4) }}

**Step 2: \(d_1\) and \(d_2\).**

\[ d_1 = \frac{ {{ num(lnSK, 4) }} + {{ num(drift, 4) }} }{ {{ num(volT, 4) }} } = {{ num(g.d1, 4) }}, \qquad d_2 = {{ num(g.d1, 4) }} - {{ num(volT, 4) }} = {{ num(g.d2, 4) }} \]

**Step 3: the normal probabilities.** \(N(d_1)\) = {{ num(Nd1, 4) }} and \(N(d_2)\) = {{ num(Nd2, 4) }}.

**Step 4: the two terms.**

- Stock term: \(100 \times e^{-0.02 \times 30/365} \times {{ num(Nd1, 4) }}\) = {{ usd(sTerm, 4) }}
- Strike term: \(105 \times e^{-0.04 \times 30/365} \times {{ num(Nd2, 4) }}\) = {{ usd(kTerm, 4) }}

**Step 5: the price.** \(C\) = {{ usd(sTerm, 4) }} − {{ usd(kTerm, 4) }} = **{{ usd(sTerm - kTerm, 2) }}**.

That matches the chain's theoretical value for the call, {{ usd(row.call.theo) }}, which sits between its bid of {{ usd(row.call.bid) }} and ask of {{ usd(row.call.ask) }}. The same inputs give the December 105 put at {{ usd(put) }}, and you can check that the two satisfy [put-call parity](#core-04-put-call-parity).
:::

```figure flow
{ caption: `The Worked Example as a chain of steps, per share. The six inputs give \\(d_1\\) and \\(d_2\\); the normal curve turns them into ${num(Nd1, 4)} and ${num(Nd2, 4)}; those scale a stock term (${usd(sTerm, 4)} of stock) and a strike term (${usd(kTerm, 4)} of probable strike payment); the call is the difference, ${usd(sTerm - kTerm)}, the chain's theoretical value.`, alt: `Flowchart: inputs S 100, K 105, 30 days, volatility ${pct(sig, 2)}; d1 ${num(g.d1, 4)} and d2 ${num(g.d2, 4)}; N(d1) ${num(Nd1, 4)} and N(d2) ${num(Nd2, 4)}; stock term ${usd(sTerm, 4)} minus strike term ${usd(kTerm, 4)}; call ${usd(sTerm - kTerm)}.`, steps: [{ label: 'Inputs', sub: `S $100, K 105, 30 days, σ ${pct(sig, 2)}, r 4%, q 2%` }, { label: 'd1 and d2', sub: `d1 = ${num(g.d1, 4)}, d2 = ${num(g.d2, 4)}` }, { label: 'Normal curve', sub: `N(d1) = ${num(Nd1, 4)}, N(d2) = ${num(Nd2, 4)}`, tone: 'accent' }, { label: 'Two terms', sub: `stock ${usd(sTerm, 4)}, strike ${usd(kTerm, 4)}` }, { label: `Call ${usd(sTerm - kTerm)}`, sub: `stock term − strike term; ${usd((sTerm - kTerm) * 100, 0)} a contract`, tone: 'call' }], perRow: 5 }
```


## What N(d1) and N(d2) mean

The formula reads like a sentence: *the call is worth some shares of stock, minus some borrowed cash.*

**\(N(d_2)\) is a probability.** In the model, it is the probability that the call finishes in the money, \(S_T > K\). The second term, \(K\,e^{-rT}N(d_2)\), is the strike you will have to pay at expiration, times the probability you will pay it, discounted to today. For the 105 call that probability is {{ pct(Nd2, 1) }}. For a put, the probability of finishing in the money is \(N(-d_2)\).

```figure line
{ caption: `The curve is the model's spread of ACME prices on December 18: the higher it is, the likelier that price. It assumes ${pct(sig, 1)} volatility and growth at the risk-free rate. The share of outcomes to the right of the $105 strike is \\(N(d_2)\\) = ${pct(Nd2, 1)}.`, alt: 'Bell-shaped curve of possible ACME prices at the December expiration with the $105 strike marked; the area to its right is the probability of finishing in the money.', x: { min: 80, max: 128, fmt: 'strike', label: 'ACME price on Dec 18' }, y: { fmt: 'pct', label: 'Chance per $1 band', min: 0 }, series: [{ name: 'Risk-neutral distribution', tone: 's4', points: sG.map((s) => [s, rnPdf(s)]) }], marks: [{ x: 100, label: 'ACME today' }, { x: 105, label: `Strike 105: ${pct(Nd2, 1)} finish above` }] }
```


**\(e^{-qT}N(d_1)\) is a hedge ratio.** It is the number of shares that move like one call for small changes in the stock price: the option's [[delta]]. For the 105 call it is {{ num(g.delta, 3) }}, so one contract moves like about {{ int(g.delta * 100) }} shares. The first term, \(S\,e^{-qT}N(d_1)\), is the value of that many shares. Delta gets a full Lesson in [The Greeks in practice](#core-05).

```figure line
{ caption: `Blue is the December 105 call's value at each ACME price today; dashed black is a straight line touching it at $100. Delta is the slope of that line. At $100 the December 105 call's curve has slope ${num(g.delta, 3)}: a $1 move in ACME moves the call about ${usd(g.delta)}, like ${int(g.delta * 100)} shares per contract.`, alt: 'Curve of the December 105 call value against ACME price with a dashed tangent line at $100 whose slope is the delta.', x: { min: 85, max: 115, fmt: 'strike', label: 'ACME price today' }, y: { fmt: 'usd0', label: 'Call value per share', zero: true }, series: [{ name: 'December 105 call', tone: 'call', points: sG.filter((s) => s >= 85 && s <= 115).map((s) => [s, cAt(s)]) }, { name: `Tangent, slope ${num(g.delta, 2)}`, tone: 'ink', dash: true, points: [[93, g.price - 7 * g.delta], [107, g.price + 7 * g.delta]] }], dots: [{ x: 100, y: g.price, label: `${usd(g.price)} at $100`, anchor: 'end', below: false }] }
```


So \(N(d_1)\) and \(N(d_2)\) are not the same thing, and the gap between them, \(\sigma\sqrt{T}\), grows with volatility and time. For a call, delta is usually a little above the model's probability of finishing in the money. Traders often use delta as a quick probability estimate; it is a rough one, and roughest for long-dated, high-volatility options.

```figure line
{ caption: `Blue is the delta of an ACME 105 call (ACME at $100), dashed purple the model's chance that it finishes in the money, \\(N(d_2)\\), for each time to expiration. At 30 days they are ${num(g.delta, 2)} and ${pct(Nd2, 0)}; at 394 days ${num(dAt(394), 2)} and ${pct(pAt(394), 0)}. The gap widens with time.`, alt: 'Two rising curves against days to expiration: delta above the probability of finishing in the money, with the gap growing for longer expirations.', x: { min: 0, max: 400, fmt: 'days', label: 'Days to expiration' }, y: { fmt: 'pct', label: 'Delta / probability', min: 0 }, series: [{ name: 'Delta', tone: 'call', points: dG.map((d) => [d, dAt(d)]) }, { name: 'Chance of finishing in the money', tone: 's4', dash: true, points: dG.map((d) => [d, pAt(d)]) }], dots: [{ x: 30, y: g.delta, tone: 'call' }, { x: 30, y: Nd2, tone: 's4', label: `30 days: delta ${num(g.delta, 2)}, chance ${pct(Nd2, 0)}`, anchor: 'start', below: true }, { x: 394, y: dAt(394), tone: 'call', label: `394 days: delta ${num(dAt(394), 2)}`, anchor: 'end', below: false }, { x: 394, y: pAt(394), tone: 's4', label: `chance ${pct(pAt(394), 0)}`, anchor: 'end', below: true }] }
```


## Risk-neutral probability and real-world probability

Look closely at \(d_2\) and you will see the stock's expected return is missing. The formula grows the stock at the risk-free rate, \(r\), not at whatever return investors expect. This is not a forecast that ACME will earn 4%. It is a consequence of how the formula is derived: an option's payoff can be copied by trading the stock and cash, and the cost of that copy does not depend on how fast the stock is expected to grow. Probabilities computed in this artificial world are called **risk-neutral**.

The real-world probability uses the stock's actual expected return, which nobody knows. If you believed ACME would return 10% a year:

| | Risk-neutral (grows at 4%) | Real-world (grows at 10%) |
|---|---|---|
| December 105 call, 30 days | {{ pct(pRN, 1) }} | {{ pct(pRW, 1) }} |
| 394-day 120 call | {{ pct(lRN, 1) }} | {{ pct(lRW, 1) }} |

```figure compare
{ caption: `The table as bars: the chance each call finishes in the money, purple in the model's risk-neutral world (ACME grows at the 4% rate), green if ACME really grows at 10% a year. Over 30 days the two barely differ, ${pct(pRN, 1)} against ${pct(pRW, 1)}; over 394 days the 120 call's chance goes from ${pct(lRN, 1)} to ${pct(lRW, 1)}.`, alt: 'Bar chart of the probability of finishing in the money for the December 105 call and the 394-day 120 call, risk-neutral and real-world at 10% growth.', fmt: 'pct1', axisFmt: 'pct', series: [{ name: 'Risk-neutral (grows at 4%)', tone: 's4' }, { name: 'Real-world (grows at 10%)', tone: 's3' }], groups: [{ label: 'December 105 call, 30 days', values: [pRN, pRW] }, { label: '394-day 120 call', values: [lRN, lRW] }] }
```

Over 30 days the difference is small, because the stock's drift barely matters next to its volatility over a month. Over a year it is large. Two lessons follow. First, a probability shown on a broker's screen is the risk-neutral one, and for long-dated options it understates the chance of finishing in the money for a stock you expect to rise. Second, finishing in the money is not the same as making money: a call buyer also needs the stock to cover the premium. [Managing trades](#core-12) treats probability of profit properly.

## The assumptions, and where they fail

Black-Scholes is exact only in a world where:

1. **Volatility is constant and known.** In reality it changes daily and nobody knows its future value. Markets respond by using a *different* volatility for each strike and expiration, which is the subject of [Implied volatility](#core-06).
2. **Prices move continuously, with bell-shaped log returns.** Real stocks jump on earnings and news, and large moves happen far more often than a bell curve allows. This is a main reason out-of-the-money puts trade at higher volatilities than the model's single number.
3. **You can trade continuously, without costs.** The formula's logic relies on rebalancing a stock hedge constantly. Real hedging happens in discrete steps and pays spreads; [Delta hedging and gamma scalping](#advanced-05) measures what that costs.
4. **Rates and dividend yield are constant.** Real dividends are discrete, and rates change.
5. **Exercise only at expiration.** ACME options are American. For most strikes this barely matters: the December 95 put is worth {{ usd(amer95, 3) }} American against {{ usd(euro95, 3) }} European. For a deep in-the-money put with a long life it can: the 394-day 130 put is worth {{ usd(amer) }} American against {{ usd(euro) }} European. Desks price American options with a tree model instead (the Advanced Track builds one).

```figure compare
{ caption: `What the model's European-only assumption misses, per contract: each bar is the American put's price minus the European put's, both at the chain's volatility. On the December 95 put it is ${usd((amer95 - euro95) * 100)}; on the deep in-the-money 394-day 130 put it is ${usd((amer - euro) * 100)}.`, alt: 'Bar chart of the early-exercise value per contract for the December 95 put, near zero, and the 394-day 130 put, much larger.', fmt: 'usd', axisFmt: 'usd0', series: [{ name: 'American minus European, per contract', tone: 'put' }], groups: [{ label: 'December 95 put (30 days)', values: [(amer95 - euro95) * 100] }, { label: '394-day 130 put', values: [(amer - euro) * 100] }] }
```

6. **Shares can be borrowed and shorted freely.** Hard-to-borrow stocks break this, as the [previous Lesson](#core-04-conversions-and-reversals) showed.

:::practice Why everyone still uses it
Professionals do not use Black-Scholes because they believe it. They use it as a translator between dollar prices and volatilities. A dollar price is hard to compare across strikes, expirations and stocks; a volatility is easy to compare. The model's flaws do not disappear, they show up as volatilities that differ by strike and expiration, and traders read those differences as information.
:::

Move the sliders and watch the price respond. Set the strike to 105 and the volatility near {{ pct(sig, 1) }} to reproduce the Worked Example.

```tool pricer
{ S: 100, K: 105, dte: 30, iv: sig, r: RATE, q: ACME.q, type: 'call' }
```

:::key
Black-Scholes prices a call as \(S\,e^{-qT}N(d_1) - K\,e^{-rT}N(d_2)\): shares worth of stock minus probable strike payment. \(N(d_2)\) is the risk-neutral probability of finishing in the money and \(e^{-qT}N(d_1)\) is delta. The model assumes constant volatility, no jumps, frictionless trading and European exercise; the market keeps the formula and corrects for those flaws through the volatility it plugs in.
:::

```quiz
- q: >-
    In the Worked Example, \(N(d_2)\) = {{ num(Nd2, 4) }} for the December 105 call. What does that number mean?
  choices:
    - >-
      The call moves {{ num(Nd2, 2) }} dollars for each dollar ACME moves
    - >-
      In the model's risk-neutral world, the call has a {{ pct(Nd2, 1) }} chance of finishing in the money
    - >-
      There is a {{ pct(Nd2, 1) }} chance that buying the call makes a profit
  answer: 1
  explain: >-
    \(N(d_2)\) is the risk-neutral probability that ACME finishes above $105. The call's sensitivity to the stock is delta, \(e^{-qT}N(d_1)\) = {{ num(g.delta, 3) }}, a different number. And finishing in the money is not the same as making a profit: you also need ACME above $105 plus the premium.
- q: >-
    Which input does *not* appear in the Black-Scholes formula?
  choices:
    - >-
      The dividend yield
    - >-
      The expected return of the stock
    - >-
      The risk-free rate
    - >-
      The volatility
  answer: 1
  explain: >-
    The formula grows the stock at the risk-free rate, not at its expected return, because an option can be copied with stock and cash at a cost that does not depend on that return. This is why two traders with opposite forecasts can agree on an option's price. The other three are all inputs.
- q: >-
    Your broker shows a {{ pct(lRN, 0) }} chance that a 394-day call finishes in the money. You expect the stock to return well above the risk-free rate. How should you read the number?
  choices:
    - >-
      As the real probability; the model already knows the expected return
    - >-
      As a risk-neutral probability, which understates the chance for a stock that grows faster than the risk-free rate
    - >-
      As an overstatement, because risk-neutral probabilities are always too high
  answer: 1
  explain: >-
    Displayed probabilities use the risk-free rate as the stock's growth. Over a year that matters: for the ACME 394-day 120 call, the risk-neutral probability is {{ pct(lRN, 1) }}, against {{ pct(lRW, 1) }} if ACME is expected to return 10%. The model does not know the expected return at all, and the direction of the error depends on whether your expected return is above or below the rate.
- q: >-
    For which ACME option does the European Black-Scholes price differ most from the American price?
  choices:
    - >-
      A 30-day put slightly out of the money
    - >-
      A 394-day put deep in the money
    - >-
      A 30-day call at the money, with no dividend before expiration
  answer: 1
  explain: >-
    Early exercise is valuable for deep in-the-money puts with a long life, because exercising collects the strike early and earns interest on it. The ACME 394-day 130 put is worth {{ usd(amer) }} American against {{ usd(euro) }} European. For the 30-day 95 put the gap is a fraction of a cent, and a call with no dividend ahead is never worth exercising early, so its American and European values agree.
```
