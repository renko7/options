---
title: Index options, Section 1256 and reporting
summary: Know which options get 60/40 treatment and year-end mark-to-market, why SPY options do not, how it all reaches your tax return, and what your broker's forms leave for you to do.
---

```calc
const ST = 0.32, LT = 0.15;
const blended = 0.6 * LT + 0.4 * ST;
const hDec = chain(HBR, { dte: 30 });
const c5000 = hDec.rows.find((r) => r.strike === 5000).call;
const cost1 = c5000.ask;
const leg1 = [{ kind: 'call', qty: 1, strike: 5000, premium: cost1, dte: 30, iv: c5000.iv }];
const val1 = bs.price({ S: 5100, K: 5000, T: 18 / 365, r: RATE, q: HBR.q, sigma: c5000.iv, type: 'call' });
const sale1 = Number((Math.round(val1 / 0.05) * 0.05).toFixed(2));
const gain1 = (sale1 - cost1) * 100;
const tax1256 = gain1 * blended;
const taxEq = gain1 * ST;
const hMar = chain(HBR, { dte: 121 });
const m5000 = hMar.rows.find((r) => r.strike === 5000).call;
const cost2 = m5000.ask;
const mark = (S, d) => Number(bs.price({ S, K: 5000, T: (121 - d) / 365, r: RATE, q: HBR.q, sigma: m5000.iv, type: 'call' }).toFixed(2));
const fmvDec31 = mark(5150, 43);
const sale2 = Number((Math.round(mark(5050, 84) / 0.05) * 0.05).toFixed(2));
const y2026 = (fmvDec31 - cost2) * 100;
const y2027 = (sale2 - fmvDec31) * 100;
// carryback
const loss1256 = 12000;
const carryoverNoElection = loss1256 - 3000;
const netLoss = Math.min(loss1256, carryoverNoElection);
const prior = [['2023', 5000], ['2024', 0], ['2025', 9000]];
let left = netLoss;
const used = prior.map(([y, g]) => { const u = Math.min(left, g); left -= u; return [y, g, u]; });
const short = (iso) => longDate(iso).replace(/, 20\d\d$/, '');
const usedIn = (y) => used.find((u) => u[0] === y);
const cbRow = ([y, g, u]) => `| ${y} | ${usd(g, 0)} | ${usd(u, 0)} | ${usd(u * 0.6, 0)} / ${usd(u * 0.4, 0)} |`;
```

Everything in this Module so far applies to options on individual stocks and ETFs. Options on broad-based stock indexes, such as SPX, play by a different and, for most traders, more favorable set of rules. The difference between an SPX option and an SPY option, which track nearly the same thing, can be a third of the tax bill.

## Section 1256 contracts

:::rule Which options are Section 1256 contracts (as of 2026)
A [[Section 1256 contract]] includes any nonequity option. A nonequity option is any listed option (traded on a qualified exchange) that is not an equity option, and it includes options on broad-based stock indexes. An equity option is an option to buy or sell stock, or whose value is determined by reference to any stock or a narrow-based security index. Cash-settled options on a stock index are nonequity options if the SEC has determined that the index is broad-based.
:::

In practice:

- **Broad-based index options** (SPX, XSP, NDX, RUT and their weekly and mini versions) are nonequity options, so Section 1256 contracts. Cboe and Nasdaq describe them that way, and brokers report them as such.
- **ETF options**, including SPY, QQQ and IWM, are options to buy or sell shares, and ETF shares are stock. They are equity options, taxed under the ordinary rules of the earlier Lessons, even though SPY and SPX follow the same index.
- **Options on individual stocks** are equity options.

