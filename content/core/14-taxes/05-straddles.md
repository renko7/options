---
title: Straddles, covered calls and constructive sales
summary: Recognize when stock plus options, or two option legs, form a tax straddle, what that does to losses and holding periods, when a covered call escapes the rules, and when a hedge counts as a sale.
---

```calc
const ST = 0.32, LT = 0.15;
const mar = chain(ACME, { dte: 121 });
const p100 = mar.rows.find((r) => r.strike === 100).put;
const putCost = p100.ask;
const stockBasis = 80;
const putSale = Number((Math.round(bs.price({ S: 112, K: 100, T: 94 / 365, r: RATE, q: ACME.q, sigma: p100.iv, type: 'put' }) / 0.05) * 0.05).toFixed(2));
const putLoss = (putCost - putSale) * 100;
const unrec = (112 - stockBasis) * 100;
const deductible = Math.max(0, putLoss - unrec);
const deferred = putLoss - deductible;
const protLegs = [
  { kind: 'stock', qty: 100, price: 100 },
  { kind: 'put', qty: 1, strike: 100, premium: putCost, dte: 121, iv: p100.iv },
];
// qualified covered call test, applicable stock price $100
const asp = 100;
const strikesBelow = [95, 90, 85, 80];
const lqb = (days, K) => {
  const bench = days > 90 && K > 50 ? strikesBelow[1] : strikesBelow[0];
  return Math.max(bench, asp - 10);
};
const calls = [
  { name: 'December 95', days: 30, K: 95 },
  { name: 'January 105', days: 58, K: 105 },
  { name: 'January 95', days: 58, K: 95 },
  { name: 'January 90', days: 58, K: 90 },
  { name: 'March 90', days: 121, K: 90 },
  { name: 'March 85', days: 121, K: 85 },
  { name: 'December 2027 110', days: 394, K: 110 },
];
// options with a term of more than 12 (up to 15) months: benchmark from the applicable stock price x 1.08
const adjAsp = asp * 1.08;
const lqbLong = (K) => {
  const top = Math.ceil(adjAsp / 5) * 5 - 5;
  return Math.max(K > 50 ? top - 5 : top, asp - 10);
};
const verdict = (c) => {
  if (c.days <= 30) return ['—', 'No: not more than 30 days to expiration'];
  const b = c.days > 365 ? lqbLong(c.K) : lqb(c.days, c.K);
  if (c.K < b) return [usd(b, 0), 'No: deep in the money (strike below the benchmark)'];
  return [usd(b, 0), c.K < asp ? 'Yes, but in the money' : 'Yes'];
};
const qccRow = (c) => { const [b, v] = verdict(c); return `| ${c.name} | ${c.days} | ${b} | ${v} |`; };
const csBasis = 60, csPx = 100;
const csGain = (csPx - csBasis) * 100;
// figures
const pxs = Array.from({ length: 46 }, (_, i) => 80 + i);
const putLeg = [protLegs[1]];
const c100bid = mar.rows.find((r) => r.strike === 100).call.bid;
const synth = [
  { kind: 'stock', qty: 100, price: 100 },
  { kind: 'put', qty: 1, strike: 100, premium: putCost, dte: 121, iv: p100.iv },
  { kind: 'call', qty: -1, strike: 100, premium: c100bid, dte: 121, iv: mar.rows.find((r) => r.strike === 100).call.iv },
];
const synthPnl = payoff.pnlAtExpiry(synth, 100);
const short = (iso) => longDate(iso).replace(/, 20\d\d$/, '');
const jan = chain(ACME, { dte: 58 });
const jrow = (k) => jan.rows.find((r) => r.strike === k);
const shares = [{ kind: 'stock', qty: 100, price: 100 }];
const ccDeep = [shares[0], { kind: 'call', qty: -1, strike: 90, premium: jrow(90).call.bid }];
const vert = [{ kind: 'put', qty: -1, strike: 95, premium: jrow(95).put.mid }, { kind: 'put', qty: 1, strike: 90, premium: jrow(90).put.mid }];
const m100 = mar.rows.find((r) => r.strike === 100);
const strad = [{ kind: 'call', qty: 1, strike: 100, premium: m100.call.ask }, { kind: 'put', qty: 1, strike: 100, premium: m100.put.ask }];
const putAt = (S) => payoff.pnlAtExpiry(putLeg, S);
const covered = Math.min(putLoss, unrec);
const dayMs = 864e5;
const addDays = (iso, d) => new Date(Date.parse(iso + 'T12:00:00Z') + d * dayMs).toISOString().slice(0, 10);
const suspended = Math.round((Date.parse(expiryDate(58)) - Date.parse(TODAY)) / dayMs);
const ltNormal = '2027-09-16';
const ltSuspended = addDays(ltNormal, suspended);
const lqbAt = (d, K) => (d <= 30 ? null : d > 365 ? lqbLong(K) : lqb(d, K));
const qccTone = (c) => (verdict(c)[1].startsWith('No') ? 'ink' : c.K < asp ? 'warn' : 'accent');
```

