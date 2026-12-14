---
title: Trading a product launch with a spread
summary: Choose a structure for a bullish view with a fixed budget, decide what to do when the stock gets there early, and handle expiration day near the short strike.
kind: scenario
---

```calc
const env = { r: RATE, q: ACME.q };
const dec = chain(ACME, { dte: 30 });
const R = (k) => dec.rows.find((r) => r.strike === k);
const fillD = (m) => Math.ceil((m + 0.02) * 20 - 1e-9) / 20;
const fillC = (m) => Math.floor((m - 0.02) * 20 + 1e-9) / 20;
const n = 5;
const c100 = R(100).call, c105 = R(105).call, p95 = R(95).put;
const bcFill = fillD(c100.mid - c105.mid);
const bc = [
  { kind: 'call', qty: n, strike: 100, premium: bcFill + c105.mid, dte: 30, iv: c100.iv },
  { kind: 'call', qty: -n, strike: 105, premium: c105.mid, dte: 30, iv: c105.iv },
];
const bcs = payoff.summary(bc);
const callsN = Math.floor(1000 / (c100.ask * 100));
const ratioFill = fillD(c100.mid - 2 * c105.mid);
// step 2: Dec 2, ACME at 106, 16 days left
const mid2 = chain(ACME, { dte: 16, spot: 106 });
const R2 = (k) => mid2.rows.find((r) => r.strike === k).call;
const close2 = fillC(R2(100).mid - R2(105).mid);
const profit2 = (close2 - bcFill) * 100 * n;
const up2 = fillD(R2(105).mid - R2(110).mid);
// step 3: expiration day, 3:30 p.m., ACME at 105.10, about half a trading day left
const S3 = 105.10, T3 = 0.5 / 365;
const v = (K) => bs.price({ S: S3, K, T: T3, r: RATE, q: ACME.q, sigma: smileIV(ACME, K, T3), type: 'call' });
const sprd3 = v(100) - v(105);
const close3 = fillC(sprd3);
const short3 = Math.ceil((v(105) + 0.02) * 20) / 20;
const launch = '2026-12-01';
const callsL = [{ kind: 'call', qty: callsN, strike: 100, premium: c100.ask }];
const ratioL = [{ kind: 'call', qty: n, strike: 100, premium: ratioFill + 2 * c105.mid }, { kind: 'call', qty: -2 * n, strike: 105, premium: c105.mid }];
const rrFill = fillD(c105.mid - p95.mid);
const rrL = [{ kind: 'put', qty: -n, strike: 95, premium: p95.mid }, { kind: 'call', qty: n, strike: 105, premium: p95.mid + rrFill }];
const at = (l, x) => payoff.pnlAtExpiry(l, x);
const afterLaunch = Math.round((Date.parse(expiryDate(30)) - Date.parse(launch)) / 864e5);
const holdVsClose = (x) => at(bc, x) - profit2;
const gr = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const lock3 = (close3 - bcFill) * 100 * n, full3 = (5 - bcFill) * 100 * n;
```

This exercise puts the Module's spreads to work on one trade, from choosing the structure to expiration day.

```figure timeline
{ caption: `The trade's calendar: you decide today, the product launches on ${longDate(launch)}, and the December options expire 30 days from now, on ${longDate(expiryDate(30))}, ${afterLaunch} days after the catalyst.`, alt: `Timeline from ${longDate(TODAY)} to ${longDate(expiryDate(30))}: today, the product launch on ${longDate(launch)}, and December expiration on ${longDate(expiryDate(30))}.`, start: TODAY, end: expiryDate(30), events: [{ date: TODAY, label: 'Today: ACME $100', tone: 'ink' }, { date: launch, label: 'Product launch', tone: 'warn' }, { date: expiryDate(30), label: 'December expiration', tone: 'accent' }], spans: [{ from: launch, to: expiryDate(30), label: `${afterLaunch} days after the catalyst` }] }
```

```figure ladder
{ caption: 'The view in prices: ACME at $100 today, a target band of $105 to $108 by mid-December, and no expectation of anything far beyond it.', alt: 'Price ladder from $90 to $120: ACME at $100 and a shaded target band from $105 to $108.', min: 90, max: 120, points: [{ x: 100, label: 'ACME today', tone: 'ink' }], zones: [{ from: 105, to: 108, label: 'Target $105–$108', tone: 'accent' }, { from: 108, label: 'Not expected', tone: 'neutral' }] }
```


```scenario
setup: >-
  It is Wednesday, November 18; ACME is at $100. ACME launches a new product on December 1, and you expect the stock to rise to about $105–$108 by mid-December. You do not expect it to double. You are willing to lose at most $1,000 on the idea, and you do not have approval for naked options.
