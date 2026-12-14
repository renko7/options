---
title: Slopes, derivatives and the Greeks
summary: Compute the slope of a curve as a derivative, recognise delta, gamma and theta as derivatives of the option value, and check them numerically by bumping and repricing.
builds_on: [core-05-delta, core-05-gamma, core-03-before-expiration]
---

```calc
const T = 30 / 365;
const o = { K: 100, T, r: RATE, q: ACME.q, sigma: 0.30, type: 'call' };
const V = (S, t = T) => bs.price({ ...o, S, T: t });
const G = (S, t = T) => bs.greeks({ ...o, S, T: t });
const g = G(100);
const fwd = (h) => (V(100 + h) - V(100)) / h;
const ctr = (h) => (V(100 + h) - V(100 - h)) / (2 * h);
const sec = (h) => (V(100 + h) - 2 * V(100) + V(100 - h)) / (h * h);
const hs = [10, 5, 1, 0.1, 0.01];
const hTxt = (h) => (h < 1 ? num(h, 2) : num(h, 0));
const tblFwd = hs.map((h) => `| ${hTxt(h)} | ${usd(V(100 + h), 4)} | ${num(fwd(h), 4)} | ${num(ctr(h), 4)} |`).join('\n');
const sq = (x, h) => ((x + h) ** 2 - x * x) / h;
const thetaFd = V(100, T - 1 / 365) - V(100);
const vegaFd = (bs.price({ ...o, S: 100, sigma: 0.31 }) - bs.price({ ...o, S: 100, sigma: 0.29 })) / 2;
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const dV = (h) => V(100 + h) - V(100);
const quad = (h) => g.delta * h + 0.5 * g.gamma * h * h;
const v99 = V(99), v100 = V(100), v101 = V(101);
const gam3 = Number(v101.toFixed(4)) - 2 * Number(v100.toFixed(4)) + Number(v99.toFixed(4));
```

Every [[Greek|Greeks]] you met in the Core Track is a slope. [[Delta]] is the slope of the option's value plotted against the stock price; [[gamma]] is how fast that slope changes; [[theta]] is the slope against time. Calculus calls a slope of this kind a *derivative*, and it is the first tool you need for everything in the Advanced Track. This Lesson starts from straight lines and ends with a way to compute any Greek for any model by bumping an input and repricing.

## Functions and straight lines

A *function* is a rule that turns an input into exactly one output. The value of the ACME December 100 call with 30 days left, 30% volatility, a 4% rate and a 2% dividend yield is a function of the stock price: give it a price \(S\), it returns a value \(V(S)\). At \(S = 100\) the value is {{ usd(v100, 4) }}.

The simplest functions are straight lines. If you own 100 ACME shares bought at $100, your P&L is \(P(S) = 100\,(S - 100)\). The *slope* of a line is rise over run: how much the output changes per unit change in the input. Between \(S = 100\) and \(S = 103\) the P&L rises by $300 over a run of $3, a slope of 100 dollars per dollar, and you get the same answer between any two points. A straight line has one slope everywhere.

An option's value is not a straight line. It bends, so its slope is different at every price. That slope is what a trader means by delta, and finding it takes one idea.

## The slope of a curve

Pick a point on the curve, \(S = 100\), and a second point a distance \(h\) to the right. The straight line through the two points is a *secant*, and its slope is

\[ \frac{V(100 + h) - V(100)}{h} . \]

Now make \(h\) smaller. The second point slides toward the first, and the secant turns until it just touches the curve at \(S = 100\) without crossing it. That limiting line is the *tangent*, and its slope is the slope of the curve at that point. The slope of the tangent is the *derivative*, written