The rules in the previous Lessons treat each position on its own. Active option traders rarely hold positions on their own: they own stock and buy puts against it, write calls against it, or trade spreads whose legs offset each other. The tax code has rules for offsetting positions, written to stop investors from taking the loss leg of a hedge this year while deferring the gain leg. They apply to ordinary investors, not only to sophisticated traders, and brokers do not apply them for you.

## What a tax straddle is

:::rule Tax straddles (as of 2026)
A straddle, for tax purposes, is any set of offsetting positions in personal property. A position is offsetting if it substantially reduces your risk of loss from holding another position. Personal property means actively traded property; it includes stock options and, although stock is normally excluded, it includes actively traded stock when at least one of the offsetting positions is a position on that stock. Positions are presumed offsetting when, for example, their values move inversely, or they are marketed as offsetting positions whether or not they are called a straddle, spread or butterfly. Positions held by your spouse count as yours.
:::

The tax term is much broader than the option strategy called a [[straddle]]. A [[tax straddle]] includes:

- stock plus a [[protective put]] or a [[collar]];
- stock plus a covered call, unless the call is a *qualified* covered call (below);
- the two legs of a [[vertical spread]], an iron condor, or any other multi-leg option position on one underlying;
- the option strategy called a straddle, of course.

```figure payoffs
{ caption: `The four kinds of tax straddle on ACME, each drawn as profit or loss at expiration from $80 to $120, with today's prices. In every panel one position gains when the other loses, which is what makes them offsetting: the shares against the put, the shares against a deep in-the-money call, the short 95 put against the long 90 put, and the call against the put.`, alt: 'Four small payoff charts: shares with a protective put, flat below $100; shares with a deep in-the-money January 90 call, flat above $90; a 95/90 put spread; and a long March 100 straddle, a V.', cols: 2, panels: [
  { title: 'Shares + protective put', tone: 'put', legs: protLegs, range: [80, 120], notes: ['100 shares and a March 100 put', 'Below $100 the put offsets the shares'], openTop: true },
  { title: 'Shares + non-qualified call', tone: 'call', legs: ccDeep, range: [80, 120], notes: [`Short January 90 call for ${usd(jrow(90).call.bid * 100, 0)}`, 'Deep in the money: not qualified'] },
  { title: 'Vertical spread: 95/90 puts', tone: 'put', legs: vert, range: [80, 120], notes: ['Short 95 put against long 90 put', 'One leg gains as the other loses'] },
  { title: 'Long straddle: March 100s', tone: 'accent', legs: strad, range: [80, 120], notes: [`Call and put, ${usd((m100.call.ask + m100.put.ask) * 100, 0)} together`, 'The legs move in opposite directions'], openTop: true } ] }
