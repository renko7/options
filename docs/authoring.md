# Authoring Lessons

How to write content for the Options Desk Manual. Read [CONTEXT.md](../CONTEXT.md) first; use its terms exactly (Learner, Lesson, Module, Track, Worked Example, Fictional Underlying, Rule Note, Scenario Exercise, Tool, Quiz).

## Who you are writing for

The **Learner** has bought and sold stocks through a broker and has never traded an option. By the end of the Core Track they trade and manage positions on their own; the Advanced Track takes them to practitioner level. Write the way a patient, very experienced options trader explains things to a smart colleague:

- Plain, direct sentences. Short paragraphs. Active voice. No hype, no jokes, no "let's dive in", no rhetorical questions as section openers, no "it's worth noting".
- Define every term the first time it is used in the Course (link it with `[[term]]`).
- Concrete before abstract: show the ACME example, then state the general rule.
- Teach the mechanics *and* the judgment: what professionals actually do, what goes wrong for beginners, what it costs.
- Never give personal investment advice. Describe trade-offs.
- US only. Name real products and institutions (OCC, Cboe, FINRA, IRS, SPX, VIX) when explaining their rules, and put every regulatory, exchange or tax rule in a `:::rule` callout ("as of 2026").
- Never use real tickers for numbers. All numbers use the Fictional Underlying (ACME, HBR).

## The Fictional Underlying (fixed; never change these)

| | ACME Corp (`ACME`) | Harbor 100 Index (`HBR`) |
|---|---|---|
| Spot | $100.00 | 5,000 |
| ATM implied vol | 30% | 18% |
| Dividend | $0.50 quarterly; priced as 2% continuous yield (`ACME.q`) | 1.5% yield (`HBR.q`) |
| Style / settlement | American, physical (100 shares) | European, cash ($100 × index) |

Risk-free rate `RATE` = 4.00%. The Course's "today" is **Wednesday, November 18, 2026** (`TODAY`). Listed ACME expirations (`EXPIRATIONS`): 2 DTE (Nov 20, the November monthly), 9 DTE (Nov 27), **30 DTE (Dec 18, the December monthly)**, 58 DTE (Jan 15, 2027), 121 DTE (Mar 19), 212 DTE (Jun 18), 394 DTE (Dec 17, 2027, LEAPS). Prefer these expirations in examples. ACME's next earnings report is **after the close on Tuesday, January 12, 2027** (between the December and January monthlies), so the January 15 expiration contains the earnings event (`ACME_EARNINGS`). ACME's next ex-dividend date for its $0.50 dividend is **Thursday, December 10, 2026** (`ACME_EX_DIVIDEND`), inside the December expiration; the one after that is in March. Strikes are $5 apart for ACME ($1 near the money is fine for weeklies if you say so), 25 points for HBR.

## Course conventions

- **Defined vs undefined risk:** a position is *defined risk* when options you own cap its maximum loss. Any uncovered short option is *undefined risk*, including a naked short put whose worst case (strike minus premium) is finite; state the finite worst case, but classify it as undefined. A cash-secured put is still undefined risk; the cash set aside funds its worst case in full, which is why brokers allow it in cash accounts.
- **Fills:** single legs pay the ask or receive the bid unless a Lesson says otherwise; spreads fill with a limit a little worse than the mid.
- **Market orders on options** are graded poor in Scenario Exercises; a marketable limit is the alternative.

## Files

```
content/<track>/<NN-module-slug>/module.yaml      title, summary (already exist)
content/<track>/<NN-module-slug>/NN-lesson-slug.md one file per Lesson, numbered in order
content/glossary/<module-id>.yaml                 glossary terms this Module defines
```

The Lesson id is `<module-id>-<lesson-slug>`, e.g. `content/core/03-payoffs/02-long-put.md` → `core-03-long-put`. Slugs are lowercase letters, digits and hyphens.

Each Module has **4–6 Lessons plus exactly one Scenario Exercise, which is its last file** (`kind: scenario`).

## Lesson file format

```markdown
---
title: The long call
summary: One sentence saying what the Learner will be able to do after this Lesson.
---

Body in Markdown…
```

Scenario Exercise files add `kind: scenario` to the front matter and contain a ` ```scenario ` block (below). They have no Quiz.

Length: 900–1,800 words of body text per Lesson (Advanced Lessons with Derivations can run longer). Use `##` for sections (they get anchor ids) and `###` sparingly. Every Lesson needs:

