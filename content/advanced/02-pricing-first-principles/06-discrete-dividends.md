---
title: Discrete dividends
summary: Price options on a stock that pays known cash dividends with the escrowed-dividend model, reprice ACME's December options with the real $0.50 dividend on December 10, and measure how far the 2% yield used by the chain is off.
builds_on: [advanced-02-binomial-trees, advanced-02-black-scholes-derivation, core-04-volatility-and-carry, core-07-early-exercise]
---

```calc
const D = ACME.dividend;
const T = 30 / 365;
const exDate = longDate(ACME_EX_DIVIDEND);
const dayMs = 864e5;
const daysTo = (iso) => (Date.parse(iso + 'T12:00:00Z') - Date.parse(TODAY + 'T12:00:00Z')) / dayMs;
// ACME opens ex-dividend on the morning of Dec 10: half a day before that date's midpoint, measured from today's close
const tDivDays = daysTo(ACME_EX_DIVIDEND) - 0.5;
const tDiv = tDivDays / 365;
const PV = D * Math.exp(-RATE * tDiv);
const yieldTake = 100 * (1 - Math.exp(-ACME.q * T));
const fwdY = bs.forward({ S: 100, T, r: RATE, q: ACME.q });
const fwdD = (100 - PV) * Math.exp(RATE * T);
const qEq = -Math.log(1 - PV / 100) / T;
const divs = [{ t: tDiv, amount: D }];
const q30 = chain(ACME, { dte: 30 });
const row = (k) => q30.rows.find((x) => x.strike === k);
const ks = [90, 95, 100, 105, 110];
const rep = (K, type) => {
  const sigma = row(K)[type].iv;
  const theo = row(K)[type].theo;
  const euro = bs.price({ S: 100 - PV, K, T, r: RATE, q: 0, sigma, type });
  const amer = binomial.price({ S: 100, K, T, r: RATE, q: 0, sigma, type, american: true, steps: 800, dividends: divs }).price;
  const iv = bs.impliedVol({ price: amer, S: 100, K, T, r: RATE, q: ACME.q, type });
  return { sigma, theo, euro, amer, iv, bid: row(K)[type].bid, ask: row(K)[type].ask };
};
const C = Object.fromEntries(ks.map((k) => [k, rep(k, 'call')]));
const P = Object.fromEntries(ks.map((k) => [k, rep(k, 'put')]));
const sig = row(100).call.iv;
const escrowBS = bs.price({ S: 100 - PV, K: 100, T, r: RATE, q: 0, sigma: sig, type: 'call' });
const treeEuro = binomial.price({ S: 100, K: 100, T, r: RATE, q: 0, sigma: sig, type: 'call', steps: 2000, dividends: divs }).price;
const qEqBS = bs.price({ S: 100, K: 100, T, r: RATE, q: qEq, sigma: sig, type: 'call' });
const sigStar = sig * 100 / (100 - PV);
const escrowAdj = bs.price({ S: 100 - PV, K: 100, T, r: RATE, q: 0, sigma: sigStar, type: 'call' });
const cents = (x) => x * 100;
// expected (forward) price through December
const fwdPath = (t) => (t < tDiv ? 100 * Math.exp(RATE * t) : 100 * Math.exp(RATE * t) - D * Math.exp(RATE * (t - tDiv)));
const decDays = Array.from({ length: 31 }, (_, i) => i).concat([tDivDays - 0.01, tDivDays + 0.01]).sort((a, b) => a - b);
// a year of forwards, assuming $0.50 every three months on the 10th
const schedule = ['2026-12-10', '2027-03-10', '2027-06-10', '2027-09-10', '2027-12-10'].map((d) => (daysTo(d) - 0.5) / 365);
const fwdDisc = (t) => (100 - schedule.filter((ti) => ti < t).reduce((a, ti) => a + D * Math.exp(-RATE * ti), 0)) * Math.exp(RATE * t);
const yearDays = [];
for (let d = 0; d <= 394; d += 2) yearDays.push(d);
schedule.forEach((ti) => { yearDays.push(ti * 365 - 0.01, ti * 365 + 0.01); });
yearDays.sort((a, b) => a - b);
const expF = EXPIRATIONS.map((e) => ({ dte: e.dte, y: bs.forward({ S: 100, T: e.dte / 365, r: RATE, q: ACME.q }), d: fwdDisc(e.dte / 365) }));
const leaps = expF[expF.length - 1];
// 9-day weekly: no dividend before it expires
const s9 = smileIV(ACME, 100, 9 / 365);
const wk0 = bs.price({ S: 100, K: 100, T: 9 / 365, r: RATE, q: 0, sigma: s9, type: 'call' });
const wkY = bs.price({ S: 100, K: 100, T: 9 / 365, r: RATE, q: ACME.q, sigma: s9, type: 'call' });
// implied dividend from parity on European prices
const parityGap = escrowBS - bs.price({ S: 100 - PV, K: 100, T, r: RATE, q: 0, sigma: sig, type: 'put' });
const impliedPV = 100 - 100 * Math.exp(-RATE * T) - parityGap;
```

