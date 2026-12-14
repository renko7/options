---
title: When early exercise makes sense
summary: Decide whether to exercise an American option early by comparing what exercise captures with the extrinsic value it throws away, and recognize the two situations where exercising early wins.
---

```calc
const D = ACME.dividend;
const exDate = longDate(ACME_EX_DIVIDEND);
const decDay = longDate(expiryDate(21));
const q30 = chain(ACME, { dte: 30 });
const row = (k) => q30.rows.find((r) => r.strike === k);
const c95q = row(95).call;
const c80q = row(80).call;
const sellGain95 = c95q.bid - 5;
// Decision at the close on Wed Dec 9; ACME opens ex-dividend on Thu Dec 10 (modeled as half a day later).
const tDiv = 0.5 / 365;
const mk = (K, dte) => {
  const T = dte / 365;
  const sigma = smileIV(ACME, K, T);
  const base = { S: 100, K, T, r: RATE, q: 0, sigma, type: 'call', steps: 800, dividends: [{ t: tDiv, amount: D }] };
  const hold = binomial.price({ ...base, american: false }).price;
  const amer = binomial.price({ ...base, american: true }).price;
  const after = { S: 100 - D, K, T: T - tDiv, r: RATE, q: 0, sigma };
  const putAfter = bs.price({ ...after, type: 'put' });
  const carry = K * (1 - Math.exp(-RATE * (T - tDiv)));
  return { K, sigma, hold, amer, ex: 100 - K, putAfter, carry, extrAfter: putAfter + carry };
};
const janDte = 58 - 21;
const c80 = mk(80, janDte);
const c90 = mk(90, janDte);
const d90 = mk(90, 30 - 21);
// Put example: Thu Dec 10, after ACME has gone ex-dividend; no further dividend before Jan 15.
const T37 = janDte / 365;
const sig120 = smileIV(ACME, 120, T37);
const putAt = (r, american) => binomial.price({ S: 100, K: 120, T: T37, r, q: 0, sigma: sig120, type: 'put', american, steps: 800 }).price;
const p4 = putAt(RATE, true);
const p4eu = bs.price({ S: 100, K: 120, T: T37, r: RATE, q: 0, sigma: sig120, type: 'put' });
const p1 = putAt(0.01, true);
const interest120 = 12000 * (Math.exp(RATE * T37) - 1);
// The same put on Nov 18 (58 days), with the $0.50 Dec 10 dividend still ahead.
const T58 = 58 / 365;
const pNov = binomial.price({ S: 100, K: 120, T: T58, r: RATE, q: 0, sigma: smileIV(ACME, 120, T58), type: 'put', american: true, steps: 800, dividends: [{ t: 21.5 / 365, amount: D }] }).price;
const interestToEx = 12000 * (Math.exp(RATE * 21.5 / 365) - 1);
// Figures
const extrAfterK = (K, dte) => { const T = dte / 365 - tDiv; return bs.price({ S: 100 - D, K, T, r: RATE, q: 0, sigma: smileIV(ACME, K, dte / 365), type: 'put' }) + K * (1 - Math.exp(-RATE * T)); };
const kGrid = Array.from({ length: 31 }, (_, i) => 70 + i);
const rGrid = Array.from({ length: 13 }, (_, i) => i * 0.005);
const putExtr = (r, american) => (american ? binomial.price({ S: 100, K: 120, T: T37, r, q: 0, sigma: sig120, type: 'put', american: true, steps: 400 }).price : bs.price({ S: 100, K: 120, T: T37, r, q: 0, sigma: sig120, type: 'put' })) - 20;
const exDayBefore = expiryDate(21);
const short = (iso) => longDate(iso).replace(', 2026', '');
const gx = (a, b, st = 0.5) => Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st);
const bidNow = c95q.bid * 100;
const holdAt = (S) => Math.max(S - 95, 0) * 100 - bidNow;
const exAt = (S) => (S - 95) * 100 - bidNow;
const crossK = (dte) => { let k = 70; while (k < 100 && extrAfterK(k, dte) < D) k += 0.25; return k; };
const crossJan = crossK(janDte), crossDec = crossK(30 - 21);
```

An American option gives you the right to exercise any day. Owning a right is never bad, but using it early almost always is. This Lesson shows why, and then the two exceptions every options trader has to know: calls just before a dividend, and deep in-the-money puts when interest rates are high.

## Exercise captures intrinsic value only