```figure flow
{ caption: 'Sorting a listed option for tax. The left box is any listed option; the right boxes are the two treatments. The test is what the option is on, not what it tracks: SPY follows the same index as SPX, but it is an option on ETF shares, so it is an equity option.', alt: 'Flowchart: a listed option forks two ways: on a broad-based index such as SPX, XSP, NDX, RUT or HBR, a nonequity option and Section 1256 contract, taxed 60/40 and marked to market; on shares, an ETF such as SPY, QQQ or IWM or a single stock such as ACME, an equity option taxed by holding period.', steps: [{ label: 'A listed option', sub: 'what is it on?' }], branches: [{ label: 'Broad-based index', sub: 'SPX, XSP, NDX, RUT, HBR: Section 1256, 60/40, marked at year end', tone: 'accent', edge: 'an index' }, { label: 'Shares', sub: 'SPY, QQQ, IWM or ACME: equity option, by holding period', tone: 'warn', edge: 'ETF or stock' }] }
```

The Course's [[index option]] examples use HBR, the Harbor 100. For tax purposes, treat HBR options as you would SPX: cash-settled options on a broad-based index, listed on a US exchange. [Index options and 0DTE](#core-13) covers their mechanics.

## The 60/40 rule

:::rule The 60/40 rule (as of 2026)
Any capital gain or loss on a Section 1256 contract is treated as 60% long-term and 40% short-term, regardless of how long you held the contract.
:::

```figure stack
{ caption: `How the same ${usd(gain1)} twelve-day gain from the example below is characterized. Top: as an HBR (or SPX) option, a Section 1256 contract, it splits ${usd(gain1 * 0.6)} long-term (teal) and ${usd(gain1 * 0.4)} short-term (amber), whatever the holding period. Bottom: as an ACME or SPY option held twelve days, all of it is short-term.`, alt: 'Two stacked bars of the same gain: the index option split 60 percent long-term and 40 percent short-term; the equity option all short-term.', labelWidth: 150, bars: [{ label: 'HBR call: 60/40', parts: [{ label: '60% long-term', value: gain1 * 0.6, tone: 'accent' }, { label: '40% short', value: gain1 * 0.4, tone: 'warn' }], total: usd(gain1, 0) }, { label: 'ACME or SPY call', parts: [{ label: '100% short-term', value: gain1, tone: 'warn' }], total: usd(gain1, 0) }] }
```


:::example The same trade, two tax bills
On {{ longDate(TODAY) }} you buy one HBR December 5000 call at {{ usd(cost1) }}, or {{ usd(cost1 * 100) }}. Twelve days later HBR is at 5,100 and you sell the call at {{ usd(sale1) }}. Gain: **{{ usd(gain1) }}**.

**As a Section 1256 contract:** {{ usd(gain1 * 0.6) }} long-term and {{ usd(gain1 * 0.4) }} short-term. At the Module's assumed rates ({{ pct(LT, 0) }} and {{ pct(ST, 0) }}), the tax is {{ usd(gain1 * 0.6) }} × {{ pct(LT, 0) }} + {{ usd(gain1 * 0.4) }} × {{ pct(ST, 0) }} = **{{ usd(tax1256) }}**, a blended rate of {{ pct(blended, 1) }}.

**If the same gain came from an equity option**, such as an SPY or ACME call held twelve days, all of it is short-term: {{ usd(taxEq) }}.

The 1256 treatment saves {{ usd(taxEq - tax1256) }}, about {{ pct(1 - blended / ST, 0) }} of the tax, on a twelve-day trade.
:::

```figure stack
{ caption: `The tax on that gain at the Module's assumed rates (${pct(LT, 0)} long-term, ${pct(ST, 0)} short-term). Top: the HBR call's long-term 60% costs ${usd(gain1 * 0.6 * LT)} and its short-term 40% ${usd(gain1 * 0.4 * ST)}, ${usd(tax1256)} in all, a blended ${pct(blended, 1)}. Bottom: the same gain on an ACME or SPY call costs ${usd(taxEq)}. The difference, ${usd(taxEq - tax1256)}, is the value of 60/40 on a twelve-day trade.`, alt: 'Two stacked bars of tax: the index option’s tax split into a long-term and a short-term part, shorter in total than the equity option’s all short-term tax.', labelWidth: 150, bars: [{ label: 'Tax, HBR call', parts: [{ label: 'On 60% at LT', value: gain1 * 0.6 * LT, tone: 'accent' }, { label: 'On 40% at ST', value: gain1 * 0.4 * ST, tone: 'warn' }], total: usd(tax1256, 0) }, { label: 'Tax, ACME/SPY call', parts: [{ label: 'All at ST', value: taxEq, tone: 'warn' }], total: usd(taxEq, 0) }] }
```


