---
title: Margin requirements for options
summary: Calculate the standard (Reg T and FINRA) margin requirement for long options, naked puts and calls, covered calls and spreads, and predict how it changes when the stock moves.
---

```calc
const q30 = chain(ACME, { dte: 30 });
const row = (k) => q30.rows.find((r) => r.strike === k);
const c100ask = row(100).call.ask;
const c105bid = row(105).call.bid;
const p95bid = row(95).put.bid;
const p90ask = row(90).put.ask;
const p80bid = row(80).put.bid;
const leaps = chain(ACME, { dte: 394 }).rows.find((r) => r.strike === 100).call.ask;
const naked = (prem, S, K, type) => {
  const otm = type === 'put' ? Math.max(S - K, 0) : Math.max(K - S, 0);
  const std = prem + 0.20 * S - otm;
  const min = prem + 0.10 * (type === 'put' ? K : S);
  return { std: std * 100, min: min * 100, req: Math.max(std, min) * 100, otm };
};
const nPut = naked(p95bid, 100, 95, 'put');
const nCall = naked(c105bid, 100, 105, 'call');
const nFar = naked(p80bid, 100, 80, 'put');
const credit = p95bid - p90ask;
const spreadReq = (95 - 90) * 100;
const spreadNet = spreadReq - credit * 100;
const spreadLegs = [{ kind: 'put', qty: -1, strike: 95, premium: p95bid, dte: 30 }, { kind: 'put', qty: 1, strike: 90, premium: p90ask, dte: 30 }];
const spreadSum = payoff.summary(spreadLegs);
const ccStock = 0.5 * 100 * 100;
const ccCash = ccStock - c105bid * 100;
// ACME falls to $90 with 20 days left
const sig95 = smileIV(ACME, 95, 20 / 365);
const p95later = Number(bs.price({ S: 90, K: 95, T: 20 / 365, r: RATE, q: ACME.q, sigma: sig95, type: 'put' }).toFixed(2));
const nLater = naked(p95later, 90, 95, 'put');
const loss = (p95later - p95bid) * 100;
// Figures
const bsP95 = (S) => bs.price({ S, K: 95, T: 30 / 365, r: RATE, q: ACME.q, sigma: smileIV(ACME, 95, 30 / 365), type: 'put' });
const p95At = (S) => bsP95(S) - bsP95(100) + p95bid; // anchored to the bid at $100
const sGrid = Array.from({ length: 41 }, (_, i) => 75 + i);
const debit = c100ask - c105bid;
const lcLegs = [{ kind: 'call', qty: 1, strike: 100, premium: c100ask }];
const npLegs = [{ kind: 'put', qty: -1, strike: 95, premium: p95bid }];
const ncLegs = [{ kind: 'call', qty: -1, strike: 105, premium: c105bid }];
const ccLegs = [{ kind: 'stock', qty: 100, price: 100 }, { kind: 'call', qty: -1, strike: 105, premium: c105bid }];
const dsLegs = [{ kind: 'call', qty: 1, strike: 100, premium: c100ask }, { kind: 'call', qty: -1, strike: 105, premium: c105bid }];
const eqLater = nPut.req - loss;
```

Every option position in a margin account carries a margin requirement: the amount of equity the broker must see in the account to let you hold it. The requirement depends on the strategy, which is why this system is called *strategy-based* margin. The formulas are set by Regulation T and by FINRA and exchange rules; brokers may demand more but not less. This Lesson walks through each strategy with ACME numbers.

:::rule Strategy-based option margin minimums (as of 2026)
These are the regulatory minimums under Regulation T, FINRA Rule 4210 and the options exchanges' margin rules (for example Cboe Rule 10.3). Brokers can and do require more.

- **Long calls and puts** with nine months or less to expiration: pay in full. Listed equity and equity-index options with more than nine months to expiration may be bought on margin with 75% of the cost paid.
- **Naked short equity calls and puts:** 100% of the option's current value plus 20% of the underlying stock's value, minus any out-of-the-money amount, subject to a minimum of the option's value plus 10% of the stock's value (calls) or 10% of the strike price (puts). For broad-based index options the 20% becomes 15%.
- **Covered calls:** no requirement on the short call; the long stock carries its usual margin (50% initial under Reg T, 25% maintenance under FINRA rules).
- **Spreads** (long and short legs of the same type on the same underlying, with the long leg expiring no earlier than the short): a debit spread is paid in full; a credit spread requires the difference between the strikes times the multiplier, and the premium received can be applied to it.
:::