An option's price is its [[intrinsic value]] plus its [[extrinsic value]]. Exercise gives you the intrinsic value, in the form of stock bought or sold at the strike. Selling the option gives you both parts. So whenever an option has extrinsic value left, exercising it hands that value back to the market.

:::example Selling versus exercising the December 95 call
ACME is at $100. You hold the December 95 call, which is bid at {{ usd(c95q.bid) }}.

- **Exercise:** you pay $9,500 for 100 shares worth $10,000. You have captured $5.00 per share of intrinsic value, $500.
- **Sell the call:** you receive {{ usd(c95q.bid * 100) }}.

Selling is better by {{ usd(sellGain95 * 100) }}, the extrinsic value still in the bid. If you want to own the stock, you can sell the call and buy 100 shares in the market for the same result as exercising, and keep that {{ usd(sellGain95 * 100) }}.
:::

```figure stack
{ caption: `Selling the December 95 call brings both parts of its price, ${usd(c95q.bid * 100, 0)}; exercising brings only the ${usd(500, 0)} of intrinsic value and hands the ${usd(sellGain95 * 100, 0)} of extrinsic value back to the market.`, alt: 'Two horizontal bars. Sell the call: intrinsic plus extrinsic value. Exercise: intrinsic value only.', fmt: 'usd0', bars: [{ label: 'Sell the call', parts: [{ label: 'Intrinsic', value: 500, tone: 'call' }, { label: 'Extrinsic', value: sellGain95 * 100, tone: 'accent' }] }, { label: 'Exercise', parts: [{ label: 'Intrinsic', value: 500, tone: 'call' }] }] }
```


The same logic says you should not exercise a call because you are bullish (you keep the upside by holding the call, with less money at risk) or a put because you are bearish. Exercise makes sense only when the extrinsic value you give up is smaller than something you gain by exercising. There are two such gains: a dividend, and interest.

```figure line
{ caption: `Being bullish does not call for exercise. Blue is what holding the December 95 call to expiration makes or loses, measured from the ${usd(bidNow, 0)} it could be sold for today; dashed black is exercising today and holding the 100 shares instead (ignoring the ${usd(ACME.dividend)} dividend and interest, which the next sections weigh). Above $95 the two lines are the same: at $105 both show ${signedUsd(holdAt(105), 0)}. Below $95 the call stops at ${signedUsd(-bidNow, 0)}, while the exercised shares keep losing, ${signedUsd(exAt(88), 0)} at $88, after you have also paid ${usd(9500, 0)} for them.`, alt: `Two lines against ACME at expiration. Holding the call: flat at ${signedUsd(-bidNow, 0)} up to $95, then rising. Exercising and holding the shares: a straight line through the same values above $95 that keeps falling below it.`, x: { min: 85, max: 110, fmt: 'strike', label: 'ACME price at December expiration' }, y: { fmt: 'usd0', zero: true }, series: [{ name: 'Hold the call', tone: 'call', points: gx(85, 110).map((x) => [x, holdAt(x)]) }, { name: 'Exercise today, hold the shares', tone: 'ink', dash: true, points: gx(85, 110).map((x) => [x, exAt(x)]) }], dots: [{ x: 88, y: holdAt(88), label: `Hold: worst ${signedUsd(holdAt(88), 0)}`, tone: 'call', anchor: 'start', below: false }, { x: 88, y: exAt(88), label: `Exercised, $88: ${signedUsd(exAt(88), 0)}`, tone: 'ink', anchor: 'start', below: true }, { x: 105, y: holdAt(105), label: `$105: ${signedUsd(holdAt(105), 0)} either way`, tone: 'call', anchor: 'end', below: false }] }
```

## Exception 1: calls just before an ex-dividend date

A company pays its dividend to whoever owns the shares on the record date. The [[ex-dividend date]] is the first day the stock trades *without* the right to that dividend, and on that morning the stock price drops by roughly the dividend amount. A call holder does not receive the dividend; only shareholders do. To be a shareholder in time, the call holder must exercise no later than the business day before the ex-dividend date.