The rule cuts both ways. A Section 1256 *loss* is also 60% long-term, so that 60% is netted first against any long-term gains, which are taxed at the lower rate, rather than against short-term gains. For a trader who expects to lose money on index options, the treatment is less helpful than it looks. Against gains of both kinds, a loss the size of the example's gain saves about {{ usd(tax1256) }} of tax as an index-option loss, against {{ usd(taxEq) }} as an equity-option loss.

```figure stack
{ caption: `The mirror image, at the assumed rates: the tax a ${usd(gain1)} loss saves when you have gains of both kinds to offset. Top: as an HBR option loss, 60% of it offsets long-term gains taxed at ${pct(LT, 0)} (teal, ${usd(gain1 * 0.6 * LT)}) and 40% offsets short-term gains (amber, ${usd(gain1 * 0.4 * ST)}), saving ${usd(tax1256)}. Bottom: as an ACME or SPY option loss, all of it offsets short-term gains taxed at ${pct(ST, 0)}, saving ${usd(taxEq)}.`, alt: 'Two stacked bars of tax saved by the same loss: the index option’s split into a long-term and a short-term part, shorter in total than the equity option’s.', labelWidth: 150, bars: [{ label: 'Saved, HBR loss', parts: [{ label: '60% vs LT gains', value: gain1 * 0.6 * LT, tone: 'accent' }, { label: '40% vs ST gains', value: gain1 * 0.4 * ST, tone: 'warn' }], total: usd(tax1256, 0) }, { label: 'Saved, ACME/SPY loss', parts: [{ label: 'All vs ST gains', value: taxEq, tone: 'warn' }], total: usd(taxEq, 0) }] }
```

## Mark-to-market at year end

:::rule Year-end mark-to-market (as of 2026)
A Section 1256 contract you hold at the end of the tax year is treated as sold at its fair market value on the last business day of the year, and the gain or loss is taken into account for that year (60/40). When you later close the contract, your gain or loss is adjusted for the amount already taken into account. The same marking applies when a contract is closed during the year by offset, exercise, assignment or expiration. The wash sale rule does not apply to a loss taken into account only because of the year-end marking.
:::

```figure timeline
{ caption: `The HBR call in the example below is taxed twice over its life. The brackets are the 2026 and 2027 tax years. Bought on ${short(TODAY)} for ${usd(cost2 * 100)}, it is marked at ${usd(fmvDec31 * 100)} on December 31, as if sold, which puts ${signedUsd(y2026, 0)} on the 2026 return; sold on February 10 for ${usd(sale2 * 100)}, it puts the change from that mark, ${signedUsd(y2027, 0)}, on the 2027 return.`, alt: 'Timeline from November 18, 2026 to March 19, 2027: buy the call, the December 31 mark-to-market in the 2026 tax year, the February 10 sale in 2027, and the March expiration.', start: TODAY, end: expiryDate(121), events: [{ date: TODAY, label: `Buy HBR call: ${usd(cost2 * 100, 0)}`, tone: 'call' }, { date: '2026-12-31', label: `Marked ${usd(fmvDec31 * 100, 0)}: ${signedUsd(y2026, 0)}`, tone: 'warn' }, { date: expiryDate(121), label: 'Expiration', tone: 'muted' }, { date: '2027-02-10', label: `Sold ${usd(sale2 * 100, 0)}: ${signedUsd(y2027, 0)}`, tone: 'accent' }], spans: [{ from: TODAY, to: '2026-12-31', label: '2026' }, { from: '2027-01-01', to: expiryDate(121), label: '2027' }] }
```


