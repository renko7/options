---
title: Options approval and account types
summary: Know what your broker's options approval levels allow, choose between a cash and a margin account, and see how the same trade needs very different collateral in each.
---

```calc
const q30 = chain(ACME, { dte: 30 });
const p95 = q30.rows.find((r) => r.strike === 95).put;
const prem = p95.bid;
const cashSecured = 95 * 100 - prem * 100;
const nakedReq = 100 * Math.max(prem + 0.20 * 100 - 5, prem + 0.10 * 95);
const legs = [{ kind: 'put', qty: -1, strike: 95, premium: prem, dte: 30, iv: p95.iv }];
const s = payoff.summary(legs);
// Figures
const bsPut = (S) => bs.price({ S, K: 95, T: 30 / 365, r: RATE, q: ACME.q, sigma: p95.iv, type: 'put' });
const putAt = (S) => bsPut(S) - bsPut(100) + prem; // anchored to the bid at $100
const reqAt = (S) => 100 * Math.max(putAt(S) + 0.20 * S - Math.max(S - 95, 0), putAt(S) + 0.10 * 95);
const sGrid = Array.from({ length: 41 }, (_, i) => 70 + i);
```

Before you place your first option order, your broker has to decide what you are allowed to do, and you have to decide what kind of account to do it in. Both choices set hard limits. A Learner approved only for covered calls cannot buy a call; a Learner with a cash account cannot sell a naked put however much money is in it. This Lesson explains the approval process and the two main account types, and shows the same trade under each.

## Options approval

Opening a brokerage account does not let you trade options. You have to apply separately, and the broker approves you for a particular [[options approval level]] based on your answers.

:::rule Options account approval (as of 2026)
- FINRA Rule 2360 requires a broker to approve a customer's account for options trading before the first options order, after exercising due diligence on the customer's investment objectives, financial situation, trading experience and knowledge. The approval, and any limits on it, must be recorded in writing.
- Before or at approval, the broker must give you the OCC's disclosure document *Characteristics and Risks of Standardized Options*.
- The number of levels, what each allows, and what each requires are set by each broker; they are not standardized across the industry.
:::

Most brokers use four or five tiers, built roughly like this:

| Typical tier | Usually allows | Why it is grouped there |
|---|---|---|
| Lowest | Covered calls; often cash-secured puts | Risk no greater than owning the stock |
| Second | Buying calls and puts | Loss limited to the premium paid |
| Third | Spreads (vertical, calendar, iron condors and so on) | Defined risk, but needs a margin account at most brokers |
| Highest | Naked calls and puts; sometimes naked index options as a separate top tier | Large or unlimited risk |

```figure flow
{ caption: 'Approval levels climb with the size of the possible loss: from positions no riskier than owning the stock, to a loss capped at the premium, to defined-risk spreads, to naked options with large or unlimited loss.', alt: 'Four boxes from lowest to highest approval tier: covered calls, long options, spreads, naked options, each with the risk it carries.', steps: [{ label: 'Lowest', sub: 'covered calls; often cash-secured puts' }, { label: 'Second', sub: 'buy calls and puts: lose at most the premium' }, { label: 'Third', sub: 'spreads: defined risk, usually margin' }, { label: 'Highest', sub: 'naked options: large or unlimited risk', tone: 'loss' }], edges: ['', '', ''] }
```


Names and boundaries differ. Some brokers let cash-secured puts in at the lowest tier, others put them with spreads; some require higher equity, experience or income for each tier. You can ask for a higher level later, and the broker can lower yours.

The application questions (experience, income, net worth, liquid assets, objectives) are not a formality. They decide your level, and answering inaccurately to get a higher one removes protections the process is designed to give you. A broker that approves you for spreads is also telling you it believes you can understand the risks of spreads; if you cannot yet explain the max loss of a [[vertical spread]], wait.

## Cash accounts

In a cash account you pay for everything in full with your own money. For options that means:

- **Long calls and puts:** pay the full premium.
- **Covered calls:** own the shares, fully paid.
- **Cash-secured puts:** hold cash equal to the strike times 100 for each put, so you can always pay for the shares if assigned.
- **Spreads:** some brokers allow defined-risk spreads in cash accounts (including IRAs) if the maximum loss is fully held in cash; many do not.
- **Naked options:** never.

Cash accounts have settlement rules. Option trades settle on T+1, so proceeds from a sale today are settled tomorrow. Buying with unsettled proceeds and then selling before they settle can break the rules below.

```figure timeline
{ caption: `Sell an option on ${longDate(TODAY)} and the cash is yours to use, but it is not settled until ${longDate(expiryDate(1))}. In a cash account, buying with it and selling again before it settles is what the rules below restrict.`, alt: 'Timeline of two days: the sale on the trade date with unsettled proceeds, and settlement one business day later.', start: TODAY, end: expiryDate(1), events: [{ date: TODAY, label: 'Sell: proceeds unsettled', tone: 'warn' }, { date: expiryDate(1), label: 'Proceeds settle (T+1)', tone: 'accent' }], spans: [{ from: TODAY, to: expiryDate(1), label: 'Unsettled funds' }] }
```


