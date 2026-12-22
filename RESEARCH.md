# Research protocol

First committed on 21 Dec 2026, before any test below was run under these rules.
Hypotheses here are frozen. Changing a test after its results are seen makes it worthless.
That includes thresholds, settings, data windows and which numbers count.
Changes are made as new commits, never by rewriting history.

## Data split

| Period | Role | Allowed use |
|---|---|---|
| Everything before **22 Dec 2026** | Development | Exploration, model building, walk-forward tests |
| **22 Dec 2026 onward** | Holdout | Forward paper-trading only. Not used to fit, tune or choose anything. |

Nothing is tuned after a hypothesis is frozen.

## Rules for future hypotheses

Amended 21 Dec 2026. These rules apply to hypotheses registered from now on. They do **not** apply to H-M.

1. **Primary development test:** 1X2 log-loss on all matches (walk-forward), your 3 leagues pooled.
2. **CLV is confirmation:** mean CLV not negative in all 3 leagues (EPL, Championship and La Liga each ≥ 0), minimum 100 bets pooled.
3. **Anything that passes development** is frozen and paper-traded from the holdout period.

## H-M: the early price has errors our features can see (`market_error.py`)

### Status: REJECTED on development data

**When it ran:** once, on 21 Dec 2026 at 12:39. Output is `reports/market_error_2026-12-21.md`.

**Timing:** that run came before this file was first committed (21 Dec 2026, 18:22, `46dcc76`).

**Settings:** the run used the same settings a re-run would use. `market_error.py` has not changed since it was committed in `f7b4946`, and the report's text and pass rule match that code.

**Decision:** the verdict is accepted without a re-run. There is no forward test.

**Headline numbers, market-average test.** Your 3 leagues, 2 Aug 2024 – 16 Dec 2026, 3,188 matches.

| | Result |
|---|---|
| 1X2 log-loss | "features" 1.0032 · "price" control 1.0028 · early price 1.0029 · close 1.0005 |
| "features" vs early price | +0.0003 ± 0.0016 (worse) |
| "features" bets | 112 bets · mean CLV **−3.59% ± 0.86%** · ROI +0.9% ± 28.6% |
| Per league | EPL 38 bets, CLV −3.06% · Championship 44, −4.81% · La Liga 30, −2.48% |

**Pinnacle test, for reference.** 2 Aug 2024 – 14 Jan 2026, 1,970 matches. "features" log-loss 0.9932 vs early price 0.9939. 169 bets, CLV −3.00% ± 0.80%.

`market_error.py`'s own verdict was REJECTED for both tests.

**Against the criteria below:**
- a) fails: "features" is worse than both the early price and the "price" control.
- b) fails: CLV −3.59% on 112 bets.
- c) fails: CLV is negative in all 3 leagues.

### Original registration (unchanged)

**Test:** the market-average test in `market_error.py` (`SOURCES["average"]`), judged out of sample.
"Out of sample" means the walk-forward predictions: each 28-day fold is trained only on earlier matches.

**Terms, as `market_error.py` computes them:**
- **"features"**: the early price plus our features, predicting the result (`VARIANTS["features"]`).
- **"price" control**: the early price alone, predicting the result (`VARIANTS["price"]`).
- **Early price alone**: the de-vigged market-average early price. That is the model with zero trees.
- **Bets**: placed at the early price with the live thresholds (`MIN_EDGE`, `MAX_ODDS`).
- **CLV**: early odds × no-vig market-average close − 1.
- **95% CI**: clustered by match date (`_mean_ci`).

**PASS only if ALL of these hold:**

a) The "features" variant's 1X2 log-loss beats both the "price" control and the early price alone, each by **≥ 0.002**.

b) The mean CLV of its bets is **> +1.0%** on **≥ 200 bets**, and the 95% CI lower bound is **> 0**.

c) It holds in **at least 2 of the 3 leagues** (EPL, Championship, La Liga), not just pooled.

**FAIL** = any one of a), b) or c) misses.

No re-running with tweaked settings after seeing results.

`market_error.py` prints its own verdict line, which uses `GATE_MIN_BETS` and other thresholds. That line is not this test; a)–c) are.

## H-B: football-data.co.uk xG (HxG/AxG) improves the blend

### Status: FAIL

**Run:** once, on 21 Dec 2026 at 18:55, with `hb_xg.py` as committed in `3933878`, after these settings were committed in `4349e65`.

**Report:** `research/H-B_xg_2026-12-21.md`, with per-match predictions in the CSV next to it.