:::example An HBR call held over New Year
On {{ longDate(TODAY) }} you buy one HBR March 5000 call at {{ usd(cost2) }}. On Thursday, December 31, 2026, the last business day of the year, HBR is at 5,150 and the call's fair market value is {{ usd(fmvDec31) }}.

**2026:** you are taxed as if you sold it at {{ usd(fmvDec31) }}: a gain of {{ usd(y2026) }}, 60/40, even though you still hold the call and have no cash from it.

**2027:** on February 10, with HBR at 5,050, you sell at {{ usd(sale2) }}. Your 2027 result is measured from the year-end mark: {{ usd(sale2) }} − {{ usd(fmvDec31) }} = {{ usd(y2027 / 100) }} a share, a {{ y2027 < 0 ? 'loss' : 'gain' }} of {{ usd(Math.abs(y2027)) }}, also 60/40.

Over the two years the total is {{ usd(y2026 + y2027) }}, exactly the trade's real P&L. The timing, though, is lopsided: you owe tax for 2026 on a {{ usd(y2026) }} gain from a trade that ended up losing money, and the loss only helps on the 2027 return (or, with the election below, by carrying back).
:::

```figure compare
{ caption: `Mark-to-market splits one trade across two returns. Each bar is a result taken into account, 60/40: ${signedUsd(y2026)} for 2026 at the year-end mark, ${signedUsd(y2027)} for 2027 from the mark to the sale, and the whole trade, ${signedUsd(y2026 + y2027)}, which is what the two add up to.`, alt: 'Three bars: a gain in 2026 from the year-end mark, a larger loss in 2027, and the small total.', fmt: 'signed', series: [{ name: 'Result, 60/40', tone: 'accent' }], groups: [{ label: '2026: at the Dec 31 mark', values: [y2026] }, { label: '2027: sale vs the mark', values: [y2027] }, { label: 'Whole trade', values: [y2026 + y2027] }] }
```


[[Mark-to-market]] removes the year-end games that the straddle and wash sale rules exist to police. That is why the straddle loss deferral rules do not apply to a straddle made entirely of Section 1256 contracts: an HBR iron condor's legs are all marked each year end anyway.

:::rule Straddles of Section 1256 contracts only (as of 2026)
If all the offsetting positions making up a straddle are Section 1256 contracts (and the straddle is not part of a larger straddle), the straddle loss deferral rules do not apply to it.
:::

## The loss carryback election

:::rule Section 1256 loss carryback (as of 2026)
An individual with a net Section 1256 contracts loss can elect to carry it back 3 years instead of only forward. The amount carried back to a year cannot exceed that year's net Section 1256 contracts gain, and cannot create or increase a net operating loss. It goes to the earliest year first. In each carryback year it is treated as 60% long-term and 40% short-term. The net Section 1256 contracts loss is the smaller of the year's net capital loss from Section 1256 contracts alone and the capital loss carryover you would have without the election. The election is made by checking box D on Form 6781; the carryback is claimed on an amended return or Form 1045 for the earlier year.
:::

