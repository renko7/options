---
title: Exponentials, logarithms and log returns
summary: Compound and discount continuously with e^{rT}, invert with the natural log, and measure returns as log returns that add up over time.
builds_on: [advanced-01-slopes-and-rates, core-04-time-value, core-04-black-scholes]
---

```calc
const T30 = 30 / 365, T394 = 394 / 365;
const comp = (n) => 10000 * (1 + 0.04 / n) ** n;
const cont = 10000 * Math.exp(0.04);
const ns = [1, 4, 12, 365];
const tblComp = ns.map((n) => `| ${['Once a year', 'Quarterly', 'Monthly', 'Daily'][ns.indexOf(n)]} (\\(n = ${n}\\)) | ${usd(comp(n))} | ${usd(comp(n) - 10000)} |`).join('\n');
const pvK = 105 * Math.exp(-RATE * T30);
const df30 = Math.exp(-RATE * T30);
const f30 = bs.forward({ S: 100, T: T30, r: RATE, q: ACME.q });
const f394 = bs.forward({ S: 100, T: T394, r: RATE, q: ACME.q });
const dbl = Math.log(2) / RATE;
const eh = (h) => (Math.exp(h) - 1) / h;
const path = sim.gbmPath({ S0: 100, mu: 0, sigma: 0.30, T: 21 / 252, steps: 21, seed: 6 });
const lr = statistics.logReturns(path), sr = statistics.simpleReturns(path);
const sumLr = lr.reduce((a, b) => a + b, 0), sumSr = sr.reduce((a, b) => a + b, 0);
const totLr = Math.log(path[21] / path[0]), totSr = path[21] / path[0] - 1;
const tblPath = [1, 2, 3, 4, 5].map((i) => `| ${i} | ${usd(path[i])} | ${pct(sr[i - 1], 2)} | ${num(lr[i - 1], 4)} |`).join('\n');
const grid = (a, b, st) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const up10 = Math.log(1.1), dn10 = Math.log(0.9);
const up50 = Math.log(1.5), dn50 = Math.log(0.5);
const deepO = { S: 100, K: 70, T: T394, r: RATE, q: ACME.q, sigma: 0.05, type: 'call' };
const deep = bs.price(deepO);
const deepFwd = 100 * Math.exp(-ACME.q * T394) - 70 * Math.exp(-RATE * T394);
const ln12 = Math.log(1.2) + Math.log(0.8);
const wk = Math.exp(0.03) - 1;
const yp = sim.gbmPath({ S0: 100, mu: 0, sigma: 0.30, T: 1, steps: 252, seed: 5 });
const ylr = statistics.logReturns(yp), ysr = statistics.simpleReturns(yp);
const cum = (xs) => xs.reduce((a, x) => { a.push(a[a.length - 1] + x); return a; }, [0]);
const yL = cum(ylr), yS = cum(ysr);
const ySq = ylr.reduce((a, x) => a + x * x, 0);
```

The [[Black-Scholes formula|Black-Scholes model]] is full of \(e\) and \(\ln\): \(K e^{-rT}\), \(S e^{-qT}\), \(\ln(S/K)\). These are the language of growth. Interest compounds, prices compound, and the exponential function is what compounding becomes when it happens continuously. The logarithm runs it backwards, turning growth back into a rate. This Lesson builds both from a savings account and ends with the log return, the way every volatility number in the Course is measured.

## Compounding and the number e

Put $10,000 in an account paying 4% a year. Paid once a year, you end with \(10{,}000 \times 1.04\). Paid quarterly, you get 1% four times, and each payment earns interest on the earlier ones: \(10{,}000 \times (1 + 0.04/4)^4\). In general, paying a rate \(r\) in \(n\) installments gives \(10{,}000\,(1 + r/n)^n\).

| Compounding | After one year | Interest |
|---|---|---|
{{ tblComp }}
| Continuously (\(n \to \infty\)) | {{ usd(cont) }} | {{ usd(cont - 10000) }} |

More frequent compounding pays more, but the gains shrink fast and the total approaches a limit. That limit defines the exponential function:

\[ e^{r} = \lim_{n \to \infty} \left(1 + \frac{r}{n}\right)^n , \qquad e = e^1 \approx 2.71828 . \]