```figure payoffs
{ caption: `The rule's six cases as positions, each drawn as profit or loss at expiration with ACME from $75 to $125, and each note giving the regulatory minimum this Lesson works out, per contract with ACME at $100. Where the loss is capped (long options, spreads) the requirement equals that cap once the premium received is counted; where it is not (naked options) the requirement is a slice of the stock and keeps moving.`, alt: 'Six small payoff charts with their margin requirements: long call paid in full, naked put, naked call, covered call, put credit spread, call debit spread.', cols: 2, panels: [
  { title: 'Long December 100 call', tone: 'call', legs: lcLegs, range: [75, 125], notes: [`Pay in full: ${usd(c100ask * 100, 0)}`], openTop: true },
  { title: 'Naked December 95 put', tone: 'put', legs: npLegs, range: [75, 125], notes: [`Requirement: ${usd(nPut.req, 0)}, rising as ACME falls`] },
  { title: 'Naked December 105 call', tone: 'call', legs: ncLegs, range: [75, 125], notes: [`Requirement: ${usd(nCall.req, 0)}, rising as ACME rises`], openBottom: true },
  { title: 'Covered call', tone: 'call', legs: ccLegs, range: [75, 125], notes: [`Call adds nothing; stock 50% down: ${usd(ccCash, 0)} net`] },
  { title: '95/90 put credit spread', tone: 'put', legs: spreadLegs, range: [75, 125], notes: [`Requirement: the width, ${usd(spreadReq, 0)}`] },
  { title: '100/105 call debit spread', tone: 'call', legs: dsLegs, range: [75, 125], notes: [`Pay the debit in full: ${usd(debit * 100, 0)}`] } ] }