```figure flow
{ caption: `The carryback election step by step, with the numbers from the example below. Each box is one step, in order: the amount that can go back is the smaller of the 1256 loss and the carryover you would otherwise have; it goes to the earliest of the three prior years first, never more than that year's net Section 1256 gain, keeps its 60/40 split there, and anything left carries forward.`, alt: `Flowchart: a ${usd(loss1256, 0)} net Section 1256 loss in 2026; the amount available is the smaller of that and the ${usd(carryoverNoElection, 0)} carryover, ${usd(netLoss, 0)}; check box D on Form 6781; apply to 2023 first, up to its gain, then 2024 and 2025; the rest carries forward.`, steps: [{ label: 'Net 1256 loss', sub: `${usd(loss1256, 0)} in 2026`, tone: 'loss' }, { label: 'Amount to carry back', sub: `smaller of ${usd(loss1256, 0)} and ${usd(carryoverNoElection, 0)}: ${usd(netLoss, 0)}` }, { label: 'Elect', sub: 'box D, Form 6781' }, { label: 'Earliest year first', sub: `2023, capped at its ${usd(usedIn('2023')[1], 0)} gain, 60/40` }, { label: 'Then 2024, 2025', sub: 'three years back at most' }, { label: 'Rest carries forward', sub: `here ${usd(left, 0)}`, tone: 'muted' }], perRow: 3 }
```


:::example Carrying an index-option loss back
In 2026 your only capital transactions are HBR options, with a net loss of {{ usd(loss1256, 0) }}. Without the election you would deduct $3,000 against other income and carry {{ usd(carryoverNoElection, 0) }} forward, so the net Section 1256 contracts loss available to carry back is {{ usd(netLoss, 0) }}.

| Year | Net 1256 gain that year | Loss carried back | Treated as (long / short) |
|---|---|---|---|
{{ used.map(cbRow).join('\n') }}

The {{ usd(netLoss, 0) }} is absorbed by earlier gains on which you already paid tax, producing refunds for those years. Any part not absorbed would carry forward as usual.
:::

```figure timeline
{ caption: `Where the ${usd(netLoss, 0)} goes, year by year. The 2026 loss is carried back over the bracket, three tax years at most, earliest first: ${used.map(([y, g, u]) => `${usd(u, 0)} to ${y} (its net 1256 gain was ${usd(g, 0)})`).join(', ')}. Each amount keeps the 60/40 split in its year, for example ${usd(usedIn('2023')[2] * 0.6, 0)} long-term and ${usd(usedIn('2023')[2] * 0.4, 0)} short-term in 2023.`, alt: `Timeline of the year ends of 2023 to 2026: the ${usd(loss1256, 0)} loss in 2026 and the amounts carried back to 2023, 2024 and 2025.`, start: '2023-12-31', end: '2026-12-31', events: [{ date: '2023-12-31', label: `2023: ${usd(usedIn('2023')[2], 0)} absorbed`, tone: 'accent' }, { date: '2024-12-31', label: `2024: ${usd(usedIn('2024')[2], 0)}, no 1256 gain`, tone: 'muted' }, { date: '2026-12-31', label: `2026: ${signedUsd(-loss1256, 0)}, box D`, tone: 'loss' }, { date: '2025-12-31', label: `2025: ${usd(usedIn('2025')[2], 0)} absorbed`, tone: 'accent' }], spans: [{ from: '2023-12-31', to: '2026-12-31', label: 'Earliest year first' }] }
```


## How it reaches your return

| Option | Broker form | Your form | Character |
|---|---|---|---|
| Stock and ETF options (including SPY) | Form 1099-B, one entry per closed trade | Form 8949, then Schedule D | By holding period; nearly always short-term |
| Broad-based index options (SPX, XSP, NDX, RUT) | Form 1099-B boxes 8–11, one aggregate profit or loss | [[Form 6781]] Part I, then Schedule D | 60/40 |
| Straddle losses subject to deferral | Not computed by the broker | Form 6781 Part II | By the straddle rules |

```figure exchange
{ caption: `The table as a picture of what is reported where. The rows are Stock (stock and ETF options), Index (broad-based index options) and Hedge (losses deferred under the straddle rules). In each row the left stage is what the broker sends you after year end; the right stage is what you file with the IRS. Stock and ETF options go trade by trade to Form 8949; index options arrive as one aggregate number for Form 6781 Part I; deferred straddle losses arrive as nothing at all, and you compute them on Form 6781 Part II.`, alt: 'Exchange diagram with three rows. Stock and ETF options: the broker sends Form 1099-B, one entry per trade; you file Form 8949 and Schedule D, by holding period. Index options: the broker sends one aggregate in boxes 8 to 11; you file Form 6781 Part I and Schedule D, 60/40. Straddle losses: the broker sends nothing; you file Form 6781 Part II.', left: 'Broker', right: 'You', leftSub: ['sends forms'], rightSub: ['the taxpayer'], boxWidth: 84, repeatTitles: true, rows: [
  { label: 'Stock', tone: 'warn', stages: [{ title: 'After year end', flows: [{ dir: 'right', label: '1099-B, per trade', kind: 'other' }], foot: ['stock and ETF options, SPY too'] }, { title: 'Your return', left: 'You', right: 'IRS', leftSub: ['the taxpayer'], rightSub: ['gets the return'], flows: [{ dir: 'right', label: '8949, Sched. D', kind: 'other' }], foot: ['by holding period'] }] },
  { label: 'Index', tone: 'accent', stages: [{ title: 'After year end', flows: [{ dir: 'right', label: '1099-B box 11', kind: 'other' }], foot: ['one aggregate profit or loss'] }, { title: 'Your return', left: 'You', right: 'IRS', leftSub: ['the taxpayer'], rightSub: ['gets the return'], flows: [{ dir: 'right', label: '6781 Part I', kind: 'other' }], foot: ['60/40 onto Schedule D'] }] },
  { label: 'Hedge', tone: 'ink', stages: [{ title: 'After year end', flows: [], note: 'not computed', foot: ['the broker leaves it to you'] }, { title: 'Your return', left: 'You', right: 'IRS', leftSub: ['the taxpayer'], rightSub: ['gets the return'], flows: [{ dir: 'right', label: '6781 Part II', kind: 'other' }], foot: ['by the straddle rules'], footTone: 'warn' }] } ] }
