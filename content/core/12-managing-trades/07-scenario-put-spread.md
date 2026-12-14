---
title: "Scenario: managing the January put spread"
summary: Size, hold through a scare, and take profit on an ACME credit spread, deciding each step from a written plan.
kind: scenario
---

```calc
const env = { r: RATE, q: ACME.q };
const jan = chain(ACME, { dte: 58 });
const row = (k) => jan.rows.find((r) => r.strike === k).put;
const r95 = row(95), r90 = row(90);
const credit = Number((Math.round((r95.mid - r90.mid) / 0.05) * 0.05).toFixed(2));
const legsN = (n) => [
  { kind: 'put', qty: -n, strike: 95, premium: r95.mid, dte: 58, iv: r95.iv },
  { kind: 'put', qty: n, strike: 90, premium: r95.mid - credit, dte: 58, iv: r90.iv },
];
const account = 40000, budget = 0.02 * account;
const maxLoss1 = (5 - credit) * 100;
const n = Math.floor(budget / maxLoss1);
const legs = legsN(n);
const big = 6;
const nakedPut = jan.rows.find((r) => r.strike === 95).put;
const s2 = payoff.pnlAt(legs, 96.5, 9, { ...env, ivShift: 0.08 });
const s2big = payoff.pnlAt(legsN(2 * n), 96.5, 9, { ...env, ivShift: 0.08 });
const s3 = payoff.pnlAt(legs, 103, 30, env);
const maxP = credit * 100 * n;
const target = 0.5 * maxP;
const gap = payoff.pnlAt(legs, 85, 56, env);
const s3late = payoff.pnlAt(legs, 103, 54, env);
const xs = Array.from({ length: 53 }, (_, i) => 82 + i * 0.5);
const nakedStress = -payoff.pnlAt([{ kind: 'put', qty: -10, strike: 95, premium: nakedPut.bid, dte: 58, iv: nakedPut.iv }], 70, 1, { ...env, ivShift: 0.3 });
```

You have a {{ usd(account, 0) }} account and a written rule: no single trade may lose more than 2% of it. Today is {{ longDate(TODAY) }}, ACME is at $100, and you want to sell the ACME January 95/90 bull put spread, which you can get filled at {{ usd(credit) }}. ACME reports earnings after the close on {{ longDate('2027-01-12') }}, three days before the January expiration.

```tool position-builder
{ title: 'ACME January 95/90 bull put spreads', legs, range: [82, 112] }
```

```figure timeline
{ caption: `The trade's calendar, with the ${int(n)} spreads' profit or loss at each check: you sell the spreads today for ${usd(credit)} each, face a sell-off on day 9 (${signedUsd(s2, 0)}), check in on day 30 (${signedUsd(s3, 0)} on ${longDate(expiryDate(30)).replace(', 2026', '')}), and must be out before the ${longDate('2027-01-12').replace(', 2027', '')} earnings report, three days before the spreads expire.`, alt: 'Timeline from November 18, 2026 to January 15, 2027 with the entry, a sell-off on day 9, a check on day 30, the earnings report and January expiration.', start: TODAY, end: expiryDate(58), events: [{ date: TODAY, label: 'Sell the spreads', tone: 'accent' }, { date: expiryDate(9), label: `Day 9: ACME $96.50, ${signedUsd(s2, 0)}`, tone: 'ink' }, { date: expiryDate(30), label: `Day 30: ACME $103, ${signedUsd(s3, 0)}`, tone: 's4' }, { date: '2027-01-12', label: 'Earnings: be out', tone: 'warn' }, { date: expiryDate(58), label: 'Expiration', tone: 'muted' }] }
```


