---
title: How exercise and settlement work
summary: Follow an exercise from your instruction to the shares or cash landing in your account, and know which deadlines and settlement rules apply along the way.
---

```calc
const exp = expiryDate(30);
const q30 = chain(ACME, { dte: 30 });
const r95 = q30.rows.find((r) => r.strike === 95);
const c95 = r95.call;
const strikeCash = 95 * 100;
const nextDay = longDate(expiryDate(1));
const hbrSettle = 4962.4;
const hbrPut = (5000 - hbrSettle) * 100;
const hbrCall = Math.max(hbrSettle - 4950, 0) * 100;
const settleDay = expiryDate(33); // T+1 after Friday, Dec 18 is Monday, Dec 21
const g = (a, b, st = 5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const hbrPay = (k, type, x) => Math.max(type === 'call' ? x - k : k - x, 0) * 100;
const halfDay = expiryDate(9); // Fri Nov 27, day after Thanksgiving, 1:00 p.m. close
const halfSettle = expiryDate(12); // T+1: Mon Nov 30
const dayBefore = expiryDate(21); // Wed Dec 9, day before ACME goes ex-dividend
const short = (iso) => longDate(iso).replace(', 2026', '');
const paid95 = c95.ask;
const regT5 = strikeCash * 5 * 0.5;
```

Most options are closed in the market, never exercised. But every option you hold carries the right to exercise, and every option you write carries the matching obligation, so you need to know exactly what happens when that right is used: who does what, by when, and what ends up in your account. This Lesson walks through the machinery. The next Lesson covers the harder question of *when* exercising makes sense.

## Two exercise styles

An [[American-style option]] can be exercised on any business day from the day you buy it up to and including its expiration date. Every standard US-listed option on a single stock or an ETF is American-style, so every ACME option is. (Customized FLEX options can be European, but you will not meet them on a normal chain.)

A [[European-style option]] can be exercised only at expiration. Most cash-settled index options, including SPX and the Fictional Index HBR, are European.

The difference matters mostly to the [[writer]]. If you are short an American option, you can be assigned on any business day, with no warning. If you are short a European option, nothing can happen until expiration. For the [[holder]], the extra right in an American option is rarely worth using early; the next Lesson shows why.

```figure timeline
{ caption: `Who can be assigned when, for options you sell today. The bracket is the whole period in which a short ACME option (American) can be assigned: any business day from ${short(TODAY)} to ${short(exp)}. The warning dot is ACME's ex-dividend date, ${short(ACME_EX_DIVIDEND)}: in-the-money short calls are most likely to be assigned the night before. A short HBR option (European) can be assigned only at the last dot, expiration.`, alt: `Timeline from ${short(TODAY)} to ${short(exp)}. A bracket over the whole span marks when American ACME options can be exercised and assigned. ACME's ex-dividend date, ${short(ACME_EX_DIVIDEND)}, is marked as the peak early-assignment risk for in-the-money calls. Expiration is marked as the only day a European HBR option can be exercised.`, start: TODAY, end: exp, events: [{ date: TODAY, label: 'You write ACME and HBR options' }, { date: ACME_EX_DIVIDEND, label: 'ACME ex-dividend: ITM calls at risk the night before', tone: 'warn' }, { date: exp, label: 'HBR (European): only here', tone: 'accent' }], spans: [{ from: TODAY, to: exp, label: 'ACME (American): exercise or assignment any business day' }] }
```


## What exercise delivers: physical or cash

ACME options use [[physical settlement]]: exercising a call buys 100 real shares at the [[strike price]]; exercising a put sells 100 real shares at the strike. Stock moves between accounts.

Index options use [[cash settlement]]: there are no index "shares" to deliver, so exercise pays the holder the option's intrinsic value in cash, calculated from an official [[settlement value]] of the index, and the contract ends.

:::example Exercising an ACME call
You hold one ACME December 95 call. ACME is at $100 and you decide to exercise today, {{ longDate(TODAY) }}.

- You pay the strike for 100 shares: $95 × 100 = **{{ usd(strikeCash) }}**. This cash must be in your account (or available on margin) when the exercise settles. The premium you paid for the call is not refunded or credited against it.
- You receive 100 ACME shares. Your call is gone.
- The exercise settles on the next business day, {{ nextDay }}. From then on you simply own stock, with every risk of owning stock.