```

:::rule Reporting Section 1256 contracts (as of 2026)
Report gains and losses from all Section 1256 contracts open at year end or closed during the year in Part I of Form 6781, including the aggregate amount from box 11 of Form 1099-B. Form 6781 splits the net result 40% short-term (to Schedule D line 4) and 60% long-term (to Schedule D line 11).
:::

```figure flow
{ caption: `The route for index options, with the HBR December call from the first example as if it were your only Section 1256 trade of the year. The 1099-B shows one aggregate ${usd(gain1)} in box 11; Form 6781 Part I takes it and splits it onto Schedule D: ${usd(gain1 * 0.4)} short-term on line 4 and ${usd(gain1 * 0.6)} long-term on line 11.`, alt: `Flowchart: Form 1099-B box 11 aggregate ${usd(gain1)}; Form 6781 Part I; 40 percent, ${usd(gain1 * 0.4)}, to Schedule D line 4 short-term; 60 percent, ${usd(gain1 * 0.6)}, to Schedule D line 11 long-term.`, steps: [{ label: 'Form 1099-B', sub: `box 11: ${usd(gain1)} aggregate` }, { label: 'Form 6781', sub: 'Part I', tone: 'accent' }], branches: [{ label: '40% short-term', sub: `${usd(gain1 * 0.4)} to Schedule D line 4`, tone: 'warn', edge: '40%' }, { label: '60% long-term', sub: `${usd(gain1 * 0.6)} to Schedule D line 11`, tone: 'accent', edge: '60%' }] }
```


## What the 1099-B leaves to you

:::rule Limits of broker reporting (as of 2026)
Brokers must report wash sales only when the sale and the purchase are of covered securities with the same CUSIP number in the same account. In reporting basis and holding period, brokers are not required to consider transactions outside the account, and are not required to apply the constructive sale rules (section 1259), the straddle rules (section 1092) or the short sale holding-period rules for puts (section 1233(b)). You must apply all of these rules whether or not the broker did.
:::

```figure flow
{ caption: 'What the 1099-B does for you and what it leaves. The left box is the broker’s form; the top right box is what it reports, the bottom right box what you must still work out yourself, each item from a Lesson in this Module.', alt: 'Flowchart: Form 1099-B forks two ways: reported by the broker, same-CUSIP same-account wash sales, basis for covered securities and the Section 1256 aggregate; left to you, wash sales across accounts, instruments or an IRA, straddle loss deferral, constructive sales, the put holding-period rules and in-the-money covered calls.', steps: [{ label: 'Your Form 1099-B', sub: 'what the broker computed' }], branches: [{ label: 'Done for you', sub: 'basis, dates, same-CUSIP same-account wash sales, the 1256 aggregate', tone: 'accent', edge: 'reported' }, { label: 'Left to you', sub: 'cross-account and IRA wash sales, straddles, constructive sales, put and covered-call holding periods', tone: 'warn', edge: 'not reported' }] }
```

So the checklist from this Module, before you file:

1. **Wash sales across accounts and instruments**: stock sold at a loss and calls bought within 30 days, purchases in another account, your spouse's account or an IRA.
2. **Straddles**: losing legs closed while offsetting legs with gains stayed open over year end, and protective puts or non-qualified covered calls that reset a holding period.
3. **Covered calls**: whether each call written was qualified, and whether in-the-money ones suspended the stock's holding period.
4. **Assignments**: whether the premium appears in the stock's proceeds or basis.
5. **Index versus ETF options**: whether each index option was reported as a Section 1256 contract.

:::key
Broad-based index options such as SPX, XSP, NDX and RUT are Section 1256 contracts: every gain or loss is 60% long-term and 40% short-term regardless of holding period, open positions are marked to market on the last business day of the year, they are reported on Form 6781, and net losses can be carried back three years against earlier 1256 gains. ETF options like SPY are equity options and get none of this. Brokers' forms skip the straddle, constructive sale and most wash sale adjustments; those are yours.
:::

```quiz
- q: >-
    You make the same {{ usd(gain1) }} gain on a twelve-day SPX call and on a twelve-day SPY call. Using the Module's assumed rates, what is the tax on each?
  choices:
    - >-
      {{ usd(tax1256) }} on both
    - >-
      SPX {{ usd(tax1256) }}, SPY {{ usd(taxEq) }}
    - >-
      SPX {{ usd(taxEq) }}, SPY {{ usd(tax1256) }}
  answer: 1
  explain: >-
    SPX options are Section 1256 contracts, so the gain is 60% long-term and 40% short-term, a blended {{ pct(blended, 1) }}. SPY options are options on ETF shares, which are stock, so they are equity options: a twelve-day gain is entirely short-term at {{ pct(ST, 0) }}. Tracking the same index does not make the tax treatment the same.
