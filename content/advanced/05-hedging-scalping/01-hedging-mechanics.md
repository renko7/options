---
title: Delta hedging step by step
summary: Set up a delta-hedged option position, rebalance it day by day, keep its cash account, and account for every dollar of its P&L.
builds_on: [core-05-delta, core-05-gamma, core-05-greek-pnl, advanced-02]
---

```calc
const iv = smileIV(ACME, 100, 30 / 365);
const N = 1000; // options: 10 contracts
const dt = 1 / 365;
const closes = [100, 101.5, 103.2, 102.1, 99.4, 100.3];
const opt = (S, d) => ({ S, K: 100, T: (30 - d) / 365, r: RATE, q: ACME.q, sigma: iv, type: 'call' });
const rows = [];
let shares = 0, cash = 0;
closes.forEach((S, d) => {
  const g = bs.greeks(opt(S, d));
  if (d === 0) {
    shares = -Math.round(N * g.delta);
    cash = -N * g.price - shares * S;
    rows.push({ d, S, V: g.price, delta: g.delta, gamma: g.gamma, theta: g.theta, trade: shares, shares, cash, interest: 0, div: 0, optPnl: 0, stockPnl: 0, carry: 0, day: 0, pnl: 0, est: 0, unhedged: 0 });
    return;
  }
  const p = rows[d - 1];
  const interest = cash * (Math.exp(RATE * dt) - 1);
  const div = shares * S * (Math.exp(ACME.q * dt) - 1);
  cash += interest + div;
  const optPnl = N * (g.price - p.V), stockPnl = shares * (S - p.S);
  const target = -Math.round(N * g.delta);
  const trade = target - shares;
  cash -= trade * S;
  shares = target;
  const pnl = cash + shares * S + N * g.price;
  const est = 0.5 * N * p.gamma * p.S * p.S * ((S - p.S) ** 2 / (p.S * p.S) - iv * iv * dt);
  rows.push({ d, S, V: g.price, delta: g.delta, gamma: g.gamma, theta: g.theta, trade, shares, cash, interest, div, optPnl, stockPnl, carry: interest + div, day: pnl - p.pnl, pnl, est, unhedged: N * (g.price - rows[0].V) });
});
const r0 = rows[0], r1 = rows[1], r2 = rows[2], r4 = rows[4], last = rows[5];
const prem = N * r0.V, proceeds = -r0.shares * 100;
// the library's simulator on the same closes (fractional shares), continued to expiry
const tail = sim.gbmPath({ S0: closes[5], sigma: iv, T: 25 / 365, steps: 25, seed: 11 });
const libRun = sim.deltaHedge({ path: [...closes, ...tail.slice(1)], K: 100, T: 30 / 365, r: RATE, q: ACME.q, iv, qty: N, hedgeEvery: 1 });
const libPnl5 = libRun.records[5].pnl;
const totOpt = rows.reduce((a, x) => a + x.optPnl, 0), totStock = rows.reduce((a, x) => a + x.stockPnl, 0), totCarry = rows.reduce((a, x) => a + x.carry, 0);
const maxAbs = Math.max(...rows.map((x) => Math.abs(x.pnl)));
const traded = rows.slice(1).reduce((a, x) => a + Math.abs(x.trade), 0);
const day1 = r1;
// hedged position value against the price one day later, hedge from day 0
const hedgedNext = (S) => N * (bs.price(opt(S, 1)) - r0.V) + r0.shares * (S - 100) + r0.cash * (Math.exp(RATE * dt) - 1) + r0.shares * S * (Math.exp(ACME.q * dt) - 1);
const grid = Array.from({ length: 61 }, (_, i) => 94 + i * 0.2);
const unhedgedNext = (S) => N * (bs.price(opt(S, 1)) - r0.V);
const fmtRow = (x) => `| ${x.d} | ${usd(x.S)} | ${usd(x.V)} | ${num(x.delta, 3)} | ${int(x.shares)} | ${x.d === 0 ? int(x.trade) : signed(x.trade, 0)} | ${usd(x.cash)} | ${signedUsd(x.pnl)} |`;
const fmtDay = (x) => `| ${x.d} | ${signedUsd(x.optPnl)} | ${signedUsd(x.stockPnl)} | ${signedUsd(x.carry)} | ${signedUsd(x.day)} | ${signedUsd(x.est)} |`;
```

