---
title: Building the surface from quotes
summary: Turn a chain of bid and ask quotes into implied volatilities across strikes and expirations, and plot them against log-moneyness and total implied variance so the whole surface can be compared, checked and fitted.
builds_on: [core-06-skew-and-smile, core-06-term-structure-and-vix, core-04-black-scholes, core-04-put-call-parity, advanced-02]
---

```calc
const S = ACME.spot, r = RATE, q = ACME.q;
const fwd = (dte) => bs.forward({ S, T: dte / 365, r, q });
const slice = (dte) => {
  const c = chain(ACME, { dte });
  const T = c.T, F = fwd(dte);
  return c.rows.map((row) => {
    const type = row.strike < F ? 'put' : 'call';
    const o = row[type];
    const iv = (p) => bs.impliedVol({ price: p, S, K: row.strike, T, r, q, type });
    const vol = iv(o.mid);
    return { K: row.strike, type, bid: o.bid, ask: o.ask, mid: o.mid, vol, volBid: o.bid > 0 ? iv(o.bid) : NaN, volAsk: iv(o.ask), k: Math.log(row.strike / F), w: vol * vol * T, T, keep: o.bid > 0, chainIv: o.iv };
  });
};
const s30 = slice(30);
const kept = (dte) => slice(dte).filter((p) => p.keep);
const p30 = (K) => s30.find((p) => p.K === K);
const fmtVol = (v) => (Number.isFinite(v) ? pct(v, 1) : '—');
const tbl30 = ['| Strike | Option used | Bid | Ask | Mid | IV at bid | IV at mid | IV at ask |', '|---|---|---|---|---|---|---|---|']
  .concat(s30.map((p) => `| ${p.K} | ${p.type} | ${usd(p.bid)} | ${usd(p.ask)} | ${usd(p.mid, 3)} | ${fmtVol(p.volBid)} | ${fmtVol(p.vol)} | ${fmtVol(p.volAsk)} |`)).join('\n');
// forward from parity at the 100 strike, 30 days
const c30 = chain(ACME, { dte: 30 });
const r100 = c30.rows.find((x) => x.strike === 100);
const T30 = 30 / 365;
const fParity = 100 + Math.exp(r * T30) * (r100.call.mid - r100.put.mid);
// junk quotes
const s2 = slice(2);
const p2 = (K) => s2.find((p) => p.K === K);
// normalized price check on the December 105 call
const e105 = p30(105);
const d1n = (-e105.k + e105.w / 2) / Math.sqrt(e105.w);
const d2n = d1n - Math.sqrt(e105.w);
const cNorm = normal.cdf(d1n) - Math.exp(e105.k) * normal.cdf(d2n);
const cFromKW = Math.exp(-r * T30) * fwd(30) * cNorm;
const cBS = bs.price({ S, K: 105, T: T30, r, q, sigma: e105.vol, type: 'call' });
// ATM-forward surface values
const dtes = EXPIRATIONS.map((e) => e.dte);
const atmF = (d) => smileIV(ACME, fwd(d), d / 365);
const wAtm = (d) => atmF(d) ** 2 * d / 365;
const fwdVol = (d1, d2) => Math.sqrt((wAtm(d2) - wAtm(d1)) / ((d2 - d1) / 365));
const pairs = dtes.slice(1).map((d, i) => [dtes[i], d]);
const showD = [30, 58, 121, 394];
const tones = ['call', 'put', 's3', 's4'];
```

