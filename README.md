# Football Match Intelligence

Pre-match quantitative football prediction web application covering live upcoming fixtures across the **Premier League**, **Championship**, **La Liga**, and **Champions League**. Runs 100% locally with no API keys required; optional AI team-news research and synthesis uses **Google Gemini** (free tier via Google AI Studio).

## Quantitative Model Stack

1. **Time-Weighted Dixon-Coles (1997) MLE (`server/dixonColes.ts`)**: Fits team attack/defence parameters, competition-specific home advantage, and low-score correlation (`rho`) with exponential time decay (`xi = 0.0019`) and L2 ridge regularization.
2. **Karlis–Ntzoufras Bivariate Poisson (`server/dixonColes.ts`)**: Incorporates shared match-tempo covariance (`lambda3`) alongside independent goal rates.
3. **World Football Elo + Rolling Form Classifier (`server/features.ts`, `server/formModel.ts`)**: Combines goal-difference-weighted Elo, rolling 10-game shots/SoT/goals, home/away venue form, rest days, and Pythagorean expectation (`gamma = 1.35`) in an L2-regularized probabilistic classifier independent of bookmaker odds.
4. **Ensemble Calibration & Skellam Margins (`server/markets.ts`)**: Blends models with walk-forward log-loss–optimal weights and fits a coherent 11×11 scoreline matrix via Nelder-Mead optimization for arbitrage-free 1X2, Over/Under, BTTS, Double Chance, Draw No Bet, Win-to-Nil, and quarter-line Asian Handicap prices.
5. **Shin De-Vigging, Market Shrinkage & Kelly Staking (`server/markets.ts`)**: Uses Shin's insider-trading margin removal formula, 50% shrinkage toward the market, quarter-Kelly sizing capped at 2%, and walk-forward CLV gating.

## Live Data & Running the App

```bash
npm install
npm run dev
```

The Express + Vite server runs on `http://0.0.0.0:3000`.

- **Live Upcoming Fixtures & Odds**: Loaded automatically from ESPN's public soccer scoreboard endpoints (EPL, Championship, La Liga, Champions League) — strictly upcoming pre-match games with live bookmaker odds.
- **Historical Training Results**: Downloaded live from `football-data.co.uk` across recent seasons so Dixon-Coles, Elo, and rolling form ratings stay current.

## Optional Free Gemini API Key (`.env`)

All data, live fixtures, models, backtesting, and CLV ledger features work with **zero API keys**.

- **Free Gemini API key (`GEMINI_API_KEY`)**: Get a free-tier Gemini API key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) and add `GEMINI_API_KEY` in **Settings > Secrets** (or `.env`) to enable live Google Search–grounded injury/lineup research and synthesis via `gemini-helium`.
- **Optional Sports Data Keys (`ODDS_API_KEY`, `FOOTBALL_DATA_ORG_KEY`, `API_FOOTBALL_KEY`)**: Optional; not required for live upcoming fixtures or predictions.