A [[delta-neutral]] position is not a position you set up once. Delta changes every time the stock moves and every day that passes, so a hedge that was right this morning is wrong by the afternoon. [[Delta hedging]] is the routine of holding an option together with an opposite position in the stock, and trading the stock to keep the two in balance. This Lesson runs that routine for five days on ACME and keeps every dollar of the books: the option, the shares, and the cash account that funds them. The rest of the Module explains where the resulting P&L comes from and how to control it.

## The position

You buy 10 ACME December 100 calls, 30 days to expiration, at their fair value of {{ usd(r0.V) }} at {{ pct(iv, 0) }} implied volatility. (Filling at fair value keeps the bid-ask spread out of the arithmetic; the spread is a separate cost.) That is 1,000 options on one share each, costing {{ usd(prem) }}.

Each call has a delta of {{ num(r0.delta, 3) }}, so the position behaves like {{ num(N * r0.delta, 1) }} shares. To remove that exposure you sell short {{ int(-r0.shares) }} shares, rounding to a whole share, at $100, which brings in {{ usd(proceeds) }}. The two trades together leave you with:

- **the option:** long 1,000 calls, marked each day at their Black-Scholes value at {{ pct(iv, 0) }} implied volatility;
- **the hedge:** short {{ int(-r0.shares) }} shares;
- **the cash account:** {{ usd(proceeds) }} received minus {{ usd(prem) }} paid, a balance of {{ usd(r0.cash) }}.

The position's delta is now {{ signed(N * r0.delta + r0.shares, 1) }} shares, as close to zero as whole shares allow.

```figure exchange
{ caption: `Opening the hedged position: ${usd(prem)} goes out for the calls, ${usd(proceeds)} comes in for the ${int(-r0.shares)} shares sold short, and the difference, ${usd(r0.cash)}, sits in the cash account earning interest.`, alt: 'Two-stage exchange between you and the market: you pay cash for 10 calls, then deliver shares sold short and receive cash for them.', left: 'You', right: 'Market', rows: [{ stages: [{ title: 'Buy the calls', flows: [{ dir: 'right', label: usd(prem, 0), kind: 'cash' }, { dir: 'left', label: '10 calls', kind: 'option' }] }, { title: 'Sell the hedge short', flows: [{ dir: 'right', label: `${int(-r0.shares)} shares`, kind: 'shares' }, { dir: 'left', label: usd(proceeds, 0), kind: 'cash' }] }] }] }
```

## The cash account

The cash account is where a hedged position's P&L ends up, so it pays to know what flows through it:

- **Option premium** paid out when you buy the calls (or received if you sell options).
- **Stock trades.** Every share you sell short adds its price to the account; every share you buy back takes its price out.
- **Interest.** A positive balance earns the risk-free rate, {{ pct(RATE, 0) }} here; a negative balance pays it. With continuous compounding, one day on a balance \(B\) adds \(B\,(e^{r/365}-1)\).
- **Dividends.** A short seller owes the lender every dividend paid while the position is open. ACME's dividend is priced as a {{ pct(ACME.q, 0) }} continuous yield, so each day the short shares cost \(|n|\,S\,(e^{q/365}-1)\) for \(n\) shares at price \(S\).
- **Borrow fees.** Shares that are hard to borrow carry a fee; for an easy-to-borrow stock such as ACME this Lesson takes it as zero.

At any moment the position's value is the cash balance plus the market value of the shares (negative, since you are short) plus the value of the options. Because that total was zero at the start, it *is* the P&L:

\[ \text{P\&L}_t = B_t + n_t\,S_t + 1{,}000\,V_t , \]

with \(B_t\) the cash balance, \(n_t\) the shares held (negative when short) and \(V_t\) the call's value per share.

:::rule Short sales and the hedge (as of 2026)
Selling stock short requires a [[margin account]]. Under Rule 203(b) of the SEC's Regulation SHO, a broker-dealer may not accept a customer's short sale, or sell short for its own account, unless it has borrowed the shares, arranged to borrow them, or has reasonable grounds to believe they can be borrowed for delivery when due (the "locate"). Short sales by a market maker in connection with bona fide market making in the security being sold are excepted from the locate; the SEC has said this can include options market makers, but not speculative selling. The exception covers only the locate: under Rule 204, a failure to deliver must still be closed out, by the next morning's open after settlement date, or by the open on the third settlement day after it for a fail from bona fide market making. Brokers hold short-sale proceeds as collateral: institutions are paid a rebate rate on them, while many retail accounts earn little or nothing, so the interest line below is the professional's version.
:::