```

```figure line
{ caption: `Why stock plus a put is a tax straddle. Black is the profit or loss at the March expiration on 100 ACME shares bought at $100; orange is a long March 100 put bought for ${usd(putCost * 100)}. Below $100 every dollar ACME falls is a $100 loss on the shares and a $100 gain on the put: at $90 the shares show ${signedUsd((90 - 100) * 100, 0)} and the put ${signedUsd(putAt(90), 0)}. The values move inversely, which is the test.`, alt: 'Two P&L lines against ACME’s price: 100 shares rising with the price, and a long March 100 put falling as the price rises and flat above $100.', x: { min: 80, max: 125, fmt: 'strike', label: 'ACME price at March expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: '100 shares bought at $100', tone: 'ink', points: pxs.map((S) => [S, (S - 100) * 100]) }, { name: 'Long March 100 put', tone: 'put', points: pxs.map((S) => [S, payoff.pnlAtExpiry(putLeg, S)]) }], dots: [{ x: 90, y: (90 - 100) * 100, label: `Shares at $90: ${signedUsd((90 - 100) * 100, 0)}`, tone: 'ink', below: true, anchor: 'start' }, { x: 90, y: putAt(90), label: `Put at $90: ${signedUsd(putAt(90), 0)}`, tone: 'put', below: false, anchor: 'start' }, { x: 112, y: (112 - 100) * 100, label: `Shares at $112: ${signedUsd((112 - 100) * 100, 0)}`, tone: 'ink', below: false, anchor: 'end' }, { x: 112, y: putAt(112), label: `Put: ${signedUsd(putAt(112), 0)}`, tone: 'put', below: true, anchor: 'end' }] }
```


## Losses are deferred while gains are open

:::rule Straddle loss deferral (as of 2026)
You can deduct a loss on disposing of one position of a straddle only to the extent it exceeds the unrecognized gain, at the end of the tax year, in the offsetting positions you still hold. The deferred loss carries forward to the next year, where the same test is applied again. Rules similar to the wash sale rule also apply to straddle positions.
:::

```figure timeline
{ caption: `The deferral test on the calendar, using the protective put in the Worked Example below. The put is sold at a ${usd(putLoss)} loss on December 15 while the shares, the offsetting position, stay open. At each year end the loss is compared with the unrecognized gain still in the shares (${usd(unrec, 0)} on ${longDate('2026-12-31')}); while that gain is larger, the loss waits, and the test is run again at the end of 2027.`, alt: 'Timeline from December 2026 to December 31, 2027: sell the put at a loss on December 15, the 2026 year-end test where the loss is deferred, the loss carried through 2027, and the 2027 year-end test.', start: '2026-12-08', end: '2027-12-31', events: [{ date: '2026-12-15', label: `Sell put: ${signedUsd(-putLoss, 0)}`, tone: 'loss' }, { date: '2026-12-31', label: 'Test: deferred', tone: 'warn' }, { date: '2027-12-31', label: 'Test again', tone: 'ink' }], spans: [{ from: '2027-01-01', to: '2027-12-31', label: `2027: the ${usd(putLoss, 0)} waits while the shares' gain is open` }] }
```

## Holding periods are reset

:::rule Straddle holding period and loss character (as of 2026)
The holding period of a position in a straddle generally does not begin until the straddle ends, unless you held the position for more than 1 year before the straddle was established. A loss on a straddle position is treated as long-term if, on the day you entered the loss position, you held an offsetting position whose gain or loss would have been long-term.
:::

Puts carry a closely related rule of their own, because buying a put is economically close to selling the stock short.

:::rule Buying a put on stock held 1 year or less (as of 2026)
Buying a put is generally treated as a short sale. If you have held the stock for 1 year or less when you buy the put (or buy the stock while holding the put), any gain on the put is short-term, and your holding period for the stock starts over on the earliest of: the date you dispose of the stock, or the date you exercise, sell, or let the put expire. Exception: this does not apply to a put bought on the same day as the stock it is identified to protect (a [[married put]]); if that put expires unexercised, its cost is added to the stock's basis.
:::

```figure timeline
{ caption: `The holding period in the example below: shares bought ${longDate('2026-09-15')} would have turned long-term after ${longDate('2027-09-15')}. Buying the put within the first year wipes that out, and the count starts again when the put is sold on December 15, so long-term now begins after ${longDate('2027-12-15')}.`, alt: 'Timeline from September 2026 to December 2027: buy the shares, buy the put, sell the put and restart the holding period, the date the gain would have been long-term, and the new long-term date.', start: '2026-09-15', end: '2027-12-16', events: [{ date: '2026-09-15', label: 'Buy shares', tone: 'ink' }, { date: TODAY, label: 'Buy the put', tone: 'put' }, { date: '2026-12-15', label: 'Sell put: count restarts', tone: 'warn' }, { date: '2027-09-16', label: 'Was: long-term', tone: 'muted' }, { date: '2027-12-16', label: 'Now: long-term', tone: 'accent' }] }
```


:::example A protective put closed at a loss
You bought 100 ACME shares at ${{ int(stockBasis) }} on September 15, 2026. On {{ longDate(TODAY) }}, with ACME at $100, you buy one ACME March 100 put at {{ usd(putCost) }} to protect the gain into year end.

By December 15 ACME is at $112 and you no longer want the protection. You sell the put at {{ usd(putSale) }}: a loss of **{{ usd(putLoss) }}**. You keep the shares through December 31, when ACME is still at $112.

**Loss deferral.** The shares, an offsetting position, have an unrecognized gain of ($112 − ${{ int(stockBasis) }}) × 100 = {{ usd(unrec, 0) }} at year end. The put loss is deductible only to the extent it exceeds that: {{ usd(deductible) }} in 2026; the full {{ usd(deferred) }} is deferred.

**Holding period.** You had held the shares for less than a year when you bought the put, so their holding period starts over when you sell the put, on December 15. To sell them for a long-term gain you now have to hold them past December 15, 2027, more than a year after the hedge came off, not September 2027.
:::

```figure stack
{ withTool: true, caption: `The deferral test at December 31, 2026. Amber on both bars is the matched amount. Top: the ${usd(putLoss)} loss realized on the put. Bottom: the ${usd(unrec, 0)} unrecognized gain on the shares still held at $112, of which grey is the part beyond the loss. The loss is deductible only where it exceeds that gain, so ${deductible > 0 ? `only ${usd(deductible)} is deductible in 2026` : 'none of it is deductible in 2026'} and ${usd(deferred)} is deferred to 2027, where the test is run again.`, alt: 'Two stacked bars: the put loss, all of it deferred; the unrecognized gain on the shares, part of it matched against the put loss.', labelWidth: 150, bars: [{ label: 'Put loss, 2026', parts: [{ label: 'Deferred', value: deferred, tone: 'warn' }].concat(deductible > 0 ? [{ label: 'Deductible', value: deductible, tone: 'accent' }] : []), total: usd(putLoss, 0) }, { label: 'Open gain, shares', parts: [{ label: 'Matches the loss', value: covered, tone: 'warn' }, { label: 'Rest of the gain', value: unrec - covered, tone: 'muted' }], total: usd(unrec, 0) }] }
```


```tool position-builder
{ title: '100 ACME shares with a March 100 protective put', legs: protLegs, range: [80, 125] }
```

The same deferral applies to spreads. If you close the losing leg of a [[vertical spread]] in December and keep the winning leg open over year end, the loss waits until the gain is realized. The straightforward fix is to close all legs of a spread together.

```figure flow
{ caption: 'Two ways to end a vertical spread in December. The left box is the spread; the right boxes are the two choices. Closing only the losing leg leaves the winning leg open with an unrecognized gain at year end, so the loss is deferred; closing both legs realizes the gain and the loss together, and they net on the same return.', alt: 'Flowchart: a vertical spread in December; close only the losing leg and keep the winner open over year end, and the loss waits until the gain is realized; close both legs together, and the loss and the gain net in the same year.', steps: [{ label: 'A vertical spread', sub: 'one leg at a loss, one at a gain' }], branches: [{ label: 'Close the loser only', sub: 'winner open over December 31: the loss is deferred', tone: 'warn', edge: 'one leg' }, { label: 'Close both legs', sub: 'gain and loss realized together, netted in this year', tone: 'accent', edge: 'both' }] }
```

## The qualified covered call exception

Covered calls would almost always be straddles, which would make the most common option strategy a tax tangle. The code carves out an exception.

:::rule Qualified covered calls (as of 2026)
Stock and a call you write on it are exempt from the straddle loss deferral rules if every offsetting position is a qualified covered call or the stock, and the straddle is not part of a larger straddle. A year-end rule takes the exemption away: if the call is closed, or the stock is sold, at a loss in one year, the gain on the offsetting position falls in a later year, and you do not keep the other position (the stock or the call) for at least 30 days after that closing or sale, the loss deferral rules apply after all. A call is a [[qualified covered call]] only if it is traded on a national securities exchange; is written more than 30 days before expiration; is written not more than 12 months before expiration (Treasury regulations extend this to 33 months if the benchmark below is computed from a stock price adjusted upward for the longer term); is not deep in the money; is written by someone who is not an options dealer acting as a dealer; and produces capital gain or loss.
:::

```figure flow
{ caption: 'The qualified covered call tests in order, each box one test with a call from the table below that fails it. A yes moves to the next box; a call that fails any one of them makes stock plus call a tax straddle.', alt: 'Flowchart of tests: listed on an exchange; written more than 30 days before expiration, which the December 95 call fails; not more than 12 months before, or 33 with the adjusted price; strike at or above the lowest qualified benchmark, which the January 90 and March 85 calls fail; then qualified, like the January 105.', steps: [{ label: 'Listed on an exchange?', sub: 'every ACME call is' }, { label: 'More than 30 days?', sub: 'fails: December 95, 30 days', tone: 'warn' }, { label: '12 months or less?', sub: 'or 33 with the adjusted price' }, { label: 'Strike at or above LQB?', sub: 'fails: January 90, March 85', tone: 'warn' }, { label: 'Qualified', sub: 'e.g. January 105, March 90', tone: 'accent' }], edges: ['yes', 'yes', 'yes', 'yes'], perRow: 5 }
```


"Deep in the money" has a mechanical definition.

:::rule The lowest qualified benchmark (as of 2026)
A call is deep in the money if its strike is below the lowest qualified benchmark (LQB). The LQB is the highest available strike below the applicable stock price (generally the previous day's closing price). For a call with more than 90 days to expiration and a strike above $50, it is the second-highest available strike below that price. If the applicable stock price is $150 or less, the LQB is not less than $10 below it; if it is $25 or less, not less than 85% of it. For a call written more than 12 months (and not more than 33 months) before expiration, the strikes are counted down from the applicable stock price multiplied by an adjustment factor: 1.08 for a term of more than 12 and up to 15 months, rising in steps to 1.20 for more than 30 and up to 33 months.
:::

```figure ladder
{ caption: `With ACME at $${int(asp)}, the benchmark is ${usd(lqb(58, 95), 0)} for a call with 90 days or less to run and ${usd(lqb(121, 95), 0)} beyond 90 days. Strikes below the benchmark are deep in the money.`, alt: `Strike ladder from $80 to $105: deep in the money for every term below ${usd(lqb(121, 95), 0)}, deep only for terms up to 90 days between ${usd(lqb(121, 95), 0)} and ${usd(lqb(58, 95), 0)}, not deep in the money from ${usd(lqb(58, 95), 0)} up.`, min: 80, max: 105, points: [{ x: lqb(121, 95), label: 'LQB > 90 days', tone: 'ink' }, { x: lqb(58, 95), label: 'LQB ≤ 90 days', tone: 'ink' }, { x: asp, label: 'ACME close', tone: 'muted' }], zones: [{ to: lqb(121, 95), label: 'Deep in the money', tone: 'warn' }, { from: lqb(121, 95), to: lqb(58, 95), label: 'Deep if ≤ 90 days', tone: 's4' }, { from: lqb(58, 95), label: 'Not deep in the money', tone: 'neutral' }] }
```


:::example Which ACME covered calls qualify
You own ACME, which closed at ${{ int(asp) }} yesterday, and consider writing one of these calls today. ACME strikes are $5 apart.

| Call | Days to expiration | LQB | Qualified? |
|---|---|---|---|
{{ calls.map(qccRow).join('\n') }}

The December monthly fails for a reason that catches many writers: 30 days is not *more than* 30 days. The January 95 call qualifies even though it is in the money, while the January 90 call is deep in the money. The longer March expiration allows one more strike, so the March 90 call qualifies where the January 90 does not. The December 2027 call has more than 12 months to run, so its strikes are counted down from {{ usd(adjAsp) }}, the $100 price adjusted by 1.08: the second-highest strike below that is {{ usd(lqbLong(110), 0) }}, and the 110 strike is above it.
:::

```figure line
{ caption: `The table as a picture, with ACME at $${int(asp)}. The stepped grey line is the lowest qualified benchmark for each term: none up to 30 days (no call qualifies), ${usd(lqb(58, 95), 0)} from 31 to 90 days, ${usd(lqb(121, 95), 0)} from 91 days to a year, and ${usd(lqbLong(110), 0)} beyond a year, counted from the adjusted ${usd(adjAsp)}. Each dot is a call from the table, at its days to expiration and strike: teal qualifies, amber qualifies but is in the money, black does not.`, alt: 'Chart of strike against days to expiration with a stepped benchmark line and seven calls: the December 95 at 30 days fails, the January 105 and January 95 qualify, the January 90 fails, the March 90 qualifies in the money, the March 85 fails, and the December 2027 110 qualifies.', x: { min: 0, max: 420, fmt: 'int', label: 'Days to expiration when written' }, y: { fmt: 'strike', min: 80, max: 115, label: 'Strike' }, height: 300, series: [{ name: 'Lowest qualified benchmark', tone: 'muted', points: [[31, lqb(58, 95)], [90, lqb(58, 95)], [91, lqb(121, 95)], [365, lqb(121, 95)], [366, lqbLong(110)], [420, lqbLong(110)]] }], marks: [{ x: 30, label: '30 days: never' }], dots: calls.map((c, i) => ({ x: c.days, y: c.K, label: c.name.replace('December 2027', 'Dec 2027').replace('December', 'Dec').replace('January', 'Jan').replace('March', 'Mar'), tone: qccTone(c), below: [true, false, false, true, false, true, false][i], anchor: ['end', 'end', 'start', 'start', 'start', 'start', 'end'][i] })) }
```


Qualifying is not the end of it if the call is in the money.

:::rule In-the-money qualified covered calls (as of 2026)
If you write a qualified covered call with a strike below the applicable stock price, the stock's holding period does not include any period during which you are the writer of the call, and any loss on the call is treated as long-term if a gain on the stock would have been long-term at the time the loss was realized.
:::

For example, shares bought on September 15, 2026 would turn long-term after September 15, 2027. Write the in-the-money January 95 call against them on {{ longDate(TODAY) }} and stay the writer the {{ int(suspended) }} days to expiration, and those days do not count: the first long-term day moves to about {{ longDate(ltSuspended) }}.

```figure timeline
{ caption: `An in-the-money qualified covered call suspends the stock's holding period. The bracket is the ${int(suspended)} days you are the writer of the January 95 call, from ${short(TODAY)} to ${short(expiryDate(58))}; they do not count. Shares bought on ${longDate('2026-09-15')} would have been long-term from ${longDate(ltNormal)}; with the suspension, from about ${longDate(ltSuspended)}.`, alt: 'Timeline from September 2026 to November 2027: buy the shares, write the in-the-money call, the call expires, the date the shares would have turned long-term, and the later date after the suspension.', start: '2026-09-15', end: ltSuspended, events: [{ date: '2026-09-15', label: 'Buy shares', tone: 'ink' }, { date: TODAY, label: 'Write January 95 call', tone: 'call' }, { date: ltNormal, label: 'Was: long-term', tone: 'muted' }, { date: expiryDate(58), label: 'Call ends', tone: 'call' }, { date: ltSuspended, label: 'Now: long-term', tone: 'accent' }], spans: [{ from: TODAY, to: expiryDate(58), label: 'Not counted' }] }
```

## Constructive sales

:::rule Constructive sales (as of 2026)
You are treated as having sold an appreciated financial position (stock, among others, that would show a gain if sold) at its fair market value if you, or a related person, enter into a short sale of the same or substantially identical property, an offsetting notional principal contract, or a futures or forward contract to deliver it. You recognize the gain as of that date, and the position starts a new holding period. The statute lets the Treasury add other transactions with substantially the same effect by regulation. Exception: a transaction closed by the 30th day after year end does not count if you then hold the position for 60 days without reducing its risk.
:::

:::example Shorting against the box
You bought 100 ACME shares at ${{ int(csBasis) }} in 2024. On {{ longDate(TODAY) }}, with ACME at ${{ int(csPx) }}, you sell 100 ACME shares short in your margin account to lock in the price without selling, hoping to defer the gain to 2027.

That is a [[constructive sale]]. You recognize a {{ usd(csGain, 0) }} long-term gain on your 2026 return as if you had sold the shares today, and the shares start a new holding period. Unless the short is closed by January 30, 2027 and the shares are then held unhedged for 60 days, the attempt to defer fails.
:::

```figure exchange
{ caption: `Shorting against the box, from the example. In 2024 you bought 100 ACME shares for $${int(csBasis * 100)}; on ${short(TODAY)} you sell 100 borrowed shares short for $${int(csPx * 100)} and keep your own. The price is locked in, so the law treats it as a sale of your shares: a ${usd(csGain, 0)} long-term gain on the 2026 return.`, alt: `Exchange diagram between you and the market: in 2024 you pay $${int(csBasis * 100)} for 100 shares; on November 18, 2026 you deliver 100 borrowed shares and receive $${int(csPx * 100)}, a constructive sale with a ${usd(csGain, 0)} gain.`, left: 'You', right: 'Market', rows: [{ stages: [{ title: '2024: buy 100 shares', leftSub: ['buyer'], rightSub: ['seller'], flows: [{ dir: 'right', label: `$${int(csBasis * 100)}`, kind: 'cash' }, { dir: 'left', label: '100 ACME shares', kind: 'shares' }], foot: [`Basis $${int(csBasis)} a share`] }, { title: `${short(TODAY)}: sell short`, leftSub: ['long 100', 'short 100'], rightSub: ['buyer'], flows: [{ dir: 'right', label: '100 borrowed shares', kind: 'shares' }, { dir: 'left', label: `$${int(csPx * 100)}`, kind: 'cash' }], foot: ['Constructive sale of your shares:', `${signedUsd(csGain, 0)} long-term, 2026 return`], footTone: 'warn' }] }] }
```

```figure timeline
{ caption: `Shorting against the box on ${longDate(TODAY)} realizes the ${usd(csGain, 0)} gain in 2026. The only escape: close the short by January 30, 2027, then hold the shares unhedged for 60 days.`, alt: 'Timeline from November 18, 2026 to March 31, 2027: the short sale, year end, the January 30 deadline to close the short, and the end of the 60 unhedged days.', start: TODAY, end: '2027-03-31', events: [{ date: TODAY, label: 'Short against the box: sale', tone: 'warn' }, { date: '2026-12-31', label: `${signedUsd(csGain, 0)} on 2026 return`, tone: 'muted' }, { date: '2027-01-30', label: 'Close short by here', tone: 'accent' }, { date: '2027-03-31', label: '60 days unhedged', tone: 'ink' }], spans: [{ from: '2027-01-30', to: '2027-03-31', label: 'Hold, no hedge' }] }
```


Options are not on the statute's list, and no regulations adding them have been issued. But the reason the rule exists is to tax positions that eliminate the risk and reward of owning the stock. A combination of options that does nearly that (for example, a long put and a short call at the same strike and expiration on stock you own, which together behave like a forward sale) is the kind of hedge to discuss with a tax professional before you put it on.

```figure line
{ caption: `Dashed black is 100 ACME shares bought at $100 on their own; teal is the same shares with a long March 100 put (paid ${usd(putCost * 100)}) and a short March 100 call (received ${usd(c100bid * 100)}), at the March expiration. The shares alone swing from ${signedUsd((80 - 100) * 100, 0)} at $80 to ${signedUsd((125 - 100) * 100, 0)} at $125; the hedged position is ${signedUsd(synthPnl, 0)} at every price. The risk and reward of owning the shares are gone, which is what the constructive sale rule is aimed at.`, alt: 'Two lines against ACME at March expiration: the shares alone, rising steeply, and the shares with a long 100 put and short 100 call, flat at the same value everywhere.', x: { min: 80, max: 125, fmt: 'strike', label: 'ACME price at March expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: '100 shares alone', tone: 'ink', dash: true, points: pxs.map((S) => [S, (S - 100) * 100]) }, { name: 'Shares + long put + short call', tone: 'accent', flat: true, points: pxs.map((S) => [S, payoff.pnlAtExpiry(synth, S)]) }], dots: [{ x: 85, y: payoff.pnlAtExpiry(synth, 85), label: `Hedged: ${signedUsd(synthPnl, 0)} at any price`, tone: 'accent', below: false, anchor: 'start' }, { x: 85, y: (85 - 100) * 100, label: `Shares alone at $85: ${signedUsd((85 - 100) * 100, 0)}`, tone: 'ink', below: true, anchor: 'start' }, { x: 120, y: (120 - 100) * 100, label: `at $120: ${signedUsd((120 - 100) * 100, 0)}`, tone: 'ink', below: false, anchor: 'end' }] }
```


:::key
Offsetting positions (stock with a put or a non-qualified covered call, or the legs of a spread) form a tax straddle: losses are deferred while offsetting gains are open, and holding periods can restart. Buying a put on stock held a year or less resets the stock's holding period unless it is a same-day married put. Covered calls escape the straddle rules only if qualified: more than 30 days to expiration and not deep in the money by the LQB test. Locking in an appreciated stock with a short sale or forward is a constructive sale, taxed now.
:::

```quiz
- q: >-
    You own ACME (closed yesterday at $100) and write the December 95 call with 30 days to expiration. Is it a qualified covered call?
  choices:
    - >-
      Yes, because the 95 strike is not below the $95 benchmark
    - >-
      No, because it is not written more than 30 days before expiration
    - >-
      No, because it is in the money
  answer: 1
  explain: >-
    A qualified covered call must be written more than 30 days before it expires; exactly 30 does not qualify. The strike test alone would pass, which is the trap. Being in the money does not disqualify a call by itself: the January 95 qualifies though it is in the money, while only calls below the benchmark are deep in the money.
- q: >-
    In the protective put example, you sold the put at a {{ usd(putLoss) }} loss in December while holding shares with a {{ usd(unrec, 0) }} unrecognized gain at year end. How much of the loss can you deduct in 2026?
  choices:
    - >-
      All {{ usd(putLoss) }}
    - >-
      {{ usd(deductible) }}
    - >-
      $3,000, the capital loss limit
  answer: 1
  explain: >-
    A straddle loss is deductible only to the extent it exceeds the unrecognized gain in the offsetting position at year end. The {{ usd(unrec, 0) }} gain on the shares exceeds the loss, so none of it is deductible in 2026; it carries forward. The $3,000 limit concerns net capital losses against other income and is not the issue here.
- q: >-
    You bought ACME shares 5 months ago and today buy a protective put on them. What happens to the shares' holding period?
  choices:
    - >-
      Nothing; buying a put is not a sale
    - >-
      It starts over when the put is sold, exercised or expires (or when you sell the stock, if earlier)
    - >-
      It is extended by the time the put is held
  answer: 1
  explain: >-
    Buying a put on stock held a year or less is treated like a short sale: the stock's holding period begins again on the earliest of those dates, so the five months already held are lost. Only a married put, bought the same day as the stock and identified with it, avoids this. Nothing about the rule extends a holding period.
- q: >-
    You own ACME bought at ${{ int(csBasis) }} and sell 100 ACME shares short at ${{ int(csPx) }} on {{ longDate(TODAY) }}, intending to close both positions in March. What is the tax result for 2026?
  choices:
    - >-
      Nothing until March, when both positions close
    - >-
      A constructive sale: a {{ usd(csGain, 0) }} gain recognized in 2026 unless the short is closed by January 30 and the stock then held unhedged for 60 days
    - >-
      A wash sale, disallowing any loss
  answer: 1
  explain: >-
    Shorting the same stock against an appreciated long position is the core case of a constructive sale, so the gain is recognized as of the short sale date. The narrow exception requires closing the short within 30 days after year end and then holding the shares unhedged for 60 days, which a March close does not meet. There is no loss here, so the wash sale rule is not relevant.
```