ACME pays a $0.50 dividend four times a year. The Course's chain, its Tools and most Worked Examples price that as a 2% continuous yield, an approximation recorded in the Course's design decisions: it keeps one Black-Scholes model behind every number. A continuous yield is exactly right for a stock that pays a sliver of dividend every instant, and a reasonable approximation for an index whose hundreds of components pay on different days. For one stock, a few weeks before an ex-dividend date, it is not. This Lesson prices the dividend as what it is, a known cash payment on a known date, and measures what the yield gets wrong.

## What the yield does to December

ACME goes ex-dividend on Thursday, {{ exDate }}, inside the December options' life. On that morning the share price drops by roughly the $0.50 that buyers no longer get. A continuous yield instead removes value evenly through time, at 2% a year.

:::example How much dividend each model takes out of December
Over the December options' 30 days, a 2% yield removes \(100\,(1 - e^{-0.02 \times 30/365})\) = **{{ usd(yieldTake, 4) }}** of present value from the stock. The real dividend is $0.50, paid {{ num(tDivDays, 1) }} days from now (the stock opens ex-dividend on the morning of {{ exDate }}), worth \(0.50\,e^{-0.04 \times {{ num(tDivDays, 1) }}/365}\) = **{{ usd(PV, 4) }}** today.

So the yield model charges the December options for about a third of the dividend that will actually come out of the stock. The forward price, the mean of the risk-neutral distribution, shows the difference: {{ usd(fwdY, 4) }} with the yield, \((100 - {{ num(PV, 4) }})\,e^{0.04 \times 30/365}\) = {{ usd(fwdD, 4) }} with the real dividend.
:::

