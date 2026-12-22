# Hull vs Tottenham

> **About this example.** Every number below is real output of `python analyse.py "Hull vs Tottenham" --asof 2026-12-14` on real football-data.co.uk data, with models rebuilt using only data before kickoff. The build sandbox had no Anthropic API key, so the AI-written parts (verdict, trends, why the models differ, injuries, AI risks) were written by Claude during the build. They follow the same rules and schema as `ai.py` and are based on real pre-match previews found by web search. On your machine, these parts come from the API. The same report without them is in `EXAMPLE_Hull_vs_Tottenham_2026-12-14_models-only.md`.


**Premier League** · Mon 14 Dec 2026, 20:00 · generated 18 Dec 2026 08:09

Data up to 13 Dec 2026 · Odds: football-data.co.uk (pre-match odds for this historical match)

> **Retrospective (as-of) analysis** - models rebuilt using only data before kickoff.

## 1. Quick verdict

The models make Hull a 28% home chance against a no-vig market of 21%, but the gap is about Tottenham, not Hull: Dixon-Coles still ranks Spurs only 11th in attack and 14th in defence because its one-year memory carries their two weak seasons (1.00 and 1.08 pts/game), while their last-10 process (15.7-10.1 shots, 5.0-3.0 on target) is what the market is pricing. Hull's results run well ahead of their process - out-shot 10.9 to 15.5 per game - and previews listed six absentees, three of them central midfielders. The +15.6% 'edge' on Hull is exactly the disagreement that has lost to the closing line in EPL (CLV -3.4% over 116 backtest bets). Pass.

**Action:** PASS - the only flagged prices (Hull win, Hull +0.75) are blocked by the track record, and the team news cuts against Hull.

## 2. Last 10 games

_Shots / SoT / corners shown as for-against._

### Hull (home) - W3 D4 L3 · goals 14-12 · 1.30 pts/game

| Date | Comp | H/A | Opponent | Result | Shots | SoT | Corners |
|---|---|---|---|---|---|---|---|
| 05 Dec | EPL | A | Bournemouth | **W** 2-0 | 6-24 | 4-8 | 2-13 |
| 02 Dec | EPL | H | Nott'm Forest | **D** 1-1 | 17-12 | 6-4 | 8-2 |
| 29 Nov | EPL | A | Crystal Palace | **W** 3-2 | 11-9 | 5-4 | 5-5 |
| 22 Nov | EPL | H | Brighton | **W** 2-0 | 11-15 | 5-8 | 3-4 |
| 07 Nov | EPL | A | Arsenal | **L** 0-1 | 7-21 | 2-10 | 4-7 |
| 31 Oct | EPL | H | Ipswich | **D** 2-2 | 9-15 | 3-3 | 6-3 |
| 25 Oct | EPL | H | Brentford | **D** 1-1 | 12-14 | 2-6 | 5-6 |
| 17 Oct | EPL | A | Fulham | **L** 0-1 | 5-18 | 0-6 | 2-10 |
| 11 Oct | EPL | H | Everton | **D** 2-2 | 9-15 | 5-7 | 7-6 |
| 19 Sep | EPL | A | Newcastle | **L** 1-2 | 22-12 | 4-5 | 7-4 |
| **Avg** |  |  |  | 1.4-1.2 | 10.9-15.5 | 3.6-6.1 | 4.9-6.0 |

**Last 5 home games:** W1 D4 L0, goals 8-6, 1.40 pts/game

### Tottenham (away) - W5 D3 L2 · goals 16-8 · 1.80 pts/game

| Date | Comp | H/A | Opponent | Result | Shots | SoT | Corners |
|---|---|---|---|---|---|---|---|
| 06 Dec | EPL | H | Arsenal | **D** 1-1 | 13-10 | 4-4 | 3-3 |
| 03 Dec | EPL | H | Fulham | **D** 1-1 | 12-9 | 1-2 | 5-1 |
| 29 Nov | EPL | A | Sunderland | **W** 2-0 | 10-7 | 4-1 | 5-1 |
| 21 Nov | EPL | H | Ipswich | **W** 2-0 | 18-11 | 9-3 | 8-6 |
| 07 Nov | EPL | A | Leeds | **L** 0-1 | 7-16 | 4-4 | 4-6 |
| 31 Oct | EPL | H | Crystal Palace | **W** 2-0 | 34-2 | 9-1 | 19-0 |
| 24 Oct | EPL | A | Chelsea | **W** 2-0 | 15-7 | 4-4 | 6-4 |
| 19 Oct | EPL | H | Coventry | **W** 3-1 | 16-12 | 5-1 | 4-4 |
| 10 Oct | EPL | A | Man United | **D** 1-1 | 12-12 | 3-4 | 4-4 |
| 19 Sep | EPL | H | Aston Villa | **L** 2-3 | 20-15 | 7-6 | 11-1 |
| **Avg** |  |  |  | 1.6-0.8 | 15.7-10.1 | 5.0-3.0 | 6.9-3.0 |