## Rebalancing

Each day you do the same four things, in order: credit or charge a day's interest and dividends; mark the calls at the new price; compute the new delta; and trade the difference between the shares you should hold, \(-1{,}000 \times \Delta\), and the shares you do hold. Nothing else. You never decide whether ACME looks cheap or expensive. The hedge ratio decides for you.

```figure flow
{ caption: 'The daily rebalance. The only trade is the difference between the target hedge and the current one; on day 1 that is ' + signed(r1.trade, 0) + ' shares.', alt: 'Four boxes in a row: accrue interest and dividends, mark the calls, compute the new delta, trade the difference in shares.', steps: [{ label: 'Accrue carry', sub: 'interest in, dividends out' }, { label: 'Mark the calls', sub: 'at implied vol' }, { label: 'New delta', sub: 'target = −1,000 × delta' }, { label: 'Trade the difference', sub: 'target − shares held', tone: 'accent' }], perRow: 4 }
```

:::example Five days of hedging
ACME closes at {{ closes.slice(1).map((c) => usd(c)).join(', ') }} over the next five days. To keep the arithmetic clean, each step is one calendar day. The books after each day's rebalance:

| Day | ACME | Call value | Delta | Shares held | Shares traded | Cash | Hedged P&L |
|---|---|---|---|---|---|---|---|
{{ rows.map(fmtRow).join('\n') }}

Follow day 1. ACME rose {{ usd(r1.S - 100) }}. The cash balance earned {{ usd(r1.interest) }} of interest and paid {{ usd(-r1.div) }} of dividends on the short shares. The calls gained {{ usd(r1.optPnl) }}; the {{ int(-r0.shares) }} short shares lost {{ usd(-r1.stockPnl) }}. The call's delta rose to {{ num(r1.delta, 3) }}, so the target hedge became {{ int(r1.shares) }} shares and you sold {{ int(-r1.trade) }} more at {{ usd(r1.S) }}, adding {{ usd(-r1.trade * r1.S) }} to the cash account.

Day 4 is the mirror image. ACME fell {{ usd(rows[3].S - r4.S) }}, delta fell to {{ num(r4.delta, 3) }}, and you bought back {{ int(r4.trade) }} shares at {{ usd(r4.S) }}.

After five days the hedged position shows {{ signedUsd(last.pnl) }}. The library's hedging simulator, run on the same five closes with fractional shares, gives {{ signedUsd(libPnl5) }}; the {{ usd(Math.abs(last.pnl - libPnl5)) }} difference is the rounding to whole shares.
:::

The trades are worth a second look. You sold after every up day and bought after every down day: sell high, buy low, without any view on ACME. That is not luck; it is what a hedge does when you are long [[gamma]]. Delta rises as the stock rises, so the hedge needs more short shares after a rally, and falls as the stock falls, so it needs fewer after a drop. A trader who is short options does the opposite: buys after rallies and sells after drops.

```figure compare
{ caption: `The hedge trades: ${int(-r0.shares)} shares sold short on day 0, more sold after the rises on days 1 and 2, shares bought back after the falls on days 3 and 4. In all, ${int(traded)} shares changed hands after the opening trade.`, alt: 'Bar chart of shares traded each day: a large sale on day 0, smaller sales on days 1 and 2, purchases on days 3, 4 and a small trade on day 5.', series: [{ name: 'Shares traded (+ bought, − sold)', tone: 's4' }], groups: rows.map((x) => ({ label: `Day ${x.d}`, values: [x.trade] })), fmt: 'int', axisFmt: 'int' }
```

## Where each day's P&L came from

Split each day into the three accounts: the change in the calls' value, the gain or loss on the shares held overnight, and the carry (interest less dividends). The last column is a one-line formula that the [next Lesson](#advanced-05-hedged-pnl) derives; for now, read it as a prediction made from the morning's gamma and the day's move alone.