steps:
  - prompt: >-
      Which trade expresses the view within your limits? All use the December expiration (30 days).
    choices:
      - text: >-
          Buy {{ int(callsN) }} December 100 calls at the ask, {{ usd(c100.ask) }} each.
        grade: acceptable
        feedback: >-
          It fits the budget ({{ usd(callsN * c100.ask * 100) }}) and has unlimited upside, but you are paying for rallies you do not expect. At your $105 target the calls make only {{ usd(callsN * (105 - 100 - c100.ask) * 100) }}, and the break-even is {{ usd(100 + c100.ask) }}.
      - text: >-
          Buy five December 100/105 bull call spreads at {{ usd(bcFill) }}.
        grade: best
        feedback: >-
          The risk is exactly {{ usd(-bcs.maxLoss) }}, the max profit of {{ usd(bcs.maxProfit) }} arrives at your $105 target, and the break-even is {{ usd(bcs.breakevens[0]) }}. You gave up gains above $105, which your view says you do not expect anyway.
      - text: >-
          Enter five 1×2 call ratio spreads (long the 100 call, short two 105 calls) for {{ usd(ratioFill) }} each.
        grade: poor
        feedback: >-
          The tent peaks at your target, but each ratio spread carries a naked short call. Five of them lose $500 for every dollar ACME rises above about {{ usd(105 + 5 - ratioFill) }}, without limit, and you do not have naked-option approval. A launch that goes better than expected becomes your worst case.
      - text: >-
          Enter five bullish risk reversals: sell the December 95 put, buy the December 105 call.
        grade: poor
        feedback: >-
          They cost almost nothing, but five short 95 puts commit you to buying 500 shares at $95 if the launch disappoints. At $85 that is a loss of about {{ usd((95 - 85) * 100 * n) }}, five times your limit, and the short puts are naked.
  - prompt: >-
      You bought the five spreads. The launch goes well. On Wednesday, December 2, with 16 days left, ACME is at $106. The spread can be sold at about {{ usd(close2) }}, a profit of {{ usd(profit2) }}. Its maximum value at expiration is $5.00. What do you do?
    choices:
      - text: >-
          Close all five spreads and take the {{ usd(profit2) }}.
        grade: best
        feedback: >-
          The catalyst you traded has happened. Holding on is a new bet: you would risk the {{ usd(close2 * 100 * n) }} the spreads are worth now to make {{ usd((5 - close2) * 100 * n) }} more, and only if ACME is still above $105 in 16 days. Taking a profit once the thesis has played out is how professionals keep winners.
      - text: >-
          Hold all five to expiration for the full {{ usd(bcs.maxProfit) }}.
        grade: acceptable
        feedback: >-
          It can work, and ACME only needs to stay above $105. But you are now risking {{ usd(close2 * 100 * n) }} of current value to gain {{ usd((5 - close2) * 100 * n) }}, with the news already out. If you hold, do it as a decision, with a level at which you will close, not by default.
      - text: >-
          Roll up: sell the 100/105 spreads and buy five 105/110 call spreads at about {{ usd(up2) }}.
        grade: acceptable
        feedback: >-
          This banks the {{ usd(profit2) }} and places a new bet that ACME reaches $110. The new spreads risk {{ usd(up2 * 100 * n) }}, more than your original $1,000 budget, on a move your view did not include. It is a reasonable trade only if you have a new reason to expect it.
      - text: >-
          Buy five more 100/105 spreads at the current price, since the trade is working.
        grade: poor
        feedback: >-
          New spreads would cost about {{ usd(fillD(R2(100).mid - R2(105).mid)) }} to make at most $5.00: risking {{ usd(fillD(R2(100).mid - R2(105).mid) * 100 * n) }} to make {{ usd((5 - fillD(R2(100).mid - R2(105).mid)) * 100 * n) }}. A trade that worked does not make the next one at a worse price a good idea.
  - prompt: >-
      Suppose you held. It is now Friday, December 18, expiration day, 3:30 p.m. Eastern. ACME is at {{ usd(S3) }}, just above your short strike. The five spreads can be sold at about {{ usd(close3) }} each. What do you do?
    choices:
      - text: >-
          Sell the five spreads now as one order.
        grade: best
        feedback: >-
          You lock in about {{ usd((close3 - bcFill) * 100 * n) }} and walk away flat. Giving up the last {{ usd((5 - close3) * 100 * n) }} of the theoretical maximum removes all uncertainty about exercise and assignment over the weekend.
      - text: >-
          Let them expire. ACME is above $105, so everything will be exercised and assigned and you will be flat.
        grade: poor
        feedback: >-
          Your long 100 calls will be exercised, so you will buy 500 shares. Your short 105 calls are only ten cents in the money: if ACME slips after the close, many holders will not exercise, and you may not be assigned. You could start Monday long 500 ACME, $50,000 of stock, with no hedge. A $3 drop over the weekend would cost $1,500. That is pin risk.
      - text: >-
          Buy back only the five short 105 calls for about {{ usd(short3) }} each, and let the long 100 calls be exercised.
        grade: acceptable
        feedback: >-
          This removes the uncertainty, but by design you will own 500 ACME at $100 on Monday, a $50,000 position. That is fine if you want the shares and can pay for them; if not, it is a needless risk. Selling the spread closes everything in one step.
      - text: >-
          Sell only the five long 100 calls and let the short 105 calls expire.
        grade: poor
        feedback: >-
          This leaves five naked short calls ten cents in the money at the close. If they are assigned, you will be short 500 shares on Monday with nothing to cover them, and your account may not even be approved for that position.