Over \(T\) years at a continuously compounded rate \(r\), $1 grows to \(e^{rT}\). Rates in Black-Scholes, the [[risk-free rate]] \(r\) and the dividend yield \(q\), are continuously compounded; this is why.

```figure line
{ caption: `Interest on $10,000 at 4% rises with the number of payments a year but levels off: ${usd(comp(1) - 10000)} paid once, ${usd(comp(52) - 10000)} paid weekly, ${usd(cont - 10000)} paid continuously.`, alt: 'Interest earned in a year on 10,000 dollars at 4% against the number of compounding periods from 1 to 52, rising quickly then flattening just under a dashed line at the continuous limit.', x: { min: 1, max: 52, fmt: 'num0', label: 'Payments per year, n' }, y: { fmt: 'usd', label: 'Interest in one year' }, series: [{ name: 'Paid n times a year', tone: 'accent', points: grid(1, 52, 1).map((n) => [n, comp(n) - 10000]) }, { name: 'Continuous limit', tone: 'muted', dash: true, points: [[1, cont - 10000], [52, cont - 10000]] }] }
```

## Growing and discounting

Run growth backwards and you get *discounting*: the amount you need today to have $1 in \(T\) years is \(e^{-rT}\), the *discount factor*. The Black-Scholes call formula subtracts \(K e^{-rT}\), the strike discounted to today, because the call holder pays the strike only at expiration.

:::example Discounting the December 105 strike
With 30 days left and \(r = 4\%\), the discount factor is \(e^{-0.04 \times 30/365}\) = {{ num(df30, 6) }}. The $105 strike is worth {{ usd(pvK) }} today: put {{ usd(pvK) }} in the bank at 4% continuous and it grows to exactly $105 by December 18.

Growth and discounting combine in the [[forward price]], \(F = S e^{(r - q)T}\): money earns \(r\), the stock pays out \(q\). For ACME, \(F\) = {{ usd(f30) }} for the December expiration and {{ usd(f394) }} for the 394-day LEAPS.
:::

```figure line
{ caption: `The discount factor \\(e^{-rT}\\) at 4% falls almost in a straight line over a year: ${num(Math.exp(-RATE * T30), 4)} at 30 days, ${num(Math.exp(-RATE * 121 / 365), 4)} at 121, ${num(Math.exp(-RATE * T394), 4)} at 394.`, alt: 'Discount factor against days to expiration from 0 to 400, a gently falling curve from 1 to about 0.957, with dots at the 30, 121 and 394 day expirations.', x: { min: 0, max: 400, fmt: 'days', label: 'Days to expiration' }, y: { fmt: 'num', label: 'Value today of $1 then' }, series: [{ name: 'Discount factor', tone: 'accent', points: grid(0, 400, 5).map((d) => [d, Math.exp(-RATE * d / 365)]) }], dots: [30, 121, 394].map((d) => ({ x: d, y: Math.exp(-RATE * d / 365), label: `${d} d: ${num(Math.exp(-RATE * d / 365), 4)}`, tone: 'ink', anchor: d > 300 ? 'end' : 'start' })) }
```

## The slope of e^x

The exponential has a remarkable derivative: itself.

:::derivation The derivative of \(e^x\)
Start from the definition with \(r = h\): \(e^h = \lim_{n\to\infty}(1 + h/n)^n\). Expand the power with the binomial theorem:

\[ \left(1 + \frac hn\right)^n = 1 + n\cdot\frac hn + \frac{n(n-1)}{2}\cdot\frac{h^2}{n^2} + \frac{n(n-1)(n-2)}{6}\cdot\frac{h^3}{n^3} + \cdots \]

As \(n \to \infty\), \(n(n-1)/n^2 \to 1\), \(n(n-1)(n-2)/n^3 \to 1\), and so on. Taking the limit term by term in an infinite sum needs a justification that we only sketch: the \(k\)-th term never exceeds \(|h|^k/k!\) in size, and those bounds add up to a finite total. The limit leaves

\[ e^h = 1 + h + \frac{h^2}{2} + \frac{h^3}{6} + \cdots \]

Now the secant slope of \(e^x\) over a step \(h\), using \(e^{x+h} = e^x e^h\):

\[ \frac{e^{x+h} - e^x}{h} = e^x \cdot \frac{e^h - 1}{h} = e^x\left(1 + \frac h2 + \frac{h^2}{6} + \cdots\right) . \]

