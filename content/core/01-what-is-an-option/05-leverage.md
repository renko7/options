---
title: Leverage versus owning the stock
summary: Compare the dollars at risk and the percentage returns of a call with those of the shares in up, flat and down markets, and size an option position so that losing all of it is survivable.
---

```calc
const q = chain(ACME, { dte: 30 });
const row = (k) => q.rows.find((r) => r.strike === k);
const prem = row(100).call.ask;
const cost = prem * 100;
const stockCost = 100 * 100;
const callLegs = [{ kind: 'call', qty: 1, strike: 100, premium: prem }];
const stockLegs = [{ kind: 'stock', qty: 100, price: 100 }];
const ends = [120, 110, 105, 100, 95, 90, 80];
const tbl = ends.map((s) => {
  const sp = payoff.pnlAtExpiry(stockLegs, s), cp = payoff.pnlAtExpiry(callLegs, s);
  return `| $${s} | ${signedUsd(sp, 0)} | ${pct(sp / stockCost)} | ${signedUsd(cp, 0)} | ${pct(cp / cost)} |`;
}).join('\n');
const be = payoff.breakevens(callLegs)[0];
const n = Math.floor(stockCost / cost);
const bigLegs = [{ kind: 'call', qty: n, strike: 100, premium: prem }];
const cashLeft = stockCost - cost;
const delta = Number(row(100).call.delta.toFixed(2));
const g = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const sRet = (x) => payoff.pnlAtExpiry(stockLegs, x) / stockCost;
const cRet = (x) => payoff.pnlAtExpiry(callLegs, x) / cost;
const oneCash = [{ kind: 'call', qty: 1, strike: 100, premium: prem }];
const exDivDay = Math.round((Date.parse(ACME_EX_DIVIDEND) - Date.parse(TODAY)) / 864e5);
const leapsExp = EXPIRATIONS[EXPIRATIONS.length - 1].date;
const nineMo = (() => { const d = new Date(leapsExp + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 9); return d.toISOString().slice(0, 10); })();
const leapsCost = bs.price({ S: 100, K: 100, T: EXPIRATIONS[EXPIRATIONS.length - 1].dte / 365, r: RATE, q: ACME.q, sigma: smileIV(ACME, 100, EXPIRATIONS[EXPIRATIONS.length - 1].dte / 365), type: 'call' }) * 100;
const md = (iso) => longDate(iso).replace(/, \d{4}$/, '');
const callFlat = (d) => (d >= 30 ? 0 : bs.price({ S: 100, K: 100, T: (30 - d) / 365, r: RATE, q: ACME.q, sigma: row(100).call.iv, type: 'call' })) * 100 - cost;
```

Options are often sold to new traders as "leverage": control 100 shares for a fraction of the price. That is true, and it is also the most common way people lose money with them. This Lesson puts the two approaches side by side with real numbers so you can see exactly what you gain and what you give up.

## Same view, two trades

You think ACME, now $100, will rise over the next month. You can buy the shares or buy a call.

- **100 shares** cost {{ usd(stockCost) }}.
- **One December 100 call**, offered at {{ usd(prem) }}, costs {{ usd(cost) }} and covers the same 100 shares.

The call costs {{ pct(cost / stockCost) }} of the stock position. That ratio is the leverage: every dollar of call premium gives you the upside of about {{ num(stockCost / cost, 0) }} dollars of stock.

```figure stack
{ caption: `Exposure to the same 100 ACME shares, two prices: the purple bar is what 100 shares cost, the blue bar what one December 100 call costs. The shares tie up ${usd(stockCost, 0)}; the December 100 call costs ${usd(cost, 0)}, ${pct(cost / stockCost)} as much.`, alt: `Two bars to scale: 100 shares ${usd(stockCost, 0)}, one December 100 call ${usd(cost, 0)}.`, fmt: 'usd0', labelWidth: 170, bars: [{ label: '100 shares', parts: [{ value: stockCost, tone: 's4' }], total: '' }, { label: 'One December 100 call', parts: [{ value: cost, tone: 'call' }] }] }
```


:::example Outcomes at December expiration
Here is the profit or loss of each position at expiration, in dollars and as a percentage of the money put in.

| ACME at expiration | 100 shares P&L | Return | One 100 call P&L | Return |
|---|---|---|---|---|
{{ tbl }}

Read the three regions:

