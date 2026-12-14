# Options Course

An interactive course, published as a Claude artifact, that takes someone who has traded stocks to a practitioner's command of US-listed equity, ETF and index options.

## Language

### People

**Learner**:
The person taking the course; assumed to have bought and sold stocks through a broker but never traded an option.
_Avoid_: User, student, reader, trader

### Course structure

**Course**:
The whole artifact: every Track, Module, Lesson and Tool together.
_Avoid_: Guide, tutorial, site

**Track**:
An ordered path through Modules aimed at one level of mastery. There are exactly two: Core and Advanced.
_Avoid_: Level, tier, section

**Core Track**:
The Track that takes a Learner from no options knowledge to trading and managing positions on their own.
_Avoid_: Basics, beginner track

**Advanced Track**:
The Track covering practitioner material: pricing derivations, volatility surfaces, hedging, volatility and correlation trading, and portfolio risk. It requires the Core Track.
_Avoid_: Expert track, pro track

**Module**:
A group of Lessons covering one topic area, such as "The Greeks" or "Volatility".
_Avoid_: Chapter, unit

**Lesson**:
The smallest navigable piece of teaching; one idea, finished in one sitting.
_Avoid_: Page, article, step

**Glossary**:
The searchable list of options terms available from every Lesson; it is the Course's reference mode.
_Avoid_: Dictionary, index

### Teaching material

**Fictional Underlying**:
The made-up stock or index that all Worked Examples use, with fixed, hand-chosen prices, so no example depends on live market data.
_Avoid_: Sample stock, demo ticker, real ticker

**Fictional Index**:
The made-up cash-settled index (the Harbor 100, HBR) used for index-option and dispersion examples. Its components are also fictional.
_Avoid_: Sample index, using SPX for the numbers

**Rule Note**:
A dated statement ("as of 2026") of a regulatory, exchange or tax rule. Rule Notes are the only part of the Course that can go out of date.
_Avoid_: Disclaimer, footnote

**Worked Example**:
A fixed, step-by-step calculation on the Fictional Underlying whose numbers never change.
_Avoid_: Sample, demo, case study

**Derivation**:
A complete mathematical proof of a result, written inline in the Lesson text rather than hidden or summarized.
_Avoid_: Proof sketch, math box

**Tool**:
An interactive calculator or visualizer built into the Course (for example the position builder or the Black-Scholes pricer), embedded in Lessons and also available on its own.
_Avoid_: Widget, calculator, simulator (as a general term)

**Figure**:
A static diagram placed after the paragraph whose idea it shows: a mechanism, a number, a comparison, or a relationship such as who owes what to whom. It explains its point on its own: parties named, amounts on every arrow, outcomes labelled. Any numbers in it come from the same computations as the text, and it always carries a caption and alt text. A Figure is read; a Tool is used.
_Avoid_: Image, picture, chart (as a general term), illustration

**Quiz**:
The 3–5 questions at the end of a Lesson, each with its answer explained.
_Avoid_: Test, check, exercise

**Scenario Exercise**:
A realistic trading situation at the end of a Module in which the Learner decides what to do with a position.
_Avoid_: Case study, quiz, challenge

**Progress**:
The record of which Lessons a Learner has completed, their Quiz and Scenario answers, and their Trading Floor results. It is saved to the Learner's own Claude account, private to them, and never to browser storage.
_Avoid_: Score, account, profile

### Practice

**Trading Floor**:
The Course's simulated market, where the Learner trades the Fictional Underlying's options through time and lives with the consequences. It holds the Missions and, once the Core Missions are done, the Sandbox.
_Avoid_: Game, simulator (as a name), paper trading

**Mission**:
One graded situation on the Trading Floor: a starting position or cash, a goal, a risk limit and a time span, tied to the Module it practises.
_Avoid_: Level, challenge, quest, Scenario Exercise (those are fixed choices inside a Lesson)

**Sandbox**:
The open-ended Trading Floor with no goal or grade, unlocked after the Core Missions.
_Avoid_: Free play, open market