As \(h \to 0\) the bracket tends to 1, so

\[ \frac{d}{dx}\,e^x = e^x . \]

Numerically, \((e^h - 1)/h\) is {{ num(eh(0.1), 4) }} for \(h = 0.1\), {{ num(eh(0.01), 4) }} for \(h = 0.01\) and {{ num(eh(0.001), 5) }} for \(h = 0.001\).

The same argument with \(e^{k(x+h)} = e^{kx}e^{kh}\) gives \(\dfrac{d}{dx}e^{kx} = k\,e^{kx}\): the growth rate of \(e^{kx}\) is \(k\) times its current size. That is what "continuously compounded at rate \(k\)" means.
:::

## The natural logarithm

The natural logarithm \(\ln\) undoes the exponential: \(\ln y\) is the power you must raise \(e\) to in order to get \(y\).

\[ \ln(e^x) = x, \qquad e^{\ln y} = y \quad (y > 0). \]

Because exponents add when you multiply (\(e^a e^b = e^{a+b}\)), logarithms turn products into sums:

\[ \ln(ab) = \ln a + \ln b, \qquad \ln\frac ab = \ln a - \ln b, \qquad \ln(a^k) = k \ln a . \]

The logarithm answers "what rate?" and "how long?". At 4% continuous, money doubles when \(e^{0.04T} = 2\), so \(T = \ln 2 / 0.04\) = {{ num(dbl, 2) }} years. In Black-Scholes, \(\ln(S/K)\) measures how far the stock is from the strike as a continuously compounded percentage; it is zero at the money and has the same size, opposite sign, for \(S/K\) and \(K/S\).

```figure line
{ caption: 'The exponential and the logarithm are mirror images across the dashed diagonal: each undoes the other. \\(e^x\\) is always positive; \\(\\ln y\\) exists only for positive \\(y\\), as a price does.', alt: 'The curves y equals e to the x and y equals ln x plotted from minus 2 to 3, reflections of each other across the dashed line y equals x.', x: { min: -2, max: 3, fmt: 'num0', label: 'x' }, y: { fmt: 'num0', label: 'y', min: -2, max: 3 }, series: [{ name: 'e^x', tone: 'accent', points: grid(-2, 1.1, 0.05).map((x) => [x, Math.exp(x)]) }, { name: 'ln x', tone: 's3', points: grid(0.13, 3, 0.02).map((x) => [x, Math.log(x)]) }, { name: 'y = x', tone: 'muted', dash: true, points: [[-2, -2], [3, 3]] }] }
```

The slope of \(\ln\) follows from the slope of \(e^x\). If \(y = \ln x\) then \(x = e^y\). Moving \(y\) a little, \(x\) changes at rate \(dx/dy = e^y = x\). Turning that around, \(y\) changes at the reciprocal rate:

\[ \frac{d}{dx}\ln x = \frac{1}{x}, \qquad \frac{d^2}{dx^2}\ln x = \frac{d}{dx}\,x^{-1} = -\frac{1}{x^2} . \]

