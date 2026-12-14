---
title: "Scenario: one day, one iron condor"
summary: Plan, size, enter and manage a same-day HBR iron condor through a market drop, using the settlement, Greek and sizing lessons of this Module.
kind: scenario
---

```calc
const T0 = 6.5 / 24 / 365;
const T1 = 2.5 / 24 / 365;
const iv = (K, T) => smileIV(HBR, K, T);
const fair = (S, K, T, type) => bs.price({ S, K, T, r: RATE, q: HBR.q, sigma: iv(K, T), type });
const quote = (K, type) => {
  const p = fair(5000, K, T0, type);
  const half = Math.max(0.01, p * 0.02) + 0.2;
  const t = p < 3 ? 0.01 : 0.05;
  return { p, bid: Math.max(0, Math.floor((p - half) / t) * t), ask: Math.ceil((p + half) / t) * t };
};
const p4950 = quote(4950, 'put');
const p4975 = quote(4975, 'put');
const c5025 = quote(5025, 'call');
const c5050 = quote(5050, 'call');
const icMid = p4975.p - p4950.p + c5025.p - c5050.p;
const icNat = p4975.bid - p4950.ask + c5025.bid - c5050.ask;
const credit = Number(icMid.toFixed(2));
const maxLoss = (25 - credit) * 100;
const acct = 250000;
const budget = 0.01 * acct;
const strCredit = p4975.bid + c5025.bid;
const S1 = 4970;
const icLater = fair(S1, 4975, T1, 'put') - fair(S1, 4950, T1, 'put') + fair(S1, 5025, T1, 'call') - fair(S1, 5050, T1, 'call');
const closeLoss = (Number(icLater.toFixed(2)) - credit) * 100;
const lowPnl = (credit - 25) * 100;
const recPnl = (credit - 0) * 100;
const gam = bs.greeks({ S: S1, K: 4975, T: T1, r: RATE, q: HBR.q, sigma: iv(4975, T1), type: 'put' }).gamma;
// Figures
const one = [
  { kind: 'put', qty: 1, strike: 4950, premium: p4950.p, dte: 1 },
  { kind: 'put', qty: -1, strike: 4975, premium: p4975.p, dte: 1 },
  { kind: 'call', qty: -1, strike: 5025, premium: c5025.p, dte: 1 },
  { kind: 'call', qty: 1, strike: 5050, premium: c5050.p, dte: 1 },
];
const five = one.map((l) => ({ ...l, qty: l.qty * 5 }));
const strangle = [{ kind: 'put', qty: -1, strike: 4975, premium: p4975.bid, dte: 1 }, { kind: 'call', qty: -1, strike: 5025, premium: c5025.bid, dte: 1 }];
const icLegs = [
  { kind: 'put', qty: 1, strike: 4950, premium: p4950.p, dte: 1, iv: iv(4950, T1) },
  { kind: 'put', qty: -1, strike: 4975, premium: p4975.p, dte: 1, iv: iv(4975, T1) },
  { kind: 'call', qty: -1, strike: 5025, premium: c5025.p, dte: 1, iv: iv(5025, T1) },
  { kind: 'call', qty: 1, strike: 5050, premium: c5050.p, dte: 1, iv: iv(5050, T1) },
];
```

This Scenario Exercise is one trading day with HBR same-day options. You trade a $250,000 account, and your written plan caps the loss on any one day at 1%, {{ usd(budget, 0) }}. You trade only PM-settled, cash-settled HBR options.

```figure ladder
{ caption: `The trading day in hours, Eastern Time, with what happens at each mark. 9:30 a.m.: the open, HBR at 5,000; you decide and enter the condor for about ${num(credit)} points. 1:30 p.m.: HBR has fallen to ${int(S1)}, and closing the condor would cost ${usd(closeLoss, 0)}, the decision of the last step. 4:00 p.m.: the close; the condor settles in cash on the closing value, and nothing carries over to tomorrow.`, alt: 'A time line from 9 a.m. to 5 p.m.: the 9:30 open with HBR at 5,000 and the entry, the 1:30 p.m. decision with HBR at 4,970, and the 4:00 p.m. close and cash settlement, with the session shaded.', min: 9, max: 17, fmt: 'num', points: [{ x: 9.5, label: `9:30: HBR 5,000, enter`, hideValue: true, tone: 'accent' }, { x: 13.5, label: `1:30: HBR ${int(S1)}, decide`, hideValue: true, tone: 'warn' }, { x: 16, label: '4:00: cash settles', hideValue: true, tone: 'ink' }], zones: [{ from: 9.5, to: 16, label: 'Same-day options trade', tone: 'accent' }] }
```


