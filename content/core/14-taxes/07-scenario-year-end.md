---
title: "Scenario: year-end tax decisions"
summary: Harvest a stock loss without a wash sale, choose a covered call that keeps the straddle rules away, and pick the instrument for next year's index trading.
kind: scenario
---

```calc
const ST = 0.32, LT = 0.15;
const blended = 0.6 * LT + 0.4 * ST;
const jan = chain(ACME, { dte: 58 });
const dec = chain(ACME, { dte: 30 });
const row = (c, k) => c.rows.find((r) => r.strike === k);
const lossShares = 200, lossBasis = 120;
const loss = (lossBasis - 100) * lossShares;
const lossValue = loss * ST;
const callAsk = row(jan, 100).call.ask;
const callBasisEach = callAsk * 100 + loss / 2;
const c105 = row(jan, 105).call.bid;
const c95dec = row(dec, 95).call.bid;
const c90jan = row(jan, 90).call.bid;
const gainPlan = 10000;
const taxIdx = gainPlan * blended;
const taxEtf = gainPlan * ST;
const nz = (parts) => parts.filter((p) => p.value > 0);
const harvest = [
  ['Buy 2 calls next day', 0, loss, 0],
  ['Buy 200 in the IRA', 0, 0, loss],
  ['Stay out 31 days', loss, 0, 0],
  ['Write deep ITM puts', 0, loss, 0],
];
```

This Scenario applies the whole Module. As everywhere in it, the rates are illustrative assumptions ({{ pct(ST, 0) }} short-term, {{ pct(LT, 0) }} long-term), and this is general education, not tax advice.

