---
title: Choosing the call, the buy-write and early assignment
summary: Pick a covered call's strike by delta and its expiration by time decay, open it as a buy-write, and recognize when an ex-dividend date will get you assigned early.
---

```calc
const env = { r: RATE, q: ACME.q };
const dec = chain(ACME, { dte: 30 });
const jan = chain(ACME, { dte: 58 });
const mar = chain(ACME, { dte: 121 });
const at = (ch, k) => ch.rows.find((r) => r.strike === k).call;
const T30 = 30 / 365;
const pITM = (k) => bs.probITM({ S: 100, K: k, T: T30, r: RATE, q: ACME.q, sigma: at(dec, k).iv, type: 'call' });
const strikes = [100, 105, 110];
const row = (k) => {
  const c = at(dec, k);
  const legs = [{ kind: 'stock', qty: 100, price: 100 }, { kind: 'call', qty: -1, strike: k, premium: c.bid }];
  const s = payoff.summary(legs);
  return { c, s, stat: c.bid / 100, called: (k - 100 + c.bid) / 100, p: pITM(k) };
};
const R = Object.fromEntries(strikes.map((k) => [k, row(k)]));
// expirations for the 105 call
const tenors = [[30, dec], [58, jan], [121, mar]].map(([d, ch]) => ({ d, atm: at(ch, 100).bid, atmDay: at(ch, 100).bid / d, bid: at(ch, 105).bid, perDay: at(ch, 105).bid / d, delta: at(ch, 105).delta, iv: at(ch, 105).iv }));
// buy-write on the January 105 call
const jc = at(jan, 105);
const net = 100 - jc.bid;
const bw = [{ kind: 'stock', qty: 100, price: 100 }, { kind: 'call', qty: -1, strike: 105, premium: jc.bid, dte: 58, iv: jc.iv }];
const bws = payoff.summary(bw);
const bwStatic = (100 - net) / net;
const bwCalled = (105 - net) / net;
// early assignment before an ex-dividend date
const exS = 112, left = 9;
const exIV = smileIV(ACME, 105, left / 365);
const exCall = bs.price({ S: exS, K: 105, T: left / 365, r: RATE, q: ACME.q, sigma: exIV, type: 'call' });
const exTV = exCall - (exS - 105);
// the call's extrinsic value after the stock goes ex: same-strike put plus interest on the strike (core-07)
const D = ACME.dividend, tDiv = 0.5 / 365;
const exAfter = { S: exS - D, K: 105, T: left / 365 - tDiv, r: RATE, q: 0, sigma: exIV };
const exPut = bs.price({ ...exAfter, type: 'put' });
const exCarry = 105 * (1 - Math.exp(-RATE * (left / 365 - tDiv)));
const exExtr = exPut + exCarry;
const gr = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const ccLegs = (k) => [{ kind: 'stock', qty: 100, price: 100 }, { kind: 'call', qty: -1, strike: k, premium: at(dec, k).bid }];
const legLine = (legs, a, b) => gr(a, b).map((x) => [x, payoff.pnlAtExpiry(legs, x)]);
const callDelta = (k, d) => bs.greeks({ S: 100, K: k, T: d / 365, r: RATE, q: ACME.q, sigma: smileIV(ACME, k, d / 365), type: 'call' }).delta;
const kAtDelta = (target, d) => { let k = 100; while (callDelta(k, d) > target && k < 150) k += 0.05; return k; };
const k35 = kAtDelta(0.35, 30), k20 = kAtDelta(0.20, 30);
const dayMs = 864e5;
const isoDay = (t) => new Date(t).toISOString().slice(0, 10);
const exDayBefore = (() => { let t = Date.parse(ACME_EX_DIVIDEND) - dayMs; while ([0, 6].includes(new Date(t).getUTCDay())) t -= dayMs; return isoDay(t); })();
const tlStart = isoDay(Date.parse(exDayBefore) - dayMs);
const exLeft = Math.round((Date.parse(expiryDate(30)) - Date.parse(ACME_EX_DIVIDEND)) / dayMs);
const shares = [{ kind: 'stock', qty: 100, price: 100 }];
const bwAt = (x) => payoff.pnlAtExpiry(bw, x);
const bw90 = bwAt(90), sh90 = payoff.pnlAtExpiry(shares, 90);
```