- **Up.** At $110 the shares make 10% and the call makes {{ pct(payoff.pnlAtExpiry(callLegs, 110) / cost, 0) }}. The call earns fewer dollars ({{ usd(payoff.pnlAtExpiry(callLegs, 110)) }} against {{ usd(1000) }}) because its premium has to be paid back first, but on far less money.
- **Flat.** At $100 the shares make nothing and lose nothing. The call loses **everything**: {{ usd(cost) }}, or 100%. The stock did not go against you; it just did not go up fast enough.
- **Down.** At $90 the shares lose {{ usd(1000) }} and the call loses {{ usd(cost) }}. At $80 the shares lose {{ usd(2000) }}, while the call still loses only {{ usd(cost) }}. In dollars, the call's downside is capped. In percent, it is total.
:::

```figure line
{ caption: `The table in percent. Blue is the return on one December 100 call, dashed black the return on 100 shares, each on the money put in. At $110 the call returns ${pct(cRet(110), 0)} against ${pct(sRet(110), 0)} for the shares. But anywhere at or below $100 the call has lost 100% of its cost, while the shares lose only as much as ACME falls: ${pct(sRet(90), 0)} at $90.`, alt: 'Return at expiration against ACME price from $80 to $120: the shares as a gentle straight line through zero at $100; the call flat at −100% up to $100 and then rising steeply.', x: { min: 80, max: 120, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'pct', label: 'Return on money put in', zero: true }, series: [{ name: '100 shares', tone: 'ink', dash: true, points: g(80, 120).map((x) => [x, sRet(x)]) }, { name: 'One December 100 call', tone: 'call', points: g(80, 120).map((x) => [x, cRet(x)]) }], dots: [{ x: 110, y: cRet(110), label: `Call ${pct(cRet(110), 0)}`, tone: 'call', anchor: 'end', below: false }, { x: 100, y: cRet(100), label: `Call ${pct(cRet(100), 0)}`, tone: 'call', anchor: 'end', below: false }, { x: 90, y: sRet(90), label: `Shares ${pct(sRet(90), 0)}`, tone: 'ink', anchor: 'end', below: false, dy: -8 }, { x: 110, y: sRet(110), label: `Shares +${pct(sRet(110), 0)}`, tone: 'ink', anchor: 'start', below: true }] }
```


The call breaks even at {{ usd(be) }}, the strike plus the premium. ACME has to rise {{ pct((be - 100) / 100) }} in a month just for you to get your money back. The shares break even at $100 and have no deadline.

```figure ladder
{ caption: `Between $100 and ${usd(be)} the shares are already in profit while the call is still losing. The call needs a ${pct((be - 100) / 100)} rise by ${longDate(expiryDate(30)).replace(', 2026', '')}.`, alt: `Price line from $95 to $110: the shares break even at $100, the call at ${usd(be)}, and the band between is where only the shares make money.`, min: 95, max: 110, points: [{ x: 100, label: 'Shares break even', tone: 'ink' }, { x: be, label: 'Call breaks even', tone: 'call' }], zones: [{ to: 100, label: 'Both lose', tone: 'loss' }, { from: 100, to: be, label: 'Shares gain, call loses', tone: 'neutral' }, { from: be, label: 'Both gain', tone: 'gain' }] }
```


## Percent and dollars tell different stories

Both of the following statements are true, and you need to keep both in mind:

1. **In dollars, the call risks less.** The most you can lose is {{ usd(cost) }}. The shares can lose thousands in a crash.
2. **In percent, the call is far riskier.** A plain lack of movement costs you 100% of what you paid. A stock almost never goes to zero in a month; an at-the-money option does so routinely.

Which statement matters depends entirely on **how much money you put into options**. That is the part beginners get wrong.

```figure line
{ caption: `The same two trades in dollars. Blue is the P&L of one December 100 call, dashed black of 100 shares, at expiration. The call can never lose more than ${usd(cost, 0)}; the shares lose ${usd(-payoff.pnlAtExpiry(stockLegs, 85), 0)} at $85 and keep losing below. The lines cross at ${usd(100 - prem)}: below it the call loses less; above $100 the shares stay ${usd(cost, 0)} ahead.`, alt: `Two profit-and-loss lines in dollars from $82 to $112: the call flat at a loss of ${usd(cost)} up to $100 and then rising; 100 shares a straight line through $100, at a loss of ${usd(-payoff.pnlAtExpiry(stockLegs, 85))} at $85. They cross at ${usd(100 - prem)}.`, height: 300, x: { min: 82, max: 112, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true, min: -2600 }, series: [{ name: 'One December 100 call', tone: 'call', points: g(82, 112).map((x) => [x, payoff.pnlAtExpiry(callLegs, x)]) }, { name: '100 shares bought at $100', tone: 'ink', dash: true, points: g(82, 112).map((x) => [x, payoff.pnlAtExpiry(stockLegs, x)]) }], dots: [{ x: 84, y: -cost, label: `Call: worst ${signedUsd(-cost, 0)}`, tone: 'call', anchor: 'start', below: true }, { x: 85, y: payoff.pnlAtExpiry(stockLegs, 85), label: `Shares at $85: ${signedUsd(payoff.pnlAtExpiry(stockLegs, 85), 0)}`, tone: 'ink', anchor: 'start', below: true }, { x: 100 - prem, y: -cost, tone: 'ink' }] }
```