At $100, those shares are worth $10,000, so you have converted an option into stock worth $500 more than you paid at the strike. Whether that was smart depends on what the call itself would have sold for: the December 95 call is bid at {{ usd(c95.bid) }}, more than the $5.00 you captured by exercising. Lesson two returns to this.
:::

```figure exchange
{ caption: `Exercising one December 95 call, stage by stage. Left box: you, the holder; right box: the writer the OCC assigns. On ${short(TODAY)} your exercise notice reaches the writer overnight; on ${short(expiryDate(1))} (T+1) you pay the ${usd(strikeCash, 0)} strike and receive 100 shares worth ${usd(10000, 0)}, capturing ${usd(500, 0)} of intrinsic value. The premium you paid earlier does not come back.`, alt: `Exchange diagram in two stages. Exercise day: your exercise notice goes to the assigned writer through the OCC. Settlement day: you pay ${usd(strikeCash, 0)} cash and the writer delivers 100 ACME shares worth ${usd(10000, 0)}.`, left: 'You', right: 'Writer', leftSub: ['holder', 'exercises'], rightSub: ['short the call', 'assigned'], repeatTitles: true, rows: [{ label: 'Call', tone: 'call', stages: [{ title: `${short(TODAY)}: you exercise`, flows: [{ dir: 'right', label: 'exercise notice, via OCC', kind: 'other' }], foot: ['You: the call is gone', 'Writer: learns of it the next morning'] }] }, { label: '', stages: [{ title: `${short(expiryDate(1))}: settles (T+1)`, flows: [{ dir: 'right', label: `${usd(strikeCash, 0)} cash`, kind: 'cash' }, { dir: 'left', label: '100 ACME (worth $10,000)', kind: 'shares' }], foot: [`You: shares worth ${usd(10000, 0)} for ${usd(strikeCash, 0)}`, `Writer: ${signedUsd(-500, 0)} against the market`], footTone: 'loss' }] }] }
```

