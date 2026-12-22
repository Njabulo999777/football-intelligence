# Backtest - 21 Dec 2026

Walk-forward from **01 Aug 2025** to **16 Dec 2026**: 1876 matches (Dixon-Coles refit every 14 days, XGBoost every 28; every prediction uses only earlier data).

Optimal blend weights (Dixon-Coles share): 1X2 15% · O/U 2.5 35% · BTTS 40% _(chosen on this same window - in-sample, see section 4)_.

## 1. Accuracy (lower log-loss = better)

**1X2**

| Comp | Matches | Dixon-Coles | XGBoost | Blend | Market pre-closing (avg) | Market closing, avg (blend, matches) | Pinnacle closing (blend, matches) | No-skill |
|---|---|---|---|---|---|---|---|---|
| EPL | 530 | 1.0388 | 1.0390 | 1.0371 | 1.0230 | 1.0202 (blend 1.0371, 530) | 0.9875 (blend 1.0101, 210) | 1.0804 |
| CHAMP | 804 | 1.0723 | 1.0562 | 1.0567 | 1.0428 | 1.0417 (blend 1.0567, 804) | 1.0502 (blend 1.0585, 271) | 1.0801 |
| LALIGA | 542 | 0.9757 | 0.9675 | 0.9672 | 0.9558 | 0.9538 (blend 0.9672, 542) | 0.9484 (blend 0.9508, 188) | 1.0605 |

_Closing columns compare the blend with the market on the same matches. The reference is the no-vig market-average closing price for every match; Pinnacle closing exists only until mid-January 2026, so its column covers fewer matches._

**Over/Under 2.5 and BTTS (all test matches)**

| Model | O/U 2.5 | BTTS |
|---|---|---|
| Dixon-Coles | 0.6951 | 0.6873 |
| XGBoost | 0.6908 | 0.6848 |
| Blend | 0.6889 | 0.6834 |
| No-skill | 0.6917 | 0.6844 |
| Market closing, avg (same rows) | 0.6773 (blend 0.6889) | no BTTS odds |

**Calibration - blend home-win probability**

| Bucket | Matches | Predicted | Actual |
|---|---|---|---|
| 10%-20% | 86 | 16.3% | 16.3% |
| 20%-30% | 233 | 25.7% | 27.9% |
| 30%-40% | 434 | 35.5% | 36.2% |
| 40%-50% | 573 | 44.7% | 42.2% |
| 50%-60% | 286 | 54.5% | 54.5% |
| 60%-70% | 141 | 64.1% | 61.0% |
| 70%-80% | 94 | 75.1% | 77.7% |
| 80%-90% | 26 | 82.4% | 88.5% |

## 2. Value-betting simulation (1X2, O/U 2.5, Asian handicap - flat 1 unit)

Rule (same as live): bet prob = 50% blend + 50% no-vig pre-match market; bet if edge >= 4%, odds <= 5.0, and both models above the market (AH: Dixon-Coles above it). CLV = your odds vs the no-vig market-average closing price, the same reference for every match (AH: only when the closing line equals the line bet). CLV vs Pinnacle's close is shown alongside where Pinnacle exists (until mid-January 2026).

Prices taken: **Bet365's pre-closing price** - the stand-in for your bookmaker's price (no Betway history exists), so the CLV gate learned here is like for like with live edges, which are computed only at your MY_BOOKMAKERS price. The **CLV gate** is applied **walk-forward**: a bet is blocked if, on earlier dates only, its competition x market had >= 30 bets with mean CLV < +0%. Market-max rows are information only - nobody gets the best price across every book.