```

## Long options: pay in full

Buying the ACME December 100 call at {{ usd(c100ask) }} costs {{ usd(c100ask * 100) }}, all of it your own money, in a cash or margin account. You cannot borrow to buy a short-dated option, because it can lose all its value quickly.

Long-dated options are the exception. The December 2027 100 call, a [[LEAPS]] with more than nine months to run, costs {{ usd(leaps * 100) }} at {{ usd(leaps) }}. In a margin account you may pay 75%, {{ usd(leaps * 100 * 0.75) }}, and borrow the rest. Once it has nine months or less left, it has no margin value and must be fully paid.

```figure stack
{ caption: `The December 100 call must be paid in full, ${usd(c100ask * 100, 0)}. The December 2027 LEAPS can be bought with 75% down: ${usd(leaps * 75, 0)} of your money and ${usd(leaps * 25, 0)} borrowed.`, alt: 'Two horizontal bars: the December call paid fully in cash, and the LEAPS call split into 75% paid and 25% borrowed.', fmt: 'usd0', labelWidth: 170, bars: [{ label: 'December 100 call', parts: [{ label: 'You pay', value: c100ask * 100, tone: 'call' }] }, { label: 'Dec 2027 LEAPS 100 call', parts: [{ label: 'You pay 75%', value: leaps * 75, tone: 'call' }, { label: 'Borrowed', value: leaps * 25, tone: 'muted' }] }] }
```


## Naked puts and calls

A naked short option has open-ended risk, so the formula charges a slice of the underlying's value, reduced when the option is out of the money.

:::example Naked ACME December 95 put
ACME is at $100. You sell one December 95 put at {{ usd(p95bid) }}. The put is $5 out of the money.

\[ \text{Standard} = 100 \times \big(\text{put value} + 20\% \times \text{stock} - \text{OTM amount}\big) \]

- Standard: 100 × ({{ usd(p95bid) }} + $20.00 − $5.00) = **{{ usd(nPut.std) }}**
- Minimum: 100 × ({{ usd(p95bid) }} + 10% × $95) = {{ usd(nPut.min) }}

The requirement is the larger: **{{ usd(nPut.req) }}**. The {{ usd(p95bid * 100) }} premium you received sits in the account and counts toward it, so new equity tied up is {{ usd(nPut.req - p95bid * 100) }}.
:::

```figure stack
{ caption: `The two formulas for the naked December 95 put, per contract. Standard: the ${usd(p95bid * 100, 0)} put value plus 20% of the stock less the $5 out-of-the-money amount, ${usd(nPut.std, 0)}. Minimum: the put value plus 10% of the strike, ${usd(nPut.min, 0)}. The larger one applies.`, alt: 'Two horizontal bars. Standard: put value plus 20 percent of the stock less the out-of-the-money amount. Minimum: put value plus 10 percent of the strike, shorter.', fmt: 'usd0', labelWidth: 120, bars: [{ label: 'Standard', parts: [{ label: 'Put value', value: p95bid * 100, tone: 'put' }, { label: '20% of stock − OTM', value: nPut.std - p95bid * 100, tone: 'warn' }] }, { label: 'Minimum', parts: [{ label: 'Put value', value: p95bid * 100, tone: 'put' }, { label: '10% of strike', value: nPut.min - p95bid * 100, tone: 's3' }] }] }
```


:::example Naked ACME December 105 call
You sell one December 105 call at {{ usd(c105bid) }}, $5 out of the money.

- Standard: 100 × ({{ usd(c105bid) }} + $20.00 − $5.00) = **{{ usd(nCall.std) }}**
- Minimum: 100 × ({{ usd(c105bid) }} + 10% × $100) = {{ usd(nCall.min) }}

Requirement: **{{ usd(nCall.req) }}**. For calls the minimum uses 10% of the stock price, for puts 10% of the strike.
:::

The minimum matters for far out-of-the-money options. The December 80 put is bid at {{ usd(p80bid) }} and is $20 out of the money, so the standard formula gives only {{ usd(nFar.std) }}. The minimum, 100 × ({{ usd(p80bid) }} + $8.00) = {{ usd(nFar.req) }}, applies instead. A put worth a few dollars a contract still ties up hundreds in margin, which is one reason selling very cheap options is less attractive than it looks.

```figure compare
{ caption: `Standard formula against the minimum for three naked options. Near the money the standard formula is larger (${usd(nPut.req, 0)} for the 95 put, ${usd(nCall.req, 0)} for the 105 call); for the far December 80 put it drops to ${usd(nFar.std, 0)} and the ${usd(nFar.req, 0)} minimum takes over.`, alt: 'Grouped bars of standard and minimum requirements for the December 95 put, the 105 call and the 80 put; the minimum is the larger only for the 80 put.', fmt: 'usd0', series: [{ name: 'Standard formula', tone: 'warn' }, { name: 'Minimum', tone: 's3' }], groups: [{ label: '95 put ($5 OTM)', values: [nPut.std, nPut.min] }, { label: '105 call ($5 OTM)', values: [nCall.std, nCall.min] }, { label: '80 put ($20 OTM)', values: [nFar.std, nFar.min] }] }
```


## The requirement moves every day

The maintenance requirement is recalculated with current prices. Naked positions that go wrong get more expensive to hold exactly when you are losing money on them.

:::example ACME falls to $90
Twenty days later ACME is at $90 and your December 95 put is worth about {{ usd(p95later) }}. It is now $5 in the money, so there is no out-of-the-money reduction.

- Your loss on the put: ({{ usd(p95later) }} − {{ usd(p95bid) }}) × 100 = {{ usd(loss) }}.
- New requirement: 100 × ({{ usd(p95later) }} + 20% × $90) = **{{ usd(nLater.req) }}**, up from {{ usd(nPut.req) }}.

The loss reduces your equity at the same time as the requirement rises. An account that started with little more than the original {{ usd(nPut.req) }} now gets a margin call (covered in [the next Lesson](#core-08-buying-power-day-trading)).
:::

```figure compare
{ caption: `An account that starts with exactly the ${usd(nPut.req, 0)} the naked December 95 put requires. Teal is your equity; amber is the requirement. When ACME falls from $100 to $90 the put loses ${usd(loss, 0)}, so equity drops to ${usd(eqLater, 0)}, while the requirement rises to ${usd(nLater.req, 0)}: a ${usd(nLater.req - eqLater, 0)} shortfall, just as the position goes wrong.`, alt: 'Grouped bars at ACME $100 and $90: equity and requirement are equal at $100; at $90 equity has fallen and the requirement has risen, leaving a gap.', fmt: 'usd0', series: [{ name: 'Your equity', tone: 'accent' }, { name: 'Requirement', tone: 'warn' }], groups: [{ label: 'ACME $100, when sold', values: [nPut.req, nPut.req] }, { label: 'ACME $90, 20 days later', values: [eqLater, nLater.req] }] }
```


## Covered calls

If you own 100 ACME shares and sell the December 105 call against them, the call has no requirement: the shares fully cover it. You only margin the stock. Buying the shares on margin needs 50% down under Reg T, {{ usd(ccStock) }}, and the {{ usd(c105bid * 100) }} call premium can be applied, so you put up {{ usd(ccCash) }}. For margin purposes the shares are valued at no more than the call's strike, since you have agreed to sell them there. In a cash account you pay for the shares in full.

```figure stack
{ caption: `Buying 100 ACME shares on margin and selling the December 105 call: the broker lends ${usd(ccStock, 0)}, the ${usd(c105bid * 100, 0)} premium is applied, and you put up ${usd(ccCash, 0)}. The short call itself adds nothing.`, alt: 'One horizontal bar for $10,000 of ACME shares split into the margin loan, the call premium and your own cash.', fmt: 'usd0', labelWidth: 150, bars: [{ label: '100 ACME at $100', parts: [{ label: 'Margin loan', value: ccStock, tone: 'muted' }, { label: 'Call premium', value: c105bid * 100, tone: 'call' }, { label: 'Your cash', value: ccCash, tone: 'accent' }] }] }
```


## Spreads: the requirement is the width

A spread's long leg limits the loss, and the margin rules recognize that. For a credit spread, the requirement is the [[spread width]] times 100, whatever the stock does.

:::example A December 95/90 put credit spread
Sell the December 95 put at {{ usd(p95bid) }} and buy the December 90 put at {{ usd(p90ask) }} for a net credit of {{ usd(credit) }}.

- Requirement: ($95 − $90) × 100 = **{{ usd(spreadReq) }}**.
- The {{ usd(credit * 100) }} credit is applied, so the net reduction in your buying power is {{ usd(spreadNet) }}.
- That is exactly the spread's maximum loss, {{ usd(-spreadSum.maxLoss) }}: the most the position can lose is fully set aside.

Unlike the naked put, this requirement does not grow if ACME falls to $90 or $50. It is one of the main practical reasons traders use spreads.
:::

```figure line
{ caption: `Solid orange is the requirement on the naked December 95 put; dashed is the 95/90 put credit spread's. As ACME falls, the naked put's requirement keeps climbing (${usd(naked(p95At(85), 85, 95, 'put').req, 0)} at $85), while the 95/90 put spread's stays at ${usd(spreadReq, 0)}, its width, whatever the stock does.`, alt: 'Requirement against ACME price: the naked put line rises steadily as the price falls; the credit spread is a flat line at $500.', x: { min: 75, max: 115, fmt: 'strike', label: 'ACME price (30 days to expiration)' }, y: { fmt: 'usd0', label: 'Requirement', min: 0 }, series: [{ name: 'Naked December 95 put', tone: 'put', points: sGrid.map((x) => [x, naked(p95At(x), x, 95, 'put').req]) }, { name: '95/90 put credit spread', tone: 'put', dash: true, points: sGrid.map((x) => [x, spreadReq]) }], dots: [{ x: 85, y: naked(p95At(85), 85, 95, 'put').req, label: `$85: ${usd(naked(p95At(85), 85, 95, 'put').req, 0)}`, tone: 'put', anchor: 'start', below: false }, { x: 100, y: naked(p95At(100), 100, 95, 'put').req, label: `$100: ${usd(nPut.req, 0)}`, tone: 'put', anchor: 'start', below: false }, { x: 80, y: spreadReq, label: `Spread: ${usd(spreadReq, 0)} at any price`, tone: 'put', anchor: 'start', below: false }] }
```


A debit spread, such as buying the December 100 call and selling the December 105 call, is simply paid for in full: the net debit is the most you can lose, and there is nothing more to margin.

```tool position-builder
{ title: 'December 95/90 put credit spread', legs: [{ kind: 'put', qty: -1, strike: 95, premium: p95bid, dte: 30 }, { kind: 'put', qty: 1, strike: 90, premium: p90ask, dte: 30 }], range: [80, 110] }
```

Move ACME down in the position builder: below $90 the loss stops growing at {{ usd(-spreadSum.maxLoss) }}, the amount the margin rules made you set aside.

:::practice What brokers actually charge
Many brokers add "house" requirements on top: higher percentages for volatile stocks, larger minimums for naked options, extra charges before earnings, and higher requirements for concentrated positions. Some also check a short option's risk with stress scenarios. Your broker's margin calculator, or the requirement shown on the order ticket before you send it, is the number that counts.
:::

[[Reg T margin]] and the FINRA rules are the floor for strategy-based accounts. [[Portfolio margin]] replaces these formulas with a stress test of the whole portfolio, as described in [the previous Lesson](#core-08-approval-and-accounts).

:::key
Long options (nine months or less) are paid in full. A naked equity option requires its value plus 20% of the stock minus the out-of-the-money amount, with a floor of its value plus 10% of the stock (calls) or strike (puts), and the requirement rises as the trade goes wrong. A covered call adds nothing beyond the stock's margin. A credit spread requires its width times 100, which equals its maximum loss once the credit is applied.
:::

```quiz
- q: >-
    You sell one ACME December 105 call at {{ usd(c105bid) }} with ACME at $100. What is the standard margin requirement?
  choices:
    - >-
      {{ usd(nCall.req) }}
    - >-
      {{ usd(nCall.min) }}
    - >-
      {{ usd(c105bid * 100) }}
    - >-
      {{ usd(10500) }}
  answer: 0
  explain: >-
    100 × ({{ usd(c105bid) }} + 20% × $100 − $5 out of the money) = {{ usd(nCall.std) }}, which is above the {{ usd(nCall.min) }} minimum, so the requirement is {{ usd(nCall.req) }}. The minimum applies only when it is the larger of the two. The premium alone and the full strike value are not how naked call margin is calculated.