```figure timeline
{ caption: `The December options live through ACME's ex-dividend date. A holder of calls must [exercise by Dec 9 to collect the $0.50](#core-07); the shares open without it on ${exDate}, eight days before expiration.`, alt: 'Timeline from Nov 18 to Dec 18, 2026: today, the Nov 27 weekly expiration, the Dec 9 exercise cut-off, the Dec 10 ex-dividend date and the Dec 18 December expiration.', start: '2026-11-18', end: '2026-12-18', events: [{ date: TODAY, label: 'Today' }, { date: '2026-11-27', label: 'Weekly expires', tone: 'muted' }, { date: '2026-12-09', label: 'Exercise cut-off', tone: 'call' }, { date: ACME_EX_DIVIDEND, label: 'Ex-dividend $0.50', tone: 'put' }, { date: expiryDate(30), label: 'December expires', tone: 'accent' }], spans: [{ from: TODAY, to: expiryDate(30), label: '30 days' }] }
```

```figure line
{ caption: `ACME's forward price for each delivery date in December. With a 2% yield it rises smoothly to ${usd(fwdY)}; with the real dividend it rises at the full 4% and then drops by $0.50 on ${exDate}, ending at ${usd(fwdD)}.`, alt: 'Two lines over 30 days: a gently rising yield forward, and a steeper discrete-dividend forward with a vertical drop of 50 cents on day 21.5.', x: { min: 0, max: 30, fmt: 'num0', label: 'Days from today' }, y: { fmt: 'usd', label: 'Forward price' }, series: [{ name: '2% yield', tone: 'muted', dash: true, points: decDays.map((d) => [d, 100 * Math.exp((RATE - ACME.q) * d / 365)]) }, { name: '$0.50 on Dec 10', tone: 'accent', points: decDays.map((d) => [d, fwdPath(d / 365)]) }], marks: [{ x: tDivDays, label: 'Ex-dividend' }] }
```

## The escrowed dividend model

The standard fix for European options is to split the share into two pieces: the dividends due before expiration, which are known, and everything else, which is risky.

:::derivation European options with known cash dividends
**Assumptions.** Cash dividends \(D_i\), paid at times \(t_i\) before expiration \(T\), are known today. Rates are constant at \(r\). Define the *risky part* of the share at time \(t\) as the share price minus the present value of the dividends still to come before expiration:
\[ S^*_t = S_t - \sum_{t < t_i \le T} D_i\,e^{-r(t_i - t)} . \]
Assume \(S^*\) follows geometric Brownian motion with constant volatility \(\sigma^*\) and pays no dividends.

**Step 1: \(S^*\) is a tradeable asset with no dividends.** Buy one share and borrow \(\sum D_i e^{-r t_i}\) today, to be repaid exactly by the dividends as they arrive. The position costs \(S^*_0\), receives no net cash along the way, and is worth \(S^*_t\) at every \(t\). So risk-neutral pricing applies to \(S^*\) as to any non-dividend stock: under \(Q\) it grows at \(r\).

**Step 2: at expiration the two agree.** After the last dividend before \(T\) has been paid, the sum is empty, so \(S^*_T = S_T\). The call's payoff \(\max(S_T - K, 0)\) is therefore \(\max(S^*_T - K, 0)\): a call on the non-dividend asset \(S^*\).

**Step 3: apply Black-Scholes with no yield.** From the Derivation in [Deriving the Black-Scholes formula](#advanced-02-black-scholes-derivation) with \(q = 0\) and spot \(S^*_0 = S - \text{PV}(D)\):
\[ C = S^*_0\,N(d_1^*) - K e^{-rT} N(d_2^*), \qquad d_1^* = \frac{\ln(S^*_0/K) + (r + \tfrac12\sigma^{*2})T}{\sigma^*\sqrt{T} }, \qquad d_2^* = d_1^* - \sigma^*\sqrt{T} , \]
and the put by parity, \(P = C - S^*_0 + K e^{-rT}\).

**Step 4: the equivalent yield.** The yield version of Black-Scholes depends on \(S\) and \(q\) only through \(S e^{-qT}\), which appears in place of \(S^*_0\) everywhere above. So a yield \(q_{\text{eq} }\) with \(S e^{-q_{\text{eq} }T} = S - \text{PV}(D)\), that is
\[ q_{\text{eq} } = -\frac{1}{T}\ln\!\Bigl(1 - \frac{\text{PV}(D)}{S}\Bigr) , \]
gives exactly the escrowed European price, expiration by expiration.
:::

This is the [[escrowed dividend model]]: the dividend is treated as cash held in escrow inside the share price, certain to be paid out, and only the rest of the share is volatile. The binomial tree used in this Module applies the same idea. It builds the tree on \(S^*\) and adds back the present value of the remaining dividends at each node, so that early exercise is judged against the real share price.

```figure flow
{ caption: `The escrowed dividend model for the December options: take the ${usd(PV, 4)} present value of the Dec 10 dividend out of the $100 share, price the option on the remaining ${usd(100 - PV, 4)} with no dividend, and add the dividend back at each tree node to test early exercise.`, alt: 'Flowchart: share price, subtract the present value of the dividend, price the option on the risky part, add the dividend back at each node to judge exercise.', steps: [{ label: 'ACME $100', sub: 'share with a $0.50 dividend ahead' }, { label: 'Subtract PV(D)', sub: `risky part ${usd(100 - PV, 2)}` }, { label: 'Price on S*', sub: 'Black-Scholes or tree, q = 0' }, { label: 'American?', sub: 'add PV of remaining dividends at each node to test exercise', tone: 'accent' }], perRow: 4 }
```

:::example The December 100 call, three consistent ways
With \(\sigma\) = {{ pct(sig, 0) }}:

- Escrowed Black-Scholes, spot \(100 - {{ num(PV, 4) }}\) = {{ num(100 - PV, 4) }}, no yield: **{{ usd(escrowBS, 4) }}**.
- Black-Scholes on $100 with the equivalent yield \(q_{\text{eq} } = -\tfrac{365}{30}\ln(1 - {{ num(PV / 100, 6) }})\) = {{ pct(qEq, 2) }}: {{ usd(qEqBS, 4) }}.
- A 2,000-step European tree with the $0.50 dropped on day {{ num(tDivDays, 1) }}: {{ usd(treeEuro, 4) }}.

The chain, pricing with a 2% yield, says {{ usd(C[100].theo, 4) }}: {{ usd(C[100].theo - escrowBS, 4) }} too much, about {{ pct((C[100].theo - escrowBS) / escrowBS, 0) }} of the option's value. The equivalent yield for December is about three times the 2% the chain uses, because a whole quarter's dividend falls inside a one-month option.
:::

One refinement matters for careful work. If 30% is the volatility of the whole $100 share, the risky part \(S^*\) must be slightly more volatile, because the escrowed dividend is riskless: approximately \(\sigma^* = \sigma\,S/(S - \text{PV}(D))\) = {{ pct(sigStar, 2) }}. With that adjustment the escrowed price is {{ usd(escrowAdj, 4) }}. For one $0.50 dividend on a $100 stock the effect is under two cents; for large dividends or long-dated options it is not, and desks either adjust \(\sigma\) or use trees that drop the stock by the dividend at the ex-date directly.

## Repricing ACME's December options

The December options are American, so the tree prices them with early exercise and the $0.50 on day {{ num(tDivDays, 1) }}. The table compares the chain's theoretical values (2% yield, European) with the escrowed European value and the American tree value.

| Strike | Call: chain | Call: escrowed | Call: American | Put: chain | Put: escrowed | Put: American |
|---|---|---|---|---|---|---|
| 90 | {{ usd(C[90].theo, 3) }} | {{ usd(C[90].euro, 3) }} | {{ usd(C[90].amer, 3) }} | {{ usd(P[90].theo, 3) }} | {{ usd(P[90].euro, 3) }} | {{ usd(P[90].amer, 3) }} |
| 95 | {{ usd(C[95].theo, 3) }} | {{ usd(C[95].euro, 3) }} | {{ usd(C[95].amer, 3) }} | {{ usd(P[95].theo, 3) }} | {{ usd(P[95].euro, 3) }} | {{ usd(P[95].amer, 3) }} |
| 100 | {{ usd(C[100].theo, 3) }} | {{ usd(C[100].euro, 3) }} | {{ usd(C[100].amer, 3) }} | {{ usd(P[100].theo, 3) }} | {{ usd(P[100].euro, 3) }} | {{ usd(P[100].amer, 3) }} |
| 105 | {{ usd(C[105].theo, 3) }} | {{ usd(C[105].euro, 3) }} | {{ usd(C[105].amer, 3) }} | {{ usd(P[105].theo, 3) }} | {{ usd(P[105].euro, 3) }} | {{ usd(P[105].amer, 3) }} |
| 110 | {{ usd(C[110].theo, 3) }} | {{ usd(C[110].euro, 3) }} | {{ usd(C[110].amer, 3) }} | {{ usd(P[110].theo, 3) }} | {{ usd(P[110].euro, 3) }} | {{ usd(P[110].amer, 3) }} |

Three things stand out. Every call is worth less and every put more once the full $0.50 comes out of the forward. The European effect grows with the strike for puts, from {{ num(cents(P[90].euro - P[90].theo), 1) }} cents at 90 to {{ num(cents(P[110].euro - P[110].theo), 1) }} cents at 110, because a deeper in-the-money put moves nearly one for one with the forward. And early exercise claws much of the dividend back for deep in-the-money calls: the American 90 call is only {{ num(cents(C[90].theo - C[90].amer), 1) }} cents below the chain, against {{ num(cents(C[90].theo - C[90].euro), 1) }} cents for its European version, because a holder who exercises on Dec 9 collects the dividend. That is the subject of the [next Lesson](#advanced-02-american-exercise).

```figure compare
{ caption: `American value with the real dividend minus the chain's 2%-yield value, in cents per share. Calls lose up to ${num(cents(C[100].theo - C[100].amer), 1)} cents near the money; puts gain, up to ${num(cents(P[110].amer - P[110].theo), 1)} cents at the 110 strike.`, alt: 'Grouped bars by strike from 90 to 110: negative bars for calls, positive bars for puts that grow with the strike.', series: [{ name: 'Calls', tone: 'call' }, { name: 'Puts', tone: 'put' }], groups: ks.map((k) => ({ label: `${k} strike`, values: [cents(C[k].amer - C[k].theo), cents(P[k].amer - P[k].theo)] })), fmt: 'num', axisFmt: 'num0' }
```

How big is that? The chain's December 100 put is offered at {{ usd(P[100].ask) }}. With the dividend priced properly it is worth {{ usd(P[100].amer, 3) }}, more than the ask. In the Course's fictional market the chain is the market, so this is a modelling gap, not a trade; in a real market, quotes reflect the real dividend, and a desk whose model used a yield would see "rich" puts and "cheap" calls everywhere and lose money acting on them.

## The fingerprints of a wrong dividend

Desks rarely see a dividend error directly. They see it in implied volatilities. Suppose the market prices the December options with the real dividend, and you back out implied volatility with the 2%-yield formula. The call and put at the same strike, which [[put-call parity]] says must show the same volatility, come out different.

```figure line
{ caption: `Implied volatility read off dividend-aware American prices with the 2%-yield formula. Calls read too low and puts too high: at the 100 strike, ${pct(C[100].iv, 2)} against ${pct(P[100].iv, 2)}, a ${num((P[100].iv - C[100].iv) * 100, 1)}-point gap around the chain's ${pct(sig, 1)}.`, alt: 'Three lines across December strikes 90 to 110: the chain smile in the middle, implied vols from calls below it, implied vols from puts above it.', x: { min: 90, max: 110, fmt: 'strike', label: 'December strike' }, y: { fmt: 'pct1', label: 'Implied volatility' }, series: [{ name: 'Chain smile', tone: 'ink', points: ks.map((k) => [k, C[k].sigma]) }, { name: 'Read from calls', tone: 'call', dash: true, points: ks.map((k) => [k, C[k].iv]) }, { name: 'Read from puts', tone: 'put', dash: true, points: ks.map((k) => [k, P[k].iv]) }] }
```

A call-put volatility gap at the same strike is the classic fingerprint of a wrong forward: an error in the dividend, or in the borrow rate for hard-to-borrow stocks. The professional response is to stop assuming the dividend and read it from the market. For European prices, parity with a discrete dividend says \(C - P = S - \text{PV}(D) - K e^{-rT}\), so
\[ \text{PV}(D)_{\text{implied} } = S - K e^{-rT} - (C - P) . \]
Applied to the escrowed December 100 call and put, whose difference is {{ usd(parityGap, 4) }}, it returns {{ usd(impliedPV, 4) }}, the present value of the $0.50. American prices need a small correction for early exercise, which desks make with the tree; the principle is the same. Desks fit an implied dividend (or an implied forward) for every expiration first, and only then fit volatilities, so that calls and puts agree.

## Across expirations

The yield's error is not the same for every expiration. Before December 10 there is no dividend at all, so for the November weeklies the yield charges for a dividend that never comes: the 9-day 100 call is worth {{ usd(wk0, 3) }} with no dividend against {{ usd(wkY, 3) }} with the yield. Over a long horizon the lumps average out. Assuming, for this picture only, that ACME keeps paying $0.50 every three months on the 10th of December, March, June and September, the 394-day LEAPS forward is {{ usd(leaps.d) }} with discrete dividends against {{ usd(leaps.y) }} with the yield.

```figure line
{ caption: `ACME's forward price over 394 days with $0.50 every quarter (an assumed schedule after March) against the 2% yield. The staircase crosses the smooth curve repeatedly: the yield overstates dividends just before each ex-date and understates them just after. Dots mark the listed expirations; at the LEAPS expiration the two are ${usd(Math.abs(leaps.d - leaps.y))} apart.`, alt: 'A sawtooth forward curve with 50-cent drops every three months, crossing a smooth, slowly rising yield forward curve.', x: { min: 0, max: 394, fmt: 'num0', label: 'Days from today' }, y: { fmt: 'usd', label: 'Forward price' }, series: [{ name: '2% yield', tone: 'muted', dash: true, points: yearDays.map((d) => [d, 100 * Math.exp((RATE - ACME.q) * d / 365)]) }, { name: '$0.50 every quarter', tone: 'accent', points: yearDays.map((d) => [d, fwdDisc(d / 365)]) }], dots: expF.filter((e) => e.dte >= 30).map((e) => ({ x: e.dte, y: e.d, tone: 'accent' })) }
```

:::practice How desks handle dividends
Single-stock desks price with discrete cash dividends: the announced dividend for the next ex-date, and a forecast (or a market-implied value) for later ones, often switching to a proportional dividend for far-dated expirations so that a falling stock does not end up paying a fixed dividend larger than it can afford. Index desks use a yield or a term structure of yields, because hundreds of components spread their dividends across the calendar. The Course's chain uses a yield throughout so that one model produces every number; Lessons whose point depends on the discrete dividend, such as [early exercise](#core-07-early-exercise), price it with the tree, as this one does.
:::

The pricer uses a continuous yield, so it can mimic the escrowed European price by using the equivalent yield. It starts at {{ pct(qEq, 2) }}, the December equivalent, where it shows the dividend-aware December 100 call. Slide the yield down to 2% to see the chain's number, and note how much a one-month option depends on getting one dividend right.

```tool pricer
{ S: 100, K: 100, dte: 30, iv: sig, r: RATE, q: qEq, type: 'call' }
```

:::key
A known cash dividend comes out of the share price on one day, not evenly. The escrowed dividend model prices European options with Black-Scholes on \(S - \text{PV}(D)\) and no yield, which equals the yield formula with \(q_{\text{eq} } = -\ln(1 - \text{PV}(D)/S)/T\); a tree adds the dividend back at each node to handle early exercise. For ACME's December options, whose life contains a full $0.50 dividend, the equivalent yield is {{ pct(qEq, 1) }}, not 2%: the chain overprices the 100 call by {{ num(cents(C[100].theo - C[100].amer), 0) }} cents and underprices the 100 put by {{ num(cents(P[100].amer - P[100].theo), 0) }} cents. A call-put implied-volatility gap at one strike is the sign of a wrong dividend.
:::

```quiz
- q: >-
    In the escrowed dividend model, which Black-Scholes inputs give the European December 100 call?
  choices:
    - >-
      Spot {{ usd(100 - PV, 4) }} and no dividend yield
    - >-
      Spot $100.00 and a 2% yield
    - >-
      Spot {{ usd(100 - PV, 4) }} and a 2% yield
  answer: 0
  explain: >-
    The model subtracts the present value of the dividend due before expiration, {{ usd(PV, 4) }}, and prices the rest as a non-dividend stock: spot {{ usd(100 - PV, 4) }}, \(q = 0\), giving {{ usd(escrowBS, 4) }}. Spot $100 with a 2% yield is the chain's approximation, {{ usd(C[100].theo, 4) }}. Lowering the spot and also applying the yield counts the dividend twice.