| Day | Calls | Shares | Carry | Day's P&L | Formula |
|---|---|---|---|---|---|
{{ rows.slice(1).map(fmtDay).join('\n') }}
| **Total** | **{{ signedUsd(totOpt) }}** | **{{ signedUsd(totStock) }}** | **{{ signedUsd(totCarry) }}** | **{{ signedUsd(last.pnl) }}** | |

The calls and the shares each moved by hundreds of dollars a day, in opposite directions, and the net was tens of dollars. That is the hedge working: the direction of ACME's move has been cancelled, and what remains depends on its *size*. The two biggest moves, {{ usd(r2.S - r1.S) }} on day 2 and {{ usd(rows[3].S - r4.S) }} on day 4, made money. The {{ usd(r2.S - rows[3].S) }} and {{ usd(last.S - r4.S) }} moves on days 3 and 5 lost to time decay, and day 1's {{ usd(r1.S - 100) }} move fell just short of paying for the day.

```figure compare
{ caption: `Each day the calls and the shares nearly cancel. Day 1: calls ${signedUsd(r1.optPnl, 0)}, shares ${signedUsd(r1.stockPnl, 0)}, carry ${signedUsd(r1.carry, 0)}, net ${signedUsd(r1.day, 0)}.`, alt: 'Grouped bars for days 1 to 5: a tall call bar and an opposite share bar each day, with a tiny carry bar.', series: [{ name: 'Calls', tone: 'call' }, { name: 'Shares', tone: 's4' }, { name: 'Carry', tone: 'muted' }], groups: rows.slice(1).map((x) => ({ label: `Day ${x.d}`, values: [x.optPnl, x.stockPnl, x.carry] })), axisFmt: 'usd0' }
```

Without the hedge, the same five days would have been a ride. The unhedged calls were up {{ usd(rows[2].unhedged, 0) }} after day 2 and down {{ usd(-r4.unhedged, 0) }} after day 4, on nothing more than ACME going up and coming back.

```figure line
{ caption: `Cumulative P&L of the 10 calls alone and hedged. Unhedged, the position swung from ${signedUsd(rows[2].unhedged, 0)} to ${signedUsd(r4.unhedged, 0)}; hedged, it never strayed more than ${usd(maxAbs, 0)} from zero and ended at ${signedUsd(last.pnl)}.`, alt: 'Two lines over days 0 to 5: the unhedged calls rise sharply then fall; the hedged position stays flat near zero.', x: { min: 0, max: 5, fmt: 'num0', label: 'Day' }, y: { fmt: 'usd0', zero: true, label: 'P&L' }, series: [{ name: 'Calls, unhedged', tone: 'call', points: rows.map((x) => [x.d, x.unhedged]) }, { name: 'Calls hedged with shares', flat: true, tone: 'accent', points: rows.map((x) => [x.d, x.pnl]) }] }
```

## The shape of a hedged position

Freeze the day-0 hedge and ask what the position is worth one day later at different ACME prices. The calls alone would gain when ACME rises and lose when it falls. With {{ int(-r0.shares) }} shares short against them, the slope at $100 is zero, and what is left curves up on both sides: the position gains from a move in either direction and loses a day of decay if ACME does not move.

```figure line
{ caption: `One day later, the hedged position is a smile: ${signedUsd(hedgedNext(100))} if ACME is unchanged at $100, ${signedUsd(hedgedNext(98))} at $98 and ${signedUsd(hedgedNext(102))} at $102. A move either way helps; standing still costs a day of decay.`, alt: 'U-shaped curve of the hedged position against the ACME price one day later, lowest near $100 slightly below zero and rising on both sides.', x: { min: 96, max: 104, fmt: 'strike', label: 'ACME price one day later' }, y: { fmt: 'usd0', zero: true, label: 'P&L' }, series: [{ name: 'Hedged position', tone: 'accent', points: grid.filter((S) => S >= 96 && S <= 104.01).map((S) => [S, hedgedNext(S)]) }], dots: [98, 100, 102].map((S) => ({ x: S, y: hedgedNext(S), label: signedUsd(hedgedNext(S), 0), tone: hedgedNext(S) >= 0 ? 'gain' : 'loss' })) }
```

The bottom of the smile sits just below zero, at the cost of one day's time decay. How far ACME has to move to climb out of it is the subject of [Gamma rent and the break-even move](#advanced-05-gamma-rent). The rebalance moves the bottom of the smile to wherever ACME is now, so each day starts flat again.