```scenario
setup: >-
  Your plan: thesis "ACME holds above $95 through mid-January". Exits: take profit at half the max profit; close if ACME *closes* below $95; close before the January 12 earnings report in any case. Each spread has a max loss of {{ usd(maxLoss1) }} and a max profit of {{ usd(credit * 100) }}.
steps:
  - prompt: >-
      How many spreads do you sell?
    choices:
      - text: >-
          {{ int(n) }} spreads: the 2% budget of {{ usd(budget, 0) }} divided by {{ usd(maxLoss1) }}, rounded down
        grade: best
        feedback: >-
          Total max loss {{ usd(maxLoss1 * n) }}, inside the {{ usd(budget, 0) }} limit. This is the size the rest of the scenario follows.
      - text: >-
          {{ int(big) }} spreads, since the platform shows about a 75% probability of profit
        grade: poor
        feedback: >-
          The probability of profit says nothing about the size of a loss. {{ int(big) }} spreads can lose {{ usd(maxLoss1 * big) }}, {{ pct(maxLoss1 * big / account, 1) }} of the account, almost three times your limit, and a single gap through $90 delivers all of it.
      - text: >-
          1 spread, to be extra careful
        grade: acceptable
        feedback: >-
          Safe, and never wrong as a choice, but it uses less than half the risk your own rule allows for a trade you have planned carefully. If you consistently size below your rule, the rule should change, not the individual trade.
      - text: >-
          10 naked January 95 puts instead, since the margin is affordable and the credit is much larger
        grade: poor
        feedback: >-
          Sizing by margin is how short-premium accounts blow up. If ACME gapped to $70 the next day, ten naked 95 puts would lose about {{ usd(nakedStress, 0) }}, {{ pct(nakedStress / account, 0) }} of the account.
  - prompt: >-
      Nine days later the market sells off. ACME closes at $96.50 and implied volatility is up 8 points. Your {{ int(n) }} spreads show a loss of about {{ usd(-s2) }}. ACME has not closed below $95.
    choices:
      - text: >-
          Hold. The invalidation is a close below $95, and the loss is within plan
        grade: best
        feedback: >-
          Most of the paper loss is the volatility jump, not a broken thesis, and the worst case is still the {{ usd(maxLoss1 * n) }} you accepted at entry. The plan was written for exactly this moment.
      - text: >-
          Close now; a loss of {{ usd(-s2) }} is already almost half of the {{ usd(maxP) }} you could make
        grade: acceptable
        feedback: >-
          Closing is never a disaster, and the loss is small. But comparing the loss with the max profit is the wrong ruler: the plan's loss exit is the thesis, and the thesis is intact. Exiting on volatility noise turns many eventual winners into small losers and lowers the strategy's expected value.
      - text: >-
          Sell {{ int(n) }} more spreads, since the credit is better now
        grade: poor
        feedback: >-
          Doubling up takes the trade to {{ usd(maxLoss1 * 2 * n) }} of max loss, twice your limit, and it would show {{ usd(-s2big) }} of loss right now. If a new spread is a good trade on its own, it still has to fit inside the per-trade budget, and this one does not.
      - text: >-
          Roll down and out to the March 90/85 spreads for a small debit
        grade: poor
        feedback: >-
          A roll is a close plus a new trade. You would realize a loss on the January spreads and open a three-month position, all while the original thesis is still working. Rolling a position that has not hit its exit is a repair with nothing to repair.
  - prompt: >-
      On {{ longDate(expiryDate(30)) }}, 30 days in, ACME has recovered to $103 and volatility has settled. The spreads show a profit of about {{ usd(s3) }}, against a max profit of {{ usd(maxP) }}. Earnings are 25 days away.
    choices:
      - text: >-
          Close: the profit target of {{ usd(target) }} has been reached
        grade: best
        feedback: >-
          You keep {{ usd(s3) }} and free the capital. Holding would add at most {{ usd(maxP - s3) }} while leaving {{ usd(s3 + maxLoss1 * n) }} of swing exposed for four weeks, with the plan requiring an exit before earnings anyway.
      - text: >-
          Hold until January 11, the day before earnings, then close
        grade: acceptable
        feedback: >-
          If ACME stayed at $103, the spreads would be worth a profit of about {{ usd(s3late) }} by then, so the extra wait buys about {{ usd(s3late - s3) }} for three more weeks of gap risk. It respects the earnings rule but ignores the profit target you set; do it only if you change the plan before, not during, the trade.
      - text: >-
          Hold to expiration to collect the full {{ usd(maxP) }}
        grade: poor
        feedback: >-
          This breaks two rules of the plan and carries the spreads through the earnings report. A gap to $85 the morning after would turn a {{ usd(s3) }} profit into a loss of about {{ usd(-gap) }}.
      - text: >-
          Roll up to the January 100/95 for a fresh credit
        grade: poor
        feedback: >-
          That closes a winner and opens a new, more aggressive position (short strike just $3 below the stock) that runs straight through earnings. If you would not open the January 100/95 from scratch with earnings inside it, do not open it as a roll.
wrap: >-
  Every decision here was made by the plan, not in the moment: size from the max loss, exit on the thesis rather than on option-price noise, take the profit at the target, and keep the position away from an earnings gap it was not designed for. The trade made money, but the reason to follow the plan is the hundreds of trades after this one: across many trades, sizing and exits decide the outcome far more than any single entry.
```