```scenario
setup: >-
  It is {{ longDate(TODAY) }}. In your taxable account you hold two lots of ACME, now at $100: {{ int(lossShares) }} shares bought in March 2026 at ${{ int(lossBasis) }} (an unrealized short-term loss of {{ usd(loss, 0) }}), and 100 shares bought in 2023 at $70. You have {{ usd(loss, 0) }} of short-term gains from option trades earlier this year. You still like ACME.
steps:
  - prompt: >-
      You want to realize the {{ usd(loss, 0) }} loss on the March lot this year without losing your bullish view. What do you do?
    choices:
      - text: >-
          Sell the {{ int(lossShares) }} March-lot shares and, the next day, buy two ACME January 100 calls at {{ usd(callAsk) }}
        grade: poor
        feedback: >-
          Two calls are options to buy 200 shares of the same stock within 30 days of the loss sale, so the entire {{ usd(loss, 0) }} loss is a wash sale. It moves into the calls' basis (about {{ usd(callBasisEach) }} each) and comes back only when you sell them, most likely in 2027. Your broker probably will not flag it, because the calls are a different security from the shares.
      - text: >-
          Sell the March-lot shares and buy 200 ACME shares in your IRA the same day
        grade: poor
        feedback: >-
          A purchase in your IRA within the window is a wash sale too, and this is the one case where the disallowed loss is not added to any basis: it is lost for good.
      - text: >-
          Sell the March-lot shares and stay out of ACME and ACME options (in every account, including your spouse's) for 31 days, holding a different company or a broad index fund in the meantime if you want market exposure
        grade: best
        feedback: >-
          The {{ usd(loss, 0) }} short-term loss offsets your {{ usd(loss, 0) }} of short-term option gains, worth about {{ usd(lossValue) }} at the assumed {{ pct(ST, 0) }} rate. Stock of a different company is ordinarily not substantially identical. Keeping the 2023 lot is fine: the wash sale rule looks at acquisitions in the 61-day window, not shares you already held.
      - text: >-
          Sell the March-lot shares and write two deep in-the-money ACME puts to get back in
        grade: poor
        feedback: >-
          The IRS has treated writing a put so deep in the money that it is almost certain to be exercised as, in substance, a contract to acquire the stock. That can make the sale a wash sale, and the puts carry the full downside of the shares you just sold.
  - prompt: >-
      On the 2023 lot (100 shares, basis $70, long-term), you want to write one call for income without bringing in the straddle rules. Which call?
    choices:
      - text: >-
          The January 105 call at {{ usd(c105) }}: 58 days to expiration, out of the money
        grade: best
        feedback: >-
          More than 30 days to expiration, not more than 12 months, and above the $95 benchmark: a qualified covered call. The stock and call are outside the straddle loss deferral rules. If the call expires, the {{ usd(c105 * 100) }} is a short-term gain in 2027; if it is assigned, the premium is added to a long-term gain on the shares.
      - text: >-
          The December 95 call at {{ usd(c95dec) }}: more premium, 30 days to expiration
        grade: poor
        feedback: >-
          Thirty days is not more than 30 days, so the call is not qualified and the stock plus call form a tax straddle. A loss on either leg can be deferred while the other shows a gain at year end, and the extra premium is mostly intrinsic value you would hand back on assignment.
      - text: >-
          The January 90 call at {{ usd(c90jan) }}, for downside cushion
        grade: poor
        feedback: >-
          The lowest qualified benchmark for a 58-day ACME call is $95, so a 90 strike is deep in the money and not qualified. The position is a tax straddle, with the loss deferral rules attached.
  - prompt: >-
      For 2027 you plan a short-term strategy of buying index calls for a few days at a time, and you hope for about {{ usd(gainPlan, 0) }} of gains. Should the trades be in SPY options or in broad-based index options such as SPX or XSP?
    choices:
      - text: >-
          Broad-based index options, sized to fit the account (XSP is one tenth the size of SPX)
        grade: best
        feedback: >-
          As Section 1256 contracts, gains are 60% long-term and 40% short-term however briefly held: about {{ usd(taxIdx) }} on {{ usd(gainPlan, 0) }}, against {{ usd(taxEtf) }} if the same gains came from SPY options. Remember that open positions are marked to market at year end, and that losses are 60/40 too.
      - text: >-
          SPY options, since they track the same index and the tax is the same
        grade: poor
        feedback: >-
          SPY options are options on ETF shares, which are stock, so they are equity options with ordinary treatment: a few-day gain is all short-term, about {{ usd(taxEtf) }} on {{ usd(gainPlan, 0) }}. Following the same index does not give them the same tax treatment.
      - text: >-
          SPY options, because you want American-style exercise and contracts small enough for your account
        grade: acceptable
        feedback: >-
          Those are real trading reasons, and size can matter for a small account. But the cost is about {{ usd(taxEtf - taxIdx) }} more tax on {{ usd(gainPlan, 0) }} of gains, and XSP addresses most of the size issue. Make the choice knowing the price of it.
wrap: >-
  Each decision depended on a rule your broker's forms would not have applied for you: wash sales triggered by options or by purchases in other accounts, the qualified covered call test that keeps stock and calls out of the straddle rules, and the Section 1256 status that separates SPX and XSP from SPY. The trading decision always comes first, but knowing the rules lets you choose between trades that are economically similar and taxed very differently.
```

```figure stack
{ caption: `The first decision in numbers: where the ${usd(loss, 0)} loss on the March lot ends up under each choice. Teal is deductible on the 2026 return, where it offsets your short-term option gains and saves about ${usd(lossValue)}; amber is postponed into the basis of the replacement; red is lost for good. Only staying out of ACME for 31 days keeps it all in 2026; writing deep in-the-money puts risks the same result as buying calls.`, alt: 'Four stacked bars, one per choice, each the size of the loss: buying two calls, all postponed; buying in the IRA, all lost; staying out 31 days, all deductible in 2026; writing deep in-the-money puts, at risk of being postponed.', labelWidth: 160, bars: harvest.map(([label, d, p, l]) => ({ label, parts: nz([{ label: 'Deductible 2026', value: d, tone: 'accent' }, { label: 'Postponed', value: p, tone: 'warn' }, { label: 'Lost for good', value: l, tone: 'loss' }]), total: usd(loss, 0) })) }
```