A [[volatility surface]] is implied volatility as a function of two things at once: strike and expiration. Every option desk keeps one for every underlying it trades. It is how the desk prices options that have no fresh quote, marks its positions at the end of the day, quotes clients, and decides which options look cheap or rich against their neighbours. The Core Track looked at its two cross-sections, the [skew](#core-06-skew-and-smile) across strikes and the [term structure](#core-06-term-structure-and-vix) across expirations. This Module treats the surface as one object. The first job is to build it from what the market actually shows: a chain of bids and asks.

## From a quote to a volatility

Take the ACME December expiration, 30 days out, with ACME at $100. The work for each strike has four steps.

**1. Find the forward.** The forward price \( F = S e^{(r-q)T} \) is the centre of the market's distribution for the stock at expiration, so it, rather than spot, is the natural reference point. For December, \( F \) = {{ usd(fwd(30), 3) }}. A desk does not need to know \( r \) and \( q \) to find it: by [put-call parity](#core-04-put-call-parity), \( C - P = e^{-rT}(F - K) \), so \( F = K + e^{rT}(C - P) \) at any strike. With the December 100 mids, {{ usd(r100.call.mid, 3) }} for the call and {{ usd(r100.put.mid, 3) }} for the put, that gives {{ usd(fParity, 3) }}, within a couple of cents of the formula; the gap is tick rounding in the quotes.

**2. Use the out-of-the-money option.** At each strike, use the put if the strike is below the forward and the call if it is above. Out-of-the-money options are the ones that trade, their prices are pure extrinsic value, and for an American option like ACME's they carry almost no early-exercise premium, so the European Black-Scholes formula fits them. An in-the-money option's price is mostly intrinsic value, and a one-tick error in it moves the implied volatility a lot.

**3. Invert Black-Scholes at the mid.** Solve for the volatility that makes the Black-Scholes price equal the mid ([[implied volatility]] from Core). Inverting at the bid and at the ask as well shows how much the market really pins the number down.

**4. Throw away quotes that say nothing.** A strike whose out-of-the-money option has no bid tells you only that someone will sell it for a few cents. Its "mid" is half the minimum ask, and the volatility backed out of it is noise.

```figure flow
{ caption: 'The pipeline a desk runs on every expiration: one forward per expiration, one out-of-the-money mid per strike, one implied volatility per mid, and only the quotes with a bid survive.', alt: 'Five boxes connected by arrows: chain quotes, forward from parity, out-of-the-money mid, implied volatility, filter on bid, ending in points of log-moneyness and total variance.', steps: [{ label: 'Chain quotes', sub: 'bid and ask per strike' }, { label: 'Forward F', sub: 'from put-call parity' }, { label: 'Out-of-the-money mid', sub: 'puts below F, calls above' }, { label: 'Implied vol', sub: 'invert Black-Scholes' }, { label: 'Keep quotes with a bid', sub: 'drop the rest' }, { label: 'Points (k, w)', sub: 'ready to plot and fit', tone: 'accent' }], perRow: 3 }
```

:::example Building the December slice
Here is the December chain run through those steps. The implied volatility columns use the bid, the mid and the ask of the out-of-the-money option at each strike:

{{ tbl30 }}

Near the money the bid and ask volatilities are one to two points apart: the 100 strike is {{ fmtVol(p30(100).volBid) }} bid, {{ fmtVol(p30(100).volAsk) }} ask. In the wings the price spread is still only a few cents, but the options are so cheap that a few cents is a large share of their value. The 120 call is {{ fmtVol(p30(120).volBid) }} bid and {{ fmtVol(p30(120).volAsk) }} ask, a {{ num((p30(120).volAsk - p30(120).volBid) * 100, 1) }}-point range.

The 70, 75, 125 and 130 strikes have no bid. Their mids imply {{ fmtVol(p30(70).vol) }}, {{ fmtVol(p30(75).vol) }}, {{ fmtVol(p30(125).vol) }} and {{ fmtVol(p30(130).vol) }}, but those numbers come from a minimum-tick ask, not from anyone's view of ACME. They are dropped, leaving {{ int(kept(30).length) }} usable strikes from {{ usd(kept(30)[0].K, 0) }} to {{ usd(kept(30)[kept(30).length - 1].K, 0) }}.
:::

```figure compare
{ caption: `The width of the market in volatility points, ask IV minus bid IV, for the December strikes that have a bid. It is ${num((p30(100).volAsk - p30(100).volBid) * 100, 1)} points at the money and ${num((p30(120).volAsk - p30(120).volBid) * 100, 1)} at the 120 strike: the wings of a smile are pinned down far less tightly than the middle.`, alt: 'Bar chart of ask implied volatility minus bid implied volatility for each December strike from 80 to 120; the bars are short in the middle and tall at both ends.', series: [{ name: 'Ask IV minus bid IV', tone: 'accent' }], groups: kept(30).map((p) => ({ label: `${p.K}`, values: [(p.volAsk - p.volBid) * 100] })), fmt: 'num', axisFmt: 'num0', xLabel: 'December strike' }
```

The short expirations show the filter's importance most. Two days from expiration, only the 100 strike has a bid on its out-of-the-money side. The 110 call is quoted at nothing bid, {{ usd(p2(110).ask) }} ask, and its mid implies {{ fmtVol(p2(110).vol) }} against {{ fmtVol(p2(110).chainIv) }} on the surface the chain is built from. A desk that fitted that point would bend its two-day smile into nonsense. In practice a desk keeps a slice's wings from its own fit, from longer expirations, or from trades, never from no-bid mids.

## Plotting the surface: strike and volatility

Repeat the steps for every listed expiration and you have the raw surface: one cloud of points per expiration. The obvious picture plots implied volatility against strike.

```figure line
{ caption: `Implied volatility from the mids for four ACME expirations. Each smile slopes down from the low strikes; the 30-day smile is the steepest, from ${fmtVol(p30(80).vol)} at the 80 strike to ${fmtVol(p30(115).vol)} at 115, and the 394-day smile is nearly flat.`, alt: 'Four curves of implied volatility against strike from 70 to 130 for 30, 58, 121 and 394 days; the shortest is steepest and lowest in the middle, the longest is flattest and highest.', x: { min: 70, max: 130, fmt: 'strike', label: 'Strike' }, y: { fmt: 'pct', label: 'Implied volatility' }, series: showD.map((d, i) => ({ name: `${d} days`, tone: tones[i], points: kept(d).map((p) => [p.K, p.vol]) })), marks: [{ x: 100, label: 'Spot $100' }] }
```

This picture is honest but hard to use. The strikes mean different things at different expirations: the 85 put is a remote hedge 30 days out and an ordinary one a year out, because a 15% move is far more likely over a year. And each expiration has its own forward, so "at the money" is not even the same strike across the picture. Two changes of coordinates fix this.

## Better coordinates: log-moneyness and total variance

The first change replaces strike with [[log-moneyness]], \( k = \ln(K/F) \): the strike's distance from that expiration's forward, in log terms. A strike at the forward has \( k = 0 \), strikes below have \( k < 0 \), above \( k > 0 \). The December 90 put has \( k \) = {{ num(p30(90).k, 3) }}; the December 110 call {{ num(p30(110).k, 3) }}.

The second replaces implied volatility \( \sigma \) with [[total implied variance]], \( w = \sigma^2 T \): the variance of the log return to expiration that the option price implies. Volatility is an annual rate; total variance is the amount accumulated by expiration. The December 100 strike at {{ fmtVol(p30(100).vol) }} has \( w \) = {{ num(p30(100).w, 5) }}.

These are not arbitrary choices. They are the two numbers Black-Scholes actually depends on, once prices are measured in forward terms.

:::derivation Black-Scholes depends on strike and volatility only through k and w
Start from the Black-Scholes call price with a dividend yield (Core's [Black-Scholes Lesson](#core-04-black-scholes)):

\[ C = S e^{-qT} N(d_1) - K e^{-rT} N(d_2), \qquad d_1 = \frac{\ln(S/K) + (r - q + \tfrac12\sigma^2)T}{\sigma\sqrt{T} }, \qquad d_2 = d_1 - \sigma\sqrt{T}. \]

**Step 1: write spot in terms of the forward.** Since \( F = S e^{(r-q)T} \), multiplying both sides by \( e^{-rT} \) gives \( S e^{-qT} = e^{-rT} F \).

**Step 2: rewrite the log term.** \( \ln(S/K) + (r-q)T = \ln\big(S e^{(r-q)T}/K\big) = \ln(F/K) = -k \).

**Step 3: rewrite the volatility term.** \( \sigma\sqrt{T} = \sqrt{\sigma^2 T} = \sqrt{w} \), and \( \tfrac12 \sigma^2 T = \tfrac12 w \).

**Step 4: substitute into \( d_1 \) and \( d_2 \).**

\[ d_1 = \frac{-k + \tfrac12 w}{\sqrt{w} } = -\frac{k}{\sqrt{w} } + \frac{\sqrt{w} }{2}, \qquad d_2 = d_1 - \sqrt{w} = -\frac{k}{\sqrt{w} } - \frac{\sqrt{w} }{2}. \]

**Step 5: factor out the discounted forward.** Using step 1 and \( K = F e^{k} \):

\[ C = e^{-rT} F \, N(d_1) - e^{-rT} F e^{k} N(d_2) = e^{-rT} F \,\big[ N(d_1) - e^{k} N(d_2) \big]. \]

The bracket, the call price per dollar of discounted forward, is a function of \( k \) and \( w \) alone. Any two options with the same \( k \) and the same \( w \) have the same price per dollar of discounted forward, whatever their expiration, rate or dividend yield.
:::

:::example Checking the formula on the December 105 call
For the December 105 call, \( k \) = {{ num(e105.k, 4) }} and \( w \) = {{ num(e105.w, 5) }} (implied volatility {{ pct(e105.vol, 2) }}, \( T \) = 30/365). Then \( d_1 \) = {{ num(d1n, 4) }}, \( d_2 \) = {{ num(d2n, 4) }}, and the bracket is {{ num(cNorm, 5) }}. Multiplying by the discounted forward, \( e^{-rT}F \) = {{ usd(Math.exp(-r * T30) * fwd(30), 4) }}, gives {{ usd(cFromKW, 4) }}. The Black-Scholes formula in its usual form, at the same volatility, gives {{ usd(cBS, 4) }}: the same number, as it must be, and both reproduce the {{ usd(e105.mid, 3) }} mid the volatility was backed out of.
:::

Three things follow, and they are why every surface model works in these coordinates.

- **Smiles become comparable.** \( k \) measures every strike from its own forward, so "10% below the forward" means the same thing at every expiration.
- **Arbitrage becomes visible.** Lesson 4 shows that at a fixed \( k \), total variance can never fall as expiration lengthens. On a plot of \( w \) against \( k \), the slices must be stacked, longer above shorter, and any crossing is money on the table.
- **Fitting becomes simple.** Lesson 5 fits one smooth formula, SVI, to each slice in these coordinates.

```figure line
{ caption: `Total implied variance against log-moneyness, from the same quotes. The slices stack without crossing, longest on top: at the forward, 100w is ${num(wAtm(9) * 100, 2)} for 9 days, ${num(wAtm(30) * 100, 2)} for 30, ${num(wAtm(58) * 100, 2)} for 58 and ${num(wAtm(121) * 100, 2)} for 121.`, alt: 'Four curves of total variance times 100 against log-moneyness from minus 0.4 to plus 0.3, stacked with the 121-day slice at the top and the 9-day slice at the bottom; none cross.', x: { min: -0.4, max: 0.3, fmt: 'num', label: 'Log-moneyness k = ln(K/F)' }, y: { fmt: 'num', label: 'Total variance w × 100', min: 0 }, series: [121, 58, 30, 9].map((d, i) => ({ name: `${d} days`, flat: d === 9, tone: ['s4', 's3', 'put', 'call'][i], points: kept(d).map((p) => [p.k, p.w * 100]) })), marks: [{ x: 0, label: 'Forward (k = 0)' }] }
```

Try the coordinates yourself. Switch the Tool's smile x-axis between strike and \( \ln(K/F) \), and switch the underlying to HBR to see an index surface built the same way.

```tool vol-surface
{ underlying: 'ACME', view: 'smile' }
```

## The term structure in total variance

Total variance also makes the term structure easy to read. At the forward (\( k = 0 \)), plot \( w \) against \( T \). If implied volatility were the same at every expiration, \( w = \sigma^2 T \) would be a straight line through the origin. ACME's points lie close to such a line, curving up slightly because its at-the-money volatility rises from {{ pct(atmF(9), 1) }} at 9 days to {{ pct(atmF(394), 1) }} at 394 days.

```figure line
{ caption: `At-the-money-forward total variance for every listed ACME expiration (dots on the solid line) against a constant ${pct(atmF(30), 0)} volatility (dashed). Total variance rises with maturity, as it must; the gap at 394 days is the upward-sloping term structure.`, alt: 'Total variance times 100 against days to expiration from 0 to 400: a solid line through seven dots rising slightly faster than a dashed straight line from the origin.', x: { min: 0, max: 400, fmt: 'days', label: 'Days to expiration' }, y: { fmt: 'num', label: 'Total variance w × 100', zero: true }, series: [{ name: 'ACME, at the forward', tone: 'accent', points: [[0, 0]].concat(dtes.map((d) => [d, wAtm(d) * 100])) }, { name: `Constant ${pct(atmF(30), 0)} vol`, tone: 'muted', dash: true, points: [[0, 0], [400, atmF(30) ** 2 * 400 / 365 * 100]] }], dots: dtes.map((d) => ({ x: d, y: wAtm(d) * 100, tone: 'accent' })) }
```

The slope between two expirations is the variance the market expects to accumulate between them. Its square root, annualized, is the forward volatility from Core's [term-structure Lesson](#core-06-term-structure-and-vix):

\[ \sigma_{\text{fwd} }(T_1, T_2) = \sqrt{\frac{w(T_2) - w(T_1)}{T_2 - T_1} }. \]

From December to January, \( w \) rises from {{ num(wAtm(30), 5) }} to {{ num(wAtm(58), 5) }} over 28 days, a forward volatility of {{ pct(fwdVol(30, 58), 1) }}. On a real chain this gap would also carry the earnings premium, because the January expiration contains ACME's earnings report ([Earnings and the crush](#core-06-earnings-and-the-crush)); the Course's smooth surface puts no earnings premium in the January slice, so here the gap is ordinary term structure. A forward variance can never be negative: \( w \) must not fall. When a desk's marks imply a negative forward variance, something is wrong, and Lesson 4 shows how someone else can profit from it.

```figure compare
{ caption: `Forward volatility between each pair of listed expirations, from at-the-money-forward total variance. It runs from ${pct(fwdVol(2, 9), 1)} between the 2-day and 9-day expirations to ${pct(fwdVol(212, 394), 1)} between June and the December 2027 LEAPS.`, alt: 'Bar chart of forward volatility for six intervals between consecutive expirations, rising gently from left to right.', series: [{ name: 'Forward volatility', tone: 's4' }], groups: pairs.map(([a, b]) => ({ label: `${a}→${b} d`, values: [fwdVol(a, b)] })), fmt: 'pct1', axisFmt: 'pct' }
```

:::practice What a desk actually stores
A desk does not store the raw points. Raw points are noisy, missing in the wings and inconsistent from one expiration to the next. It stores a small set of parameters per expiration (Lesson 5's SVI is one common choice), refits them to the quotes many times a day, checks the result for arbitrage (Lesson 4), and interpolates in total variance between expirations, because total variance at fixed \( k \) is the quantity that must grow smoothly with time. Everything priced off the surface, from end-of-day marks to quotes for an odd strike a client asks about, comes from that fitted object, not from the screen directly.
:::

:::key
A volatility surface is built one expiration at a time: find the forward, take the out-of-the-money mid at each strike, invert Black-Scholes, and drop quotes with no bid. Plot it in log-moneyness \( k = \ln(K/F) \) and total implied variance \( w = \sigma^2 T \), the two numbers a Black-Scholes price depends on once it is measured in forward terms. In those coordinates smiles are comparable across expirations, and total variance at fixed \( k \) must rise with maturity.
:::

```quiz
- q: >-
    On the 30-day ACME chain the 125 call is quoted {{ usd(p30(125).bid) }} bid, {{ usd(p30(125).ask) }} ask. Its mid implies {{ fmtVol(p30(125).vol) }}, above the neighbouring strikes. What should the desk do with that point when building the December smile?
  choices:
    - >-
      Keep it: it shows the smile turning up sharply in the right wing
    - >-
      Drop it: with no bid, the mid is half the minimum ask and says nothing about ACME's volatility
    - >-
      Use the ask-implied volatility instead, since someone is willing to sell there
  answer: 1
  explain: >-
    A strike with no bid has no two-sided market. Its mid, {{ usd(p30(125).mid, 3) }}, is fixed by the minimum tick, so the {{ fmtVol(p30(125).vol) }} it implies is an artefact of tick size. Reading it as a sharp upturn in the wing is the tempting mistake; the smile the chain is built on is near {{ fmtVol(p30(125).chainIv) }} there. The ask-implied volatility is just as contaminated: it is the minimum ask, not a view.
- q: >-
    Why does the desk use the put below the forward and the call above it, rather than always using calls?
  choices:
    - >-
      Puts and calls at the same strike have different implied volatilities, and puts are the correct ones on the downside
    - >-
      Out-of-the-money options are the liquid ones, are pure extrinsic value and carry almost no early-exercise premium, so their implied volatility is the most reliable
    - >-
      Black-Scholes cannot price in-the-money calls
  answer: 1
  explain: >-
    By put-call parity a European call and put at one strike share an implied volatility, so the choice is not about which one is "correct". It is about precision: an in-the-money option's price is mostly intrinsic value, so a one-tick error moves its implied volatility a lot, and an in-the-money American option can carry early-exercise value that European Black-Scholes ignores. Black-Scholes prices in-the-money calls perfectly well.
- q: >-
    The December 100 strike shows {{ fmtVol(p30(100).vol) }} implied volatility with 30 days to expiration. What is its total implied variance?
  choices:
    - >-
      {{ num(p30(100).vol ** 2, 4) }}
    - >-
      {{ num(p30(100).w, 5) }}
    - >-
      {{ num(p30(100).vol * Math.sqrt(30 / 365), 4) }}
  answer: 1
  explain: >-
    Total implied variance is \( w = \sigma^2 T \) = {{ num(p30(100).vol, 4) }}² × 30/365 = {{ num(p30(100).w, 5) }}. {{ num(p30(100).vol ** 2, 4) }} is the annual variance, the tempting answer if you forget to scale by time; {{ num(p30(100).vol * Math.sqrt(30 / 365), 4) }} is \( \sigma\sqrt{T} \), the standard deviation of the log return to expiration, which is the square root of \( w \).
- q: >-
    A colleague's marks give at-the-money-forward total variance of 0.0150 for a 58-day expiration and 0.0145 for an 86-day expiration. What does this imply?
  choices:
    - >-
      A low but valid forward volatility between the two expirations
    - >-
      A negative forward variance between them, so the marks are inconsistent and can be arbitraged
    - >-
      Nothing: total variance can fall with maturity when the term structure is inverted
  answer: 1
  explain: >-
    Forward variance between two expirations is \( w(T_2) - w(T_1) \), here negative, which no real volatility can produce. An inverted term structure means implied *volatility* falls with maturity, which is fine; total variance \( \sigma^2 T \) must still rise, because it accumulates over time. Lesson 4 builds the trade that profits from such marks.
```