```figure compare
{ caption: `The first decision in numbers: the worst case of each size you could have chosen, against the ${usd(budget, 0)} the 2% rule allows. ${int(n)} spreads risk ${usd(maxLoss1 * n, 0)}; ${int(big)} spreads, sized by the probability of profit, ${usd(maxLoss1 * big, 0)}; one spread ${usd(maxLoss1, 0)}; and ten naked January 95 puts, sized by margin, about ${usd(nakedStress, 0)} if ACME gaps to $70 the next day.`, alt: 'Four bars of worst-case loss for the four sizing choices: within budget for the rule-sized and one-spread choices, about three times the budget for six spreads, and many times it for ten naked puts.', fmt: 'signed', axisFmt: 'usd0', series: [{ name: 'Worst case', tone: 'loss' }], groups: [{ label: `${int(n)} spreads (the rule)`, values: [-maxLoss1 * n] }, { label: `${int(big)} spreads`, values: [-maxLoss1 * big] }, { label: '1 spread', values: [-maxLoss1] }, { label: '10 naked puts, gap to $70', values: [-nakedStress] }] }
```

```figure line
{ caption: `The ${int(n)} spreads' profit or loss against ACME's price at each moment of the Scenario: amber on day 9, with implied volatility up 8 points; teal on day 30; dashed grey on day 56, the morning after earnings if you had held. Dashed black is the ${usd(target, 0)} profit target. Day 9 at $96.50 shows ${signedUsd(s2, 0)}, a volatility scare with the thesis intact; day 30 at $103 shows ${signedUsd(s3, 0)}, past the target; held into a gap to $85 the spreads lose about ${usd(-gap, 0)}, close to the full ${usd(maxLoss1 * n, 0)}.`, alt: 'Three P&L curves for the spreads against ACME: day 9 with higher volatility, day 30, and day 56 after earnings, with a profit-target line and dots at $96.50 on day 9, $103 on day 30 and $85 on day 56.', x: { min: 82, max: 108, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'usd0', zero: true, min: -1000, max: 600 }, series: [{ name: 'Day 9, vol +8', tone: 'warn', points: xs.map((S) => [S, payoff.pnlAt(legs, S, 9, { ...env, ivShift: 0.08 })]) }, { name: 'Day 30', tone: 'accent', points: xs.map((S) => [S, payoff.pnlAt(legs, S, 30, env)]) }, { name: 'Day 56, after earnings', tone: 'muted', dash: true, points: xs.map((S) => [S, payoff.pnlAt(legs, S, 56, env)]) }, { name: 'Profit target', tone: 'ink', dash: true, points: [[82, target], [108, target]] }], marks: [{ x: 95, label: 'Invalidation $95' }], dots: [{ x: 96.5, y: s2, label: `Day 9: ${signedUsd(s2, 0)}, hold`, tone: 'warn', below: true, anchor: 'start' }, { x: 103, y: s3, label: `Day 30: ${signedUsd(s3, 0)}, close`, tone: 'accent', below: false, anchor: 'end', dy: -14 }, { x: 85, y: gap, label: `Gap to $85: ${signedUsd(gap, 0)}`, tone: 'muted', below: true, anchor: 'start' }] }
```