:::example Spending the same $10,000 on calls
A trader who would have bought 100 shares decides instead to put the whole {{ usd(stockCost) }} into December 100 calls: {{ int(n) }} contracts at {{ usd(prem) }}, or {{ usd(n * cost) }}.

- At $110 at expiration, the position makes {{ usd(payoff.pnlAtExpiry(bigLegs, 110)) }}, against {{ usd(1000) }} for the shares.
- At $100, flat, it loses **{{ usd(-payoff.pnlAtExpiry(bigLegs, 100)) }}**, the entire stake, where the shares lost nothing.
- At $103, a gain that would have made the stockholder {{ usd(300) }}, the calls still lose {{ usd(-payoff.pnlAtExpiry(bigLegs, 103)) }}.

Compare a second trader who buys **one** call and leaves the other {{ usd(cashLeft) }} in cash. Their worst case is losing {{ usd(cost) }}, {{ pct(cost / stockCost) }} of the money. Above $100 their call gains dollar for dollar with the shares, so they give up only the {{ usd(cost) }} premium relative to the stockholder.
:::

```figure line
{ caption: `Three ways to be bullish with ${usd(stockCost, 0)}, P&L at expiration. Dashed black is 100 shares; teal is ${int(n)} December 100 calls; blue, nearly flat at this scale, is one call with the rest in cash. ${int(n)} calls lose ${usd(-payoff.pnlAtExpiry(bigLegs, 100), 0)} if ACME stays at $100 and still lose ${usd(-payoff.pnlAtExpiry(bigLegs, 103), 0)} at $103. One call plus cash can never lose more than ${usd(cost, 0)}.`, alt: `P&L at expiration from $85 to $112 for 100 shares, ${int(n)} December 100 calls, and one call with the rest in cash. The ${int(n)}-call line is far steeper in both directions.`, height: 320, x: { min: 85, max: 112, fmt: 'strike', label: 'ACME price at expiration' }, y: { fmt: 'usd0', zero: true, min: -14000 }, series: [{ name: '100 shares', tone: 'ink', dash: true, points: g(85, 112).map((x) => [x, payoff.pnlAtExpiry(stockLegs, x)]) }, { name: `${int(n)} calls`, tone: 'accent', points: g(85, 112).map((x) => [x, payoff.pnlAtExpiry(bigLegs, x)]) }, { name: '1 call + cash', tone: 'call', flat: true, points: g(85, 112).map((x) => [x, payoff.pnlAtExpiry(oneCash, x)]) }], dots: [{ x: 100, y: payoff.pnlAtExpiry(bigLegs, 100), label: `${int(n)} calls at $100: ${signedUsd(payoff.pnlAtExpiry(bigLegs, 100), 0)}`, tone: 'accent', anchor: 'end', below: false }, { x: 110, y: payoff.pnlAtExpiry(bigLegs, 110), label: `At $110: ${signedUsd(payoff.pnlAtExpiry(bigLegs, 110), 0)}`, tone: 'accent', anchor: 'end', below: false }, { x: 86, y: -cost, label: `1 call + cash: never below ${signedUsd(-cost, 0)}`, tone: 'call', anchor: 'start', below: true }, { x: 103, y: payoff.pnlAtExpiry(bigLegs, 103), label: `At $103: ${signedUsd(payoff.pnlAtExpiry(bigLegs, 103), 0)}`, tone: 'accent', anchor: 'start', below: true }] }
```


These are the same option. The difference is the size. Options do not have to increase your risk; they let you choose a risk profile. Buying the number of contracts that matches the shares you would otherwise have bought, and holding the rest in cash, usually *reduces* your worst case. Spending the same dollars on options multiplies your exposure many times over and makes a total loss of the stake a likely outcome.

:::warning Count shares, not dollars
Before buying calls, ask how many shares' worth of exposure you want and buy that many contracts (one per 100 shares). If the premium you are about to pay would hurt to lose in full, the position is too large; losing it in full is a normal outcome, not a disaster scenario.
:::