\[ V'(S) = \frac{dV}{dS} = \lim_{h \to 0} \frac{V(S + h) - V(S)}{h} . \]

Read \(\lim_{h \to 0}\) as "the number this approaches as \(h\) shrinks towards zero". The derivative is a [[rate of change]]: how many dollars of output per dollar of input, at this exact point.

```figure line
{ caption: `At $100 the secant to $110 has slope ${num(fwd(10), 3)}, far steeper than the tangent's ${num(g.delta, 3)}. The tangent's slope is the call's delta.`, alt: 'The December 100 call value plotted against ACME price, with a steep secant line through $100 and $110 and a flatter tangent line touching the curve at $100.', x: { min: 88, max: 114, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'usd0', label: 'Value per share' }, series: [{ name: 'Call value', tone: 'call', points: grid(88, 114, 0.25).map((s) => [s, V(s)]) }, { name: 'Secant through $110', tone: 's3', dash: true, points: [[88, V(100) + fwd(10) * -12], [114, V(100) + fwd(10) * 14]] }, { name: 'Tangent at $100', tone: 'accent', points: [[88, V(100) + g.delta * -12], [114, V(100) + g.delta * 14]] }], dots: [{ x: 100, y: V(100), label: `${usd(V(100))}`, tone: 'ink', anchor: 'end' }, { x: 110, y: V(110), label: `${usd(V(110))}`, tone: 's3', anchor: 'end' }] }
```

:::example Shrinking the step on the December 100 call
Price the call at \(S = 100 + h\) for smaller and smaller \(h\), and compute the secant slope. The last column uses a *central* difference, a secant from \(100 - h\) to \(100 + h\), explained below.

| Step \(h\) | \(V(100 + h)\) | Forward slope | Central slope |
|---|---|---|---|
{{ tblFwd }}

The forward slopes fall from {{ num(fwd(10), 4) }} to {{ num(fwd(0.01), 4) }}, closing in on the delta from the formula, \(\Delta\) = {{ num(g.delta, 4) }}. The secant over $10 is useless as a delta: it overstates the stock-equivalent position by about {{ int((fwd(10) - g.delta) * 100) }} shares per contract.
:::

Central differences converge much faster. With \(h = 1\) the forward slope is off by {{ num(fwd(1) - g.delta, 4) }}, the central slope by only {{ num(Math.abs(ctr(1) - g.delta), 5) }}. The forward secant is tilted by the curve's bend on one side; the central secant has equal bend on both sides, and the two tilts cancel.

```figure compare
{ caption: `Forward slopes (${num(fwd(10), 2)} at a $10 step) approach delta, ${num(g.delta, 3)}, slowly; central slopes are within ${num(Math.abs(ctr(1) - g.delta), 5)} of it by a $1 step.`, alt: 'Paired bars of forward and central slope estimates for steps of 10, 5, 1 and 0.1 dollars; the central bars are all close to 0.52.', series: [{ name: 'Forward slope', tone: 's3' }, { name: 'Central slope', tone: 'accent' }], groups: [10, 5, 1, 0.1].map((h) => ({ label: `h = ${hTxt(h)}`, values: [fwd(h), ctr(h)] })), fmt: 'num', axisFmt: 'num' }
```

## Rules that save the limit

You rarely take the limit by hand. A few rules, each proved once, cover what this Module needs.

:::derivation The slope of \(x^2\) and \(x^3\)
Take \(f(x) = x^2\). Expand the square: \((x + h)^2 = x^2 + 2xh + h^2\). The secant slope is

\[ \frac{(x + h)^2 - x^2}{h} = \frac{2xh + h^2}{h} = 2x + h . \]

As \(h \to 0\) the \(h\) disappears, so \(f'(x) = 2x\). At \(x = 3\) the secant slopes for \(h = 1, 0.1, 0.01\) are {{ num(sq(3, 1), 2) }}, {{ num(sq(3, 0.1), 2) }} and {{ num(sq(3, 0.01), 2) }}, approaching \(2 \times 3 = 6\).

For \(f(x) = x^3\): \((x + h)^3 = x^3 + 3x^2h + 3xh^2 + h^3\), so the secant slope is \(3x^2 + 3xh + h^2\), which tends to \(3x^2\).

The pattern holds for any power \(n\): expanding \((x + h)^n\) gives \(x^n + n\,x^{n-1}h\) plus terms containing \(h^2\) or higher powers, which vanish after dividing by \(h\) and letting \(h \to 0\). So

\[ \frac{d}{dx}\,x^n = n\,x^{n-1} . \]

Two more rules follow straight from the definition, because limits respect sums and constant factors: the derivative of \(c\,f(x)\) is \(c\,f'(x)\), and the derivative of \(f(x) + g(x)\) is \(f'(x) + g'(x)\). A constant has derivative 0, since it does not change.
:::

[The next Lesson](#advanced-01-exp-and-log) adds the derivatives of \(e^x\) and \(\ln x\). That is all the differentiation Itô's lemma needs.

## Delta is a derivative

Hold everything but the stock price fixed, and the option value is a function of \(S\) alone. Its derivative is delta:

\[ \Delta = \frac{\partial V}{\partial S} . \]

The curly \(\partial\) marks a *partial derivative*: \(V\) depends on several inputs (\(S\), time, volatility, the rate), and \(\partial V / \partial S\) is the slope in the \(S\) direction with all the others frozen. Everything you learned about delta in [Delta](#core-05-delta) follows from this reading. Delta is between 0 and 1 for a call because the value curve never falls as \(S\) rises and never rises faster than the stock. It is near 0.5 at the money because that is where the curve turns from flat to steep.

```figure line
{ caption: `Delta is the slope of the value curve at each price: ${num(G(90).delta, 2)} at $90, ${num(g.delta, 2)} at $100, ${num(G(110).delta, 2)} at $110 for the 30-day 100 call.`, alt: 'Delta of the December 100 call plotted against ACME price, an S-shaped curve rising from near 0 at $80 to near 1 at $120, with dots at $90, $100 and $110.', x: { min: 80, max: 120, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'num', label: 'Delta', min: 0, max: 1 }, series: [{ name: 'Delta', tone: 'call', points: grid(80, 120, 0.5).map((s) => [s, G(s).delta]) }], dots: [90, 100, 110].map((s) => ({ x: s, y: G(s).delta, label: num(G(s).delta, 2), tone: 'ink', anchor: 'end' })) }
```

:::practice Bump and reprice
Desks compute most Greeks the way the Worked Example did: shift an input a little, reprice, and divide. This works for any pricing model, including trees and simulations that have no delta formula. The standard choice is a central difference with a bump of about 1% of spot for delta and gamma, small enough that the curve's bend barely matters, large enough that rounding in the price does not swamp the difference.
:::

## Gamma is the slope of the slope

Delta changes with the stock price, so delta has its own slope. The derivative of a derivative is a *second derivative*, and for the option value it is gamma:

\[ \Gamma = \frac{\partial \Delta}{\partial S} = \frac{\partial^2 V}{\partial S^2} . \]

To estimate it, take the delta just above and just below \(S\) with central differences over half-steps, \(\Delta(S + \tfrac h2) \approx [V(S + h) - V(S)]/h\) and \(\Delta(S - \tfrac h2) \approx [V(S) - V(S - h)]/h\), and difference those:

\[ \Gamma \approx \frac{1}{h}\left[\frac{V(S + h) - V(S)}{h} - \frac{V(S) - V(S - h)}{h}\right] = \frac{V(S + h) - 2V(S) + V(S - h)}{h^2} . \]

With \(h = 1\) this gives {{ num(sec(1), 5) }}; with \(h = 0.1\), {{ num(sec(0.1), 5) }}; the formula's gamma is {{ num(g.gamma, 5) }}.

A positive second derivative means the slope is rising, so the curve bends upward: it is *convex*. A convex curve lies above every one of its tangent lines, which you can see in the first Figure. That is the whole economics of a long option. A delta hedge is a tangent line; the option sits above it whichever way the stock moves, so a hedged long option gains on any move and a hedged short option loses on any move. Gamma measures how strongly the curve bends.

```figure line
{ caption: `Gamma peaks near the strike and sharpens as expiration nears: at $100 it is ${num(G(100, 121 / 365).gamma, 3)} with 121 days left, ${num(g.gamma, 3)} with 30 and ${num(G(100, 9 / 365).gamma, 3)} with 9.`, alt: 'Gamma of the 100 call against ACME price for 121, 30 and 9 days left; each curve peaks near $100, the 9-day curve tallest and narrowest.', x: { min: 80, max: 120, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'num', label: 'Gamma', zero: true }, series: [121, 30, 9].map((d, i) => ({ name: `${d} days left`, tone: ['s4', 'call', 's3'][i], points: grid(80, 120, 0.5).map((s) => [s, G(s, d / 365).gamma]) })) }
```

```figure flow
{ caption: `Each Greek is the slope of the one before it. At $100: value ${usd(v100)}, delta ${num(g.delta, 3)}, gamma ${num(g.gamma, 4)}.`, alt: 'Three boxes in a row: option value, then delta as its slope, then gamma as the slope of delta.', steps: [{ label: 'Value V(S)', sub: `${usd(v100)} at $100`, tone: 'call' }, { label: 'Delta dV/dS', sub: `${num(g.delta, 3)} per $1`, tone: 'accent' }, { label: 'Gamma d²V/dS²', sub: `${num(g.gamma, 4)} per $1`, tone: 's3' }], edges: ['slope of', 'slope of'] }
```

## Partial derivatives in other directions

Freeze the stock price and let time move instead, and you get theta. With \(t\) the calendar time and \(T\) the years left to expiration, \(\partial V / \partial t\) is the change in value per year as time passes. The chain and the Greeks in this Course quote theta per calendar day, which is the annual rate divided by 365. Bumping time by one day, the call goes from {{ usd(V(100), 4) }} to {{ usd(V(100, T - 1 / 365), 4) }}, a change of {{ usd(thetaFd, 4) }}, against the formula's theta of {{ usd(g.theta, 4) }} per day. The two differ slightly because theta is an *instantaneous* rate and grows as expiration approaches; the one-day bump averages it over a day.

Bump volatility from 29% to 31% and the central difference is {{ usd(vegaFd, 4) }} per vol point, matching [[vega]], {{ usd(g.vega, 4) }}. Every first-order Greek is a partial derivative of \(V\) in one input's direction:

| Greek | Derivative | Input that moves |
|---|---|---|
| Delta \(\Delta\) | \(\partial V / \partial S\) | stock price |
| Gamma \(\Gamma\) | \(\partial^2 V / \partial S^2\) | stock price, twice |
| Theta \(\Theta\) | \(\partial V / \partial t\) | calendar time |
| Vega | \(\partial V / \partial \sigma\) | volatility |
| Rho | \(\partial V / \partial r\) | interest rate |

## Slope plus curvature: the quadratic approximation

A tangent line is the best straight-line guess for a function near a point. Adding a curvature term gives a much better guess:

\[ f(x + h) \approx f(x) + f'(x)\,h + \tfrac12 f''(x)\,h^2 . \]

You can check the \(\tfrac12\) on \(f(x) = x^2\): \(f' = 2x\) and \(f'' = 2\), so the right side is \(x^2 + 2xh + h^2\), exactly \((x + h)^2\). On \(x^3\): \(f'' = 6x\), so \(\tfrac12 f''h^2 = 3xh^2\), matching the expansion above; only the \(h^3\) term is left over, and it is tiny when \(h\) is small. This is the first piece of a [[Taylor expansion]], and the derivation of Itô's lemma in [the last Lesson](#advanced-01-ito) starts from it. For an option, \(f = V\), \(f' = \Delta\) and \(f'' = \Gamma\):

\[ V(S + h) - V(S) \approx \Delta\,h + \tfrac12\,\Gamma\,h^2 . \]

:::example Predicting the call's move with delta and gamma
For a $5 rise, delta alone predicts {{ signedUsd(g.delta * 5) }}; adding \(\tfrac12 \times {{ num(g.gamma, 4) }} \times 5^2\) = {{ usd(0.5 * g.gamma * 25) }} gives {{ signedUsd(quad(5)) }}. Repricing the call at $105 gives {{ signedUsd(dV(5)) }}.

For a $5 fall: delta alone says {{ signedUsd(-g.delta * 5) }}, with gamma {{ signedUsd(quad(-5)) }}, repriced {{ signedUsd(dV(-5)) }}.

At $10 the quadratic starts to drift: {{ signedUsd(quad(10)) }} predicted against {{ signedUsd(dV(10)) }} actual, because gamma itself changes over a move that large.
:::

```figure line
{ caption: `For moves up to about $5 the delta-plus-gamma curve sits on the repriced change; delta alone misses by ${usd(dV(5) - g.delta * 5)} at +$5. Beyond $10 even the quadratic drifts.`, alt: 'Change in the call value against the size of the ACME move, from minus 15 to plus 15 dollars: a straight delta-only line, a quadratic delta-plus-gamma curve, and the repriced change, which follows the quadratic closely near zero.', x: { min: -15, max: 15, fmt: 'signed', label: 'ACME move from $100' }, y: { fmt: 'usd0', label: 'Change in call value', zero: true }, series: [{ name: 'Repriced', tone: 'call', points: grid(-15, 15, 0.25).map((h) => [h, dV(h)]) }, { name: 'Delta only', tone: 's3', dash: true, points: [[-15, -15 * g.delta], [15, 15 * g.delta]] }, { name: 'Delta + gamma', tone: 'accent', dash: true, points: grid(-15, 15, 0.25).map((h) => [h, quad(h)]) }] }
```

## Try it

The explorer below plots delta against the stock price for three expirations. Find the price where each curve is steepest: that is where gamma, the slope of this curve, peaks. Switch the Greek to gamma to confirm, and shorten an expiration to watch the peak sharpen.

```tool greeks-explorer
{ greek: 'delta', type: 'call', K: 100, iv: 0.30, dtes: [9, 30, 121], x: 'spot' }
```

:::key
A derivative is the slope of a curve at a point: the limit of secant slopes as the step shrinks. Delta is \(\partial V/\partial S\), gamma is \(\partial^2 V/\partial S^2\) and theta is \(\partial V/\partial t\). A positive second derivative means a convex curve that sits above its tangent lines, which is why hedged long options gain on moves. Central differences, \([V(S+h) - V(S-h)]/2h\) and \([V(S+h) - 2V(S) + V(S-h)]/h^2\), compute any Greek for any model.
:::

```quiz
- q: >-
    A colleague estimates the delta of the December 100 call as \([V(110) - V(100)]/10\) and gets {{ num(fwd(10), 3) }}. The formula says {{ num(g.delta, 3) }}. Why is the estimate so high?
  choices:
    - >-
      The value curve bends upward, so a secant drawn to the right of $100 is steeper than the tangent at $100
    - >-
      The pricing formula is wrong for large moves
    - >-
      Delta can only be computed with the formula, never by repricing
  answer: 0
  explain: >-
    The call is convex: its slope rises as \(S\) rises, so the average slope between $100 and $110 is higher than the slope at $100. A central difference with a $1 step gives {{ num(ctr(1), 4) }}. The formula is fine, and repricing is exactly how desks compute Greeks for models with no formula; the problem is only the large, one-sided step.
- q: >-
    The call is worth {{ usd(v99, 4) }} at $99, {{ usd(v100, 4) }} at $100 and {{ usd(v101, 4) }} at $101. What is the central-difference estimate of gamma at $100?
  choices:
    - >-
      {{ num(gam3, 4) }}
    - >-
      {{ num((Number(v101.toFixed(4)) - Number(v99.toFixed(4))) / 2, 4) }}
    - >-
      {{ num(Number(v101.toFixed(4)) - Number(v100.toFixed(4)), 4) }}
  answer: 0
  explain: >-
    Gamma is \([V(101) - 2V(100) + V(99)]/1^2\) = {{ num(gam3, 4) }}, the change in slope from the left step to the right step. \([V(101) - V(99)]/2\) is the central estimate of delta, the first derivative, not the second; \(V(101) - V(100)\) is a forward delta.
- q: >-
    \(f(x) = x^3\). What is \(f'(2)\)?
  choices:
    - >-
      8
    - >-
      12
    - >-
      6
  answer: 1
  explain: >-
    The power rule gives \(f'(x) = 3x^2\), so \(f'(2) = 3 \times 4 = 12\). 8 is \(f(2)\), the value rather than the slope; 6 comes from writing the derivative as \(3x\) instead of \(3x^2\).
- q: >-
    You are short the December 100 call and hold {{ int(g.delta * 100) }} shares against each contract as a delta hedge. ACME moves $5, up or down. Ignoring time, what happens to the hedged position?
  choices:
    - >-
      It makes money either way, because it is delta-neutral
    - >-
      It loses about {{ usd(0.5 * g.gamma * 25 * 100) }} per contract either way
    - >-
      It is flat, because the hedge cancels the move
  answer: 1
  explain: >-
    The hedge is the tangent line; the option curve sits above it by about \(\tfrac12\Gamma h^2\) = {{ usd(0.5 * g.gamma * 25) }} per share for a $5 move in either direction. You are short the curve, so you lose that much per share, about {{ usd(0.5 * g.gamma * 25 * 100) }} per contract. Delta-neutral only means the position has no slope at the starting price; it says nothing about the curvature, which is what a move of any size exposes.
```