```figure timeline
{ caption: `The harvest that works, as a calendar. The bracket is the 61-day window around the sale on ${longDate(TODAY)}: no ACME shares or calls bought in any account, your spouse's or an IRA, from ${longDate('2026-10-19')} through ${longDate('2026-12-18')}. Then the ${usd(loss, 0)} short-term loss stays on the 2026 return, worth about ${usd(lossValue)} at ${pct(ST, 0)}. Day 31, ${longDate('2026-12-19')}, is the first day back in.`, alt: 'Timeline from October 19 to December 31, 2026: the start of the window 30 days before the sale, the sale of the March lot, the end of the window, the first safe day to buy back, and year end.', start: '2026-10-19', end: '2026-12-31', events: [{ date: '2026-10-19', label: 'No ACME buys from here', tone: 'warn' }, { date: TODAY, label: `Sell March lot: ${signedUsd(-loss, 0)}`, tone: 'loss' }, { date: '2026-12-18', label: 'Window ends', tone: 'warn' }, { date: '2026-12-19', label: 'Day 31: may buy again', tone: 'accent' }, { date: '2026-12-31', label: `Saves ${usd(lossValue, 0)} for 2026`, tone: 'muted' }], spans: [{ from: '2026-10-19', to: '2026-12-18', label: 'No ACME shares or calls, any account' }] }
```

```figure line
{ caption: `The second decision as a picture, with ACME at $100. The grey line is the lowest qualified benchmark: no call with 30 days or fewer qualifies, and from 31 to 90 days the strike must be at or above $95. Each dot is one of the three calls: the January 105 (teal, ${usd(c105 * 100, 0)} of premium) qualifies; the December 95 (black, ${usd(c95dec * 100, 0)}) fails on time, at exactly 30 days; the January 90 (black, ${usd(c90jan * 100, 0)}) fails on strike, below the benchmark.`, alt: 'Chart of strike against days to expiration: a benchmark at $95 from 31 to 90 days, the December 95 call at 30 days marked as failing, the January 105 above the benchmark qualifying, and the January 90 below it failing.', x: { min: 0, max: 90, fmt: 'int', label: 'Days to expiration when written' }, y: { fmt: 'strike', min: 85, max: 110, label: 'Strike' }, series: [{ name: 'Lowest qualified benchmark', tone: 'muted', points: [[31, 95], [90, 95]] }], marks: [{ x: 30, label: '30 days or fewer: never' }], dots: [{ x: 30, y: 95, label: 'Dec 95: no', tone: 'ink', below: true, anchor: 'end' }, { x: 58, y: 105, label: 'Jan 105: qualified', tone: 'accent', below: false, anchor: 'start' }, { x: 58, y: 90, label: 'Jan 90: deep ITM, no', tone: 'ink', below: true, anchor: 'start' }] }
```

```figure stack
{ caption: `The third decision in numbers: the hoped-for ${usd(gainPlan, 0)} of short-term index-call gains costs ${usd(taxIdx)} as Section 1256 contracts (60/40) and ${usd(taxEtf)} as SPY options, all short-term, at the Module's assumed rates.`, alt: 'Two stacked bars of tax on the same gains: index options split into long-term and short-term portions, SPY options all short-term and longer.', labelWidth: 130, bars: [{ label: 'SPX or XSP', parts: [{ label: '60% at LT', value: gainPlan * 0.6 * LT, tone: 'accent' }, { label: '40% at ST', value: gainPlan * 0.4 * ST, tone: 'warn' }], total: usd(taxIdx, 0) }, { label: 'SPY options', parts: [{ label: 'All at ST', value: taxEtf, tone: 'warn' }], total: usd(taxEtf, 0) }] }
```