- q: >-
    You sell the December 95/90 put credit spread for {{ usd(credit) }}. ACME then falls to $70. What happens to the margin requirement?
  choices:
    - >-
      It stays at {{ usd(spreadReq) }}, the width of the spread
    - >-
      It rises with the naked put formula, to more than $2,000
    - >-
      It falls to zero because the long put is deep in the money
  answer: 0
  explain: >-
    A credit spread's requirement is fixed at the strike difference times 100 because the long 90 put caps the loss there. The naked-put formula applies only when the short put has no long put protecting it. The long put does protect you, but it does not remove the requirement: you still owe up to {{ usd(spreadReq) }} at expiration.
- q: >-
    Why does selling the far out-of-the-money December 80 put (bid {{ usd(p80bid) }}) tie up {{ usd(nFar.req) }} rather than a few dollars?
  choices:
    - >-
      Because the minimum requirement is the option's value plus 10% of the strike
    - >-
      Because brokers charge a flat fee per naked option
    - >-
      Because the put is in the money
  answer: 0
  explain: >-
    The standard formula gives only {{ usd(nFar.std) }} because the $20 out-of-the-money amount nearly cancels the 20% charge, but the rule sets a floor of the option's value plus 10% of the put's strike, {{ usd(nFar.req) }}. The put is out of the money, not in it. Brokers may add house charges, but the floor here is regulatory.
- q: >-
    You want to buy the December 2027 ACME 100 call at {{ usd(leaps) }} in a margin account. What is the least you can pay with your own money under the regulatory minimum?
  choices:
    - >-
      {{ usd(leaps * 100) }}
    - >-
      {{ usd(leaps * 100 * 0.75) }}
    - >-
      {{ usd(leaps * 100 * 0.5) }}
  answer: 1
  explain: >-
    Listed equity options with more than nine months to expiration can be bought on margin with 75% paid: {{ usd(leaps * 100 * 0.75) }}. Paying in full is always allowed but not the minimum. The 50% figure is the Reg T initial requirement for stock, not for options.
```
