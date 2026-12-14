---
title: The life of an option
summary: Follow an option from the opening trade to its three possible endings (closed, expired worthless, or exercised and assigned) and know what each one does to your account.
---

```calc
const q = chain(ACME, { dte: 30 });
const row = (k) => q.rows.find((r) => r.strike === k);
const buy = row(100).call.ask;
const sell = row(100).call.bid;
const legs = [{ kind: 'call', qty: 1, strike: 100, premium: buy }];
const later = chain(ACME, { dte: 18, spot: 105 });
const anaBid = later.rows.find((r) => r.strike === 100).call.bid;
const anaPnl = (anaBid - buy) * 100;
const benPnl = payoff.pnlAtExpiry(legs, 98);
const caraPnl = payoff.pnlAtExpiry(legs, 106);
const danLegs = [{ kind: 'call', qty: -1, strike: 100, premium: sell }];
const danPnl = payoff.pnlAtExpiry(danLegs, 106);
const legsT = [{ ...legs[0], dte: 30, iv: row(100).call.iv }];
const g = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const md = (iso) => longDate(iso).replace(/, \d{4}$/, '');
```

Buying an option starts a clock. From the moment you open the position until the close on expiration day, you can end it whenever you like by trading it away. If you are still holding it when the clock runs out, one of two things happens automatically, depending only on where the stock closed. This Lesson walks through every path so that nothing at expiration surprises you.

## Opening a position

When you [[buy to open]] or [[sell to open]], you create an [[open position]]: a contract you hold, or an obligation you owe, that has not yet been closed, exercised, assigned or expired. Your broker shows it under positions with its current market value and your unrealized profit or loss, updated as the price moves.

Every open position is matched by an opposite open position somewhere else: your long call is someone's short call, with the OCC in the middle. Across the whole market, the number of contracts still open in each series is the [[open interest]], which [Reading an options chain](#core-02) explains.

```figure exchange
{ caption: `One opening trade, three parties. Each arrow is money or the option changing hands. You buy to open one December 100 call and pay ${usd(buy * 100)}; the OCC stands in the middle; on the other side someone sells to open and becomes the writer. Afterwards you are long one call, the writer is short one, and open interest in the series has grown by one contract.`, alt: `Exchange diagram in two stages: you pay ${usd(buy * 100)} to the OCC and receive one December 100 call; the OCC passes the premium to the writer, who takes on the short call. Open interest rises by one.`, left: 'You', right: 'OCC', repeatTitles: true, rows: [{ stages: [
  { title: 'You buy to open', leftSub: ['long 1 call'], rightSub: ['clearing'], flows: [{ dir: 'right', label: `${usd(buy * 100)} premium`, kind: 'cash' }, { dir: 'left', label: 'Dec 100 call', kind: 'option' }], foot: ['You: an open long position'] },
  { title: 'The writer sells to open', left: 'OCC', right: 'Writer', leftSub: ['clearing'], rightSub: ['short 1 call'], flows: [{ dir: 'right', label: `${usd(buy * 100)} premium`, kind: 'cash' }, { dir: 'left', label: 'the obligation', kind: 'option' }], foot: ['Writer: an open short position', 'Open interest: +1 contract'] } ] }] }
```

From here, there are three ways out.

```figure flow
{ caption: `The three ways an open option ends, with the December 100 call bought at ${usd(buy)} and the traders from the example below. The box on the left is the open position; the three on the right are the only exits, each with what triggers it and who took it. Closing works on any trading day; the other two are decided by the close on ${md(expiryDate(30))}.`, alt: `Flowchart: an open long December 100 call forks into three endings: close it in the market on any trading day (Ana, ${signedUsd(anaPnl)}); expire worthless if out of the money at the close (Ben, ${signedUsd(benPnl)}); exercise and assignment if in the money by a cent or more (Cara, now 100 shares).`, steps: [{ label: 'Open position', sub: `long 1 Dec 100 call at ${usd(buy)}` }], branches: [{ label: '1. Close it in the market', sub: `any trading day · Ana sells on day 12: ${signedUsd(anaPnl, 0)}`, tone: 'accent' }, { label: '2. Expire worthless', sub: `out of the money at the close · Ben at $98: ${signedUsd(benPnl, 0)}`, tone: 'muted' }, { label: '3. Exercise and assignment', sub: 'in the money by $0.01+ · Cara at $106: owns 100 shares', tone: 'call' }] }
```