```scenario
setup: >-
  It is shortly after the 9:30 a.m. open on a quiet Wednesday with no scheduled economic news. HBR is at 5,000 and you expect a range-bound day. Today's HBR options expire at the close. The 4,975 put is quoted {{ num(p4975.bid) }} by {{ num(p4975.ask) }}, the 4,950 put {{ num(p4950.bid) }} by {{ num(p4950.ask) }}, the 5,025 call {{ num(c5025.bid) }} by {{ num(c5025.ask) }} and the 5,050 call {{ num(c5050.bid) }} by {{ num(c5050.ask) }}.
steps:
  - prompt: >-
      What position do you put on?
    choices:
      - text: >-
          One 4,950/4,975/5,025/5,050 [[iron condor]]: short the 4,975 put and 5,025 call, long the 4,950 put and 5,050 call.
        grade: best
        feedback: >-
          At about {{ num(credit) }} points of credit the condor's maximum loss is (25 − {{ num(credit) }}) × $100 = {{ usd(maxLoss) }}, inside your {{ usd(budget, 0) }} daily cap. Every outcome is known in advance, settlement is in cash at the close, and nothing can be assigned early.
      - text: >-
          Five of the same iron condors, since they will probably all expire worthless.
        grade: poor
        feedback: >-
          Five condors can lose {{ usd(maxLoss * 5) }}, nearly five times your daily cap. A high probability of profit does not change what the losing day costs, and sizing by probability instead of by maximum loss is how 0DTE accounts are wiped out.
      - text: >-
          Sell the 4,975 put and the 5,025 call naked, a strangle, for more credit.
        grade: poor
        feedback: >-
          You collect about {{ num(strCredit) }} points instead of the condor's {{ num(credit) }}, but the loss has no cap: a 1.5% fall to 4,925 would cost about {{ usd(((4975 - 4925) - strCredit) * 100) }}, and a 3% fall far more. A position with no maximum loss cannot be sized against a daily budget.
  - prompt: >-
      You choose one condor. The credit is about {{ num(icMid) }} at the mid and {{ num(icNat) }} at the natural price. How do you enter it?
    choices:
      - text: >-
          One four-leg complex order at a limit near the mid, {{ num(credit) }} credit, lowering it a few cents at a time if needed.
        grade: best
        feedback: >-
          All four legs fill together or not at all, and you start where the trade is fairly priced. On a same-day condor the difference between mid and natural, {{ num(icMid - icNat) }} points, is a large share of the whole credit, so patience here is worth more than any commission saving.
      - text: >-
          Sell the two short options first with limit orders, then buy the wings once those fill.
        grade: poor
        feedback: >-
          Until the wings are bought you hold a naked strangle, with unlimited risk, in options whose delta can change within minutes. Many brokers will not allow it at a spreads approval level anyway. If you must leg, buy protection first; better, use one complex order.
      - text: >-
          One complex order at the natural price, {{ num(icNat) }}, to be sure of a fill.
        grade: acceptable
        feedback: >-
          You avoid legging risk and will be filled at once, but you give up {{ num(icMid - icNat) }} points, {{ usd(Number((icMid - icNat).toFixed(2)) * 100) }}, of a {{ usd(credit * 100) }} credit at the start. Done every day, that cost alone can turn a reasonable strategy into a losing one.
  - prompt: >-
      You are filled at {{ num(credit) }}. At 1:30 p.m. HBR has dropped to {{ int(S1) }}, five points below your short put, with 2.5 hours left. The condor would cost about {{ num(icLater) }} points to close: a loss of {{ usd(closeLoss) }} if you close now. The short 4,975 put's gamma is {{ num(gam, 4) }} per point. Your plan says to close a same-day spread once its loss exceeds twice the credit. What do you do?
    choices:
      - text: >-
          Close the condor (or at least the put spread) now with a limit order, as the plan says.
        grade: best
        feedback: >-
          You take a {{ usd(closeLoss) }} loss, well inside your {{ usd(budget, 0) }} daily cap, and you are done for the day. With HBR just below the short strike and gamma high, the remaining hours could go either way quickly: a further 25-point fall settles the spread at its maximum loss of {{ usd(-lowPnl) }}; a rebound above 4,975 would have paid the full {{ usd(recPnl) }}. Following the plan means accepting that sometimes the trade you closed would have recovered.
      - text: >-
          Hold to the close. The maximum loss is {{ usd(maxLoss) }}, which is within the daily cap.
        grade: acceptable
        feedback: >-
          Defensible, because the condor was sized so that its worst case fits your budget: that is exactly what defined risk buys you. If HBR settles below 4,950 you lose {{ usd(-lowPnl) }}; if it rebounds above 4,975 you keep {{ usd(recPnl) }}. But it breaks your own written exit rule, and traders who override their plans on losing days rarely do so only once.
      - text: >-
          Sell a second condor centered at {{ int(S1) }} to collect more credit and "average" the position.
        grade: poor
        feedback: >-
          Adding risk to a losing same-day position near the short strike, with gamma at its highest, is the classic 0DTE mistake. The two condors together could lose about {{ usd(maxLoss * 2) }}, almost twice your daily cap, if HBR keeps falling. More credit does not reduce the risk; it doubles it.
wrap: >-
  Every decision today came back to maximum loss. The condor was chosen and sized because its worst case was known and fitted the day's budget; the complex order at the mid protected the small same-day credit from bid-ask costs; and the exit rule existed because same-day gamma turns a small move into a large change in the position within minutes. Cash settlement at the close, European style and PM settlement removed every assignment and overnight question, which is why so much 0DTE trading uses index options. What they cannot remove is the arithmetic of a strategy that wins small most days and loses many times as much on a few.
```

