# Trading Floor design

Terms are defined in [CONTEXT.md](../CONTEXT.md). Decisions from the design interview:

| Area | Decision |
|---|---|
| Where | A section of the Course (`#floor`), using the same pricing library, Glossary and Progress |
| Shape | Missions first; the Sandbox unlocks after all twelve Core Missions |
| Time | Turn-based (advance a day, to the next event, or to expiration); real time only for the 0DTE Mission |
| Grade | Decision Score with 1–3 stars; P&L shown, not graded ([ADR 0004](adr/0004-missions-graded-on-decisions.md)); Replay over many Market Paths |
| Market | Seeded Market Paths with overnight gaps, earnings (implied vol rises before, drops after), ex-dividend drops and early assignment, volatility regime shifts, the smile, bid-ask spreads and fees, margin, assignment and expiration by the real rules |
| Progress | Separate Missions record saved to the Learner's Claude account (never browser storage); never locked; "recommended after Module N" |
| Screen | Designed for desktop; playable on a phone with stacked panels |
| Hurt | Harsh grading (a risk-limit breach caps the Decision Score at 40, an unintended assignment at 30; stars at 95 / 80 / 60), Slaps in play, and a Bankroll that carries every result forward (down 25% from a Rank's entry level: demoted; down 50% from its peak: career restarts) |
| Hints | Only on the first play of each fixed Mission; replays, Generated Missions and the Daily Challenge give none |
| Hostility | Realistic and harsh, never rigged: every hazard follows the engine's own statistics, so a good decision is good on average |
| Difficulty | Grading and Slaps are harsh from the first trade; harsher Market Regimes unlock with Rank |
| Endless play | Mission generator, Rank ladder, Daily Challenge (one seed per UTC date for everyone; the first attempt of the day counts) |
| Modes | Drills, then Book mode, then Market-making mode |
| Edge | Edge Hunts and an Edge Record (expected value of decisions against realized results, with a verdict on whether the edge is statistically real) |
| Intensity | Live Crises, Hell Week and a Streak multiplier on Rank points; no sound |
| Shares or options | Some Missions are best answered with shares, so the game never rewards reaching for options by reflex |

## Phase 1 (built)

The engine plus Missions 1 (The first call), 3 (The flat fortnight), 5 (Earnings night) and 6 (The dividend trap), with Decision Score and Replay.

## Phase 2

- Harsh grading, Slaps, the Bankroll, Ranks, the Streak multiplier.
- Drills.
- Missions 2, 4, 7, 8, 9, 10, 11 and 12 (12 in real time, on HBR with cash settlement).
- The Mission generator and the Daily Challenge.

## Phase 3

Book mode, the harsh Market Regimes, Edge Hunts, the Edge Record, Live Crises and Hell Week.

## Phase 4

Market-making mode and the Sandbox.

## Engine rules

- **Prices.** The Fictional Underlying starts from the Course's facts (ACME $100, 30% at-the-money vol, 4% rate). Options are priced with Black-Scholes on the stock minus the present value of dividends still to come before expiry (the escrowed-dividend model), so the real $0.50 drop on the ex-date and the option prices agree. Implied vol follows the Course smile scaled to the current vol level, plus the earnings event variance for expirations after a report that has not happened yet. American options never trade below intrinsic value.
- **Quotes.** The same spread rule as the chain Tool. Market orders fill at the ask (buy) or bid (sell). A limit order fills at once if it crosses; otherwise it rests and fills on a later step if the quote moves through it.
- **Costs.** $0.65 commission plus $0.05 in fees per contract, the assumptions used in Accounts and orders.
- **Margin.** Long options paid in full; short options by the uncovered-option formula, covered by stock or by a long option of the same type (spread requirement = width); a short put is cash-secured when cash covers the strike.
- **Events.** Ex-dividend: the stock opens lower by the dividend; deep in-the-money short calls are assigned the night before when the dividend exceeds the call's remaining time value after the ex-date. Expiration: options $0.01 or more in the money are exercised or assigned; the rest expire.