wrap: >-
  The spread did its job because its shape matched the view: a defined risk equal to the budget, and a maximum payoff at the target. The ratio spread and the risk reversal looked cheaper but hid tails far beyond the budget. Once the catalyst had passed, the remaining trade was a new and worse bet. And on expiration day, a stock sitting near the short strike is a reason to close, not to wait.
```

The first decision in pictures: each panel is one of the four trades, profit or loss at December expiration across a wide range of outcomes, with the $1,000 budget in mind.

```figure payoffs
{ caption: `The four trades from the first decision, from $85 to $125. Only the spreads (top right) keep the worst case at the $1,000 budget and pay most at the $105 target. The calls (top left) pay for rallies you do not expect; the ratio spreads (bottom left) lose without limit above ${usd(105 + 5 - ratioFill)}; the risk reversals (bottom right) lose ${usd(-at(rrL, 85), 0)} at $85.`, alt: 'Four small payoff charts: long 100 calls, five 100/105 bull call spreads, five 1x2 call ratio spreads, and five bullish risk reversals.', cols: 2, panels: [
  { title: `${callsN} long 100 calls`, tone: 'call', legs: callsL, range: [85, 125], notes: [`Cost ${usd(callsN * c100.ask * 100, 0)}; at $105: ${signedUsd(at(callsL, 105), 0)}`, `Break-even ${usd(100 + c100.ask)}`], openTop: true },
  { title: 'Five 100/105 call spreads', tone: 'accent', legs: bc, range: [85, 125], notes: [`Cost ${usd(-bcs.maxLoss, 0)}; at $105: ${signedUsd(bcs.maxProfit, 0)}`, `Break-even ${usd(bcs.breakevens[0])}`] },
  { title: 'Five 1×2 call ratios', tone: 's4', legs: ratioL, range: [85, 125], notes: [`Cost ${usd(ratioFill * 100 * n, 0)}; at $105: ${signedUsd(at(ratioL, 105), 0)}`, `At $120: ${signedUsd(at(ratioL, 120), 0)}; naked calls`], openBottom: true },
  { title: 'Five risk reversals (95/105)', tone: 's3', legs: rrL, range: [85, 125], notes: [`Cost ${usd(rrFill * 100 * n, 0)}; at $105: ${signedUsd(at(rrL, 105), 0)}`, `At $85: ${signedUsd(at(rrL, 85), 0)}; naked puts`], openTop: true }] }