```figure stack
{ caption: `Why the bid beats exercise, per contract with ACME at $100. Each bar is what you walk away with: the first part is the call's intrinsic value, $5.00 × 100 = ${usd(500, 0)}; the second is its extrinsic (time) value. Selling the call at its ${usd(c95.bid)} bid collects both, ${usd(c95.bid * 100, 0)}; exercising and selling the shares at $100 collects only the ${usd(500, 0)} and hands the ${usd((c95.bid - 5) * 100, 0)} of extrinsic value back.`, alt: `Two horizontal bars. Sell the call at the bid: ${usd(500, 0)} intrinsic plus ${usd((c95.bid - 5) * 100, 0)} extrinsic, ${usd(c95.bid * 100, 0)} in all. Exercise and sell the shares: ${usd(500, 0)} intrinsic only.`, fmt: 'usd0', labelWidth: 190, bars: [{ label: 'Sell the call at the bid', parts: [{ label: 'Intrinsic', value: 500, tone: 'call' }, { label: 'Extrinsic', value: (c95.bid - 5) * 100, tone: 'accent' }] }, { label: 'Exercise, sell shares at $100', parts: [{ label: 'Intrinsic', value: 500, tone: 'call' }] }] }
```


:::example Cash settlement of an HBR option
You hold one HBR December 5,000 put. At expiration the official settlement value of the index is 4,962.40.

The put is 5,000 − 4,962.40 = 37.6 points in the money. With the $100 [[index multiplier]], you receive **{{ usd(hbrPut) }}** in cash, and the assigned writer pays it. No shares change hands and you hold nothing afterwards.

On the same settlement value, a December 4,950 call is 12.4 points in the money and pays its holder {{ usd(hbrCall) }}. A December 5,000 call finished out of the money and simply expires; its holder receives nothing.
:::

```figure line
{ caption: `Cash settlement pays the in-the-money amount × $100 and nothing else. Orange is the 5,000 put, solid blue the 4,950 call, dashed blue the 5,000 call; each line is the cash its holder receives, which its writer pays. At a settlement value of 4,962.40 the 5,000 put pays ${usd(hbrPut, 0)}, the 4,950 call ${usd(hbrCall, 0)}, and the 5,000 call nothing.`, alt: 'Cash paid at expiration against the HBR settlement value for the 5,000 put, the 4,950 call and the 5,000 call, with the 4,962.40 outcome marked on each.', x: { min: 4900, max: 5050, fmt: 'index', label: 'HBR settlement value' }, y: { fmt: 'usd0', label: 'Cash to the holder', zero: true }, series: [{ name: '5,000 put', tone: 'put', points: g(4900, 5050).map((x) => [x, hbrPay(5000, 'put', x)]) }, { name: '4,950 call', tone: 'call', points: g(4900, 5050).map((x) => [x, hbrPay(4950, 'call', x)]) }, { name: '5,000 call', tone: 'call', dash: true, points: g(4900, 5050).map((x) => [x, hbrPay(5000, 'call', x)]) }], marks: [{ x: hbrSettle, label: 'Settles 4,962.40' }], dots: [{ x: hbrSettle, y: hbrPut, label: `Put ${usd(hbrPut, 0)}`, tone: 'put', anchor: 'start', below: false }, { x: hbrSettle, y: hbrCall, label: `4,950 call ${usd(hbrCall, 0)}`, tone: 'call', anchor: 'end', below: false }, { x: hbrSettle, y: 0, label: '5,000 call $0', tone: 'call', anchor: 'start', below: true }] }
```


Physical settlement can leave you with a large stock position you did not plan for; cash settlement cannot. That is one reason index traders like cash settlement. It is covered in depth in [Index options and 0DTE](#core-13).

## The path of an exercise, step by step

Behind a single click there is a chain of firms and deadlines. Here is what happens when you exercise an ACME call early, on a normal business day.

1. **You instruct your broker.** Most brokers let you exercise from the position screen; some require a phone call. The broker has its own cut-off time for accepting instructions, which is earlier than the industry deadline so it has time to process them.
2. **Your broker's clearing firm tells the OCC.** The [[Options Clearing Corporation]] is the counterparty to every listed option. It receives exercise notices from clearing firms up to its own deadline that evening.
3. **The OCC assigns the exercise.** Overnight, the OCC picks, at random, one or more clearing firms whose customer or firm accounts are short that exact series (ACME December 95 calls) and hands them an [[assignment]].
4. **The clearing firm allocates it to a customer.** Each firm assigns its notices to individual short accounts, either at random or first-in-first-out, using a method it has to disclose to you. The writer usually learns about it from the broker before the next morning's open.
5. **The stock settles.** The exercise creates a stock trade at the strike price, which settles one business day later through the clearing system, like any other stock purchase.

For a cash-settled index option the path is the same except that step 5 moves cash, not shares.

```figure flow
{ caption: `One early exercise passes through four hands before anything settles: you, your broker's clearing firm, the OCC, and the clearing firm of a writer who is short the same series. The notice reaches the OCC that evening and is assigned overnight. The last step forks by product: an ACME exercise becomes a stock trade at the strike (${usd(strikeCash, 0)} for 100 shares on the December 95 call), settling T+1; an HBR exercise pays the in-the-money amount in cash (${usd(hbrPut, 0)} on the 5,000 put at 4,962.40).`, alt: `Flowchart: you instruct your broker before its cut-off; the clearing firm notifies the OCC by its deadline that evening; the OCC assigns at random to a firm short the series; that firm allocates to a writer. Then two outcomes: for ACME, 100 shares change hands at the strike, settling T+1; for HBR, cash equal to the in-the-money amount times $100 is paid.`, steps: [{ label: 'You instruct your broker', sub: 'before its cut-off' }, { label: 'Clearing firm tells OCC', sub: 'by the OCC deadline that evening' }, { label: 'OCC assigns at random', sub: 'to a firm short the series', tone: 'accent' }, { label: 'Firm allocates to a writer', sub: 'random or first-in-first-out' }], branches: [{ label: 'ACME: stock trade', sub: `100 shares for ${usd(strikeCash, 0)}, settles T+1`, tone: 'call' }, { label: 'HBR: cash only', sub: `ITM points × $100, e.g. ${usd(hbrPut, 0)}`, tone: 'put' }] }
```


:::rule Exercise deadlines and settlement (as of 2026)
- Under FINRA Rule 2360, the final deadline for a holder to decide whether to exercise an *expiring* equity option is 5:30 p.m. Eastern Time on expiration day. Brokers may set an earlier cut-off for their customers, and many do, but may not accept instructions after the deadline. When the exchanges close early (for example 1:00 p.m. ET on the day after Thanksgiving), the deadline moves to 90 minutes after the announced close.
- On days before expiration, exercising an American option early depends on your broker's cut-off for that day; ask your broker what it is.
- US stock trades, including the stock trades created by exercise and assignment, settle on T+1 (one business day after the trade date) since May 28, 2024.
- Brokers set their own fees for exercise and assignment; some charge nothing, some charge a flat fee per event. Check your broker's fee schedule.
:::

```figure timeline
{ caption: `Every exercise deadline between today and the December expiration. The bracket: on any ordinary day you can exercise early, by your broker's cut-off that day. ${short(expiryDate(2))}: the November monthly series expires; decide by 5:30 p.m. ET. ${short(halfDay)}: the weekly series expires on the day after Thanksgiving, when the market closes at 1:00 p.m., so the final exercise deadline moves to 2:30 p.m. ET. ${short(exp)}: the December series expires; decide by 5:30 p.m. ET at the latest (earlier at many brokers). ${short(settleDay)}: the stock from December exercises settles, one business day later.`, alt: `Timeline from ${short(TODAY)} to ${short(settleDay)}: a bracket for early exercise by the broker's daily cut-off; the November monthly expiration on ${short(expiryDate(2))} with a 5:30 p.m. deadline; the half-day weekly expiration on ${short(halfDay)} with a 2:30 p.m. deadline; the December expiration on ${short(exp)} with a 5:30 p.m. deadline; T+1 settlement on ${short(settleDay)}.`, start: TODAY, end: settleDay, events: [{ date: TODAY, label: 'Today' }, { date: expiryDate(2), label: 'November: 5:30 p.m.', tone: 'warn' }, { date: halfDay, label: 'Weekly expires: half day, decide by 2:30 p.m.', tone: 'warn' }, { date: exp, label: 'December: decide by 5:30 p.m.', tone: 'warn' }, { date: settleDay, label: 'Settles (T+1)', tone: 'accent' }], spans: [{ from: TODAY, to: exp, label: "Early exercise: by your broker's cut-off each day" }] }
```


## What you need before you exercise

Exercising a call means buying stock. If you hold five ACME December 95 calls and exercise them all, you are buying 500 shares for {{ usd(strikeCash * 5) }}. In a cash account you need that cash; in a [[margin account]] you need enough equity to meet the margin requirement on 500 shares, half the purchase or {{ usd(regT5) }} under Regulation T (see [Accounts and orders](#core-08)). Exercising a put means selling stock: if you do not own the shares, you end up short them, which needs a margin account and carries its own requirement.

```figure exchange
{ caption: `What exercise asks of your account. Top: exercising five December 95 calls means paying ${usd(strikeCash * 5, 0)} for 500 shares, all of it in a cash account or ${usd(regT5, 0)} of equity in a margin account, although the five calls were worth only ${usd(c95.bid * 500, 0)} at the bid. Bottom: exercising a December 105 put without owning ACME delivers shares you must borrow, so you end up short 100 shares, which only a margin account allows.`, alt: `Exchange diagram with two rows. Five calls exercised: you pay ${usd(strikeCash * 5, 0)} and receive 500 ACME shares; a cash account needs the full amount, a margin account ${usd(regT5, 0)}. One put exercised without shares: you deliver 100 borrowed shares and receive $10,500, leaving you short 100 ACME.`, left: 'You', right: 'Writer', leftSub: ['holder', 'exercises'], rightSub: ['assigned'], repeatTitles: true, rows: [{ label: 'Calls', tone: 'call', stages: [{ title: 'Exercise five December 95 calls', flows: [{ dir: 'right', label: `${usd(strikeCash * 5, 0)} cash`, kind: 'cash' }, { dir: 'left', label: '500 ACME shares', kind: 'shares' }], foot: [`Cash account: all ${usd(strikeCash * 5, 0)} in cash`, `Margin account: ${usd(regT5, 0)} of equity (Reg T 50%)`, `The five calls were worth ${usd(c95.bid * 500, 0)} at the bid`], footTone: 'warn' }] }, { label: 'Put', tone: 'put', stages: [{ title: 'Exercise one December 105 put, owning no ACME', flows: [{ dir: 'right', label: '100 ACME, borrowed', kind: 'shares' }, { dir: 'left', label: '$10,500 cash', kind: 'cash' }], foot: ['You: short 100 ACME at $105', 'Needs a margin account and its short-stock requirement'], footTone: 'warn' }] }] }
```


Brokers check this. If you try to exercise without the funds, the broker may reject the instruction. At expiration, when exercise can happen automatically, the broker may sell your in-the-money options before the close rather than let them turn into stock you cannot pay for. Lesson four covers that case.

```figure flow
{ caption: `What the broker does with the five December 95 calls, depending on your account. The box on the left is your instruction; each box on the right is one outcome. With ${usd(strikeCash * 5, 0)} in cash (or ${usd(regT5, 0)} of margin equity) the exercise goes through and 500 shares settle the next business day. Without it, before expiration the broker rejects the instruction and you still hold the calls (bid ${usd(c95.bid * 500, 0)}); on expiration day it may sell them before the close, so you get their sale price and no shares.`, alt: `Flowchart: you ask to exercise five December 95 calls, needing ${usd(strikeCash * 5, 0)} cash or ${usd(regT5, 0)} margin equity. Three outcomes: funds in place, the exercise goes through and 500 shares settle T+1; short of funds before expiration, the broker rejects it and you keep the calls; short of funds on expiration day, the broker may sell the calls before the close.`, steps: [{ label: 'You exercise five Dec 95 calls', sub: `needs ${usd(strikeCash * 5, 0)} cash or ${usd(regT5, 0)} margin equity` }], branches: [{ label: 'Funds in place', sub: 'exercise goes through; 500 shares settle T+1', tone: 'accent', edge: 'enough' }, { label: 'Short of funds, before expiration', sub: `broker rejects it; you keep the calls (bid ${usd(c95.bid * 500, 0)})`, tone: 'warn', edge: 'not enough' }, { label: 'Short of funds, expiration day', sub: 'broker may sell the calls before the close; no shares', tone: 'warn', edge: 'not enough' }] }
```

:::warning The premium is gone either way
New option traders sometimes think exercising "recovers" the premium. It does not. The premium was paid when you bought the option. When you exercise the December 95 call, your total cost for the shares is the $95 strike *plus* whatever you paid for the call. Judge an exercise only by what you get now (stock at $95) against what you give up now (the call's market value).
:::

```figure stack
{ caption: `Where the premium went, if you bought the December 95 call today at its ${usd(paid95)} ask and then exercised. The top bar is your total cost for the 100 shares: the ${usd(strikeCash, 0)} strike plus the ${usd(paid95 * 100, 0)} premium, ${usd(strikeCash + paid95 * 100, 0)} in all. The bottom bar is what the shares are worth at $100. The premium is spent either way; exercise only swaps the call (bid ${usd(c95.bid * 100, 0)}) for ${usd(500, 0)} of intrinsic value.`, alt: `Two horizontal bars. Your cost for the shares: the ${usd(strikeCash, 0)} strike plus the ${usd(paid95 * 100, 0)} premium already paid. The shares' market value: ${usd(10000, 0)}.`, fmt: 'usd0', labelWidth: 170, bars: [{ label: 'Your cost of the shares', parts: [{ label: 'Strike', value: strikeCash, tone: 'call' }, { label: 'Premium', value: paid95 * 100, tone: 'muted' }] }, { label: 'Shares worth at $100', parts: [{ label: '100 × $100', value: 10000, tone: 's4' }] }] }
```

## Who can be assigned, and when

Because ACME options are American, a writer can be assigned on any business day, not only at expiration. In practice early assignment is uncommon, because exercising early is usually a mistake for the holder. But it is never impossible, and it concentrates around two situations covered in this Module: in-the-money calls just before an [[ex-dividend date]], and deep in-the-money puts. Writers of European options, such as HBR, face assignment only at expiration.

```figure flow
{ caption: `How likely an early assignment is, by kind of short option. Each box on the right is one case: an in-the-money ACME call on the evening of ${short(dayBefore)}, the day before ACME goes ex-dividend, is the classic one (holders exercise to collect the ${usd(ACME.dividend)} dividend); a deep in-the-money put is the second; anything that still has extrinsic value is rarely exercised, because the holder can sell it for more; a European HBR option cannot be assigned before ${short(exp)} at all.`, alt: `Flowchart: you are short an option, which forks into four cases: an in-the-money ACME call the day before the ex-dividend date, likely; a deep in-the-money ACME put, possible any day; an ACME option with extrinsic value left, rare; an HBR option, never before expiration.`, steps: [{ label: 'You are short an option', sub: 'when can it be assigned early?' }], branches: [{ label: 'ITM ACME call, eve of ex-date', sub: `likely on ${short(dayBefore)} if the dividend beats its extrinsic value`, tone: 'loss' }, { label: 'Deep ITM ACME put', sub: 'possible any day, more so when rates are high', tone: 'warn' }, { label: 'ACME option with extrinsic value', sub: 'rare: the holder would rather sell it', tone: 'muted' }, { label: 'HBR option (European)', sub: `never before ${short(exp)}`, tone: 'accent' }] }
```

The pricer below shows how much of an option's price is intrinsic value, which exercise captures, and how much is extrinsic value, which exercise throws away. Start with the December 95 call, then drag the stock price up and watch the extrinsic part shrink.

```tool pricer
{ S: 100, K: 95, dte: 30, iv: c95.iv, type: 'call' }
```

:::key
Exercise turns an option into its deliverable: 100 shares at the strike for ACME (physical settlement, T+1), or the in-the-money amount in cash for an index such as HBR (cash settlement). Instructions go from you to your broker to the OCC, which assigns at random to clearing firms, which allocate to their short customers. American options can be exercised and assigned on any business day; European options only at expiration.
:::

```quiz
- q: >-
    You exercise three ACME December 95 calls. What happens in your account?
  choices:
    - >-
      You receive 300 shares and pay {{ usd(strikeCash * 3) }}, settling one business day later
    - >-
      You receive 300 shares and pay {{ usd(strikeCash * 3) }} minus the premium you paid
    - >-
      You receive the in-the-money amount in cash
    - >-
      You receive 100 shares, because exercise is per position, not per contract
  answer: 0
  explain: >-
    Each contract delivers 100 shares at the $95 strike, so three contracts buy 300 shares for $95 × 300 = {{ usd(strikeCash * 3) }}, and the stock trade settles T+1. The premium is not credited back: it was the price of the right and is already spent. Cash settlement applies to index options such as HBR, not to stock options.