**Last 5 away games:** W2 D2 L1, goals 5-2, 1.60 pts/game

## 3. Key trends & mismatches

- Hull's results outrun their process: 3.6 shots on target per game for, 6.1 against over the last 10, yet W3 D4 L3. That gap usually closes.
- Tottenham's last 10 (15.7-10.1 shots, 5.0-3.0 on target, 1.6-0.8 goals) look like a top-six side; the Dixon-Coles rating lags because of 2024-26.
- Hull unbeaten in 5 at home but four of them draws (W1 D4); Tottenham W2 D2 L1 in their last 5 away.
- No meeting in the five-season data window; previews cite Tottenham winning the last four - too old to matter.

**Per-game averages, last 10**

|  | Hull | Tottenham |
|---|---|---|
| Goals for / against | 1.40 / 1.20 | 1.60 / 0.80 |
| xG for / against | – / – | – / – |
| Goals minus xG (finishing luck) | – | – |
| Shots for / against | 10.9 / 15.5 | 15.7 / 10.1 |
| On target for / against | 3.6 / 6.1 | 5.0 / 3.0 |
| Corners for / against | 4.9 / 6.0 | 6.9 / 3.0 |
| Elo rating | 1532 | 1614 |

**Dixon-Coles ratings:** Hull: attack -0.06 (#19), defence +0.06 (#18) among 20 EPL teams · Tottenham: attack +0.24 (#11), defence +0.20 (#14) among 20 EPL teams

**Head-to-head:** no meetings in the data window.

## 4. Injuries & lineup notes

**Hull**
- Previews listed Tim Iroegbunam, Matt Targett, Elliot Matazo, Hidemasa Morita and Elliot Stroud as out, plus Joe Gelhardt (muscle) - one preview, not confirmed elsewhere.
- Oli McBurnie back from suspension; Lewie Coyle in for Brooke Norton-Cuffy; Mohamed-Ali Cho to the bench.

**Tottenham**
- Decision on Mathys Tel left until close to kickoff. No confirmed absences found.

**Lineups:** Hull reported with two changes (McBurnie, Coyle). Tottenham's confirmed XI was not found in the research.

**Impact vs the models:** Hull's absences are mostly central-midfield depth (Morita, Matazo, Iroegbunam): a small negative the models cannot see, on the side the models already like more than the market. Nothing found supports the higher Hull price.

## 5. Model probabilities

| Market | Dixon-Coles | XGBoost | Blend | Market (no-vig) | DC vs XGB |
|---|---|---|---|---|---|
| Hull win | 28.9% | 27.7% | 27.9% | 20.8% | agree |
| Draw | 27.0% | 24.6% | 25.0% | 25.4% | agree |
| Tottenham win | 44.2% | 47.7% | 47.1% | 53.8% | agree |
| Over 2.5 | 48.3% | 54.5% | 52.3% | 49.9% | agree |
| Under 2.5 | 51.7% | 45.5% | 47.7% | 50.1% |  |
| BTTS yes | 52.8% | 54.1% | 53.6% | – | agree |
| BTTS no | 47.2% | 45.9% | 46.4% | – |  |

Blend weights (Dixon-Coles share): 1X2 15% · O/U 35% · BTTS 40% (from backtest).

**Dixon-Coles expected goals:** Hull 1.14 - 1.47 Tottenham (rho -0.041) · clean sheet Hull 23%, Tottenham 32%

**Most likely scores (blend):** 1-1 12.3%, 0-1 9.8%, 1-2 9.4%, 0-2 8.1%, 1-0 7.0%

**Goal lines (blend):** O0.5 93% · O1.5 76% · O2.5 51% · O3.5 29% · O4.5 14%

**Fair Asian handicap odds (blend, home line):** -0.5 @ 3.67 · -0.25 @ 3.20 · +0 @ 2.72 · +0.25 @ 2.17 · +0.5 @ 1.88 · +1 @ 1.46

**Why the models differ:** They agree on 1X2 within 4 points. On goals they differ: XGBoost has over 2.5 at 54.5% vs Dixon-Coles 48.3%, because XGBoost reads Tottenham's shot volume and Hull's 15.5 shots conceded per game, while Dixon-Coles sees two attacks rated 11th and 19th. The market (49.9%) sits between them.

## 6. Odds & value assessment

| Selection | Best odds (book) | Market | Blend | Bet prob* | Edge | Stake |  |
|---|---|---|---|---|---|---|---|
| Hull win | 4.75 (best of market) | 20.8% | 27.9% | 24.3% | +15.6% | – | blocked: backtest CLV -3.4% on 116 bets |
| Draw | 3.80 (best of market) | 25.4% | 25.0% | 25.2% | -4.4% | – |  |
| Tottenham win | 1.78 (best of market) | 53.8% | 47.1% | 50.5% | -10.1% | – |  |
| Over 2.5 | 1.91 (best of market) | 49.9% | 52.3% | 51.1% | -2.4% | – |  |
| Under 2.5 | 1.91 (best of market) | 50.1% | 47.7% | 48.9% | -6.6% | – |  |
| Hull +0.75 | 1.88 (best of market) | 51.5% | 59.9% | 55.7% | +4.7% | – | blocked: backtest CLV -3.2% on 60 bets |
| Tottenham -0.75 | 1.98 (best of market) | 48.5% | 40.1% | 44.3% | -12.3% | – |  |

_*Bet prob = 50% blend + 50% no-vig market. VALUE = edge >= 4% after that shrink, both models above the market, odds <= 5.0, and the rule not losing to the closing line in this competition/market in the backtest. Stake = 25% Kelly, max 2% of bankroll._

## 7. Recommended markets

**No bet.** Nothing clears the value threshold once the models are shrunk towards the market and checked against their track record (Hull win, Hull +0.75 blocked: the rule has lost to the closing line in this competition/market). Passing is a result, not a failure.

## 8. Risks / reasons to pass

- The biggest number in the report (+15.6% on Hull) is the least trustworthy: in EPL backtests, large model-vs-market gaps were model error more often than market error.
- Team news is single-source and Tottenham's XI was unconfirmed at research time.
- Edge blocked by track record: Hull win, Hull +0.75. In backtest, the value rule in this competition/market lost to the closing line - the model's disagreements here are its own errors.
- Backtest: in Premier League the closing market beat the blend on log-loss. Treat any edge here with suspicion.
- As-of mode: the web research was told to use only pre-kickoff news, but search results can still leak the outcome. The model numbers are leak-free; the AI text is not a clean out-of-sample test.

---

**Post-match (as-of mode):** final score Hull 2-0 Tottenham. Closing no-vig market: 21.1% / 26.2% / 52.7%, over 2.5 48.0%.

**Research sources:** [Hull City vs Tottenham Hotspur - preview (The Football Faith](https://thefootballfaithful.com/hull-city-vs-tottenham-hotspur/) · [Hull vs Tottenham - confirmed teams (101 Great Goals)](https://www.101greatgoals.com/football/premier-league/hull-vs-tottenham-live-teams-line-ups-team-news-where-to-watch-tv-channel-online-stream/) · [Hull vs Tottenham lineups (World Soccer Talk)](https://worldsoccertalk.com/news/hull-vs-tottenham-lineups-for-the-2026-27-premier-league-match/)

**Track record:** walk-forward Aug 2025-Dec 2026, 1876 matches: blend 1X2 log-loss 1.0256 vs closing market 1.0103; value bets at reference odds: 739, ROI -9.1% ±9.3%, CLV -4.39%.

_Models: Dixon-Coles fitted to 14 Dec 2026; XGBoost trained to 2026-12-13. Sources used: football-data.co.uk (results, shots, corners); odds: football-data.co.uk (pre-match odds for this historical match); web research (illustrative, see banner). AI sections written for this example (no API call)._