```figure timeline
{ caption: `The dates that decide a dividend exercise, for ACME's ${usd(D)} December dividend. ${short(exDayBefore)}: the last day a call holder can exercise and still be the owner of record. ${short(ACME_EX_DIVIDEND)}: the ex-date and record date; the exercise settles (T+1), and ACME opens about ${usd(D)} lower. ${short(expiryDate(30))}: the December options expire, which is why a December call has so little time value left to lose by exercising.`, alt: `Timeline from ${short(expiryDate(19))} to ${short(expiryDate(30))}: the last day to exercise for the dividend, the ex-date and record date when the exercise settles and ACME drops by about the dividend, and the December expiration.`, start: expiryDate(19), end: expiryDate(30), events: [{ date: exDayBefore, label: 'Last day to exercise for the dividend', tone: 'call' }, { date: ACME_EX_DIVIDEND, label: `Ex-date = record date: exercise settles, ACME ~${usd(D)} lower`, tone: 'warn' }, { date: expiryDate(30), label: 'December options expire', tone: 'ink' }] }
```


So the holder of a deep in-the-money call faces a trade-off the day before the ex-date:

- **Exercise:** collect the dividend, give up the call's remaining extrinsic value.
- **Hold:** keep the extrinsic value, but watch the stock (and therefore the call) drop by the dividend.

```figure exchange
{ caption: `The two choices for the holder of a January 80 call on ${short(exDayBefore)}, with ACME at $100. Top two rows: exercise. You pay the assigned writer $8,000 and receive 100 shares; on ${short(ACME_EX_DIVIDEND)}, the ex-date and record date, you are the owner of record, so ACME Corp owes the ${usd(D * 100, 0)} dividend to you (it arrives on its payment date), so you hold ${usd((100 - D) * 100, 0)} of shares plus ${usd(D * 100, 0)} of cash. Bottom row: hold. Nothing changes hands, the dividend goes only to shareholders, and the call is worth ${usd(c80.hold * 100, 0)}, ${usd((c80.ex - c80.hold) * 100, 0)} less than exercising captures.`, alt: `Exchange diagram. Exercise on the day before the ex-date: you pay $8,000 to the writer and receive 100 ACME shares. On the ex-date and record date you are owed ACME Corp's ${usd(D * 100, 0)} dividend. Hold: nothing passes; the call is worth ${usd(c80.hold * 100, 0)}.`, left: 'You', leftSub: ['holder', 'January 80 call'], right: 'Writer', rightSub: ['short the call', 'assigned'], repeatTitles: true, rows: [{ label: '', stages: [{ title: `Exercise, ${short(exDayBefore)}, before the cut-off`, flows: [{ dir: 'right', label: '$8,000 cash (the strike)', kind: 'cash' }, { dir: 'left', label: '100 ACME shares', kind: 'shares' }], foot: ['You: own 100 ACME at $80, on record in time', 'Writer: no longer owns them on the record date'] }] }, { label: '', stages: [{ title: `${short(ACME_EX_DIVIDEND)}: ex-date, ACME opens at ${usd(100 - D)}`, right: 'ACME Corp', rightSub: ['owes the dividend'], flows: [{ dir: 'left', label: `${usd(D * 100, 0)} dividend, paid to the owner of record`, kind: 'cash' }], foot: [`You: ${usd((100 - D) * 100, 0)} of shares + ${usd(D * 100, 0)} cash, for $8,000`, `Captured: ${usd(c80.ex * 100, 0)}`], footTone: 'gain' }] }, { label: '', stages: [{ title: 'Or hold the call through the ex-date', flows: [], note: 'nothing changes hands; no dividend', foot: [`You: a call worth ${usd(c80.hold * 100, 0)}`, `${usd((c80.ex - c80.hold) * 100, 0)} less than exercising`], footTone: 'loss' }] }] }
```

The extrinsic value that matters is what the call will have left *after* the stock goes ex-dividend. Put-call parity tells you what that is.

:::derivation What a deep in-the-money call's extrinsic value is made of
After the last dividend before expiration, put-call parity for European options with the same strike \( K \) and time \( T \) gives
\[ C - P = S - K e^{-rT}. \]
Subtract the call's intrinsic value \( S - K \) from both sides of \( C = P + S - K e^{-rT} \):
\[ C - (S - K) = P + K\left(1 - e^{-rT}\right). \]
The call's extrinsic value is the price of the put with the same strike plus the interest on the strike until expiration. For a deep in-the-money call the put is nearly worthless, so the extrinsic value is little more than that interest. The rule follows: exercise the day before the ex-date when the dividend \( D \) is larger than \( P + K(1 - e^{-rT}) \), both measured just after the stock goes ex.
:::

:::example The day before ACME goes ex-dividend
ACME's next $0.50 dividend goes ex on Thursday, {{ exDate }}. Suppose that on Wednesday, {{ decDay }}, the last day to exercise and collect it, ACME is at $100. Compare two January calls, which have {{ int(janDte) }} days left.

**January 80 call** (deep in the money). After ACME drops to $99.50 tomorrow, the matching put is worth {{ usd(c80.putAfter, 3) }} and the interest on $80 until January's expiration is {{ usd(c80.carry, 3) }}, so the call will have about {{ usd(c80.extrAfter, 3) }} of extrinsic value left. That is less than the {{ usd(D) }} dividend.

- Hold through the ex-date: the call is worth {{ usd(c80.hold, 3) }} today.
- Exercise today: you capture {{ usd(c80.ex) }} of intrinsic value. Because you own the shares before the ex-date, that value survives the drop: tomorrow you hold shares worth $99.50 plus the right to the {{ usd(D) }} dividend.

Exercising is worth {{ usd((c80.ex - c80.hold) * 100) }} more per contract. A binomial tree that allows early exercise values this call at {{ usd(c80.amer, 3) }}, essentially its exercise value: the signature of an option that should be exercised now.

**January 90 call** (less deep). Its put is worth {{ usd(c90.putAfter, 3) }} after the ex-date and the interest on $90 adds {{ usd(c90.carry, 3) }}, so it keeps about {{ usd(c90.extrAfter, 3) }} of extrinsic value, more than the dividend. Holding is worth {{ usd(c90.hold, 3) }} against {{ usd(c90.ex) }} from exercising, and the tree with early exercise agrees at {{ usd(c90.amer, 3) }}. Do not exercise this one.

The **December 90 call** is different. With only {{ int(30 - 21) }} days to the December 18 expiration, its put and the interest on its strike add up to just {{ usd(d90.extrAfter, 3) }} after the ex-date, so the same strike that should be held in January should be exercised in December.
:::

```figure stack
{ caption: `What each call keeps after the ex-date (the put plus interest on the strike) against the ${usd(D)} dividend: the January 80 keeps ${usd(c80.extrAfter, 2)} and the December 90 ${usd(d90.extrAfter, 2)}, so both should be exercised; the January 90 keeps ${usd(c90.extrAfter, 2)} and should be held.`, alt: 'Horizontal bars: the dividend, then the extrinsic value left after the ex-date for the January 80, January 90 and December 90 calls, each split into put value and interest on the strike.', fmt: 'usd', labelWidth: 120, bars: [{ label: 'Dividend', parts: [{ label: 'Dividend', value: D, tone: 'accent' }] }, { label: 'January 80', parts: [{ label: 'Put', value: c80.putAfter, tone: 'put' }, { label: 'Interest', value: c80.carry, tone: 's4' }] }, { label: 'January 90', parts: [{ label: 'Put', value: c90.putAfter, tone: 'put' }, { label: 'Interest', value: c90.carry, tone: 's4' }] }, { label: 'December 90', parts: [{ label: 'Put', value: d90.putAfter, tone: 'put' }, { label: 'Interest', value: d90.carry, tone: 's4' }] }] }
```


Note the direction: the deeper in the money and the closer to expiration, the smaller the put and the interest, and the more likely the dividend wins. Calls near the money almost never qualify.

```figure line
{ caption: `Blue is the extrinsic value a January call keeps after the ex-date (the put plus interest on the strike), green the same for a December call, by strike with ACME at $100; dashed black is the ${usd(D)} dividend. Wherever a curve sits below the dashed line, exercising the day before wins. The value shrinks the deeper in the money and the closer to expiration: the January curve crosses the dividend near a strike of ${usd(crossJan)}, the December curve only near ${usd(crossDec)}.`, alt: 'Extrinsic value left after the ex-date against strike, for January and December calls, with a flat line at the 50-cent dividend; the December curve sits lower and crosses the dividend line at a higher strike.', x: { min: 70, max: 98, fmt: 'strike', label: 'Call strike (ACME at $100)' }, y: { fmt: 'usd', label: 'Extrinsic after ex-date', min: -0.2, max: 1.6 }, series: [{ name: 'January calls', tone: 'call', points: kGrid.map((k) => [k, extrAfterK(k, janDte)]) }, { name: 'December calls', tone: 's3', points: kGrid.map((k) => [k, extrAfterK(k, 30 - 21)]) }, { name: 'Dividend', tone: 'ink', dash: true, points: [[70, D], [98, D]] }], dots: [{ x: 80, y: c80.extrAfter, label: 'Jan 80: exercise', tone: 'call', below: true, anchor: 'end' }, { x: 90, y: c90.extrAfter, label: 'Jan 90: hold', tone: 'call', below: false, anchor: 'end' }, { x: 90, y: d90.extrAfter, label: 'Dec 90: exercise', tone: 's3', below: true, anchor: 'start' }] }
```


:::rule Dividend timing under T+1 settlement (as of 2026)
Since US stocks moved to T+1 settlement on May 28, 2024, the ex-dividend date is normally the same day as the record date. To own the shares on the record date, a call holder must exercise no later than the business day before the ex-dividend date; the exercise settles the next day. Brokers' exercise cut-offs on that day can be earlier than their expiration-day cut-offs, so ask yours in advance. Companies announce dividend dates; exchanges and data vendors publish the ex-date.
:::

## Exception 2: deep in-the-money puts when rates are high

Exercising a put gives you the strike in cash *now* instead of at expiration. Cash earns interest. If the put is so deep in the money that it has almost no chance of finishing out of the money, its remaining extrinsic value (the protection against a rebound above the strike) can be worth less than the interest on the strike.

:::example The January 120 put
It is Thursday, {{ exDate }}. ACME went ex-dividend this morning and is at $100; its next dividend falls after January's expiration. You hold the January 120 put, {{ int(janDte) }} days from expiration, $20 in the money.

- Exercising today pays you $12,000 for 100 shares worth $10,000. Over {{ int(janDte) }} days, $12,000 earns about {{ usd(interest120) }} at the 4% rate.
- A European version of this put is worth only {{ usd(p4eu, 3) }} today, *less* than its $20 intrinsic value, because the holder has to wait {{ int(janDte) }} days for the money.
- The American put, valued with a binomial tree that allows early exercise, is worth {{ usd(p4, 3) }}: exactly its intrinsic value. The best use of the right is to exercise now.

If rates were 1% instead, the same tree values the put at {{ usd(p1, 3) }}, above its intrinsic value, and the holder should wait. Higher rates make early put exercise more common.
:::

```figure line
{ caption: `The January 120 put's value above its $20 intrinsic, per contract, as the interest rate changes. Solid is the American put, which can be exercised; dashed is a European put on the same terms, which cannot. At 1% the American put is worth ${usd((p1 - 20) * 100, 0)} more than intrinsic, so wait; at 4% it is worth exactly intrinsic, so exercise, while the European put sits ${usd((20 - p4eu) * 100, 0)} below.`, alt: 'Value above intrinsic for the American and European January 120 puts against the interest rate from 0% to 6%: the American curve falls to zero and stays there, the European curve keeps falling below zero.', x: { min: 0, max: 0.06, fmt: 'pct1', label: 'Interest rate' }, y: { fmt: 'signed', label: 'Value above intrinsic', zero: true }, series: [{ name: 'American (can exercise)', tone: 'put', points: rGrid.map((r) => [r, putExtr(r, true) * 100]) }, { name: 'European', tone: 'put', dash: true, points: rGrid.map((r) => [r, putExtr(r, false) * 100]) }], dots: [{ x: 0.01, y: (p1 - 20) * 100, label: '1%: wait', tone: 'put', below: false, anchor: 'start' }, { x: RATE, y: (p4 - 20) * 100, label: '4%: exercise', tone: 'put', below: false, anchor: 'start' }] }
```


Dividends push the other way for puts. On the ex-date the stock drops by the dividend, which helps the put, so a put holder usually waits until after the ex-date before exercising. That is why the example is set on {{ exDate }}. Back on {{ longDate(TODAY) }}, with ACME also at $100, waiting for the ex-date was worth {{ usd(D * 100) }} per contract from the dividend drop, more than the {{ usd(interestToEx) }} of interest that exercising three weeks early would have earned; a tree that includes the dividend values the same put at {{ usd(pNov, 3) }} that day, above its intrinsic value, so the holder should wait.

```figure compare
{ caption: `On ${longDate(TODAY)}, waiting for the ex-date was worth ${usd(D * 100, 0)} per contract from the dividend drop, against only ${usd(interestToEx, 0)} of interest from exercising the January 120 put three weeks early.`, alt: 'Two bars: the dividend drop gained by waiting, and the much smaller interest earned by exercising early.', fmt: 'usd', axisFmt: 'usd0', series: [{ name: 'January 120 put, per contract', tone: 'put' }], groups: [{ label: 'Wait: dividend drop', values: [D * 100] }, { label: 'Exercise now: interest to Dec 10', values: [interestToEx] }] }
```


Try it in the pricer below, which values European options (the dividend yield is set to zero because no dividend remains before January's expiration). With the rate at 4% the January 120 put's extrinsic value is negative: the European put is worth less than intrinsic, which is exactly when an American holder would exercise instead. Drag the interest rate down and watch extrinsic value turn positive, roughly the point at which waiting becomes worth more.

```tool pricer
{ S: 100, K: 120, dte: janDte, iv: sig120, q: 0, type: 'put' }
```

## Selling below intrinsic value

One more case looks like an exercise decision but is really about quotes. Deep in-the-money options often trade with bids *below* intrinsic value, because market makers who buy them must hedge by trading stock and want paying for it. The ACME December 80 call is bid at {{ usd(c80q.bid) }}, below its $20.00 intrinsic value. A holder who wants out may do better by exercising and selling the shares, or by selling stock short against the call and exercising, than by hitting that bid. That needs the cash or margin to carry the stock for a day, and the stock trade has its own bid-ask cost; work out both before deciding.


```figure stack
{ caption: `The December 80 call is bid at ${usd(c80q.bid)}, ${usd((20 - c80q.bid) * 100, 0)} per contract below the ${usd(2000, 0)} intrinsic value that exercising and selling the shares at $100 would capture, before the stock's own bid-ask cost.`, alt: 'Two bars: the intrinsic value captured by exercising the December 80 call, and the bid, which falls short of it by a small gap.', fmt: 'usd0', labelWidth: 170, bars: [{ label: 'Exercise, sell shares', parts: [{ label: 'Intrinsic', value: 2000, tone: 'call' }] }, { label: 'Sell the call at the bid', parts: [{ label: 'Bid', value: c80q.bid * 100, tone: 'call' }, { label: 'Below intrinsic', value: (20 - c80q.bid) * 100, tone: 'loss' }], total: usd(c80q.bid * 100, 0) }] }
```

```figure flow
{ caption: `The alternative to hitting a bid below intrinsic, step by step, for one December 80 call with ACME at $100. You sell 100 shares short, exercise the call the same day to buy 100 shares at $80, and the shares that arrive one business day later close the short sale. You keep about ${usd(2000, 0)}, the intrinsic value, less the stock's bid-ask cost, against ${usd(c80q.bid * 100, 0)} from selling the call at its bid.`, alt: `Flowchart: sell 100 ACME short at about $100; exercise the December 80 call the same day, paying $8,000; the shares arrive the next business day and close the short; net about ${usd(2000, 0)} less the stock spread, compared with ${usd(c80q.bid * 100, 0)} at the call's bid.`, steps: [{ label: 'Sell 100 ACME short', sub: 'at the stock bid, about $100' }, { label: 'Exercise the December 80 call', sub: 'same day: pay $8,000' }, { label: 'Shares arrive T+1', sub: 'and close the short sale' }, { label: `Net about ${usd(2000, 0)}`, sub: `less the stock spread; the call's bid pays ${usd(c80q.bid * 100, 0)}`, tone: 'gain' }], edges: ['then', 'next day', ''], perRow: 4 }
```


:::practice What professional desks do
Desks run an early-exercise check every day before each ex-dividend date: for every in-the-money call they hold, compare the dividend with the call's extrinsic value after the ex-date, and exercise the ones where the dividend wins. They run the same check on deep in-the-money puts against interest. Writers run it from the other side, to predict which of their short options will be assigned.
:::

```figure flow
{ caption: `The desk's daily check, with this Lesson's numbers. On the day before each ex-date, for every in-the-money call held, the desk estimates the extrinsic value left after the ex-date (the put plus interest on the strike) and compares it with the dividend. The January 80 keeps ${usd(c80.extrAfter)}, less than the ${usd(D)} dividend, so it is exercised; the January 90 keeps ${usd(c90.extrAfter)}, so it is held. A writer short those calls reads the same boxes as a forecast of assignment.`, alt: `Flowchart: the day before the ex-date, for each in-the-money call, compare the dividend with the put price plus interest on the strike. If the dividend is larger, exercise (January 80: ${usd(c80.extrAfter)} against ${usd(D)}); if smaller, hold (January 90: ${usd(c90.extrAfter)}).`, steps: [{ label: 'Day before each ex-date', sub: "before the broker's cut-off" }, { label: 'Each ITM call held', sub: 'put + interest on strike, after the ex-date' }], branches: [{ label: 'Dividend is larger: exercise', sub: `January 80: ${usd(c80.extrAfter)} left < ${usd(D)}`, tone: 'call' }, { label: 'Dividend is smaller: hold', sub: `January 90: ${usd(c90.extrAfter)} left > ${usd(D)}`, tone: 'muted' }] }
```

:::key
Exercise captures only intrinsic value, so exercising an option that still has extrinsic value gives money away; sell the option instead. The two exceptions: a deep in-the-money call the day before an ex-dividend date, when the dividend exceeds the call's remaining extrinsic value (about the put price plus interest on the strike); and a deep in-the-money put when the interest on the strike exceeds its remaining extrinsic value.
:::

```quiz
- q: >-
    ACME is at $100 and you are bullish. You hold the December 95 call, bid at {{ usd(c95q.bid) }}. Which is the cheapest way to end up owning 100 shares?
  choices:
    - >-
      Exercise the call
    - >-
      Sell the call at {{ usd(c95q.bid) }} and buy 100 shares at $100
    - >-
      Either; they are identical
  answer: 1
  explain: >-
    Exercising buys the shares at $95, a $5 per share advantage over the market. Selling the call brings in {{ usd(c95q.bid) }} per share, which more than covers the extra $5 you pay for the shares at $100. The difference, {{ usd(sellGain95 * 100) }} per contract, is the extrinsic value that exercise would have thrown away.