:::rule Cash account settlement (as of 2026)
- Under the Federal Reserve's Regulation T, a customer in a cash account must pay for purchases in full. If a customer sells a security before paying for it (sometimes called freeriding), the broker must restrict the account for 90 days so that purchases need cash in the account up front.
- Many brokers also apply their own "good faith violation" policies to trades made with unsettled funds, with restrictions after repeated violations. The details are broker-specific.
- US stock and option trades settle on T+1.
:::

## Margin accounts

A [[margin account]] lets you borrow from your broker against the securities in the account, and, for options, lets you carry positions secured by a margin requirement rather than by the full cash amount at risk. You sign a margin agreement, which gives the broker the right to sell your positions without asking you if your equity falls below its requirements.

```figure flow
{ caption: 'What the margin agreement lets the broker do. When your equity falls below the requirement you get a margin call; if you do not meet it, or if markets move fast, the broker sells positions without asking.', alt: 'Flowchart: positions move against you, equity falls below the requirement, the broker issues a margin call, and you either deposit cash or close positions, or the broker liquidates them.', steps: [{ label: 'Position moves against you' }, { label: 'Equity below requirement', tone: 'warn' }, { label: 'Margin call', sub: 'deposit or reduce' }, { label: 'Not met: broker sells', sub: 'at market prices, without asking', tone: 'loss' }] }
```


:::rule Margin account minimums (as of 2026)
- FINRA Rule 4210 requires at least $2,000 of equity to open a margin account and borrow, and brokers may set higher minimums. Many require far more for naked option writing.
- Brokers can and often do set "house" requirements above the regulatory minimums, and can raise them at any time, including for a single stock.
:::

