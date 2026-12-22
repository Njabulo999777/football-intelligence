# Backtest - 18 Dec 2026

Walk-forward from **01 Aug 2025** to **16 Dec 2026**: 1876 matches (Dixon-Coles refit every 14 days, XGBoost every 28; every prediction uses only earlier data).

Optimal blend weights (Dixon-Coles share): 1X2 15% · O/U 2.5 35% · BTTS 40% _(chosen on this same window - slightly flattering to the blend)_.

## 1. Accuracy (lower log-loss = better)

**1X2**

| Comp | Matches | Dixon-Coles | XGBoost | Blend | Market pre-match | Market closing | No-skill |
|---|---|---|---|---|---|---|---|
| EPL | 530 | 1.0388 | 1.0395 | 1.0375 | 1.0234 | 1.0218 | 1.0804 |
| CHAMP | 804 | 1.0723 | 1.0564 | 1.0569 | 1.0425 | 1.0408 | 1.0801 |
| LALIGA | 542 | 0.9757 | 0.9679 | 0.9676 | 0.9558 | 0.9538 | 1.0605 |

_Blend vs market closing is measured only on matches where closing odds exist._

**Over/Under 2.5 and BTTS (all test matches)**

| Model | O/U 2.5 | BTTS |
|---|---|---|
| Dixon-Coles | 0.6951 | 0.6873 |
| XGBoost | 0.6907 | 0.6854 |
| Blend | 0.6888 | 0.6837 |
| No-skill | 0.6917 | 0.6844 |
| Market closing (same rows) | 0.6771 (blend 0.6888) | no BTTS odds |

**Calibration - blend home-win probability**

| Bucket | Matches | Predicted | Actual |
|---|---|---|---|
| 10%-20% | 86 | 16.2% | 17.4% |
| 20%-30% | 230 | 25.6% | 27.8% |
| 30%-40% | 440 | 35.5% | 35.7% |
| 40%-50% | 578 | 44.8% | 42.4% |
| 50%-60% | 280 | 54.5% | 53.6% |
| 60%-70% | 143 | 64.0% | 64.3% |
| 70%-80% | 88 | 74.8% | 75.0% |
| 80%-90% | 30 | 81.9% | 90.0% |

## 2. Value-betting simulation (1X2, O/U 2.5, Asian handicap - flat 1 unit)

Rule (same as live): bet prob = 50% blend + 50% no-vig pre-match market; bet if edge >= 4%, odds <= 5.0, and both models above the market (AH: Dixon-Coles above it). CLV = your odds vs the no-vig closing price (AH: only when the closing line equals the line bet).

| Odds taken | Comp | Market | Bets | Hit rate | Avg odds | ROI (95% CI) | Mean CLV | Beat close |
|---|---|---|---|---|---|---|---|---|
| Reference (Pinnacle/avg) | ALL | All | 739 | 35.0% | 2.75 | -9.1% ± 9.3% | -4.39% | 21% |
| Reference (Pinnacle/avg) | EPL | All | 253 | 36.4% | 2.74 | -1.8% ± 16.7% | -3.03% | 28% |
| Reference (Pinnacle/avg) | CHAMP | All | 303 | 37.3% | 2.76 | -6.1% ± 14.4% | -5.17% | 18% |
| Reference (Pinnacle/avg) | LALIGA | All | 183 | 29.5% | 2.77 | -24.0% ± 17.5% | -4.97% | 17% |
| Reference (Pinnacle/avg) | ALL | 1X2 | 343 | 28.0% | 3.48 | -6.8% ± 16.7% | -4.62% | 23% |
| Reference (Pinnacle/avg) | ALL | O/U 2.5 | 115 | 31.3% | 2.62 | -22.6% ± 21.7% | -3.85% | 22% |
| Reference (Pinnacle/avg) | ALL | Asian handicap | 281 | 45.2% | 1.92 | -6.3% ± 10.2% | -4.29% | 16% |
| Best available (max) | ALL | All | 1281 | 34.5% | 2.89 | -8.3% ± 7.3% | -1.48% | 36% |
| Best available (max) | EPL | All | 426 | 34.7% | 2.86 | -5.2% ± 13.0% | -0.23% | 41% |
| Best available (max) | CHAMP | All | 543 | 35.0% | 2.93 | -7.1% ± 11.3% | -2.22% | 32% |
| Best available (max) | LALIGA | All | 312 | 33.3% | 2.85 | -14.5% ± 13.9% | -1.89% | 38% |
| Best available (max) | ALL | 1X2 | 625 | 27.8% | 3.63 | -6.3% ± 12.5% | -1.12% | 41% |
| Best available (max) | ALL | O/U 2.5 | 235 | 34.5% | 2.60 | -13.6% ± 15.7% | -0.94% | 38% |
| Best available (max) | ALL | Asian handicap | 421 | 44.4% | 1.94 | -8.3% ± 8.5% | -2.82% | 23% |

## 3. How to read this
- **Market closing beats the blend on log-loss?** Normal for public data. It means the models are an input,
  not an oracle - which is why live bet probabilities are shrunk towards the market.
- **ROI interval includes zero?** Then you have learned nothing yet about profitability. A few hundred bets
  is not enough; CLV converges much faster than ROI.
- **Mean CLV negative?** The value rule is picking stale or wrong prices. Do not bet it with real money.
  Live reports automatically block "value" calls in any competition x market whose CLV here is negative.
- 'Best available' odds assume you can always get the top price across ~40 books - optimistic, and soft books
  limit winning accounts.