## Leverage before expiration

The table above is at expiration. Before then, the call's price responds to the stock immediately, but by less than a dollar for each dollar the stock moves. The chain shows the December 100 call's [[delta]] as {{ num(delta) }}, meaning a $1 rise in ACME adds roughly {{ usd(delta) }} a share, {{ usd(delta * 100) }} per contract. On a {{ usd(prem) }} option that is a {{ pct(delta / prem) }} gain for a 1% move in the stock. The same $1 move is a 1% gain on the shares. [The Greeks in practice](#core-05) works through this properly; the point here is that the percentage swings in an option are many times those of the stock, in both directions, every day you hold it.

```figure compare
{ caption: `Each bar is the percentage gain on the money put in when ACME rises $1 right now: black for 100 shares, blue for one December 100 call. The shares gain $1 on $100, 1%. The December 100 call gains only about ${usd(delta)} a share, its delta, but on a ${usd(prem)} price that is ${pct(delta / prem)}: a smaller dollar move on a far smaller base.`, alt: `Two bars: shares +${pct(1 / 100)}, December 100 call +${pct(delta / prem)} for a $1 rise in ACME.`, fmt: 'pct1', axisFmt: 'pct', series: [{ name: '100 shares: +$1.00 on $100', tone: 'ink' }, { name: `December 100 call: +${usd(delta)} on ${usd(prem)}`, tone: 'call' }], groups: [{ label: 'Gain for a $1 rise in ACME', values: [1 / 100, delta / prem] }] }
```


Leverage also works against you through time. The shares cost nothing to hold (and pay you ACME's dividend). The call loses extrinsic value every day, as the previous Lesson showed. A stockholder can wait a year for a thesis to work. An option holder is paying for each day of waiting.

```figure line
{ caption: `If ACME simply stays at $100: dashed black is the P&L on 100 shares, blue on one December 100 call, day by day. The shareholder is even and collects the ${usd(ACME.dividend * 100, 0)} dividend on ${longDate(ACME_EX_DIVIDEND).replace(', 2026', '')}. The call holder bleeds: ${signedUsd(callFlat(20), 0)} after 20 days and the whole ${usd(cost, 0)} by expiration.`, alt: `P&L over the 30 days to expiration with ACME unchanged at $100: the shares flat at zero, stepping up ${usd(ACME.dividend * 100, 0)} at the ex-dividend date; the call sliding down to a loss of its full premium.`, x: { min: 0, max: 30, fmt: 'num0', label: 'Days held, ACME unchanged at $100' }, y: { fmt: 'usd0', zero: true, min: -500 }, series: [{ name: '100 shares', tone: 'ink', dash: true, points: g(0, 30).map((d) => [d, d >= exDivDay ? ACME.dividend * 100 : 0]) }, { name: 'One December 100 call', tone: 'call', points: g(0, 30, 0.25).map((d) => [d, callFlat(d)]) }], dots: [{ x: exDivDay, y: ACME.dividend * 100, label: `Shares: +${usd(ACME.dividend * 100, 0)} dividend`, tone: 'ink', anchor: 'start', below: false }, { x: 20, y: callFlat(20), label: `Day 20: ${signedUsd(callFlat(20), 0)}`, tone: 'call', anchor: 'end', below: true }, { x: 30, y: -cost, label: `Expiration: ${signedUsd(-cost, 0)}`, tone: 'call', anchor: 'end', below: true }] }
```


:::rule Paying for options (as of 2026)
Under the Federal Reserve's Regulation T and FINRA's margin rule, options that expire in nine months or less must be paid for in full; they have no loan value in a margin account. Listed options with more than nine months to run can be bought partly on margin, with an initial requirement of 75% of their cost, so at most a quarter can be borrowed. Brokers may set stricter requirements of their own, and the loan value disappears once nine months remain. Being approved to buy options at all requires options approval from your broker, covered in [Accounts and orders](#core-08).
:::

```figure timeline
{ caption: `The nine-month rule on a real date line. The ACME December 2027 100 call (the LEAPS, ${EXPIRATIONS[EXPIRATIONS.length - 1].dte} days) costs about ${usd(leapsCost, 0)} today: you must pay at least 75%, ${usd(leapsCost * 0.75, 0)}, in cash and may borrow at most ${usd(leapsCost * 0.25, 0)}. On ${longDate(nineMo)}, nine months before expiration, the loan value ends and the option must be fully paid. A December 2026 call, with 30 days left, is paid 100% in cash from the day you buy it.`, alt: `Timeline from ${longDate(TODAY)} to ${longDate(leapsExp)}: buy the LEAPS today with at least ${usd(leapsCost * 0.75)} in cash; the December 2026 call expires on ${md(expiryDate(30))}; on ${longDate(nineMo)} the loan value ends; the LEAPS expires on ${longDate(leapsExp)}.`, start: TODAY, end: leapsExp, events: [{ date: TODAY, label: `Buy LEAPS: ≥ ${usd(leapsCost * 0.75, 0)} cash`, tone: 'accent' }, { date: expiryDate(30), label: 'Dec 2026 call expires', tone: 'muted' }, { date: nineMo, label: '9 months left: loan ends', tone: 'warn' }, { date: leapsExp, label: 'LEAPS expires', tone: 'muted' }] }
```


Use the builder below to compare. It starts with one December 100 call. Add a stock leg of 100 shares bought at $100 (or swap the call out for it) and compare the two lines: the stock is a straight diagonal through $100; the call is flat below $100, at a loss equal to its premium, and climbs parallel to the stock above it.

```tool position-builder
{ title: 'One ACME December 100 call', legs: [{ kind: 'call', qty: 1, strike: 100, premium: prem, dte: 30, iv: row(100).call.iv }], range: [80, 120] }
```

:::key
A call gives the upside of 100 shares for a small fraction of their cost, and caps your dollar loss at the premium. But it must beat the break-even before a deadline, and if it does not, you lose 100% of what you paid. Size options by the number of shares you want exposure to, not by the dollars you would have spent on stock.
:::

```quiz
- q: >-
    You buy one ACME December 100 call at {{ usd(prem) }}. ACME is at $105 at expiration. What is your percentage return on the premium?
  choices:
    - >-
      {{ pct(0.05) }}
    - >-
      {{ pct(payoff.pnlAtExpiry(callLegs, 105) / cost) }}
    - >-
      {{ pct(500 / cost) }}
  answer: 1
  explain: >-
    The call is worth $5 a share at expiration, so you make $5 − {{ usd(prem) }} = {{ usd(5 - prem) }} a share, {{ usd(payoff.pnlAtExpiry(callLegs, 105)) }} per contract, on {{ usd(cost) }} paid: {{ pct(payoff.pnlAtExpiry(callLegs, 105) / cost) }}. {{ pct(500 / cost) }} forgets to subtract the premium you paid. 5% is the stock's return, not the option's.
- q: >-
    ACME is still at $100 when the December options expire. What happened to the 100-share holder and to the call holder?
  choices:
    - >-
      Both broke even
    - >-
      The shareholder broke even; the call holder lost 100% of the premium
    - >-
      Both lost the call premium
  answer: 1
  explain: >-
    The shares are worth what was paid for them. The 100 call is at the money at expiration, so it has no intrinsic value and expires worthless: the call holder loses all {{ usd(cost) }}. This is the key asymmetry: an option can lose everything without the stock moving against you at all.
- q: >-
    You would normally buy 200 shares of ACME. Which options position gives you about the same upside exposure with a smaller worst-case loss?
  choices:
    - >-
      Two December 100 calls, keeping the rest of the money in cash
    - >-
      {{ int(Math.floor(20000 / cost)) }} December 100 calls, using all {{ usd(20000) }}
    - >-
      One December 100 call
  answer: 0
  explain: >-
    Two calls control 200 shares, matching the exposure you wanted, and cost {{ usd(2 * cost) }}, which is the most you can lose. Spending all {{ usd(20000) }} on calls buys exposure to {{ int(Math.floor(20000 / cost) * 100) }} shares and puts {{ usd(Math.floor(20000 / cost) * cost) }} at risk of a total loss if ACME just sits still. One call gives only half the exposure you wanted.
- q: >-
    ACME rises $1 the day after you buy the December 100 call. Roughly what happens to the call's price, and why?
  choices:
    - >-
      It rises about $1.00, like the stock
    - >-
      It rises about {{ usd(delta) }}, a gain of roughly {{ pct(delta / prem, 0) }} on the premium
    - >-
      Nothing until expiration
  answer: 1
  explain: >-
    Before expiration an at-the-money call moves by about its delta, here {{ num(delta) }}, for each $1 in the stock. That is less than a dollar, but on a {{ usd(prem) }} option it is roughly a {{ pct(delta / prem, 0) }} gain, against 1% on the shares. The option is not frozen until expiration; it reprices every second the market is open.
```