## Ending 1: close it in the market

You do the opposite trade: [[sell to close]] an option you hold, or [[buy to close]] one you wrote. The position disappears, and your profit or loss is the difference between the two prices, times 100. This works on any day the market is open, including expiration day up to the close.

This is how most options positions end, for both holders and writers, because it is simple and keeps whatever extrinsic value the option still has.

```figure exchange
{ caption: `Ending 1, closing in the market, as Ana does it. Each arrow is money or the option changing hands, and each trade is with whoever is on the other side of the market that day. She buys one December 100 call for ${usd(buy * 100)}; twelve days later, with ACME at $105, she sells it to close at the ${usd(anaBid)} bid for ${usd(anaBid * 100)}. Her P&L is the difference, ${signedUsd(anaPnl)}, and she has no position left.`, alt: `Exchange diagram. Day 0: Ana pays a seller ${usd(buy * 100)} and receives the call. Day 12: Ana hands the call to a buyer and receives ${usd(anaBid * 100)}. Net ${signedUsd(anaPnl)}.`, left: 'Ana', leftSub: ['buys to open'], right: 'Seller', repeatTitles: true, rows: [{ stages: [
  { title: `${md(TODAY)}: buy to open at ${usd(buy)}`, flows: [{ dir: 'right', label: `${usd(buy * 100)}`, kind: 'cash' }, { dir: 'left', label: 'Dec 100 call', kind: 'option' }], foot: ['Ana: long 1 call'] },
  { title: `${md(expiryDate(12))}: sell to close at ${usd(anaBid)}`, leftSub: ['sells to close'], right: 'Buyer', flows: [{ dir: 'right', label: 'Dec 100 call', kind: 'option' }, { dir: 'left', label: `${usd(anaBid * 100)}`, kind: 'cash' }], foot: [`Ana: ${signedUsd(anaPnl)}, position gone`], footTone: 'gain' } ] }] }
```

## Ending 2: expire worthless

If an option is out of the money at the close on expiration day, it is not exercised automatically, and normally nobody exercises it. It simply ceases to exist. The holder loses the premium they paid; the writer keeps the premium they received and has no further obligation. No trade, no commission, no action needed.

```figure exchange
{ caption: `Ending 2, expiring worthless, as it happens to Ben. Today Ben pays the writer ${usd(buy * 100)}; at the close on ${md(expiryDate(30))} ACME is at $98, below the $100 strike, so nothing changes hands at all. The premium is Ben's whole loss and the writer's whole gain, and both positions simply disappear.`, alt: `Exchange diagram. Today Ben pays the writer ${usd(buy * 100)} for the call. At expiration, with ACME at $98, nothing moves. Ben ${signedUsd(benPnl)}, writer ${signedUsd(-benPnl)}.`, left: 'Ben', right: 'Writer', leftSub: ['long 1 call'], rightSub: ['short 1 call'], repeatTitles: true, rows: [{ stages: [
  { title: 'Today: the trade', flows: [{ dir: 'right', label: `${usd(buy * 100)} premium`, kind: 'cash' }], foot: ['Ben: right to buy at $100', 'Writer: obligation to sell at $100'] },
  { title: `${md(expiryDate(30))} close: ACME $98`, flows: [], note: 'nothing moves', foot: [`Ben: ${signedUsd(benPnl)}`, `Writer: ${signedUsd(-benPnl)}, no obligation left`], footTone: 'gain' } ] }] }
```