**Market Path**:
One simulated history of the Fictional Underlying over a Mission's time span, including its events (gaps, earnings, ex-dividend dates, volatility shifts). The same seed always produces the same path.
_Avoid_: Run, simulation, scenario

**Decision Score**:
A Mission's grade, based on how the Learner traded (prices paid against fair value, risk taken against the limit, sizing) rather than on how the one Market Path happened to turn out.
_Avoid_: P&L score, points

**Replay**:
Playing the Learner's own decisions forward across many Market Paths after a Mission, to show the range of outcomes those decisions produced.
_Avoid_: Backtest, Monte Carlo (as the Learner-facing name)

**Drill**:
A fast, timed question with one right answer (price this option, find this break-even, spot the arbitrage), repeated until the mechanic is automatic. Drills missed come back more often.
_Avoid_: Quiz (Quizzes belong to Lessons), flashcard

**Slap**:
The game stopping play the moment the Learner makes a known mistake, naming it with its dollar cost and the Lesson that teaches it. Each Slap also lowers the Decision Score.
_Avoid_: Warning, hint, penalty (as the Learner-facing name)

**Bankroll**:
The Learner's career money on the Trading Floor. Every Mission's result on its Market Path is added to it, and it decides demotion and restart.
_Avoid_: Balance, account (an account is the cash and positions inside one Mission)

**Rank**:
The Learner's level on the career ladder, from Retail trader to Head of volatility. Higher Ranks unlock harsher Market Regimes, bigger Missions and new modes; losing 25% of the Bankroll since reaching a Rank drops the Learner one Rank.
_Avoid_: Level, tier

**Streak**:
Consecutive Missions with a Decision Score of 80 or more. It multiplies the Rank points earned; one blow-up resets it.
_Avoid_: Combo

**Blow-up**:
A Mission that scores under 40, breaches its risk limit, or loses more than 10% of the Bankroll.
_Avoid_: Fail, loss (a losing Mission is not necessarily a Blow-up)

**Generated Mission**:
A Mission built by the game from a template and a seed, rather than one of the fixed twelve. Graded the same way, with no hints.
_Avoid_: Random level, procedural Mission

**Daily Challenge**:
One Generated Mission per calendar day (UTC), the same for every Learner. Only the first attempt each day counts toward the record.
_Avoid_: Daily, puzzle of the day

**Market Regime**:
The statistical character of a Market Path: calm, clustered volatility, fat-tailed crashes, steepening skew, thinning liquidity. Harsher regimes unlock with Rank.
_Avoid_: Difficulty, mode

**Edge Hunt**:
A Mission whose market contains a real, findable mispricing. Graded on spotting it, choosing the structure that captures it, and sizing to survive the noise.
_Avoid_: Arbitrage Mission (the edge is statistical, not riskless)

**Edge Record**:
The Learner's record across all Missions: the expected value of their decisions, the results they actually got, and a verdict on whether the edge is statistically real or luck.
_Avoid_: Stats, leaderboard

**Live Crisis**:
A stretch of a Mission that switches without warning to real time (a crash, a halt, a volatility spike), giving the Learner seconds to act before the market decides for them.
_Avoid_: Event, timed mode

**Hell Week**:
Five Missions played back to back on one Bankroll, with no hints and the harshest Market Regime, ending early if the Learner loses 25%.
_Avoid_: Gauntlet, marathon

### Scope

**In-scope Instrument**:
A US-listed equity option, ETF option, or cash-settled index option (such as SPX). Futures options, FX options and non-US listings are out of scope.
_Avoid_: Derivative (too broad), contract (ambiguous)

**Exotic Option**:
An over-the-counter option with a non-standard payoff (barrier, Asian, digital and so on). Taught for understanding in one closing Module, never as something the Learner trades.
_Avoid_: Structured product, OTC option

**Jurisdiction**:
The United States. All regulatory, margin, account-approval and tax material assumes US rules and is not tax advice.