- q: >-
    It is {{ decDay }} and ACME goes ex-dividend tomorrow with a {{ usd(D) }} dividend. ACME is at $100. Which January call is the strongest candidate for exercise today?
  choices:
    - >-
      The 80 call, whose extrinsic value after the ex-date is about {{ usd(c80.extrAfter) }}
    - >-
      The 90 call, whose extrinsic value after the ex-date is about {{ usd(c90.extrAfter) }}
    - >-
      The 105 call, because it is cheapest
    - >-
      None; American calls should never be exercised early
  answer: 0
  explain: >-
    Exercise wins when the dividend exceeds the extrinsic value the call will still have after the stock goes ex. For the 80 call, {{ usd(D) }} beats {{ usd(c80.extrAfter) }}; for the 90 call, it does not. The 105 call is out of the money and has no intrinsic value to capture. "Never exercise early" is the right default, but dividends are the standard exception.
- q: >-
    Why does a deep in-the-money call's extrinsic value shrink to roughly the interest on its strike?
  choices:
    - >-
      Because the matching put becomes nearly worthless, and parity says extrinsic value equals the put price plus interest on the strike
    - >-
      Because implied volatility falls to zero for deep in-the-money options
    - >-
      Because market makers stop quoting them
  answer: 0
  explain: >-
    From put-call parity, the call's extrinsic value is \( P + K(1 - e^{-rT}) \). Deep in the money, the put with the same strike is far out of the money and worth almost nothing, leaving roughly the interest on the strike. Implied volatility does not need to fall; even at normal volatility the put is tiny. Quotes still exist, though they may be wide.
- q: >-
    On {{ exDate }}, after ACME has gone ex-dividend, you hold the ACME January 120 put with ACME at $100. With rates at 4% a tree values it at {{ usd(p4, 3) }}; at 1% it values it at {{ usd(p1, 3) }}. What should you conclude at the 4% rate?
  choices:
    - >-
      Exercise now: the put is worth no more than its intrinsic value, and the cash can earn interest
    - >-
      Hold: puts should only be exercised at expiration
    - >-
      Hold until the next ex-dividend date to collect the dividend
  answer: 0
  explain: >-
    When an American option's value equals its intrinsic value, the right to wait is worth nothing, so exercising now (and earning interest on the $12,000) is optimal. At 1% the interest is smaller than the put's remaining extrinsic value, so waiting wins. Dividends do not reward a put holder for waiting to collect them: put holders do not receive dividends, although the ex-date price drop helps the put, which is a reason to wait only while an ex-date is still ahead of you; here it has already passed.
```