| Odds taken | Comp | Market | Bets | Hit rate | Avg odds | ROI (95% CI) | Mean CLV (avg close) | Beat close | CLV vs Pinnacle close (bets) |
|---|---|---|---|---|---|---|---|---|---|
| Bet365 (your-book stand-in), every rule bet | ALL | All | 899 | 35.3% | 2.73 | -9.4% ± 8.3% | -3.16% | 29% | -3.54% (242) |
| Bet365 (your-book stand-in), every rule bet | EPL | All | 296 | 36.1% | 2.70 | -4.2% ± 15.1% | -2.80% | 31% | -2.90% (89) |
| Bet365 (your-book stand-in), every rule bet | CHAMP | All | 357 | 38.1% | 2.72 | -4.9% ± 13.2% | -3.50% | 26% | -4.79% (109) |
| Bet365 (your-book stand-in), every rule bet | LALIGA | All | 246 | 30.1% | 2.78 | -22.2% ± 15.2% | -3.09% | 32% | -1.76% (44) |
| Bet365 (your-book stand-in), every rule bet | ALL | 1X2 | 364 | 26.4% | 3.58 | -9.4% ± 16.4% | -3.39% | 32% | -4.31% (122) |
| Bet365 (your-book stand-in), every rule bet | ALL | O/U 2.5 | 149 | 31.5% | 2.73 | -16.6% ± 20.5% | -1.98% | 37% | -1.29% (43) |
| Bet365 (your-book stand-in), every rule bet | ALL | Asian handicap | 386 | 45.1% | 1.93 | -6.6% ± 8.8% | -3.54% | 20% | -3.59% (77) |
| Bet365, after walk-forward CLV gate | ALL | All | 333 | 38.7% | 2.52 | -6.9% ± 12.9% | -2.24% | 34% | -2.92% (186) |
| Bet365, after walk-forward CLV gate | EPL | All | 110 | 42.7% | 2.50 | +6.6% ± 23.8% | -2.61% | 30% | -2.86% (71) |
| Bet365, after walk-forward CLV gate | CHAMP | All | 109 | 42.2% | 2.49 | -4.1% ± 22.2% | -2.14% | 35% | -3.70% (71) |
| Bet365, after walk-forward CLV gate | LALIGA | All | 114 | 31.6% | 2.58 | -22.7% ± 20.9% | -1.97% | 36% | -1.76% (44) |
| Bet365, after walk-forward CLV gate | ALL | 1X2 | 91 | 26.4% | 3.44 | -14.8% ± 31.0% | -2.23% | 42% | -3.74% (81) |
| Bet365, after walk-forward CLV gate | ALL | O/U 2.5 | 90 | 36.7% | 2.61 | -3.8% ± 27.2% | -1.24% | 39% | -1.29% (43) |
| Bet365, after walk-forward CLV gate | ALL | Asian handicap | 152 | 47.4% | 1.93 | -4.0% ± 14.1% | -3.24% | 20% | -2.99% (62) |
| Market max (information only) | ALL | All | 1257 | 34.4% | 2.89 | -8.6% ± 7.3% | -1.28% | 37% | -1.34% (354) |

## 3. How to read this
- **Market closing beats the blend on log-loss?** Normal for public data. It means the models are an input,
  not an oracle - which is why live bet probabilities are shrunk towards the market.
- **ROI interval includes zero?** Then you have learned nothing yet about profitability. A few hundred bets
  is not enough; CLV converges much faster than ROI.
- **Mean CLV negative?** The value rule is picking stale or wrong prices. Do not bet it with real money.
  Live reports automatically block "value" calls in any competition x market whose CLV here is negative.
- **Gated rows** show what the live rule would actually have bet: the gate only ever looked at earlier bets.
- **Market max** assumes you always get the top price across every book - you can't, and soft books limit
  winning accounts. It is shown only to size the gap.

## 4. What was tuned on this test window
These choices saw results from inside the window above, so the numbers in sections 1-2 flatter them.

| Parameter | Value | How it was set | Overlap with this window |
|---|---|---|---|
| Blend weights (Dixon-Coles share) | 1X2 15% · O/U 35% · BTTS 40% | Grid search minimising log-loss over **this whole window** | **Full - in-sample** |
| XGBoost tree counts | 1x2 144 · ou25 132 · btts 139 | Early stopping on the latest 15% of matches (12 Apr 2026 - 16 Dec 2026); reused in every walk-forward refit | **Yes** - the stopping set overlaps the window (from 01 Aug 2025) |
| Segment CLVs in backtest_summary.json | per competition x market | Mean CLV over this whole window; used **live** to gate VALUE | Live use only: the gated rows above use the walk-forward version instead |
| MIN_EDGE 4%, MAX_ODDS 5.0, MARKET_SHRINK 0.5, GATE_MIN_BETS 30, GATE_MIN_CLV +0%, form/Elo/Dixon-Coles settings | config.py | Hand-set; no code fits them | Unknown - if any were picked after reading earlier backtest reports, count them as tuned too |

Not tuned on the window: Dixon-Coles ratings and XGBoost trees themselves (refit walk-forward on earlier matches only).