Margin accounts are needed for most spreads and for any naked short option. The detailed requirements are in [the next Lesson](#core-08-option-margin).

[[Portfolio margin]] is a separate kind of margin account for experienced traders with large balances. Instead of a fixed formula for each position, the requirement is set by the worst loss across a range of price moves for the portfolio as a whole, which is often much lower for hedged positions and can be higher for concentrated ones. FINRA's minimum equity for a portfolio margin account is $100,000 where the broker monitors it in real time intraday, and brokers commonly require more, along with a higher options approval level.

```figure compare
{ caption: 'The regulatory minimum equity to open and borrow in a margin account is $2,000; for portfolio margin it is $100,000, fifty times as much, and brokers often ask more of both.', alt: 'Two bars: the $2,000 minimum for a margin account and the $100,000 minimum for portfolio margin.', fmt: 'usd0', series: [{ name: 'Regulatory minimum equity', tone: 'accent' }], groups: [{ label: 'Margin account', values: [2000] }, { label: 'Portfolio margin', values: [100000] }] }
```


:::example One ACME put, three ways to carry it
You want to sell one ACME December 95 put at {{ usd(prem) }}, collecting {{ usd(prem * 100) }}. You are willing to own 100 ACME shares at $95.

- **Cash account (cash-secured put):** you must hold $95 × 100 = $9,500 in cash. The premium counts toward it, so {{ usd(cashSecured) }} of your own cash is tied up until the put expires or you close it.
- **Margin account, approved for naked puts:** the regulatory minimum requirement is {{ usd(nakedReq) }} (the next Lesson shows the formula), and it moves every day with ACME and the put's price. Your broker may ask for more.
- **Margin account, approved only for spreads:** you cannot sell the put on its own. You could sell it as part of a put spread, with a requirement equal to the spread's width.

The economic risk is identical in the first two cases: the most you can lose is {{ usd(s.maxLoss * -1) }}, if ACME goes to zero and you are assigned. The difference is how much cash the broker makes you set aside against that risk. Using the lower margin requirement to sell five puts instead of one does not make each put safer; it multiplies the same risk by five.
:::

```figure compare
{ caption: `Same short December 95 put, different collateral: ${usd(cashSecured, 0)} of your own cash in a cash account, a ${usd(nakedReq, 0)} minimum in a margin account. The worst case, ${usd(-s.maxLoss, 0)}, is the same in both.`, alt: 'Three bars for one short December 95 put: cash tied up in a cash account, the margin requirement, and the worst-case loss, which equals the cash-secured amount.', fmt: 'usd0', series: [{ name: 'Short one December 95 put', tone: 'put' }], groups: [{ label: 'Cash account: cash tied up', values: [cashSecured] }, { label: 'Margin account: requirement', values: [nakedReq] }, { label: 'Worst-case loss (either account)', values: [-s.maxLoss] }] }
```


The position builder shows that short put. Move ACME down and notice that the loss at $80 or $70 is far larger than the {{ usd(nakedReq) }} margin requirement: margin is a deposit, not a cap on what you can lose.

```tool position-builder
{ title: 'Short one ACME December 95 put', legs: [{ kind: 'put', qty: -1, strike: 95, premium: prem, dte: 30, iv: p95.iv }], range: [60, 115] }
```

:::warning Margin is not a loss limit
The margin requirement on a naked option is the minimum your broker holds, not the most you can lose. If the position moves against you, the requirement rises, the broker asks for more money (a margin call), and if you cannot pay, it closes positions for you, at the worst moment, at whatever price the market offers.
:::

```figure line
{ caption: `The requirement on the short December 95 put rises as ACME falls: ${usd(reqAt(100), 0)} at $100, ${usd(reqAt(90), 0)} at $90, ${usd(reqAt(80), 0)} at $80. Each step down is new money the broker asks for, while the position is already losing.`, alt: 'Margin requirement of the short December 95 put against ACME price, rising steadily as the price falls from $110 to $70.', x: { min: 70, max: 110, fmt: 'strike', label: 'ACME price (30 days to expiration)' }, y: { fmt: 'usd0', label: 'Margin requirement', min: 0 }, series: [{ name: 'Requirement', tone: 'warn', points: sGrid.map((x) => [x, reqAt(x)]) }], dots: [{ x: 100, y: reqAt(100), label: `$100: ${usd(reqAt(100), 0)}`, tone: 'warn', anchor: 'start', below: false }, { x: 90, y: reqAt(90), label: `$90: ${usd(reqAt(90), 0)}`, tone: 'warn', anchor: 'start', below: false }, { x: 80, y: reqAt(80), label: `$80: ${usd(reqAt(80), 0)}`, tone: 'warn', anchor: 'start', below: false }] }
```


:::key
Your broker approves you for an options level (typically covered calls, then long options, then spreads, then naked options) under FINRA rules; the tiers are broker-specific. A cash account requires full payment and full collateral, so no naked options. A margin account carries positions against a requirement, needs at least $2,000 of equity, and lets the broker liquidate you if you fall short. A lower requirement never means lower risk.
:::

```quiz
- q: >-
    You are approved for the second typical tier (long calls and puts) in a margin account. Which order will your broker most likely reject?
  choices:
    - >-
      Buy one ACME December 105 call
    - >-
      Buy one ACME December 95 put
    - >-
      Sell one ACME December 100/105 call spread
  answer: 2
  explain: >-
    Spreads usually sit one tier higher than long options, because they involve a short leg, even though their risk is defined. Buying calls and puts is exactly what the second tier allows. Exact tiers are broker-specific, so check your broker's table, but spreads almost always need more than long-option approval.
- q: >-
    In a cash account you want to sell one ACME December 95 put for {{ usd(prem) }}. How much of your own cash will be tied up?
  choices:
    - >-
      {{ usd(nakedReq) }}
    - >-
      {{ usd(cashSecured) }}
    - >-
      {{ usd(prem * 100) }}
    - >-
      Nothing; the premium covers it
  answer: 1
  explain: >-
    A cash account requires the put to be fully cash-secured: $9,500, the cost of buying the shares if assigned. The {{ usd(prem * 100) }} premium counts toward it, leaving {{ usd(cashSecured) }} of your own cash. {{ usd(nakedReq) }} is the margin-account requirement for a naked put, which a cash account cannot use.
- q: >-
    A friend says a margin account makes selling puts safer because "the broker only needs {{ usd(nakedReq) }}". What is wrong with this?
  choices:
    - >-
      Nothing; the margin requirement is the maximum loss
    - >-
      The requirement is a minimum deposit, not a loss limit; the loss can reach {{ usd(s.maxLoss * -1) }} per put, and the requirement rises as the trade goes wrong
    - >-
      Margin accounts cannot sell puts
  answer: 1
  explain: >-
    The margin requirement is what the broker holds today. A put's loss is limited only by the stock going to zero: {{ usd(s.maxLoss * -1) }} here. As ACME falls, the requirement grows and the broker issues margin calls. The lower requirement lets you sell more puts with the same cash, which increases risk, not safety.
- q: >-
    In a cash account you sell an ACME call you held, then use the proceeds the same day to buy a different call, and sell that one before the first sale has settled. What might happen?
  choices:
    - >-
      Nothing; option trades settle instantly
    - >-
      Your broker may flag a violation and restrict the account
    - >-
      The second trade is automatically cancelled
  answer: 1
  explain: >-
    Option trades settle T+1, so the first sale's proceeds are not settled until the next business day. Selling a position bought with unsettled funds before those funds settle can be a good-faith violation under broker policy, and paying for a purchase with the proceeds of selling it is the kind of freeriding Regulation T punishes with a 90-day restriction. Trades are not cancelled; the account is restricted afterwards.
```