The second derivative uses the power rule from [the previous Lesson](#advanced-01-slopes-and-rates). It is negative: \(\ln\) is concave, bending downward. [Itô's lemma](#advanced-01-ito) turns that negative curvature into the \(-\tfrac12\sigma^2\) in Black-Scholes.

## Log returns

The [[log return]] from price \(P_0\) to \(P_1\) is \(\ln(P_1 / P_0)\). For small moves it is almost the same as the simple return \(P_1/P_0 - 1\), but it has one property that makes it the standard: log returns over consecutive periods add.

\[ \ln\frac{P_2}{P_0} = \ln\left(\frac{P_2}{P_1}\cdot\frac{P_1}{P_0}\right) = \ln\frac{P_2}{P_1} + \ln\frac{P_1}{P_0} . \]

Simple returns do not. A stock that rises 10% and then falls 10% has simple returns that sum to zero, but it ends at \(1.1 \times 0.9 = 0.99\) of where it started. The log returns, {{ num(up10, 4) }} and {{ num(dn10, 4) }}, sum to {{ num(up10 + dn10, 4) }}, and \(e^{ {{ num(up10 + dn10, 4) }} }\) = 0.99, the right answer.

```figure compare
{ caption: `Equal simple moves up and down are not equal log moves: rising 50% is a log return of ${num(up50, 3)}, falling 50% is ${num(dn50, 3)}. That is why a +10% then −10% round trip sums to ${num(up10 + dn10, 4)} in logs, a 1% loss.`, alt: 'Paired bars of simple and log returns for a 10% rise, a 10% fall, a 50% rise and a 50% fall.', series: [{ name: 'Simple return', tone: 's3' }, { name: 'Log return', tone: 'accent' }], groups: [{ label: 'Up 10%', values: [0.10, up10] }, { label: 'Down 10%', values: [-0.10, dn10] }, { label: 'Up 50%', values: [0.50, up50] }, { label: 'Down 50%', values: [-0.50, dn50] }], fmt: 'num', axisFmt: 'num' }
```

:::example A month of ACME closes
Here are the first five of 21 daily closes on one simulated ACME path starting at $100:

| Day | Close | Simple return | Log return |
|---|---|---|---|
{{ tblPath }}

Over all 21 days ACME goes from $100 to {{ usd(path[21]) }}. The 21 log returns sum to {{ num(sumLr, 4) }}, which equals \(\ln({{ num(path[21], 2) }}/100)\) = {{ num(totLr, 4) }}. The 21 simple returns sum to {{ num(sumSr, 4) }}, which is not the month's simple return, {{ num(totSr, 4) }}. To measure volatility you need returns you can add, so every volatility in this Course is the volatility of log returns.
:::

## Log returns are slightly smaller than simple returns

Apply the quadratic approximation from [the previous Lesson](#advanced-01-slopes-and-rates) to \(f(x) = \ln(1 + x)\) at \(x = 0\). The slope there is \(1/(1+0) = 1\) and the second derivative is \(-1/(1+0)^2 = -1\), so

\[ \ln(1 + x) \approx x - \tfrac12 x^2 . \]

A simple return \(x\) becomes a log return smaller by about half its square, whichever way the stock moves.

```figure line
{ caption: `Up to moves of about 10% the approximation \\(x - \\tfrac12 x^2\\) sits on \\(\\ln(1+x)\\); at x = −30% the log return is ${num(Math.log(0.7), 3)} against ${num(-0.3 - 0.045, 3)} approximated.`, alt: 'ln of 1 plus x, the line x and the parabola x minus half x squared plotted from minus 30% to plus 30%; the parabola follows the log curve closely, the line sits above it on both sides.', x: { min: -0.3, max: 0.3, fmt: 'pct', label: 'Simple return x' }, y: { fmt: 'num', label: 'Log return', zero: true }, series: [{ name: 'ln(1 + x)', tone: 'accent', points: grid(-0.3, 0.3, 0.01).map((x) => [x, Math.log(1 + x)]) }, { name: 'x', tone: 'muted', dash: true, points: [[-0.3, -0.3], [0.3, 0.3]] }, { name: 'x − x²/2', tone: 's3', dash: true, points: grid(-0.3, 0.3, 0.01).map((x) => [x, x - x * x / 2]) }] }
```

Over many days, the squares add up: a stock whose daily simple returns average zero has log returns that average about \(-\tfrac12\) of the average squared return, a negative drift set by volatility. That is your first sight of the \(-\tfrac12\sigma^2\) term, which [the lognormal Lesson](#advanced-01-lognormal) and [Itô's lemma](#advanced-01-ito) derive properly.

On a simulated year of ACME at 30% volatility, the 252 daily simple returns sum to {{ num(yS[252], 4) }} and the log returns to {{ num(yL[252], 4) }}. The gap, {{ num(yS[252] - yL[252], 4) }}, is half the sum of the squared daily returns, {{ num(ySq / 2, 4) }}, and close to \(\tfrac12 \times 0.30^2\) = {{ num(0.045, 3) }}.

```figure line
{ caption: `Over a simulated year at 30% volatility, the sum of daily simple returns minus the sum of daily log returns grows steadily, ending at ${num(yS[252] - yL[252], 3)}, along the line \\(\\tfrac12\\sigma^2 t\\) that ends at ${num(0.045, 3)}.`, alt: 'Over 252 trading days, the gap between the running sums of simple and log returns climbs almost in a straight line from 0 to about 0.045, close to a dashed straight line for half sigma squared times time.', x: { min: 0, max: 252, fmt: 'num0', label: 'Trading day' }, y: { fmt: 'num', label: 'Simple sum minus log sum', zero: true }, series: [{ name: 'Gap on the simulated path', tone: 'accent', points: yS.map((v, i) => [i, v - yL[i]]) }, { name: '½σ²t', tone: 'muted', dash: true, points: [[0, 0], [252, 0.045]] }] }
```

## Try it

A deep in-the-money call with little volatility is almost a forward contract: you will surely pay the strike at expiration and own the stock, without its dividends until then. Its value is then \(S e^{-qT} - K e^{-rT}\). The pricer below starts at the 394-day 70 call with volatility at 5%: it shows {{ usd(deep) }}, and \(100\,e^{-0.02 \times 394/365} - 70\,e^{-0.04 \times 394/365}\) = {{ usd(deepFwd) }}. Move the interest rate and dividend sliders and watch the price follow the two exponentials; then raise the volatility to 30% and see the price lift above the forward value as the option part comes back.

```tool pricer
{ S: 100, K: 70, dte: 394, iv: 0.05, r: RATE, q: ACME.q, type: 'call' }
```

:::key
\(e^{rT}\) is growth at a continuously compounded rate \(r\), \(e^{-rT}\) is the discount factor, and \(\ln\) inverts them, turning products into sums. The derivative of \(e^{kx}\) is \(k e^{kx}\) and of \(\ln x\) is \(1/x\), with second derivative \(-1/x^2\). Log returns \(\ln(P_1/P_0)\) add up over time, which is why volatility is defined on them; each is smaller than the simple return by about half its square.
:::

```quiz
- q: >-
    ACME rises 20% one month and falls 20% the next. Using log returns, what is the two-month return?
  choices:
    - >-
      0%
    - >-
      {{ pct(Math.exp(ln12) - 1, 1) }}
    - >-
      {{ pct(ln12 * 2, 1) }}
  answer: 1
  explain: >-
    The log returns are \(\ln 1.2\) = {{ num(Math.log(1.2), 4) }} and \(\ln 0.8\) = {{ num(Math.log(0.8), 4) }}; they sum to {{ num(ln12, 4) }}, and \(e^{ {{ num(ln12, 4) }} } - 1\) = {{ pct(Math.exp(ln12) - 1, 1) }}, the same as \(1.2 \times 0.8 - 1\). Zero is what you get by adding simple returns, which do not add. Doubling the log sum has no basis.
- q: >-
    What is the value today of the $105 you will pay if you exercise a December 105 call in 30 days, with \(r = 4\%\) continuously compounded?
  choices:
    - >-
      {{ usd(105 / (1 + 0.04)) }}
    - >-
      {{ usd(pvK) }}
    - >-
      {{ usd(105 * (1 + 0.04 * 30 / 365)) }}
  answer: 1
  explain: >-
    \(105\,e^{-0.04 \times 30/365}\) = {{ usd(pvK) }}. Dividing by 1.04 discounts for a full year instead of 30 days. Multiplying by \(1 + 0.04 \times 30/365\) grows the strike instead of discounting it.
- q: >-
    ACME's daily log returns over one week sum to 0.03. What is the week's simple return?
  choices:
    - >-
      Exactly 3.00%
    - >-
      {{ pct(wk, 2) }}
    - >-
      It cannot be known without the daily prices
  answer: 1
  explain: >-
    Log returns add, so the week's log return is 0.03 and the price ratio is \(e^{0.03}\); the simple return is \(e^{0.03} - 1\) = {{ pct(wk, 2) }}. 3.00% treats a log return as a simple return, a small error here but a growing one for big moves. The daily prices are not needed because the sum of log returns already fixes the ratio of the last price to the first.
- q: >-
    For \(f(S) = \ln S\), what are \(f'(100)\) and \(f''(100)\)?
  choices:
    - >-
      0.01 and −0.0001
    - >-
      0.01 and +0.0001
    - >-
      {{ num(Math.log(100), 3) }} and 0.01
  answer: 0
  explain: >-
    \(f'(S) = 1/S\) = 0.01 and \(f''(S) = -1/S^2\) = −0.0001. The second derivative is negative because the logarithm bends downward. {{ num(Math.log(100), 3) }} is \(\ln 100\), the value of the function, not its slope.
```