1. at least one Worked Example (`:::example`) with computed numbers;
2. a `:::key` callout summarizing the one or two ideas to remember;
3. a Quiz of 3–5 questions at the end (` ```quiz `).

Embed a Tool wherever the Learner would benefit from moving a slider (most Lessons should have one).

### Numbers: never type a computed number by hand

Every price, Greek, break-even, P&L or probability must come from the pricing library, so all Lessons agree. Put JavaScript in a ` ```calc ` block (it is removed from the output) and insert values with `{{ expression }}`. Expressions must return **strings**, so format numbers with the helpers. A raw number is a build error.

````markdown
```calc
const c105 = bs.price({ S: 100, K: 105, T: 30/365, r: RATE, q: ACME.q, sigma: 0.30, type: 'call' });
const legs = [{ kind: 'call', qty: 1, strike: 105, premium: c105 }];
const s = payoff.summary(legs);
```

The December 105 call costs {{ usd(c105) }} per share, or {{ usd(c105 * 100) }} per contract.
It breaks even at {{ usd(s.breakevens[0]) }}.
````

Round inputs you state in prose (e.g. "you pay $1.53") and then compute from that rounded number, so the arithmetic in the text adds up: `const prem = Number(c105.toFixed(2));`.

Simple given inputs such as "$100", "the 105 strike", "30 days" or "one contract = 100 shares" can be typed. Anything derived goes through `{{ }}`.

Everything below is in scope inside `calc` and `{{ }}`:

| Name | What it is |
|---|---|
| `ACME`, `HBR` | `{symbol, name, spot, iv, q, multiplier, dividend?}` |
| `RATE` | 0.04 |
| `TODAY`, `EXPIRATIONS` | see above |
| `expiryDate(dte)` → `'2026-12-18'`; `longDate(iso)` → `'Dec 18, 2026'` | dates |
| `bs.price(o)` | Black-Scholes price per share. `o = {S, K, T (years), r, q, sigma, type: 'call'\|'put'}` |
| `bs.greeks(o)` | `{price, delta, gamma, theta (per calendar day), vega (per 1 vol point), rho (per 1 rate point), vanna, volga, charm (per day), speed, d1, d2, annual:{theta, vega, rho, charm}}` per share |
| `bs.impliedVol({price, S, K, T, r, q, type})` | implied vol (decimal) |
| `bs.probITM(o)` | risk-neutral probability of finishing in the money |
| `bs.intrinsic({S, K, type})`, `bs.forward({S, T, r, q})` | |
| `binomial.price({S, K, T, r, q, sigma, type, american, steps, dividends:[{t, amount}]})` | `{price}` CRR tree, American exercise, discrete dividends |
| `payoff.*` | legs: `{kind:'call'\|'put', qty (contracts, + long / − short), strike, premium (per share), dte?, iv?}` or `{kind:'stock', qty (shares), price}`. `pnlAtExpiry(legs, S)`, `pnlAt(legs, S, daysPassed, {r, q, ivShift})`, `positionGreeks(legs, S, daysPassed, {r, q})` (delta in shares, theta $/day, vega $/vol pt), `breakevens(legs)`, `extremes(legs)` → `{maxProfit, maxLoss}` (±Infinity when unbounded), `summary(legs)`, `netPremium(legs)` (+ debit, − credit). All P&L in dollars for the whole position. |
| `chain(ACME, {dte})` | `{rows:[{strike, call:{bid, ask, mid, theo, iv, delta, gamma, theta, vega, oi, volume}, put:{…}}]}` — the same quotes the chain Tool shows |
| `smileIV(ACME, K, T)` | implied vol the chain uses for that strike and expiry |
| `occSymbol('ACME', '2026-12-18', 'call', 105)` | `'ACME  261218C00105000'` |
| `sim.gbmPath`, `sim.deltaHedge`, `varswap.fairVariance`, `surface.sviW` … | Advanced-only helpers; see `src/lib/*.js` |
| `usd(x, dp=2)` → `$1,234.56` / `−$3.00`; `signedUsd`; `pct(x, dp=1)` (0.3 → `30.0%`); `num(x, dp=2)`; `signed(x, dp)`; `int(x)` | formatting; `usd(Infinity)` → `unlimited` |

When you quote from the chain (bid/ask), use `chain(...)` so the Lesson matches the chain Tool exactly.

### Math

Inline math `\( … \)`, display math `\[ … \]` (KaTeX syntax). Do not use `$…$`: dollar signs are money. You may put `{{ }}` values inside math.

### Callouts

```markdown
:::example Buying the December 105 call
Body (Markdown, math and {{ }} allowed)…
:::
```

Types: `example` (Worked Example; give it a title), `key` (Key idea), `warning` (a mistake that costs money), `rule` (Rule Note; title it with the rule and "as of 2026"), `practice` (what professionals actually do), `derivation` (a full Derivation; Core Lessons only derive with algebra), `note`.

### Glossary links

`[[delta]]` or `[[the Greek called delta|delta]]` (display text | term). Link a term at its first use in each Lesson, not every use. Terms and which Module defines each are in `docs/glossary-plan.yaml`. You may link any term in that file; you define only your own Module's terms, in `content/glossary/<module-id>.yaml`:

```yaml
- term: Strike price
  aka: [strike, exercise price]
  def: >-
    The price at which the holder of an option may buy (call) or sell (put) the underlying.
  lesson: core-01-calls-and-puts
```

Definitions: one to three sentences, plain, self-contained. `lesson` is the Lesson that teaches it. `aka` holds alternative names (each must be unique across the whole glossary). If you genuinely need a term that is not in the plan, add it to your Module's line in `docs/glossary-plan.yaml` and define it.

### Links between Lessons

`[the long put](#core-03-long-put)`. Link to whole Modules with `#core-05`. Only link to Lesson ids that exist (your own); for other Modules link to the Module id.

### Embedding Tools

A ` ```tool <name> ` block holds a JavaScript object literal (evaluated with the same scope as `calc`, so you can use variables). Keep configs small; omitted fields have sensible defaults.

````markdown
```tool position-builder
{ title: 'Long the December 105 call', legs: [{ kind: 'call', qty: 1, strike: 105, dte: 30, iv: 0.30 }] }
```
````

| Tool | Config |
|---|---|
| `position-builder` | `title`, `legs` (payoff legs; `premium` optional: if omitted it is priced with Black-Scholes at `spot`, the leg's `dte` and `iv` (default: the smile IV)), `spot` (default 100), `underlying` (`'ACME'`/`'HBR'`), `editable` (default true: Learner can edit legs and load presets), `daysPassed` (initial slider value), `ivShift` (initial, in decimals), `range` `[lo, hi]` for the chart's x-axis, `showToday` (default true: also draw P&L before expiry) |
| `pricer` | `S`, `K`, `dte`, `iv`, `r`, `q`, `type` — initial values; all are sliders |
| `greeks-explorer` | `greek` (`'delta'`, `'gamma'`, `'theta'`, `'vega'`, `'price'`, and for Advanced `'vanna'`, `'volga'`, `'charm'`), `type`, `K`, `iv`, `dtes` (array, up to 3), `x` (`'spot'` to plot against the underlying price, `'dte'` to plot against days left for ITM/ATM/OTM strikes) |
| `chain` | `underlying` (`'ACME'`/`'HBR'`), `dte` (one of the listed expirations), `view` (`'quote'` or `'greeks'`), `highlight` `[{strike, type}]` |
| `hedge-sim` | `K`, `dte`, `iv`, `realized`, `hedge` (`'none'`,`'weekly'`,`'daily'`,`'intraday'`), `side` (`'long'`/`'short'`), `seed` |
| `vol-surface` | `underlying`, `view` (`'smile'`, `'term'`, `'svi'`) |
| `varswap` | `dte`, `strikeStep`, `skew` |

### Figures

A Figure is a static diagram placed right after the paragraph whose idea it shows (see `Figure` in CONTEXT.md). Add one after each paragraph that explains a mechanism, a number, a comparison or a relationship (who owes what to whom, what happens when an event occurs), typically 5 to 8 per Lesson; transitional paragraphs, lists that restate a table, and Quiz text get none. Every Figure must say something its paragraph cannot say as quickly in words. `content/core/03-payoffs` is the reference Module.

**Where Figures are required** (no one should have to ask for these):

- every relationship between parties (who pays, who owns a right, who owes an obligation, who gets assigned): an `exchange` Figure with each party's role written in its box (`leftSub`, `rightSub`) and the outcome worked out underneath (`foot`);
- every Worked Example: its outcomes marked as labelled dots on the chart (prices, P&L, break-evens, worst cases);
- every comparison of an option position with the stock alternative (long call vs buying shares, long put vs selling short, covered call vs shares…): both lines on one chart, labelled points where they differ, and a range tight enough that the smaller line is not squashed flat;
- every table of positions or alternatives: `payoffs` small multiples or a `compare` chart;
- every process or sequence (exercise, assignment, settlement, order routing, rolling): a `flow` with a `sub` line on each step, or an `exchange`;
- every rule with dates or deadlines: a `timeline`.

**The detail standard.** A Figure must explain its point on its own, without the paragraph: name every party, put the amount on every arrow, label every number the paragraph uses, and state the result (who gains or loses how much). Its caption says, in plain words, what each line or box is ("Blue is your profit or loss on one December 105 call; dashed black is 100 shares"), then the point with the key numbers. Prefer one detailed Figure over two thin ones. Labels must not sit on lines; set `below`/`anchor` on dots and check a screenshot.

A ` ```figure <kind> ` block holds a JavaScript object literal evaluated in the `calc` scope, like a Tool block. Every Figure needs:

- `caption`: one or two sentences that state what the picture shows, with its key numbers (use a template literal: `` caption: `Below $80 the call stops losing ${usd(cost)}.` ``);
- `alt`: a plain description for screen readers.

The build refuses a Figure without either, and a Figure placed directly before a Tool (the Tool is already the picture) unless you set `withTool: true` because the Figure shows something the Tool cannot. Never type a computed number into a Figure; compute it in `calc`.

| Kind | Use it for | Config |
|---|---|---|
| `payoff` | P&L of a position across prices | `legs` (as for the position builder), `range: [lo, hi]`, optional `today: true` or a number of days passed (adds the before-expiration curve), `spot` (or `false`), `marks: [{x, label}]`, `dots: [{x, y, label, tone}]`, `underlying` |
| `line` | anything plotted against price, time or strike | `x: {min, max, fmt, label}`, `y: {fmt, label, zero}`, `series: [{name, tone, dash, points: [[x, y]…]}]` (up to 4), `marks`, `dots` |
| `ladder` | where prices sit on one line (spot, strikes, break-evens) and the zones between them | `min`, `max`, `fmt`, `points: [{x, label, tone, hideValue}]`, `zones: [{from, to, label, tone}]` |
| `stack` | a whole split into parts (intrinsic and extrinsic, cost components, probabilities) | `bars: [{label, parts: [{label, value, tone}], total}]`, `fmt`, `showTotal: false` to hide the total |
| `timeline` | dates and events | `start`, `end` (ISO dates), `events: [{date, label, tone}]`, `spans: [{from, to, label}]` |
| `flow` | a process or a chain of cause and effect | `steps: [{label, sub, tone}]`, `perRow`, `edges` (labels between steps); `branches: [{label, sub, tone, edge}]` makes the last step fork into stacked outcomes (e.g. in the money → exercised / out of the money → expires) |
| `compare` | a few alternatives side by side (signed values allowed) | `series: [{name, tone}]`, `groups: [{label, values: […]}]`, `fmt`, `axisFmt` |
| `exchange` | who gives what to whom: two parties and the cash, shares or options that pass between them, stage by stage | `left`, `right` (party names), `leftSub`, `rightSub` (lines written in each party's box, e.g. `['long', 'owns the right']`), `rows: [{label, tone, stages: [{title, flows: [{dir: 'right'\|'left', label, kind: 'cash'\|'shares'\|'option'\|'other'}], foot: [lines], footTone}]}]`, `repeatTitles`, `boxWidth`. Use one stage per row when flow labels are long; `foot` lines state each side's result |
| `payoffs` | small multiples: several positions side by side, each with its own mini payoff and key facts | `panels: [{title, tone, legs, range, notes: [lines], openTop, openBottom}]`, `cols` (default 2); extremes are labelled automatically, with "at $X" when read at the edge of the range |

The build warns when a series spans under 6% of a chart's y-axis next to a larger one (it reads as flat, often as zero): narrow the range, label its level with a dot, or chart it separately. If flatness is the point (a hedged P&L, an at-the-money delta), set `flat: true` on that series.

Dots accept `dx`/`dy` pixel nudges when a label must move off a line. Formats (`fmt`, `axisFmt`, `x.fmt`, `y.fmt`): `usd`, `usd0`, `usd3`, `signed`, `strike`, `pct`, `pct1`, `num`, `num0`, `int`, `days`, `index`. Tones: `call` (always calls), `put` (always puts), `accent`, `gain`, `loss`, `ink`, `muted`, `s3`, `s4`, `warn`; ladder zones also accept `neutral` (grey). Use `gain`/`loss` only for profit and loss, never as a series colour.

### Quiz

At the end of every Lesson. 3–5 questions; 3–4 choices each; `answer` is the 0-based index of the right choice. Every explanation says why the right answer is right *and* why the tempting wrong answer is wrong. Prefer questions that make the Learner compute or decide, not recall a definition. Use `{{ }}` for numbers. **Always write text fields as YAML block scalars (`>-`)** so that `[[links]]`, colons and backslashes are safe.

````markdown
```quiz
- q: >-
    You buy one ACME December 105 call for {{ usd(prem) }}. What is your break-even at expiration?
  choices:
    - >-
      {{ usd(105) }}
    - >-
      {{ usd(105 + prem) }}
    - >-
      {{ usd(100 + prem) }}
  answer: 1
  explain: >-
    You need the stock above the strike by the premium you paid…
```
````

### Scenario Exercise

The last file in each Module. A realistic situation with 2–4 sequential decisions; each choice has a `grade` (`best` — exactly one per step, `acceptable`, `poor`) and `feedback` explaining the consequence with numbers. A `wrap` debrief ties it back to the Module. Put a Tool before or after the block if it helps.

````markdown
---
title: The covered call that went too well
summary: Decide what to do when the stock rallies through your short call before expiration.
kind: scenario
---

Short intro paragraph (optional).

```scenario
setup: >-
  You own 300 ACME shares…
steps:
  - prompt: >-
      ACME is at {{ usd(112) }} with 9 days left…
    choices:
      - text: >-
          Buy back the calls
        grade: acceptable
        feedback: >-
          …
      - text: >-
          …
        grade: best
        feedback: >-
          …
wrap: >-
  What this shows…
```
````

## The Advanced Track

Advanced Lessons follow everything above, plus:

- **Builds on.** Every Advanced Lesson lists what it assumes in its front matter: `builds_on: [core-05-gamma, advanced-01-ito]` (Lesson or Module ids). The page shows them as links above the Lesson. Nothing is locked.
- **Derivations are complete and inline** (`:::derivation`), with every algebraic step shown and each new symbol defined at first use. State assumptions before using them. After a Derivation, check it numerically in a Worked Example against the library (e.g. a formula against `bs.price`, a tree against Black-Scholes).
- **Length.** Up to about 2,500 words of body text where a Derivation needs it; split a Lesson rather than exceed that. Advanced Modules may have up to 7 Lessons plus the Scenario Exercise.
- **Stated results.** Where a result is quoted rather than derived (a theorem, a published formula), say so in the sentence that uses it and name its source.
- **Notation.** \( S \) spot, \( K \) strike, \( T \) years to expiry, \( r \) rate, \( q \) dividend yield, \( \sigma \) volatility, \( N(\cdot) \) standard normal CDF, \( n(\cdot) \) its density, \( W_t \) Brownian motion, \( d_1, d_2 \) as in Black-Scholes. Use the same symbols as the Core Track's Black-Scholes Lesson (#core-04).
- **Figures from the start**, at the density above. Derivation-heavy Lessons especially need them: paths, trees, distributions, surfaces, P&L decompositions.
- **Scenario Exercises** are practitioner situations (a desk, a book of positions, a risk limit), still with graded choices.
- Extra library in scope for Advanced: `normal.pdf`, `normal.cdf`, `normal.inv`, `statistics.*` (`mean`, `variance`, `stdev`, `logReturns`, `annualizedVol`, `realizedVolZeroMean`, `histogram`, `percentile`, `lognormalPdf`), `sim.brownianPath`, `sim.randomWalk`, `sim.gbmTerminals`, `sim.gbmPath`, `sim.deltaHedge`, `bs.moreGreeks` (zomma, color, veta, ultima), `bs.pnlExplain(o, {dS, dSigma, days})`, `binomial.exerciseBoundary`, `binomial.replicateOneStep`, `surface.fitSVI`, `surface.nelderMead`, `surface.sviW`, `surface.sviVol`, `surface.sviDensityCheck`, `surface.calendarCheck`, `varswap.fairVariance`. Read `src/lib/*.js` for signatures. If a Lesson needs a calculation the library lacks, write it in the `calc` block and say in your report what you added, so it can be moved into the tested library.

## Checking your work

```bash
npm run build -- --only core-03
```

builds just that Module, checks every `{{ }}`, quiz, scenario, callout, glossary link and Lesson link, and lists all problems. A full `npm run build` must also pass before a Module is done. Reread the rendered numbers in `dist/content/<module-id>.json` and check that the sentences around them are true (a break-even should sit between the right numbers, a "small" loss should actually be small, and so on).