- q: >-
    HBR settles at 5,041.25 at expiration. You hold one HBR 5,000 call. What do you receive?
  choices:
    - >-
      100 HBR shares at 5,000
    - >-
      {{ usd((5041.25 - 5000) * 100) }} in cash
    - >-
      {{ usd(41.25) }} in cash
    - >-
      Nothing, because European options cannot be exercised
  answer: 1
  explain: >-
    HBR is cash-settled with a $100 multiplier: (5,041.25 − 5,000) × $100 = {{ usd((5041.25 - 5000) * 100) }}. There is nothing to deliver, so no shares change hands. {{ usd(41.25) }} forgets the multiplier. European style means exercise happens only at expiration, which is exactly when this payment is made.
- q: >-
    You are short one ACME December 95 call. On a Tuesday in early December, with ACME at $103, a holder exercises. When do you normally find out?
  choices:
    - >-
      Only at expiration, because assignments are batched
    - >-
      Immediately, while the market is open
    - >-
      From your broker, usually before the next morning's open
    - >-
      Never; the OCC delivers the shares for you
  answer: 2
  explain: >-
    The OCC processes exercises overnight and assigns them at random to clearing firms, which allocate them to customers. Brokers normally notify assigned writers before the next open. Assignments are not held until expiration on American options; that is exactly the early-assignment risk a writer carries. The OCC guarantees the trade but your account still has to deliver the shares.
- q: >-
    On a normal expiration Friday your broker's exercise cut-off is 4:30 p.m. ET. A friend says you have until 5:30 p.m. ET. Who is right for you?
  choices:
    - >-
      Your friend, because FINRA's deadline is 5:30 p.m. ET
    - >-
      Your broker, because a broker may set an earlier cut-off than the industry deadline
    - >-
      Neither; exercise decisions must be made before the 4:00 p.m. close
  answer: 1
  explain: >-
    5:30 p.m. ET is the latest any broker may accept a final exercise decision on an expiring equity option, but brokers may (and often do) set earlier cut-offs for their own customers. Your broker's time is the one that binds you. Decisions are not limited to the 4:00 p.m. close: the window after the close is what lets holders react to after-hours news.
```