One caveat for writers: holders may still exercise until the evening cut-off in the Rule Note below, so if news moves the stock after the close, an option that closed barely out of the money can still be exercised, and its writer assigned. [Exercise, assignment and expiration](#core-07) covers this pin risk.

```figure flow
{ caption: 'The pin-risk trap for a writer of the December 100 call, step by step. Each box is a moment on expiration day; the times are the close and the exercise cut-off from the Rule Note below. An option that closed out of the money can still be exercised in the 90 minutes after the bell, and the writer learns of it only the next business morning.', alt: 'Flowchart: at 4:00 p.m. ACME closes at $99.90, so the 100 call is out of the money; news after the close sends ACME to $102 after hours; holders exercise before the 5:30 p.m. cut-off; the writer is assigned and finds out the next morning.', steps: [{ label: '4:00 p.m.: ACME closes $99.90', sub: 'the 100 call is 10¢ out of the money' }, { label: 'News after the close', sub: 'ACME trades $102 after hours' }, { label: 'Holders exercise', sub: 'before the 5:30 p.m. cut-off' }, { label: 'Writer assigned', sub: 'must sell 100 at $100; told next morning', tone: 'loss' }], perRow: 4 }
```

## Ending 3: exercise and assignment

If an option is in the money at expiration, it has value, and it is normally exercised. You do not usually have to do anything: the OCC automatically exercises expiring options that are in the money by at least a cent, a procedure called [[exercise by exception]]. A holder who does not want that can file a [[do-not-exercise instruction]] through their broker before the cut-off.

```figure ladder
{ caption: 'Where ACME closes on expiration day decides the December 100 call\'s fate. The line is ACME\'s closing price; the grey band is where the call simply expires, the blue band where it is exercised automatically, whether its holder is watching or not. Ben\'s close at $98 falls in the grey band, Cara\'s at $106 in the blue.', alt: 'Price line from $94 to $108 with the $100 strike. Left of it: expires worthless. Right of it: exercised automatically. Closes at $98 and $106 marked.', min: 94, max: 108, points: [{ x: 98, label: "Ben's close", tone: 'muted' }, { x: 100, label: 'Strike', tone: 'ink' }, { x: 106, label: "Cara's close", tone: 'call' }], zones: [{ to: 100, label: 'Expires worthless', tone: 'neutral' }, { from: 100, label: 'Exercised automatically', tone: 'call' }] }
```


When an option is exercised, the OCC assigns the obligation to a writer of the same series, chosen at random among clearing firms, and the firm passes it to one of its customers who is short that option. That writer receives an [[assignment]] notice, usually the next morning, and the stock moves:

| | Holder exercises | Writer is assigned |
|---|---|---|
| Call | buys 100 shares at the strike | sells 100 shares at the strike |
| Put | sells 100 shares at the strike | buys 100 shares at the strike |

```figure flow
{ caption: 'How an exercise finds a writer. The OCC picks a clearing firm at random, the firm picks one of its short customers, and the shares move one business day later.', alt: 'Flowchart: holder exercises, OCC assigns a clearing firm at random, the firm assigns a customer who is short the option, the writer gets the notice the next morning, the shares settle T+1.', steps: [{ label: 'Holder exercises' }, { label: 'OCC', sub: 'picks a clearing firm at random', tone: 'accent' }, { label: 'Clearing firm', sub: 'picks a short customer' }, { label: 'Writer assigned', sub: 'notice next morning', tone: 'warn' }, { label: 'Shares settle', sub: 'one business day (T+1)' }], perRow: 5 }
```


A writer who is assigned on a call without owning the shares ends up short 100 shares. A put holder who exercises without owning shares does too. Assigned put writers must pay for 100 shares at the strike.

```figure exchange
{ caption: 'The table and the paragraph above on 100-strike options, per contract. Each arrow is cash or shares moving between the holder who exercises and the writer who is assigned. On a call the cash goes to the writer and the shares to the holder; on a put both run the other way. The lines underneath are what each side is left with if they started with no ACME shares.', alt: `Exchange diagram. Call exercised: holder pays the writer ${usd(100 * 100, 0)} and receives 100 shares; a writer with no shares ends up short 100. Put exercised: holder delivers 100 shares and receives ${usd(100 * 100, 0)}; a holder with no shares ends up short 100, and the writer has paid ${usd(100 * 100, 0)} for 100 shares.`, left: 'Holder', right: 'Writer', leftSub: ['exercises'], rightSub: ['is assigned'], repeatTitles: true, rows: [
  { label: 'Call', tone: 'call', stages: [{ title: 'Call: the holder buys at the strike', flows: [{ dir: 'right', label: `$100 × 100 = ${usd(100 * 100, 0)}`, kind: 'cash' }, { dir: 'left', label: '100 ACME shares', kind: 'shares' }], foot: [`Holder: +100 shares, ${signedUsd(-100 * 100, 0)}`, 'Writer with no shares: now short 100 ACME'] }] },
  { label: 'Put', tone: 'put', stages: [{ title: 'Put: the holder sells at the strike', flows: [{ dir: 'right', label: '100 ACME shares', kind: 'shares' }, { dir: 'left', label: `$100 × 100 = ${usd(100 * 100, 0)}`, kind: 'cash' }], foot: ['Holder with no shares: now short 100 ACME', `Writer: pays ${usd(100 * 100, 0)}, now owns 100 shares`] }] } ] }
```

Because ACME options are American-style, a holder can also exercise early, on any business day, and a writer can be assigned early. In practice early exercise is uncommon, for the reason in [Intrinsic and extrinsic value](#core-01-intrinsic-and-extrinsic): it throws away extrinsic value. [Exercise, assignment and expiration](#core-07) covers when it does happen.

:::rule Expiration, exercise and assignment (as of 2026)
- At expiration the OCC automatically exercises equity options that are in the money by $0.01 or more, unless the holder's broker submits contrary instructions. Options that are less in the money can still be exercised on request.
- Holders who want to exercise an option that is not auto-exercised, or to stop an automatic exercise, must give instructions by the cut-off on expiration day, which under FINRA and exchange rules is 5:30 p.m. Eastern for standard equity options. Brokers usually set earlier internal deadlines.
- Assignments are allocated by the OCC to clearing firms at random; firms allocate them to customers by a random or other fair method disclosed to customers.
- Stock delivered on exercise or assignment settles on the regular stock settlement cycle, one business day later (T+1).
:::

```figure timeline
{ caption: `The Rule Note on the calendar for the December options. On ${md(expiryDate(30))} trading stops at 4:00 p.m. and exercise instructions close at 5:30 p.m. Eastern; the OCC exercises everything a cent or more in the money and assigns writers at random. The weekend falls in between, with the stock positions already decided; on Monday ${md(expiryDate(33))} the assignment notices arrive and the shares settle, one business day after the exercise.`, alt: `Timeline from ${md(expiryDate(29))} to ${md(expiryDate(34))}: ${md(expiryDate(30))} expiration, with the 4:00 p.m. close and 5:30 p.m. cut-off; ${md(expiryDate(31))} and ${md(expiryDate(32))} the weekend; ${md(expiryDate(33))} assignment notices and T+1 settlement.`, start: expiryDate(29), end: expiryDate(34), events: [{ date: expiryDate(30), label: 'Close 4:00 · cut-off 5:30 p.m.', tone: 'accent' }, { date: expiryDate(31), label: 'Weekend: positions already set', tone: 'muted' }, { date: expiryDate(33), label: 'Notices arrive · shares settle (T+1)', tone: 'call' }] }
```

:::example Four traders, one December 100 call
On {{ longDate(TODAY) }}, with ACME at $100, three traders each buy one ACME December 100 call at the ask, {{ usd(buy) }}, paying {{ usd(buy * 100) }}. A fourth, Dan, sells one to open at the bid, {{ usd(sell) }}, collecting {{ usd(sell * 100) }}.

**Ana closes early.** Twelve days later, on Monday {{ longDate(expiryDate(12)) }}, ACME is at $105. The call now bids {{ usd(anaBid) }}. Ana sells to close and makes ({{ usd(anaBid) }} − {{ usd(buy) }}) × 100 = **{{ signedUsd(anaPnl) }}**. The trade is over; nothing happens to her at expiration.

**Ben lets it expire.** ACME closes at $98 on expiration day. The call is out of the money and expires worthless. Ben loses **{{ usd(-benPnl) }}**, the whole premium.

**Cara is exercised automatically.** ACME closes at $106. Cara's call is $6 in the money, so it is exercised by exception. The next business day she has paid {{ usd(100 * 100) }} and owns 100 ACME shares worth {{ usd(106 * 100) }}. Counting the premium, she is up {{ usd(caraPnl) }}, but she is now holding {{ usd(106 * 100) }} of stock over the weekend, which she may not have the cash for.

**Dan is assigned.** Suppose ACME closes at $106 and Dan's short call is assigned. Dan must sell 100 shares at $100. He owns none, so he is now short 100 ACME shares at $100 while they trade at $106. Counting the premium he collected, he is at {{ signedUsd(danPnl) }} and still holds a short stock position.
:::

```figure line
{ caption: `All four traders on one chart, per contract. Solid blue is the long December 100 call's P&L at expiration (Ben and Cara held to the end); dashed purple is the same call's P&L with 18 days left (where Ana sold); dashed blue is Dan's short call at expiration. Ana sold on day 12 for ${signedUsd(anaPnl, 0)}; Ben's call expired at $98 for ${signedUsd(benPnl, 0)}; Cara was exercised at $106 for ${signedUsd(caraPnl, 0)}, now as 100 shares; Dan was assigned at $106 for ${signedUsd(danPnl, 0)}, now short 100 shares.`, alt: `P&L lines for the long December 100 call at expiration and with 18 days left, and the short call at expiration, with Ana ${signedUsd(anaPnl)}, Ben ${signedUsd(benPnl)}, Cara ${signedUsd(caraPnl)} and Dan ${signedUsd(danPnl)} marked.`, height: 300, x: { min: 92, max: 110, fmt: 'strike', label: 'ACME price' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Long call at expiration', tone: 'call', points: g(92, 110).map((x) => [x, payoff.pnlAtExpiry(legs, x)]) }, { name: 'Long call, 18 days left', tone: 's4', dash: true, points: g(92, 110, 0.25).map((x) => [x, payoff.pnlAt(legsT, x, 12, { r: RATE, q: ACME.q })]) }, { name: 'Short call at expiration', tone: 'call', dash: true, points: g(92, 110).map((x) => [x, payoff.pnlAtExpiry(danLegs, x)]) }], dots: [{ x: 105, y: anaPnl, label: `Ana ${signedUsd(anaPnl, 0)}`, tone: 's4', below: false, anchor: 'end' }, { x: 98, y: benPnl, label: `Ben ${signedUsd(benPnl, 0)}`, tone: 'call', below: true, anchor: 'end' }, { x: 106, y: caraPnl, label: `Cara ${signedUsd(caraPnl, 0)}`, tone: 'call', below: true, anchor: 'start' }, { x: 106, y: danPnl, label: `Dan ${signedUsd(danPnl, 0)}`, tone: 'call', below: true, anchor: 'end' }] }
```


Notice that Cara and Dan each ended up with a stock position they did not plan for. That is the main practical risk of letting in-the-money options reach expiration.

```figure exchange
{ caption: `Suppose Dan is the writer assigned against Cara's exercise, with ACME at $106. Each arrow is cash or shares changing hands; the lines underneath are where each ends up. Cara pays ${usd(100 * 100, 0)} and receives 100 shares worth ${usd(106 * 100, 0)}. Dan, who owns none, must deliver them anyway, so he is now short 100 shares at $100 with ACME at $106. Neither planned to hold stock over the weekend.`, alt: `Exchange diagram: on exercise Cara pays Dan ${usd(100 * 100, 0)} and Dan delivers 100 ACME shares; afterwards Cara is long 100 shares and Dan is short 100 shares.`, left: 'Cara', right: 'Dan', leftSub: ['long call', 'exercised'], rightSub: ['short call', 'assigned'], rows: [{ stages: [{ title: 'Exercise and assignment at $106', flows: [{ dir: 'right', label: `${usd(100 * 100, 0)} cash`, kind: 'cash' }, { dir: 'left', label: '100 ACME shares', kind: 'shares' }], foot: [`Cara: long 100 shares worth ${usd(106 * 100, 0)}; ${signedUsd(caraPnl, 0)} with the premium`, `Dan: short 100 shares at $100; ${signedUsd(danPnl, 0)} with the premium`], footTone: 'loss' }] }] }
```


:::warning Expiration can put stock in your account that you cannot pay for
An in-the-money long call that reaches expiration becomes a stock purchase of 100 shares times the strike, per contract. Five ACME 100 calls become a {{ usd(5 * 100 * 100) }} purchase. If you do not have the cash or margin, you face a margin call, and many brokers will close the position for you before the bell at whatever price they get. If you do not want shares, sell the option to close before expiration day ends.
:::

```figure stack
{ caption: `Two bills for the same five December 100 calls, to scale. The blue bar is the premium, ${usd(5 * buy * 100, 0)}, paid when you buy them; the teal bar is the cash due if all five are exercised at expiration, ${usd(5 * 100 * 100, 0)} for 500 shares.`, alt: `Two bars to scale: premium for five calls ${usd(5 * buy * 100, 0)}; cash needed if all five are exercised ${usd(5 * 100 * 100, 0)}.`, fmt: 'usd0', labelWidth: 170, bars: [{ label: 'Premium, 5 calls', parts: [{ value: 5 * buy * 100, tone: 'call' }] }, { label: 'Cash if exercised', parts: [{ value: 5 * 100 * 100, tone: 'accent' }], total: '' }] }
```


:::practice What most traders do
Holders and writers alike usually close positions before expiration, often several days before, rather than dealing with exercise, assignment and the weekend risk of a stock position. Letting an option expire worthless is fine when it is clearly out of the money. Letting one be exercised or assigned is a choice you should make deliberately, never by default.
:::

Move the "Days passed" slider in the builder below to see the call's value on any day of its life (the dashed line) and its value at expiration (the solid line). On any day before the end, selling to close gets you the dashed line, which is always at or above the solid one.

```tool position-builder
{ title: 'Long one ACME December 100 call', legs: [{ kind: 'call', qty: 1, strike: 100, premium: buy, dte: 30, iv: row(100).call.iv }], range: [85, 115], daysPassed: 10 }
```

:::key
An open option ends in one of three ways: you close it in the market, it expires worthless out of the money, or, in the money, it is exercised (automatically if it is at least a cent in the money) and a writer is assigned. Closing is the common path; exercise and assignment turn your option into a stock position, so let them happen only on purpose.
:::

```quiz
- q: >-
    At the close on expiration day ACME is at $100.40. You hold one December 100 call and have given your broker no instructions. What happens?
  choices:
    - >-
      It expires worthless because it is less than $1 in the money
    - >-
      It is exercised automatically; you buy 100 shares for {{ usd(100 * 100) }}
    - >-
      Your broker sells it for you at $0.40
  answer: 1
  explain: >-
    The OCC exercises expiring equity options that are in the money by $0.01 or more, and $0.40 qualifies. You will own 100 shares bought at $100, so you need {{ usd(100 * 100) }} of cash or margin. There is no $1 threshold. If you did not want the shares, you should have sold the call before the close or filed a do-not-exercise instruction.
- q: >-
    You sold one ACME December 95 put to open. At expiration ACME closes at $91 and you are assigned. What happens?
  choices:
    - >-
      You must sell 100 shares at $95
    - >-
      You must buy 100 shares at $95, paying {{ usd(95 * 100) }}
    - >-
      Nothing; only holders can be assigned
  answer: 1
  explain: >-
    A put writer's obligation is to buy shares at the strike when the holder exercises. You pay {{ usd(95 * 100) }} for 100 shares now worth {{ usd(91 * 100) }}; the premium you collected offsets part of that. Selling at the strike is what an assigned *call* writer does. Assignment only ever goes to writers.
- q: >-
    You hold a call that is $3 in the money with two weeks to expiration and you want to take the profit. What is usually the better way out?
  choices:
    - >-
      Exercise it, then sell the shares
    - >-
      Sell to close the call
    - >-
      Wait for automatic exercise at expiration
  answer: 1
  explain: >-
    Selling the call collects both its $3 of intrinsic value and whatever extrinsic value is left with two weeks to go. Exercising collects only the $3 and needs cash to buy the shares first. Waiting for expiration gives up control: the stock can move against you in the meantime, and you end up holding shares.
- q: >-
    Which of these does NOT close or end an open long call position?
  choices:
    - >-
      Selling it to close
    - >-
      The call expiring out of the money
    - >-
      Buying another call to open in the same series
    - >-
      Exercising it
  answer: 2
  explain: >-
    Buying another call to open adds a second contract to your position; it does not offset the first. To close a long option you sell it to close. Expiring out of the money ends the position with a loss of the premium, and exercising ends it by turning it into 100 shares.
```