The [previous Lesson](#core-09-covered-call) fixed the strike at 105 and the expiration at December. In practice those are the two decisions that make or break a covered call, and professionals make them with the Greeks rather than by feel.

## Choosing the strike by delta

A call's [[delta]] is a rough guide to the chance it finishes [[in the money]]. A covered-call writer uses that directly: the delta of the call you sell is roughly the chance your shares get called away.

:::example Three December covered calls on 100 ACME at $100
Each row sells one December call at its bid against 100 shares bought at $100.

| Call sold | Delta | Premium | Static return | Return if called | Break-even | Chance of finishing above the strike |
|---|---|---|---|---|---|---|
| 100 (at the money) | {{ num(R[100].c.delta, 2) }} | {{ usd(R[100].c.bid) }} | {{ pct(R[100].stat, 2) }} | {{ pct(R[100].called, 2) }} | {{ usd(R[100].s.breakevens[0]) }} | {{ pct(R[100].p, 0) }} |
| 105 | {{ num(R[105].c.delta, 2) }} | {{ usd(R[105].c.bid) }} | {{ pct(R[105].stat, 2) }} | {{ pct(R[105].called, 2) }} | {{ usd(R[105].s.breakevens[0]) }} | {{ pct(R[105].p, 0) }} |
| 110 | {{ num(R[110].c.delta, 2) }} | {{ usd(R[110].c.bid) }} | {{ pct(R[110].stat, 2) }} | {{ pct(R[110].called, 2) }} | {{ usd(R[110].s.breakevens[0]) }} | {{ pct(R[110].p, 0) }} |

The pattern is the whole trade-off:

- The **at-the-money** call pays the most premium and the best downside cushion, but you keep none of the stock's upside, and the shares are called away about half the time.
- The **105** call, about a {{ num(R[105].c.delta * 100, 0) }}-delta call, pays less but lets you keep $5 of upside first.
- The **110** call pays very little. You keep most of the upside, but the premium barely cushions a decline.
:::

```figure payoffs
{ caption: `The table as pictures: profit or loss at expiration from $85 to $120 for 100 shares alone and for the same shares with each December call sold against them. Moving the strike up lowers the premium and the cushion and raises the cap: ${usd(R[100].s.maxProfit, 0)} with the 100 call, ${usd(R[105].s.maxProfit, 0)} with the 105, ${usd(R[110].s.maxProfit, 0)} with the 110, against no cap for the shares.`, alt: 'Four small payoff charts on the same scale: 100 shares alone (a straight line), and covered calls with the 100, 105 and 110 strikes, each rising with the stock and going flat at its strike.', cols: 2, panels: [
  { title: '100 shares, no call', tone: 'ink', legs: shares, range: [85, 120], notes: ['Premium: none', 'Break-even $100.00', 'Cap: none'], openTop: true },
  ...strikes.map((k) => ({ title: `Shares + short ${k} call (delta ${num(R[k].c.delta, 2)})`, tone: k === 100 ? 'call' : k === 105 ? 'accent' : 's4', legs: ccLegs(k), range: [85, 120], notes: [`Premium ${usd(R[k].c.bid * 100, 0)}; called away ${pct(R[k].p, 0)} of the time`, `Break-even ${usd(R[k].s.breakevens[0])}`, `Cap ${usd(R[k].s.maxProfit, 0)} from $${k} up`] }))] }
```


There is no free choice among these. A lower strike means more income now and more upside surrendered; a higher strike means less income and more stock-like behavior. What you are really choosing is how much of the stock you want to keep owning: the position delta of each covered call is 100 shares minus 100 times the call's delta.

```figure stack
{ caption: `How much stock each covered call leaves you owning. Selling the 100 call hands away ${num(100 * R[100].c.delta, 0)} of your 100 shares of delta; the 105 hands away ${num(100 * R[105].c.delta, 0)}; the 110 only ${num(100 * R[110].c.delta, 0)}.`, alt: 'Three bars of 100 shares each, split into the delta you keep and the delta the short call takes away, for the 100, 105 and 110 calls.', fmt: 'num0', labelWidth: 150, bars: [100, 105, 110].map((k) => ({ label: `Short ${k} call`, parts: [{ label: 'Kept', value: 100 - 100 * R[k].c.delta, tone: 'accent' }, { label: 'Sold', value: 100 * R[k].c.delta, tone: 'muted' }], total: '100 shares' })) }
```


:::practice How writers usually choose
Many systematic covered-call writers sell calls around 0.20 to 0.35 delta, 30 to 45 days out. That keeps the chance of assignment modest and leaves room for the stock to rise, while still collecting meaningful premium. Writers who are happy to sell the shares, or who expect the stock to stall, sell closer to the money. Writers who want to keep the shares at almost any cost sell far out of the money, or do not write calls at all. Always check the [[open interest]] and the [[bid-ask spread]] before choosing: a strike with a wide market costs you on the way in and again on the way out.
:::

```figure ladder
{ caption: `The line is ACME's price; the shaded band is the strikes whose December calls have a delta between 0.35 and 0.20, the range many writers sell. It runs from about ${usd(k35)} to ${usd(k20)}. The 105 call sits inside it; the 110 call is below 0.20 delta.`, alt: `Price ladder from $95 to $120 showing ACME at $100, the 105 and 110 strikes, and a shaded zone for 0.20 to 0.35 delta calls between about ${usd(k35)} and ${usd(k20)}, around the 105 strike.`, min: 95, max: 120, points: [{ x: 100, label: 'ACME', tone: 'ink' }, { x: 105, label: `105 call: delta ${num(R[105].c.delta)}`, tone: 'call', hideValue: true }, { x: 110, label: `110 call: delta ${num(R[110].c.delta)}`, tone: 'call', hideValue: true }], zones: [{ from: k35, to: k20, label: `0.35 delta (${usd(k35)}) to 0.20 delta (${usd(k20)})`, tone: 'call' }] }
```


## Choosing the expiration

Time value does not drain evenly. An at-the-money or slightly out-of-the-money option loses value faster as expiration approaches (see [[time decay]] in [What drives an option's price](#core-04)). Here are the ACME 100 and 105 calls in three expirations:

| Expiration | Days | 100 call bid | per day | 105 call bid | per day | 105 call delta |
|---|---|---|---|---|---|---|
| December | {{ int(tenors[0].d) }} | {{ usd(tenors[0].atm) }} | {{ usd(tenors[0].atmDay, 3) }} | {{ usd(tenors[0].bid) }} | {{ usd(tenors[0].perDay, 3) }} | {{ num(tenors[0].delta, 2) }} |
| January | {{ int(tenors[1].d) }} | {{ usd(tenors[1].atm) }} | {{ usd(tenors[1].atmDay, 3) }} | {{ usd(tenors[1].bid) }} | {{ usd(tenors[1].perDay, 3) }} | {{ num(tenors[1].delta, 2) }} |
| March | {{ int(tenors[2].d) }} | {{ usd(tenors[2].atm) }} | {{ usd(tenors[2].atmDay, 3) }} | {{ usd(tenors[2].bid) }} | {{ usd(tenors[2].perDay, 3) }} | {{ num(tenors[2].delta, 2) }} |

The at-the-money call shows the pattern clearly: the shorter the call, the more it earns per day. Out-of-the-money calls show it less, because their decay is spread more evenly over their life. Shorter calls earn more per day, but you have to trade more often, pay more spreads and commissions, and you face a fresh decision every month. Longer calls lock in more total premium today, but the same 105 strike now has a higher delta, so you give up more of the stock's behavior, and you are committed for longer if ACME rallies. Monthly expirations 30 to 60 days out are the usual compromise.

```figure compare
{ caption: `Premium earned per day, per contract: each bid divided by its days to expiration. Blue bars are the at-the-money 100 call, purple the 105 call. The at-the-money call earns ${usd(tenors[0].atmDay * 100)} a day in December against ${usd(tenors[2].atmDay * 100)} in March; the 105 call shows the same pattern, less steeply.`, alt: 'Grouped bars of premium per day per contract for the 100 and 105 calls in December, January and March; the December bars are tallest.', series: [{ name: '100 call', tone: 'call' }, { name: '105 call', tone: 's4' }], groups: tenors.map((t, i) => ({ label: `${['December', 'January', 'March'][i]} (${t.d} days)`, values: [t.atmDay * 100, t.perDay * 100] })), fmt: 'usd', axisFmt: 'usd0' }
```


## The buy-write

If you do not already own the shares, you can buy them and sell the call in one order. That is a [[buy-write]]: a [[complex order]] for both legs at a single net price, so you never hold the shares unhedged or the call uncovered, even for a moment.

:::example A January 105 buy-write
ACME is at $100 and the January 105 call (58 days) is bid at {{ usd(jc.bid) }}. You enter a buy-write: buy 100 shares, sell one January 105 call, for a net debit of {{ usd(net) }} per share, {{ usd(net * 100) }} in total.

Because you paid {{ usd(net) }}, returns are measured on that amount:

- **Static return** (ACME unchanged at $100): ($100 − {{ usd(net) }}) / {{ usd(net) }} = {{ pct(bwStatic, 2) }} in 58 days.
- **Return if called** (ACME above $105): ($105 − {{ usd(net) }}) / {{ usd(net) }} = {{ pct(bwCalled, 2) }}, a profit of {{ usd(bws.maxProfit) }}.
- **Break-even**: {{ usd(bws.breakevens[0]) }}. Everything below that is a loss, up to {{ usd(-bws.maxLoss) }} if ACME went to zero.

These figures leave out the $0.50 dividend that goes ex on {{ longDate(ACME_EX_DIVIDEND) }}, inside the January expiration: if you have not been assigned early, you also collect {{ usd(ACME.dividend * 100) }} per 100 shares.
:::

```figure line
{ caption: `Green is the January 105 buy-write at expiration; dashed black is 100 shares bought at $100 with no call. The buy-write breaks even at ${usd(bws.breakevens[0])} instead of $100, makes ${signedUsd(bwAt(100), 0)} if ACME is unchanged and stops at ${signedUsd(bws.maxProfit, 0)} from $105 up. The shares only pull ahead above ${usd(105 + jc.bid)}.`, alt: 'Two P&L lines: the buy-write, rising and then flat above $105, and 100 shares, a straight line through $100.', x: { min: 85, max: 118, fmt: 'strike', label: 'ACME price on January 15 expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'January 105 buy-write', tone: 'accent', points: legLine(bw, 85, 118) }, { name: '100 shares only', tone: 'ink', dash: true, points: legLine(shares, 85, 118) }], marks: [{ x: 105, label: 'Strike $105' }], dots: [{ x: bws.breakevens[0], y: 0, label: `Break-even ${usd(bws.breakevens[0])}`, tone: 'accent', below: false, anchor: 'end' }, { x: 100, y: bwAt(100), label: `Unchanged at $100: ${signedUsd(bwAt(100), 0)}`, tone: 'accent', below: false, anchor: 'end' }, { x: 116, y: bws.maxProfit, label: `Called away: ${signedUsd(bws.maxProfit, 0)}`, tone: 'gain', below: true, anchor: 'end' }] }
```

```figure exchange
{ caption: `You (left) trade with the market (right): whoever sells you the shares and whoever buys the call. One order pays a net ${usd(net * 100)} and leaves you long 100 shares and short the January 105 call. On ${longDate(expiryDate(58))}, above $105 the shares go out at the strike for a profit of ${usd(bws.maxProfit)}; at $100 the call expires and you keep shares worth $10,000, ${signedUsd(bwAt(100))}.`, alt: `Exchange between you and the market. Today: you pay a net ${usd(net * 100)}, receive 100 shares, and sell the January 105 call. If ACME is above $105 in January, you deliver the shares and receive ${usd(105 * 100, 0)}. If ACME is at $100 the call expires and you keep the shares.`, left: 'You', right: 'Market', leftSub: ['buy-writer'], rightSub: ['share seller', 'and call buyer'], repeatTitles: true, boxWidth: 120, rows: [
  { label: 'Today', stages: [{ title: 'Nov 18: one buy-write order at a net price', flows: [{ dir: 'right', label: `net ${usd(net * 100, 0)} ($10,000 less ${usd(jc.bid * 100, 0)})`, kind: 'cash' }, { dir: 'left', label: '100 ACME shares', kind: 'shares' }, { dir: 'right', label: 'January 105 call (you are short it)', kind: 'option' }], foot: [`You: long 100 shares, short one call, ${usd(net)} a share at risk`] }] },
  { label: '$100', stages: [{ title: 'January expiry with ACME at $100: the call expires', flows: [], note: 'nothing changes hands', foot: [`You: keep shares worth $10,000, ${signedUsd(bwAt(100))} (${pct(bwStatic, 2)} static return)`] }] },
  { label: '$110', stages: [{ title: 'January expiry with ACME above $105: called away', flows: [{ dir: 'right', label: '100 ACME shares', kind: 'shares' }, { dir: 'left', label: `${usd(105 * 100, 0)} (the strike)`, kind: 'cash' }], foot: [`You: ${signedUsd(bws.maxProfit)} (${pct(bwCalled, 2)} return if called), the most possible`], footTone: 'gain' }] }] }
```


The net price is what matters. If the buy-write fills at {{ usd(net) }}, it makes no difference whether you think of it as "bought the stock at $100 and sold the call at {{ usd(jc.bid) }}" or "bought the stock at $99 and sold the call at {{ usd(jc.bid - 1) }}". Brokers report the legs separately, but your risk is set by the net.

```tool position-builder
{ title: 'January 105 buy-write', legs: bw, range: [80, 125] }
```

## Early assignment near an ex-dividend date

ACME calls are [[American-style|American-style option]]: the holder can exercise any business day, not only at expiration. Holders almost never exercise early, because exercising throws away the call's remaining time value. The main exception is the day before an [[ex-dividend date]].

A call holder does not receive dividends; a shareholder does. If a call is deep in the money, the holder compares the dividend with the time value the call will still have *after* the stock goes ex. By put-call parity that is about the price of the put with the same strike plus the interest on the strike until expiration (the derivation is in [Exercise, assignment and expiration](#core-07)). If the dividend is larger, the holder does better by exercising, owning the shares before the ex-date and collecting the dividend.

:::example Assigned before the dividend
Suppose ACME has rallied to $112 and goes ex-dividend for its $0.50 quarterly dividend on Thursday, December 10. You are short the December 105 call. On Wednesday, December 9, with {{ int(left) }} days to expiration, the call is worth about {{ usd(exCall) }}: {{ usd(exS - 105) }} of intrinsic value and only {{ usd(exTV) }} of time value.

A holder who keeps the call loses about $0.50 of value when the stock drops by the dividend on the ex-date. A holder who exercises collects $0.50 and gives up the time value the call would still have after the ex-date: the 105 put, worth about {{ usd(exPut, 3) }} once ACME trades ex-dividend, plus {{ usd(exCarry, 3) }} of interest on $105 until expiration, about {{ usd(exExtr, 3) }} in all. The dividend is larger by about {{ usd(D - exExtr, 3) }} a share, so many holders will exercise. (The call's time value today, {{ usd(exTV) }}, is not the number to compare: it is measured before the stock drops by the dividend.)

If you are assigned, you find out on Thursday morning: your shares were sold at $105 under Wednesday's exercise. You keep the premium and the $500 gain to the strike, which is your full max profit, just earlier than planned. You do not receive the dividend, because you no longer own the shares on the ex-date.
:::

```figure stack
{ caption: `The holder's choice the day before the ex-date. Exercising collects the ${usd(D)} dividend; keeping the call keeps only the time value it will have after the ex-date, the put ${usd(exPut, 3)} plus ${usd(exCarry, 3)} of interest, ${usd(exExtr, 3)} in all. The dividend wins, so expect assignment.`, alt: `Two bars: exercise and collect the dividend, ${usd(D)}; keep the call, about ${usd(exExtr, 3)} made of the 105 put and interest on the strike.`, fmt: 'usd', labelWidth: 170, bars: [{ label: 'Exercise: dividend', parts: [{ label: 'Dividend', value: D, tone: 'accent' }] }, { label: 'Keep: value after ex', parts: [{ label: '105 put', value: exPut, tone: 'put' }, { label: 'Interest', value: exCarry, tone: 's4' }], total: usd(exExtr, 3) }] }
```


For a covered call, early assignment is rarely a financial disaster: it hands you the return if called, early. It matters when you did not want to sell the shares (perhaps they carry a large taxable gain, see [US taxes](#core-14)), or when you were counting on the dividend. If you want to keep the shares, buy back the call before the ex-date. The danger is larger for short calls inside spreads, covered in [Directional spreads](#core-10).

```figure exchange
{ caption: `The early assignment as it happens. The call holder (left, long the December 105 call) exercises on ${longDate(exDayBefore)}; the OCC passes the notice to your broker, and you (right, short the call against 100 shares) deliver the shares for ${usd(105 * 100, 0)}. The holder owns the shares on the ex-date and collects the ${usd(D * 100, 0)} dividend; you have already earned your full ${usd(R[105].s.maxProfit)}, ${exLeft} days early, and get no dividend.`, alt: `Exchange between the call holder and you. Day before the ex-date: the holder exercises, pays $10,500 and receives your 100 shares. Ex-date: the holder receives the ${usd(D * 100, 0)} dividend from ACME; you have the strike and the premium.`, left: 'Call holder', right: 'You', leftSub: ['long Dec 105 call'], rightSub: ['short Dec 105 call', 'owned 100 shares'], repeatTitles: true, boxWidth: 122, rows: [
  { label: 'Dec 9', stages: [{ title: `${longDate(exDayBefore)}: holder exercises, you are assigned`, flows: [{ dir: 'right', label: `${usd(105 * 100, 0)} (the strike)`, kind: 'cash' }, { dir: 'left', label: `100 ACME shares (worth ${usd(exS * 100, 0)})`, kind: 'shares' }], foot: [`You: ${usd((105 - 100) * 100, 0)} gain to the strike + ${usd(R[105].c.bid * 100)} premium = ${signedUsd(R[105].s.maxProfit)}`], footTone: 'gain' }] },
  { label: 'Dec 10', stages: [{ title: `${longDate(ACME_EX_DIVIDEND)}: ex-date, assignment notice arrives`, flows: [], note: `ACME pays the ${usd(D * 100, 0)} dividend to the holder`, foot: [`Holder: owns the shares and collects ${usd(D * 100, 0)}; you: no shares, no dividend`] }] }] }
```

:::rule Exercise and dividends (as of 2026)
US stock trades settle one business day after the trade (T+1), so the ex-dividend date and the record date are normally the same day. To receive a dividend you must own the shares before the ex-date; a call holder must therefore exercise no later than the business day before it. The OCC assigns exercise notices to clearing firms at random, and each broker allocates them among its customers by a random or first-in, first-out method disclosed to customers. You learn of an assignment the next morning.
:::

```figure timeline
{ caption: `The dates in the example. The holder exercises on ${longDate(exDayBefore)}, the business day before the ex-date; you learn of the assignment on the morning of ${longDate(ACME_EX_DIVIDEND)}, already without the shares and the dividend, ${exLeft} days before the December expiration.`, alt: `Timeline from ${longDate(tlStart)} to ${longDate(expiryDate(30))}: exercise on ${longDate(exDayBefore)}, ex-dividend date and assignment notice on ${longDate(ACME_EX_DIVIDEND)}, expiration on ${longDate(expiryDate(30))}.`, start: tlStart, end: expiryDate(30), events: [{ date: exDayBefore, label: 'Holder exercises', tone: 'call' }, { date: ACME_EX_DIVIDEND, label: 'Ex-date: you learn of assignment', tone: 'warn' }, { date: expiryDate(30), label: 'December expiration', tone: 'ink' }], spans: [{ from: ACME_EX_DIVIDEND, to: expiryDate(30), label: `Call would have had ${exLeft} days left` }] }
```


:::key
Choose the strike by delta: the call's delta is roughly the chance of being called away, and 100 shares minus 100 × that delta is how much stock you still effectively own. Shorter expirations earn more per day but need more trading. A deep in-the-money short call is likely to be exercised the day before the ex-date when the dividend is larger than the same-strike put plus the interest on the strike; if in doubt, expect assignment.
:::

```quiz
- q: >-
    You want to collect some premium on your 100 ACME shares but keep as much of the stock's upside as possible. Which December call fits best?
  choices:
    - >-
      The 100 call, delta {{ num(R[100].c.delta, 2) }}
    - >-
      The 110 call, delta {{ num(R[110].c.delta, 2) }}
    - >-
      The 105 call, delta {{ num(R[105].c.delta, 2) }}
  answer: 1
  explain: >-
    The lowest-delta call leaves you with the most effective stock: about {{ num(100 - 100 * R[110].c.delta, 0) }} shares of delta, and $10 of upside before the cap. It pays only {{ usd(R[110].c.bid) }}, which is the price of keeping the upside. The 100 call pays the most but caps the upside at today's price.
- q: >-
    A January 105 buy-write fills at a net {{ usd(net) }}. What is the return if called?
  choices:
    - >-
      {{ pct(bwCalled, 2) }}
    - >-
      {{ pct(0.05, 2) }}
    - >-
      {{ pct(bwStatic, 2) }}
  answer: 0
  explain: >-
    If called, you sell at $105 shares that cost you a net {{ usd(net) }}: ($105 − {{ usd(net) }}) / {{ usd(net) }} = {{ pct(bwCalled, 2) }}. The {{ pct(0.05, 2) }} ignores the premium. {{ pct(bwStatic, 2) }} is the static return, what you make if ACME stays at $100.
- q: >-
    You are short a December 105 covered call. ACME is at $112 and goes ex-dividend ($0.50) tomorrow. After the ex-date the 105 put plus the interest on $105 to expiration will be worth only about {{ usd(exExtr) }}. What is most likely?
  choices:
    - >-
      Nothing happens until expiration, because holders never exercise early
    - >-
      You are likely to be assigned tonight and lose the shares at $105 before the ex-date
    - >-
      You will receive the dividend and then be assigned at expiration
  answer: 1
  explain: >-
    The dividend ($0.50) is worth more than the time value the holder gives up by exercising, about {{ usd(exExtr) }} (the put plus the interest on the strike), so exercising today is the better choice for many holders. You would deliver the shares at $105 and miss the dividend. Early exercise is rare in general, but this is the classic case where it happens.
- q: >-
    Why does a shorter-dated call usually earn more premium per day than a longer-dated call at the same strike?
  choices:
    - >-
      Because its implied volatility is always higher
    - >-
      Because time value decays faster as expiration approaches
    - >-
      Because it has a higher delta
  answer: 1
  explain: >-
    Time value falls slowly at first and faster near expiration, so the 30-day 100 call earns {{ usd(tenors[0].atmDay, 3) }} a day against {{ usd(tenors[2].atmDay, 3) }} for the 121-day call. Higher implied volatility is not the reason: in this chain the longer-dated calls carry slightly *higher* implied volatility ({{ pct(tenors[2].iv, 1) }} for the March 105 call against {{ pct(tenors[0].iv, 1) }} for December), and the shorter call has the lower delta.
```