:::practice How desks actually run the hedge
Desks hedge the *net* delta of a whole book, not each option separately, so an option bought from one customer is often hedged in part by an option sold to another, and only the remainder trades in the stock. They round to the trading unit, rebalance on a schedule or when delta drifts past a limit (the [Hedge frequency](#advanced-05-discrete-hedging) Lesson compares the two), and record each day's P&L by account, as in the table above, so that a gain on the options is never confused with a gain on the hedge.
:::

## Try it

The simulator below hedges one ACME call along a random path. Start with the position long, daily hedging, and implied and realized volatility both at 30%, then press "New price path" a few times: the hedged P&L wanders around zero instead of following ACME. Set the hedge to "Never" and the P&L becomes the unhedged call's, swinging with every move.

```tool hedge-sim
{ K: 100, dte: 30, iv: 0.30, realized: 0.30, hedge: 'daily', side: 'long', seed: 7 }
```

:::key
A delta-hedged position is three accounts: the option, the shares (short the option's delta), and a cash account that collects premiums, stock trades, interest and dividends. Its P&L at any time is the cash balance plus the shares' value plus the options' value. Rebalancing trades only the difference between the target hedge and the current one; for a long-gamma position that means selling after rises and buying after falls. What survives the hedge is a bet on the size of the moves, not their direction.
:::

```quiz
- q: >-
    You are long 1,000 ACME calls with a delta of 0.60 and short 600 shares. ACME rises and the calls' delta becomes 0.64. What trade restores the hedge?
  choices:
    - >-
      Buy 40 shares
    - >-
      Sell 40 shares
    - >-
      Sell 640 shares
    - >-
      Nothing; the position was hedged this morning
  answer: 1
  explain: >-
    The target is −1,000 × 0.64 = −640 shares. You hold −600, so you sell the difference, 40 shares. Buying 40 would move you to −560 and double the exposure instead of removing it. Selling 640 confuses the target with the trade: you already hold 600 of them. And a morning hedge is stale once delta has moved: the position is now long 40 share-equivalents.
- q: >-
    In the five-day example, the calls lost {{ usd(-r4.optPnl) }} on day 4 and the short shares gained {{ usd(r4.stockPnl) }}. Why was the day's hedged P&L positive, at {{ signedUsd(r4.day) }}?
  choices:
    - >-
      Because the interest on the cash account was large
    - >-
      Because the calls lost less than delta predicted: as ACME fell, their delta shrank, while the shares gained the full amount
    - >-
      Because short shares always make money
  answer: 1
  explain: >-
    The shares gained exactly their quantity times the move. The calls lost less than delta times the move because their delta fell along the way, which is gamma at work; the gap is the day's profit. The carry was only {{ signedUsd(r4.carry) }}, so interest is not the reason, and short shares lose whenever the stock rises, as on days 1 and 2.
- q: >-
    At the start, your cash balance is {{ usd(r0.cash) }}. Which cash flows does it receive over the next day?
  choices:
    - >-
      Interest on the balance, minus the dividend owed on the short shares
    - >-
      The dividend on the short shares, plus interest
    - >-
      Nothing until the position is closed
  answer: 0
  explain: >-
    A positive balance earns interest, {{ usd(r1.interest) }} on day 1, and a short seller owes the lender the dividend, {{ usd(-r1.div) }} that day at ACME's 2% yield. The tempting "dividend plus interest" answer gets the dividend backwards: dividends go to whoever owns the shares, and a short seller has borrowed them. The flows happen daily whether or not you close.
- q: >-
    A trader is short 10 ACME calls and delta-hedged. ACME rallies $2 in an afternoon. What hedge trade does the routine call for, and what does it do to the trader?
  choices:
    - >-
      Sell shares, locking in a gain
    - >-
      Buy shares after the rally, which tends to lock in losses when the stock comes back
    - >-
      No trade, because short calls have negative delta already
  answer: 1
  explain: >-
    A short call's delta grows more negative as the stock rises, so the hedge needs more long shares: the trader buys after the rally. If ACME falls back, those shares were bought high. That is the short-gamma mirror of the long-call example, where the hedge sold after rises. Short calls do have negative delta, but the hedge was set for the old delta, not the new one.
```
