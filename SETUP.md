# Football Match Intelligence: setup and architecture

A private, local tool. Give it one match and it writes a full pre-match brief to `reports/`.

## 1. Architecture

```
 HISTORY (free, no keys)                     MODELS                                  LIVE (keys)
 ─────────────────────────                   ──────                                  ───────────
 football-data.co.uk ──┐                 ┌─► dixon_coles.py ─────────┐       The Odds API ─┐
   results, shots, SoT,│                 │   time-weighted attack/   │       fixtures.csv ─┼─► live.py
   corners, 1X2/OU/AH  │                 │   defence, home adv, rho  │       football-data.org ┘  odds + fixtures
   early+closing odds  ├─► data.py ──────┤   -> 11x11 score matrix   │                         │
 understat.com (xG) ───┤   matches.parquet                           ├─► markets.py ◄──────────┘
 football-data.org     │   (~22k matches,│                           │   blend, AH, de-vig,
   (UCL results) ──────┘   16 leagues)   └─► features.py ─► xgb_model.py  value, Kelly
                                              Elo, rolling form   1X2 / OU2.5 / BTTS │
                                              (train = serve)                       │
                                                                                    ▼
 backtest.py ──► models/blend.json (DC/XGB weights)                 engine.py  (one match)
            └──► models/backtest_summary.json  ──── CLV gate ───►      │  ◄── API-Football: injuries, lineups
                 (CLV per competition x market)                        ▼
                                                                    ai.py   Claude: web research (team news)
                                                                       │    + structured synthesis
                                                                       ▼
                                                                    report.py ─► reports/<date>_<home>_vs_<away>.md
                                                                                 reports/predictions_log.csv
 clv.py ◄── reports/my_bets.csv  (your real bets, graded vs the closing line)
```

**How a prediction is made**

1. **Dixon-Coles** (`dixon_coles.py`) fits attack and defence per team, a home advantage per competition, and the low-score correction ρ. Every past match gets weight `exp(-0.0019 × days ago)`, a half-life of about one year. A ridge penalty pulls teams with little data towards average. It is fitted on 16 leagues at once, so Champions League games link the leagues together. Output: a 0-10 × 0-10 scoreline matrix, from which 1X2, all goal lines, BTTS, clean sheets, correct scores and Asian handicaps follow.
2. **XGBoost** (`xgb_model.py`) trains three models (1X2, over 2.5, BTTS) on engineered pre-match features from `features.py`: own Elo, last-10 rolling goals/shots/SoT/corners/xG for and against, points last 5, venue form, rest days, league scoring rate. No odds are used as inputs. Live features are built by the same code as the training features (a result-less "future row"), so train and serve can't drift apart.
3. **Blend.** A weighted average per market. `--backtest` picks the weights by out-of-sample log-loss (on current data: 1X2 15% DC, O/U 35% DC, BTTS 40% DC). A blended score matrix is then refitted to the blended probabilities, so Asian handicaps and correct scores agree with both models.
4. **Value** (`markets.py`):
   - The probability we bet on is 50% blend + 50% no-vig market. On public data the market is the better forecaster, so the models only get half a vote.
   - A selection is VALUE only if all of these hold: edge ≥ 4%, odds ≤ 5.0, both models above the market, and the **CLV gate** passes. The gate blocks any competition × market where the backtest showed this rule losing to the closing line.
   - Stakes are quarter Kelly, capped at 2% of bankroll.
5. **Claude** (`ai.py`, optional):
   - **Research:** one call with web search (≤6 searches) for injuries, suspensions, expected lineups and news.
   - **Synthesis:** a second call gets every number as JSON and returns a structured brief. It may only recommend selections the code already marked VALUE, and its stake can't exceed the code's.
   - The LLM explains and checks; it does not create edge.

## 2. Data sources and keys