- q: >-
    The chain's December 105 put is worth {{ usd(P[105].theo, 3) }}. Priced with the real $0.50 dividend on {{ exDate }}, as an American option, which is closest?
  choices:
    - >-
      {{ usd(P[105].amer, 3) }}, because the full dividend lowers the forward and helps the put
    - >-
      {{ usd(P[105].theo - (P[105].amer - P[105].theo), 3) }}, because dividends hurt option holders
    - >-
      {{ usd(P[105].theo, 3) }}; one dividend is too small to matter
  answer: 0
  explain: >-
    The share drops by $0.50 on {{ exDate }}, while the 2% yield removes only {{ usd(yieldTake, 2) }} over the month. A lower forward raises puts: the tree gives {{ usd(P[105].amer, 3) }}, {{ num(cents(P[105].amer - P[105].theo), 1) }} cents more. Dividends hurt call holders, not put holders. And {{ num(cents(P[105].amer - P[105].theo), 1) }} cents is most of the option's {{ usd(P[105].ask - P[105].bid) }} bid-ask spread.
- q: >-
    The November 27 weekly 100 call expires before ACME's ex-dividend date. The chain prices it with the 2% yield at {{ usd(wkY, 3) }}. What is it worth with the dividend treated correctly?
  choices:
    - >-
      {{ usd(wk0, 3) }}, with no dividend at all, because none is paid before it expires
    - >-
      Less than {{ usd(wkY, 3) }}, because the $0.50 must be subtracted
    - >-
      Exactly {{ usd(wkY, 3) }}; the yield is the right average
  answer: 0
  explain: >-
    No dividend is paid during the weekly's life, so the right model has \(q = 0\): {{ usd(wk0, 3) }}. Subtracting the $0.50 would charge the option for a payment that happens after it expires. The 2% yield is a long-run average; for a short option it is right only by accident.
- q: >-
    Backing out implied vols with your 2%-yield model, you find the December 100 call at {{ pct(C[100].iv, 1) }} and the put at {{ pct(P[100].iv, 1) }}. What is the most likely explanation?
  choices:
    - >-
      Puts are in demand, so the market charges extra volatility for them; sell puts and buy calls
    - >-
      Your forward is wrong: the market prices the full $0.50 dividend; reprice with it, or back out the implied dividend from parity
    - >-
      The model needs more tree steps
  answer: 1
  explain: >-
    For European prices, parity forces a call and a put at the same strike to the same implied volatility once the forward is right (American ones nearly so), so a gap of {{ num((P[100].iv - C[100].iv) * 100, 1) }} points at one strike points at the forward, not at demand. Repriced in an American tree with the dividend included, both come back to the chain's {{ pct(sig, 0) }}. Trading the gap would be trading your own model error. More steps cannot fix a wrong input.
```