```

The second decision turns on what holding still risks against what it can add; the third on what letting the spreads expire can leave you holding.

```figure line
{ caption: `The second decision on December 2, with ACME at $106. The line is what holding the five spreads to expiration adds to closing them now, by where ACME ends; the zero line is closing now for ${signedUsd(profit2, 0)}. Holding adds at most ${signedUsd(holdVsClose(110), 0)}, from $105 up; below $100 it takes away ${usd(-holdVsClose(95), 0)}, the whole value the spreads have today.`, alt: 'A line of the gain or loss from holding instead of closing, against ACME at December expiration: flat at a large loss below $100, rising between $100 and $105, flat at a small gain above $105.', x: { min: 96, max: 110, fmt: 'strike', label: 'ACME price at December expiration' }, y: { fmt: 'usd0', zero: true, label: 'Holding minus closing now' }, series: [{ name: 'Hold five spreads instead of closing', tone: 'accent', points: gr(96, 110).map((x) => [x, holdVsClose(x)]) }], marks: [{ x: 106, label: 'ACME now $106' }], dots: [{ x: 108, y: holdVsClose(108), label: `Above $105: ${signedUsd(holdVsClose(108), 0)}`, tone: 'gain', below: true, anchor: 'middle' }, { x: 98, y: holdVsClose(98), label: `Below $100: ${signedUsd(holdVsClose(98), 0)}`, tone: 'loss', below: false, anchor: 'middle' }] }
```

```figure flow
{ caption: `The third decision, at 3:30 p.m. on expiration day with ACME at ${usd(S3)}. Selling the five spreads now locks in ${signedUsd(lock3, 0)}. Holding into the close means your long 100 calls are exercised for certain; what you own on Monday then depends on whether the holders of the 105 calls exercise, which you cannot control.`, alt: `Flow: expiration day at 3:30 p.m. with ACME at ${usd(S3)}; you hold into the close and buy 500 shares at $100 on the long calls; then two branches: the short 105 calls are assigned and you are flat with ${signedUsd(full3, 0)}, or they are not and you own 500 ACME over the weekend.`, steps: [{ label: 'Dec 18, 3:30 p.m.', sub: `ACME ${usd(S3)}; selling now: ${signedUsd(lock3, 0)}`, tone: 'ink' }, { label: 'Hold into the close', sub: 'long 100 calls exercised: you buy 500 at $100', tone: 'warn' }], branches: [{ label: 'Short 105 calls assigned', sub: `shares go out at $105: flat, ${signedUsd(full3, 0)}`, tone: 'gain', edge: 'ACME stays above $105' }, { label: 'Not assigned', sub: `long 500 ACME (${usd(S3 * 500, 0)}) over the weekend; a $3 drop costs ${usd(3 * 500, 0)}`, tone: 'loss', edge: 'ACME slips after the close' }] }
```

The builder holds the five spreads you chose; move the price to $106 and the days passed to 14 to see the value at the second decision.

```tool position-builder
{ title: 'Five December 100/105 bull call spreads', legs: bc, range: [92, 115] }
```