| Source | What it provides | Key (`.env`) | Cost / limits | If missing |
|---|---|---|---|---|
| [football-data.co.uk](https://www.football-data.co.uk/data.php) | Results, shots, SoT, corners, cards; pre-closing odds (collected Friday afternoon for weekend games, Tuesday afternoon for midweek) + closing odds (Pinnacle until mid-January 2026, market average, best price) for 1X2, O/U 2.5 and Asian handicap; a weekly `fixtures.csv` with odds | none | free | nothing works - this is the backbone |
| [understat.com](https://understat.com) | Match xG for EPL and La Liga (+ Bundesliga, Serie A, Ligue 1) | none | free, unofficial JSON endpoint | xG columns and features are blank; models use shots/SoT instead |
| [football-data.org](https://www.football-data.org/client/register) v4 | Champions League results; fixture list for all four competitions | `FOOTBALL_DATA_ORG_KEY` | free tier: 10 calls/min; covers CL, PL, ELC, PD | no UCL history (UCL analysis weak) and fixtures come from football-data.co.uk's weekly file |
| [The Odds API](https://the-odds-api.com) v4 | Live odds from ~40 books: 1X2, totals, spreads (AH), BTTS | `ODDS_API_KEY` | free tier ~500 credits/month. One refresh of a competition = 3 markets × 2 regions = **6 credits** (cached 20 min); BTTS = 2 credits per match | odds come from `fixtures.csv` (updated ~twice a week, no BTTS) or from `--odds` |
| [API-Football](https://www.api-football.com) v3 | Structured injuries, confirmed lineups, recent possession / box stats | `API_FOOTBALL_KEY` | free tier 100 calls/day; ~6 calls per match, cached 1 h. *Not tested live - free-plan season coverage may be limited; if injuries come back empty, that is the likely reason.* | Claude's web research covers team news |
| Claude API | Team-news research + written synthesis | `ant auth login` (preferred) or `ANTHROPIC_API_KEY` | ≈ $0.30-0.40 per match (the model in `AI_MODEL`: research at medium effort + synthesis at high effort + ≤6 web searches) | `--no-ai` behaviour: model-only report, flagged "team news NOT checked" |

**What is not available, honestly:**
- **Big chances.** No reliable free source; xG already measures shot quality.
- **Possession.** Only for recent games, and only with API-Football.
- **xG for the Championship.** Understat doesn't cover it.
- **Opening prices.** football-data.co.uk's "pre-closing" odds are a Friday/Tuesday snapshot, not the opening line.
- **Pinnacle after mid-January 2026.** football-data.co.uk stopped carrying Pinnacle then (late October 2025 in some leagues). CLV (backtest and `clv.py`) is therefore measured against the no-vig market-average close for every match; CLV vs Pinnacle's close is shown as a second column where Pinnacle exists.
- **Understat status.** During the build (18 Dec 2026) Understat served a "We will come back soon" page to both scripts and a real browser from the build machine. The system ran without xG. Every number in `examples/` is xG-free. When Understat is reachable from your machine, `python analyse.py --update` merges xG and retrains automatically.

### Setting the keys

```bash
cp .env.example .env        # then paste the keys you have; leave the rest empty
```

**Claude.** Sign in once with the Anthropic CLI. This is a browser login to a Claude Console account; it is separate from claude.ai and you don't need to create a key:

```bash
ant auth login              # or: put ANTHROPIC_API_KEY=... in .env
```

Install `ant`:
- macOS: `brew install anthropics/tap/ant`
- Any OS with Go: `go install github.com/anthropics/anthropic-cli/v2/cmd/ant@latest`
- Linux: the command on [the CLI quickstart](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart)

Check it worked with `ant auth status`. API usage is billed to the Console organization, never to a claude.ai plan.

> If you also use Claude Code and it warns that its own `/login` is expiring or has ended, run `/login` first. Otherwise Claude Code can silently switch to this Console sign-in, which sends your conversation to, and bills, that organization.

The Claude calls use **server-side fallbacks** (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`). If the configured model's safety classifier declines a request, the API retries it on a fallback model instead of failing. To turn this off, remove those two arguments in `ai._create`.

## 3. Install and first run

```bash
cd football-intel
python -m venv .venv && source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                     # add keys
python analyse.py --update      # first download + training: ~1-2 min, ~11 MB of data
python analyse.py --backtest    # ~1 min: sets blend weights and the CLV gate. Read the output.
python analyse.py "Arsenal vs Liverpool"
```

Everything is local: `data/` (downloads, `matches.parquet`, caches), `models/`, `reports/`. Delete `data/` and `models/` to start clean.

## 4. Files (flat on purpose)

| File | Job |
|---|---|
| `analyse.py` | the one command (CLI) |
| `dashboard.py` | optional Streamlit UI: `streamlit run dashboard.py` |
| `config.py` | every setting and threshold, plus keys from `.env` |
| `data.py` | download + clean history → `data/matches.parquet` (auto-refresh if >12 h old) |
| `live.py` | fixtures, live odds, API-Football team news |
| `teams.py` | team-name resolver ("Spurs", "Man Utd", "Atlético" → canonical) |
| `features.py` | Elo, rolling form, venue splits, H2H, last-N tables |
| `dixon_coles.py` | time-weighted Dixon-Coles (analytic gradient, L-BFGS-B) |
| `xgb_model.py` | XGBoost 1X2 / O/U 2.5 / BTTS |
| `markets.py` | matrix → markets, Asian handicap maths, de-vig, blend, value, Kelly |
| `engine.py` | builds one match analysis (models, odds, form, flags, CLV gate, AI) |
| `ai.py` | Claude research + structured synthesis |
| `report.py` | markdown report, fixed section order |
| `backtest.py` | walk-forward test vs bookmakers, blend weights, CLV per segment |
| `clv.py` | grades *your* bets in `reports/my_bets.csv` against the closing line |
| `market_error.py` | research: early price + features -> result, walk-forward, judged by CLV vs the close (`--market-error`) |
| `hb_xg.py` | research: H-B in RESEARCH.md - football-data.co.uk xG in XGBoost, run once; results in `research/` |
| `examples/` | real reports and a real backtest from the build |

## 5. Settings worth knowing (`config.py`)

| Setting | Default | Why you might change it |
|---|---|---|
| `MY_BOOKMAKERS` | `["betway"]` | The Odds API keys of the books you hold accounts with (`betway` is Betway UK, region `uk`; the API has no South African region). Edges are computed **only** at this price; when the odds source has none, the edge shows "n/a – no bookmaker price" and can't be VALUE, so pass your real price with `--odds` / `--ou`. `[]` means any book. |
| `ODDS_MAX_AGE_HOURS` | 12 | Odds older than this, or served from cache after a failed download, block VALUE; every report shows the odds' age |
| `BACKTEST_BOOK` | `"b365"` (Bet365) | The backtest's stand-in for your bookmaker's price (no Betway history exists); its CLV per segment drives the live gate |
| `MARKET_SHRINK` | 0.5 | Weight on the market in the bet probability. Lower it only if the backtest shows positive CLV. |
| `MIN_EDGE`, `MAX_ODDS` | 4%, 5.0 | Value threshold and longshot cap |
| `GATE_MIN_BETS`, `GATE_MIN_CLV` | 30, 0.0 | The CLV gate: a segment with ≥30 backtest bets and CLV below 0 can't produce VALUE |
| `KELLY_FRACTION`, `MAX_STAKE` | 0.25, 2% | Staking |
| `DC_XI` | 0.0019/day | Dixon-Coles memory. Higher = reacts faster to form, noisier. |
| `AI_RESEARCH_EFFORT`, `AI_SYNTH_EFFORT`, `AI_MAX_SEARCHES` | medium, high, 6 | Cost vs depth of the Claude layer |
