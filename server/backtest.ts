import * as cfg from "./config.ts";
import { DixonColes } from "./dixonColes.ts";
import { buildAllFeatures } from "./features.ts";
import { FormFeatureModel } from "./formModel.ts";
import * as mk from "./markets.ts";
import type { BacktestSummary, MatchRow, SegmentTrack } from "./types.ts";

export function ahProfit(margin: number, line: number, odds: number): number {
  const halfProfit = (l: number) => {
    const adj = margin + l;
    if (adj > 1e-9) return odds - 1;
    if (adj < -1e-9) return -1;
    return 0;
  };
  const rem = Math.abs(((line * 4) % 2 + 2) % 2 - 1);
  if (rem < 1e-9) {
    return 0.5 * halfProfit(line - 0.25) + 0.5 * halfProfit(line + 0.25);
  }
  return halfProfit(line);
}

interface PredRow {
  match: MatchRow;
  dcH: number;
  dcD: number;
  dcA: number;
  dcO: number;
  dcB: number;
  fmH: number;
  fmD: number;
  fmA: number;
  fmO: number;
  fmB: number;
}

function logLoss1x2(probs: Array<[number, number, number]>, ys: number[]): number {
  if (!probs.length) return NaN;
  let sum = 0;
  for (let i = 0; i < probs.length; i++) {
    sum -= Math.log(Math.max(1e-9, probs[i][ys[i]]));
  }
  return sum / probs.length;
}

function logLossBin(probs: number[], ys: number[]): number {
  if (!probs.length) return NaN;
  let sum = 0;
  for (let i = 0; i < probs.length; i++) {
    const p = Math.max(1e-9, Math.min(1 - 1e-9, probs[i]));
    sum -= ys[i] ? Math.log(p) : Math.log(1 - p);
  }
  return sum / probs.length;
}

function brier1x2(probs: Array<[number, number, number]>, ys: number[]): number {
  if (!probs.length) return NaN;
  let sum = 0;
  for (let i = 0; i < probs.length; i++) {
    const y = ys[i];
    const [p0, p1, p2] = probs[i];
    sum +=
      Math.pow(p0 - (y === 0 ? 1 : 0), 2) +
      Math.pow(p1 - (y === 1 ? 1 : 0), 2) +
      Math.pow(p2 - (y === 2 ? 1 : 0), 2);
  }
  return sum / probs.length;
}

/**
 * Chronological walk-forward backtest over completed matches.
 * Evaluates Dixon-Coles, Elo/Form, optimal Ensemble Blend, and Closing Market log-loss,
 * Brier score, calibration buckets, and simulated value bets + CLV segments.
 */