- q: >-
    You bought an HBR March call for {{ usd(cost2) }}; its fair market value on December 31 is {{ usd(fmvDec31) }} and you still hold it. What goes on your 2026 return?
  choices:
    - >-
      Nothing, because you have not sold it
    - >-
      A {{ usd(y2026) }} gain, 60% long-term and 40% short-term
    - >-
      A {{ usd(y2026) }} short-term gain
  answer: 1
  explain: >-
    Section 1256 contracts held at year end are treated as sold at fair market value on the last business day, so the {{ usd(y2026) }} unrealized gain is taxed for 2026, split 60/40. The "not sold yet" rule applies to equity options, not to Section 1256 contracts. The 60/40 split applies to marked gains just as to closed ones.
- q: >-
    You sell the HBR call in February 2027 for {{ usd(sale2) }}. What is your 2027 result?
  choices:
    - >-
      {{ usd((sale2 - cost2) * 100) }}, measured from what you paid
    - >-
      {{ usd(y2027) }}, measured from the December 31 value
    - >-
      Nothing, because the gain was already taxed
  answer: 1
  explain: >-
    The year-end mark already taxed the gain up to {{ usd(fmvDec31) }}, so 2027 picks up only the change since then: {{ usd(sale2) }} − {{ usd(fmvDec31) }}, or {{ usd(y2027) }} on the contract. Measuring from the purchase price would tax the 2026 gain twice. There is still a 2027 result because the price moved after December 31.
- q: >-
    Which of these will your 1099-B most likely get right without your help?
  choices:
    - >-
      A loss on ACME shares followed within 30 days by buying ACME calls in another account
    - >-
      The aggregate profit or loss on your SPX options for the year
    - >-
      A loss on a protective put deferred because the stock had a larger unrealized gain at year end
  answer: 1
  explain: >-
    Brokers report Section 1256 contracts as one aggregate amount in boxes 8–11, and you carry it to Form 6781. They are not required to look at other accounts for wash sales, and not required to apply the straddle loss deferral rules, so the other two adjustments are yours to make.
```