| Condition | Needed | Result |
|---|---|---|
| Improvement | ≥ 0.003 | +0.0002 (blend 1.0266 without xG, 1.0264 with) |
| Share of the gap to the close | ≥ 1/3 of 0.0194 = 0.0065 | 1% |
| Paired bootstrap 90% CI | lower bound > 0 | −0.0027 to +0.0030 |

**Per league:** EPL −0.0011, Championship −0.0009, La Liga +0.0032.

**CLV, information only:** 69 bets at −2.09% without xG, 70 bets at −2.54% with xG.

The verdict stands. There is no re-run and no tuning.

### Registration

**Registration:** first registered 21 Dec 2026 (`ef44b00`).

**Decisions (21 Dec 2026, before running):** recorded below. They replace the draft's training rows, scored window and verdict rule. Every setting is fixed before the run, and nothing is tuned after the results.

**Change tested:** add rolling HxG/AxG features to XGBoost only. Dixon-Coles is unchanged.

**Verdict, on 1X2 log-loss only.** LL = mean 1X2 log-loss over the scored matches.
- improvement = LL(blend without xG) − LL(blend with xG)
- gap = LL(blend without xG) − LL(no-vig market-average close)

| Verdict | Condition |
|---|---|
| **PASS** | improvement ≥ 0.003 **and** improvement ≥ gap / 3 **and** the paired-bootstrap 90% CI lower bound of the improvement > 0 |
| **WEAK PASS** | The first two conditions hold, but the CI lower bound is ≤ 0. Goes to a forward paper test only. |
| **FAIL** | Anything else |

**Also reported:**
- CLV, for information only. There are too few bets in this window; CLV is judged in the forward paper test.
- The log-loss difference per league.

**Fixed settings:**

| Setting | Value |
|---|---|
| Season start | 31 Jul 2026: the first 2026/27 match in the 12 main leagues |
| Burn-in | Until 11 Sep 2026 (6 weeks). Not scored. |
| Scored matches | EPL, Championship and La Liga, 11 Sep – 16 Dec 2026. That is 424 matches (EPL 120, Championship 183, La Liga 121): all development data before the 22 Dec holdout. |
| Refit dates | 11 Sep, 25 Sep, 9 Oct, 23 Oct, 6 Nov, 20 Nov, 4 Dec. Each refit predicts the next 14 days, using only matches before its date. |
| XGBoost training rows | Full history: all completed matches before the refit date, after the 150-day burn-in at the start of the data. These are the rows the live XGBoost uses (`XGBModels.train`). Both variants get the same rows. |
| Base features | The current 39 `FEATURES`, built from the full match history |
| xG features (with-xG only) | 8 more columns. For each team: mean xG for and mean xG against over its last 5 and its last 10 previous games that have HxG/AxG, with at least 3 values. xG for = HxG when at home, AxG when away. No match's own xG is used. Values are missing (NaN) before 2026/27, and whenever a team has fewer than 3 earlier games with xG. |
| XGBoost | `XGB_PARAMS` (seed 42), 1X2 target only. Tree count is set per refit by early stopping on the latest 15% of that refit's training rows (max 3000, patience 150). Then refit on all of those rows with 1.1× the trees, as `XGBModels.train` does. |
| Dixon-Coles | Unchanged. Refit at each refit date on all earlier matches, as in `backtest.py`. |
| Blend | 1X2 probabilities = 0.15 × Dixon-Coles + 0.85 × XGBoost, for both variants (`models/blend.json`, 21 Dec 2026 backtest) |
| Market reference | No-vig market-average closing 1X2 price (`AvgCH/AvgCD/AvgCA`). Every scored match has one. |
| Bootstrap | Paired over the scored matches: resample matches with replacement 10,000 times (seed 42) and take the mean improvement each time. The 90% CI is the 5th to 95th percentile. |
| CLV (information only) | The live 1X2 value rule, for each variant. Bet probability = 50% blend + 50% no-vig pre-match market. Bet if the edge at Bet365's pre-closing price is ≥ 4%, the odds are ≤ 5.0, and Dixon-Coles and that variant's XGBoost are both above the market. CLV = Bet365 odds × no-vig average close − 1. |
| Output | `research/H-B_xg_<date>.md` plus a per-match CSV, both committed. Run once. |

Nothing in the live system changes because of this test unless H-B passes and then passes the forward paper test.

## H-A: Betway SA vs Pinnacle

Manual forward logging only. Rules to be written later.