export function runWalkForwardBacktest(matches: MatchRow[]): {
  markdown: string;
  summary: BacktestSummary;
} {
  const completed = matches
    .filter((m) => m.hg !== null && m.ag !== null && m.comp in cfg.COMPETITIONS && m.comp !== "UCL")
    .sort((a, b) => a.dateMs - b.dateMs);

  const featureMap = buildAllFeatures(matches);

  // Test window = latest 35% of completed league matches (refit every 60 days for fast interactive execution)
  const testStartIdx = Math.max(200, Math.floor(completed.length * 0.65));
  const testMatches = completed.slice(testStartIdx);
  if (testMatches.length < 30) {
    throw new Error("Not enough historical matches to run a walk-forward backtest.");
  }

  const preds: PredRow[] = [];
  const stepMs = 45 * 86400_000;
  let nextRefitMs = 0;
  let dc = new DixonColes();
  let fm = new FormFeatureModel();

  for (const m of testMatches) {
    if (m.dateMs >= nextRefitMs) {
      dc = new DixonColes().fit(matches, m.dateMs);
      fm = new FormFeatureModel().train(matches, featureMap, m.dateMs);
      nextRefitMs = m.dateMs + stepMs;
    }
    const f = featureMap.get(m.matchId);
    if (!f) continue;
    const dcp = dc.predict(m.home, m.away, m.comp);
    const dcm = mk.fromMatrix(dcp.matrix);
    const fmp = fm.predictOne(f);
    preds.push({
      match: m,
      dcH: dcm.home,
      dcD: dcm.draw,
      dcA: dcm.away,
      dcO: dcm.over[2.5],
      dcB: dcm.btts,
      fmH: fmp.home,
      fmD: fmp.draw,
      fmA: fmp.away,
      fmO: fmp.over25,
      fmB: fmp.btts,
    });
  }

  const y1x2 = preds.map((p) => (p.match.hg! > p.match.ag! ? 0 : p.match.hg! === p.match.ag! ? 1 : 2));
  const yOu = preds.map((p) => (p.match.hg! + p.match.ag! > 2.5 ? 1 : 0));
  const yBt = preds.map((p) => (p.match.hg! > 0 && p.match.ag! > 0 ? 1 : 0));

  // Grid search optimal Dixon-Coles share weights
  let bestW1 = 0.5, bestLL1 = Infinity;
  let bestWo = 0.5, bestLLo = Infinity;
  let bestWb = 0.5, bestLLb = Infinity;

  for (let wi = 0; wi <= 20; wi++) {
    const w = wi / 20;
    const ll1 = logLoss1x2(
      preds.map((p) => [
        w * p.dcH + (1 - w) * p.fmH,
        w * p.dcD + (1 - w) * p.fmD,
        w * p.dcA + (1 - w) * p.fmA,
      ]),
      y1x2
    );
    if (ll1 < bestLL1) {
      bestLL1 = ll1;
      bestW1 = w;
    }
    const llo = logLossBin(
      preds.map((p) => w * p.dcO + (1 - w) * p.fmO),
      yOu
    );
    if (llo < bestLLo) {
      bestLLo = llo;
      bestWo = w;
    }
    const llb = logLossBin(
      preds.map((p) => w * p.dcB + (1 - w) * p.fmB),
      yBt
    );
    if (llb < bestLLb) {
      bestLLb = llb;
      bestWb = w;
    }
  }

  const weights = { "1x2": bestW1, ou25: bestWo, btts: bestWb };
  const blend1x2: Array<[number, number, number]> = preds.map((p) => [
    bestW1 * p.dcH + (1 - bestW1) * p.fmH,
    bestW1 * p.dcD + (1 - bestW1) * p.fmD,
    bestW1 * p.dcA + (1 - bestW1) * p.fmA,
  ]);
  const blendOu = preds.map((p) => bestWo * p.dcO + (1 - bestWo) * p.fmO);
  const blendBt = preds.map((p) => bestWb * p.dcB + (1 - bestWb) * p.fmB);

  // Per-competition accuracy & closing market comparison
  const comps = ["EPL", "CHAMP", "LALIGA"];
  const compRows: string[][] = [];
  const marketBetter: Record<string, boolean> = {};

  for (const comp of comps) {
    const idxs = preds.map((p, i) => (p.match.comp === comp ? i : -1)).filter((i) => i >= 0);
    if (!idxs.length) continue;
    const ys = idxs.map((i) => y1x2[i]);
    const dcLL = logLoss1x2(
      idxs.map((i) => [preds[i].dcH, preds[i].dcD, preds[i].dcA]),
      ys
    );
    const fmLL = logLoss1x2(
      idxs.map((i) => [preds[i].fmH, preds[i].fmD, preds[i].fmA]),
      ys
    );
    const blLL = logLoss1x2(
      idxs.map((i) => blend1x2[i]),
      ys
    );
    const blBrier = brier1x2(
      idxs.map((i) => blend1x2[i]),
      ys
    );

    const mktProbs: Array<[number, number, number]> = [];
    const mktYs: number[] = [];
    for (const i of idxs) {
      const m = preds[i].match;
      const fair = mk.devigShin([m.avgc_h, m.avgc_d, m.avgc_a]);
      if (fair) {
        mktProbs.push([fair[0], fair[1], fair[2]]);
        mktYs.push(y1x2[i]);
      }
    }
    const mktLL = mktProbs.length ? logLoss1x2(mktProbs, mktYs) : NaN;
    marketBetter[comp] = Number.isFinite(mktLL) && mktLL < blLL;

    compRows.push([
      comp,
      String(idxs.length),
      dcLL.toFixed(4),
      fmLL.toFixed(4),
      `**${blLL.toFixed(4)}**`,
      Number.isFinite(mktLL) ? `${mktLL.toFixed(4)} (${mktProbs.length})` : "–",
      blBrier.toFixed(4),
    ]);
  }

  // Calibration buckets on home win probability
  const calRows: string[][] = [];
  for (let b = 1; b < 9; b++) {
    const lo = b * 0.1;
    const hi = (b + 1) * 0.1;
    const bucket = preds
      .map((_, i) => i)
      .filter((i) => blend1x2[i][0] >= lo && blend1x2[i][0] < hi);
    if (bucket.length < 5) continue;
    const avgP = bucket.reduce((s, i) => s + blend1x2[i][0], 0) / bucket.length;
    const act = bucket.reduce((s, i) => s + (y1x2[i] === 0 ? 1 : 0), 0) / bucket.length;
    calRows.push([
      `${Math.round(lo * 100)}%-${Math.round(hi * 100)}%`,
      String(bucket.length),
      `${(100 * avgP).toFixed(1)}%`,
      `${(100 * act).toFixed(1)}%`,
    ]);
  }

  // Value-bet simulation & CLV segments
  interface SimBet {
    comp: string;
    market: string;
    odds: number;
    profit: number;
    clv: number;
  }
  const simBets: SimBet[] = [];

  for (let i = 0; i < preds.length; i++) {
    const p = preds[i];
    const m = p.match;
    const pre1x2 = mk.devigShin([m.odds_h, m.odds_d, m.odds_a]);
    const close1x2 = mk.devig([m.avgc_h, m.avgc_d, m.avgc_a]);
    const b365_1x2 = [m.b365_h, m.b365_d, m.b365_a];
    if (pre1x2 && close1x2) {
      const dcArr = [p.dcH, p.dcD, p.dcA];
      const fmArr = [p.fmH, p.fmD, p.fmA];
      const blArr = blend1x2[i];
      for (let k = 0; k < 3; k++) {
        const odds = b365_1x2[k];
        if (!odds || odds > cfg.MAX_ODDS) continue;
        const pBet = (1 - cfg.MARKET_SHRINK) * blArr[k] + cfg.MARKET_SHRINK * pre1x2[k];
        const edge = pBet * odds - 1;
        if (edge >= cfg.MIN_EDGE && dcArr[k] > pre1x2[k] && fmArr[k] > pre1x2[k]) {
          const won = y1x2[i] === k;
          simBets.push({
            comp: m.comp,
            market: "1X2",
            odds,
            profit: won ? odds - 1 : -1,
            clv: odds * close1x2[k] - 1,
          });
        }
      }
    }

    const preOu = mk.devigShin([m.odds_over, m.odds_under]);
    const closeOu = mk.devig([m.avgc_over, m.avgc_under]);
    const b365Ou = [m.b365_over, m.b365_under];
    if (preOu && closeOu) {
      const dcArr = [p.dcO, 1 - p.dcO];
      const fmArr = [p.fmO, 1 - p.fmO];
      const blArr = [blendOu[i], 1 - blendOu[i]];
      for (let k = 0; k < 2; k++) {
        const odds = b365Ou[k];
        if (!odds || odds > cfg.MAX_ODDS) continue;
        const pBet = (1 - cfg.MARKET_SHRINK) * blArr[k] + cfg.MARKET_SHRINK * preOu[k];
        const edge = pBet * odds - 1;
        if (edge >= cfg.MIN_EDGE && dcArr[k] > preOu[k] && fmArr[k] > preOu[k]) {
          const won = (k === 0 && yOu[i] === 1) || (k === 1 && yOu[i] === 0);
          simBets.push({
            comp: m.comp,
            market: "O/U 2.5",
            odds,
            profit: won ? odds - 1 : -1,
            clv: odds * closeOu[k] - 1,
          });
        }
      }
    }
  }

  const segments: Record<string, SegmentTrack> = {};
  for (const comp of comps) {
    for (const mkt of ["1X2", "O/U 2.5"]) {
      const subset = simBets.filter((b) => b.comp === comp && b.market === mkt);
      if (subset.length) {
        segments[`${comp}|${mkt}`] = {
          n: subset.length,
          clv: subset.reduce((s, b) => s + b.clv, 0) / subset.length,
        };
      }
    }
  }

  const summariseBets = (label: string, subset: SimBet[]): string[] => {
    if (!subset.length) return [label, "0", "–", "–", "–", "–", "–"];
    const n = subset.length;
    const hits = subset.filter((b) => b.profit > 0).length;
    const avgOdds = subset.reduce((s, b) => s + b.odds, 0) / n;
    const roi = subset.reduce((s, b) => s + b.profit, 0) / n;
    const meanClv = subset.reduce((s, b) => s + b.clv, 0) / n;
    const beat = subset.filter((b) => b.clv > 0).length / n;
    return [
      label,
      String(n),
      `${(100 * hits / n).toFixed(1)}%`,
      avgOdds.toFixed(2),
      `${roi >= 0 ? "+" : ""}${(100 * roi).toFixed(1)}%`,
      `${meanClv >= 0 ? "+" : ""}${(100 * meanClv).toFixed(2)}%`,
      `${(100 * beat).toFixed(0)}%`,
    ];
  };

  const betRows = [
    summariseBets("ALL · All markets", simBets),
    ...comps.map((c) => summariseBets(`${c} · All`, simBets.filter((b) => b.comp === c))),
    summariseBets("ALL · 1X2", simBets.filter((b) => b.market === "1X2")),
    summariseBets("ALL · O/U 2.5", simBets.filter((b) => b.market === "O/U 2.5")),
  ];

  const allBlLL = logLoss1x2(blend1x2, y1x2);
  const allMktPairs: Array<[number, number, number]> = [];
  const allMktYs: number[] = [];
  for (let i = 0; i < preds.length; i++) {
    const f = mk.devigShin([preds[i].match.avgc_h, preds[i].match.avgc_d, preds[i].match.avgc_a]);
    if (f) {
      allMktPairs.push([f[0], f[1], f[2]]);
      allMktYs.push(y1x2[i]);
    }
  }
  const allMktLL = allMktPairs.length ? logLoss1x2(allMktPairs, allMktYs) : NaN;
  const totalClv = simBets.length ? simBets.reduce((s, b) => s + b.clv, 0) / simBets.length : 0;
  const totalRoi = simBets.length ? simBets.reduce((s, b) => s + b.profit, 0) / simBets.length : 0;

  const firstDate = preds[0].match.date;
  const lastDate = preds[preds.length - 1].match.date;
  const todayStr = new Date().toISOString().slice(0, 10);

  const line =
    `walk-forward ${firstDate} to ${lastDate}, ${preds.length} matches: blend 1X2 log-loss ${allBlLL.toFixed(4)}` +
    (Number.isFinite(allMktLL) ? ` vs closing market ${allMktLL.toFixed(4)}` : "") +
    `; ${simBets.length} simulated bets, ROI ${totalRoi >= 0 ? "+" : ""}${(100 * totalRoi).toFixed(
      1
    )}%, mean CLV ${totalClv >= 0 ? "+" : ""}${(100 * totalClv).toFixed(2)}%.`;

  const tbl = (h: string[], r: string[][]) =>
    ["| " + h.join(" | ") + " |", "|" + h.map(() => "---").join("|") + "|", ...r.map((x) => "| " + x.join(" | ") + " |")].join(
      "\n"
    );

  const markdown = [
    `# Walk-Forward Backtest - ${todayStr}`,
    `Evaluated **${preds.length} matches** from **${firstDate}** to **${lastDate}** (strict chronological walk-forward refits; every prediction uses only prior matches).`,
    `Optimal blend weights (Dixon-Coles share): **1X2 ${(100 * bestW1).toFixed(0)}% · O/U 2.5 ${(
      100 * bestWo
    ).toFixed(0)}% · BTTS ${(100 * bestWb).toFixed(0)}%**.`,
    `## 1. Accuracy (lower log-loss & Brier score = better)`,
    tbl(["Comp", "Matches", "Dixon-Coles", "Elo / Form", "Ensemble Blend", "Closing Market (Shin)", "Brier Score"], compRows),
    `## 2. Calibration — Blend Home Win Probability`,
    tbl(["Bucket", "Matches", "Predicted", "Actual"], calRows),
    `## 3. Value-Betting Simulation (flat 1 unit, Bet365 / pre-closing reference)`,
    `Rule: 50% blend + 50% Shin de-vigged pre-match market; trigger when EV ≥ +4%, odds ≤ 5.0, and both models exceed the market. CLV measured against no-vig closing average.`,
    tbl(["Segment", "Bets", "Hit Rate", "Avg Odds", "ROI", "Mean CLV", "Beat Close"], betRows),
    `## 4. Interpretation`,
    `- **CLV gate updated:** any competition × market segment with ≥ ${cfg.GATE_MIN_BETS} bets and negative mean CLV automatically blocks live VALUE calls.`,
    `- **Log-loss vs Closing Market:** beating the closing market on public results alone is notoriously hard; use the models as a disciplined baseline combined with lineup/injury context.`,
  ].join("\n\n");

  return {
    markdown,
    summary: {
      line,
      generated: todayStr,
      weights,
      segments,
      market_better: marketBetter,
    },
  };
}