```figure payoffs
{ caption: `The first decision's three choices at the 4:00 p.m. settlement, each panel with HBR from 4,880 to 5,120 and its worst case against the ${usd(budget, 0)} daily cap. One condor's loss stops at ${usd(maxLoss, 0)}, inside the cap. Five condors have the same shape at five times the size, ${usd(-payoff.extremes(five).maxLoss, 0)} at worst. The strangle collects more, ${num(strCredit)} points, but its loss keeps growing beyond the strikes, ${signedUsd(payoff.pnlAtExpiry(strangle, 4880), 0)} already at 4,880 or 5,120.`, alt: 'Three small payoff charts: one iron condor with capped losses, five iron condors with the same shape five times larger, and a short strangle whose losses keep growing on both sides.', cols: 1, panels: [
  { title: '1 iron condor', tone: 'accent', legs: one, range: [4880, 5120], notes: [`Worst ${signedUsd(payoff.extremes(one).maxLoss, 0)}`, 'Inside the cap'] },
  { title: '5 iron condors', tone: 'warn', legs: five, range: [4880, 5120], notes: [`Worst ${signedUsd(payoff.extremes(five).maxLoss, 0)}`, `Cap ${usd(budget, 0)}: far over`] },
  { title: 'Naked strangle', tone: 'loss', legs: strangle, range: [4880, 5120], notes: ['Worst: no limit', 'Cannot be sized'], openBottom: true } ] }
```

```figure ladder
{ caption: `The second decision as prices on one line, in index points of credit for one condor. The natural price, selling every short at its bid and buying every wing at its ask, is ${num(icNat)}; the mid is ${num(icMid)}. The gap, ${num(icMid - icNat)} points or ${usd(Number((icMid - icNat).toFixed(2)) * 100, 0)}, is what crossing all four spreads would give up; a complex order near the mid keeps most of it.`, alt: 'A price line of condor credits from the natural price to the mid, with the gap between them shaded as what crossing the spreads gives up.', min: icNat - 0.15, max: icMid + 0.15, fmt: 'num', points: [{ x: icNat, label: 'Natural', tone: 'warn' }, { x: icMid, label: 'Mid: your limit', tone: 'accent' }], zones: [{ from: icNat, to: icMid, label: 'Given up by crossing the spreads', tone: 'loss' }] }
```

```figure payoff
{ caption: `The third decision. The iron condor at ${num(credit)} points: the dashed line is its value at 1:30 p.m. with 2.5 hours left, the solid line at the close. Closing at 4,970 then costs ${usd(closeLoss, 0)}; settling below 4,950 loses ${usd(-lowPnl, 0)}; a rebound between the short strikes keeps ${usd(recPnl, 0)}.`, alt: 'Expiration and 1:30 p.m. P&L of the HBR 4,950/4,975/5,025/5,050 iron condor, with the close-now outcome at 4,970, the maximum loss below 4,950 and the full credit between the short strikes marked.', underlying: 'HBR', legs: icLegs, range: [4880, 5100], today: 1 - 2.5 / 24, todayLabel: '1:30 p.m., 2.5 hours left', expiryLabel: 'At the 4:00 p.m. close', marks: [{ x: S1, label: `1:30 p.m.: ${int(S1)}` }], spot: false, breakevens: false, dots: [{ x: S1, y: -closeLoss, label: `Close now: ${signedUsd(-closeLoss, 0)}`, tone: 'loss', anchor: 'end', below: false }, { x: 4890, y: lowPnl, label: `Below 4,950: ${signedUsd(lowPnl, 0)}`, tone: 'loss', anchor: 'start', below: false }, { x: 5000, y: recPnl, label: `Rebound: ${signedUsd(recPnl, 0)}`, tone: 'gain', anchor: 'middle', below: false }] }
```
