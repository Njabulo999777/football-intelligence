import * as cfg from "./config.ts";
import { scoreMatrix } from "./dixonColes.ts";
import type { MatrixMarkets, ModelProbs, SelectionAssessment } from "./types.ts";

export const OU_LINES = [0.5, 1.5, 2.5, 3.5, 4.5] as const;

export function fromMatrix(M: number[][]): MatrixMarkets {
  const n = M.length;
  let home = 0;
  let draw = 0;
  let away = 0;
  let btts = 0;
  let xg_home = 0;
  let xg_away = 0;
  let clean_sheet_home = 0;
  let clean_sheet_away = 0;
  const over: Record<number, number> = {};
  for (const l of OU_LINES) over[l] = 0;

  const flat: Array<[number, number, number]> = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const p = M[i][j];
      if (i > j) home += p;
      else if (i === j) draw += p;
      else away += p;
      if (i >= 1 && j >= 1) btts += p;
      xg_home += i * p;
      xg_away += j * p;
      if (j === 0) clean_sheet_home += p;
      if (i === 0) clean_sheet_away += p;
      const tot = i + j;
      for (const l of OU_LINES) {
        if (tot > l) over[l] += p;
      }
      if (i < 6 && j < 6) flat.push([p, i, j]);
    }
  }
  flat.sort((a, b) => b[0] - a[0]);
  return {
    home,
    draw,
    away,
    over,
    btts,
    xg_home,
    xg_away,
    top_scores: flat.slice(0, 6).map(([p, i, j]) => [`${i}-${j}`, p]),
    clean_sheet_home,
    clean_sheet_away,
  };
}

/**
 * Exact Skellam-style goal margin probabilities directly from the calibrated scoreline matrix.
 */
export function marginDistribution(M: number[][]) {
  let home2Plus = 0;
  let home1 = 0;
  let draw = 0;
  let away1 = 0;
  let away2Plus = 0;
  let homeWinToNil = 0;
  let awayWinToNil = 0;

  for (let i = 0; i < M.length; i++) {
    for (let j = 0; j < M[i].length; j++) {
      const p = M[i][j];
      const diff = i - j;
      if (diff >= 2) home2Plus += p;
      else if (diff === 1) home1 += p;
      else if (diff === 0) draw += p;
      else if (diff === -1) away1 += p;
      else away2Plus += p;
      if (i > 0 && j === 0) homeWinToNil += p;
      if (j > 0 && i === 0) awayWinToNil += p;
    }
  }
  return {
    home2Plus,
    home1,
    draw,
    away1,
    away2Plus,
    homeWinToNil,
    awayWinToNil,
    dnbHome: (home1 + home2Plus) / Math.max(1e-9, 1 - draw),
    dnbAway: (away1 + away2Plus) / Math.max(1e-9, 1 - draw),
    dc1X: home1 + home2Plus + draw,
    dcX2: away1 + away2Plus + draw,
    dc12: home1 + home2Plus + away1 + away2Plus,
  };
}

function ahHalf(M: number[][], line: number, side: "home" | "away"): [number, number] {
  let win = 0;
  let lose = 0;
  for (let i = 0; i < M.length; i++) {
    for (let j = 0; j < M[i].length; j++) {
      const margin = side === "home" ? i - j : j - i;
      const adj = margin + line;
      if (adj > 1e-9) win += M[i][j];
      else if (adj < -1e-9) lose += M[i][j];
    }
  }
  return [win, lose];
}

export function ahWinLose(M: number[][], line: number, side: "home" | "away" = "home"): [number, number] {
  const rem = Math.abs(((line * 4) % 2 + 2) % 2 - 1);
  if (rem < 1e-9) {
    const [a1, b1] = ahHalf(M, line - 0.25, side);
    const [a2, b2] = ahHalf(M, line + 0.25, side);
    return [(a1 + a2) / 2, (b1 + b2) / 2];
  }
  return ahHalf(M, line, side);
}

export function ahFairOdds(M: number[][], line: number, side: "home" | "away" = "home"): number {
  const [a, b] = ahWinLose(M, line, side);
  return a > 0 ? 1 + b / a : Infinity;
}

export function overround(odds: Array<number | null | undefined>): number | null {
  if (!odds.length || odds.some((o) => o === null || o === undefined || !Number.isFinite(o) || o <= 1)) {
    return null;
  }
  const sum = (odds as number[]).reduce((s, o) => s + 1 / o, 0);
  return sum - 1;
}

/**
 * Shin's (1991, 1993) insider-trading margin removal model.
 * Corrects favorite-longshot bias more accurately than naive proportional normalization.
 * Falls back cleanly to proportional when sum(1/o) <= 1.
 */
export function devigShin(odds: Array<number | null | undefined>): number[] | null {
  if (!odds.length || odds.some((o) => o === null || o === undefined || !Number.isFinite(o) || o <= 1)) {
    return null;
  }
  const inv = (odds as number[]).map((o) => 1 / o);
  const S = inv.reduce((a, b) => a + b, 0);
  if (S <= 1.0001) {
    return inv.map((x) => x / S);
  }

  // Solve sum_i [ (sqrt(z^2 + 4*(1-z)*(inv_i^2 / S)) - z) / (2*(1-z)) ] = 1 for z in (0, 0.5)
  let lo = 0.0;
  let hi = 0.45;
  const evalSum = (z: number) => {
    let total = 0;
    for (const q of inv) {
      total += (Math.sqrt(z * z + (4 * (1 - z) * q * q) / S) - z) / (2 * (1 - z));
    }
    return total;
  };
  for (let iter = 0; iter < 40; iter++) {
    const mid = 0.5 * (lo + hi);
    if (evalSum(mid) > 1) lo = mid;
    else hi = mid;
  }
  const z = 0.5 * (lo + hi);
  const probs = inv.map((q) => (Math.sqrt(z * z + (4 * (1 - z) * q * q) / S) - z) / (2 * (1 - z)));
  const norm = probs.reduce((a, b) => a + b, 0);
  return probs.map((p) => p / norm);
}

/**
 * Proportional de-vigging (used for exact parity with historical CLV benchmarks).
 */
export function devig(odds: Array<number | null | undefined>): number[] | null {
  if (!odds.length || odds.some((o) => o === null || o === undefined || !Number.isFinite(o) || o <= 1)) {
    return null;
  }
  const inv = (odds as number[]).map((o) => 1 / o);
  const s = inv.reduce((a, b) => a + b, 0);
  return inv.map((x) => x / s);
}

/**
 * Blend Dixon-Coles, Bivariate Poisson, and Form/Elo models into a calibrated ensemble.
 */
export function blend(
  dc: MatrixMarkets,
  form: ModelProbs,
  w: { "1x2": number; ou25: number; btts: number },
  biv?: MatrixMarkets
): ModelProbs {
  const w1 = w["1x2"] ?? 0.5;
  const wo = w.ou25 ?? 0.5;
  const wb = w.btts ?? 0.5;

  // Blend DC (85%) + Karlis-Ntzoufras Bivariate Poisson (15%) for the goals-based pillar
  const goalH = biv ? 0.85 * dc.home + 0.15 * biv.home : dc.home;
  const goalD = biv ? 0.85 * dc.draw + 0.15 * biv.draw : dc.draw;
  const goalA = biv ? 0.85 * dc.away + 0.15 * biv.away : dc.away;
  const goalOu = biv ? 0.85 * dc.over[2.5] + 0.15 * biv.over[2.5] : dc.over[2.5];
  const goalBt = biv ? 0.85 * dc.btts + 0.15 * biv.btts : dc.btts;

  const h = w1 * goalH + (1 - w1) * form.home;
  const d = w1 * goalD + (1 - w1) * form.draw;
  const a = w1 * goalA + (1 - w1) * form.away;
  const s = h + d + a;
  return {
    home: h / s,
    draw: d / s,
    away: a / s,
    over25: wo * goalOu + (1 - wo) * form.over25,
    btts: wb * goalBt + (1 - wb) * form.btts,
  };
}

/**
 * 2D Nelder-Mead simplex search finding (lam, nu) whose Dixon-Coles matrix best matches
 * the blended 1X2, O/U 2.5, and BTTS probabilities.
 */
export function blendedMatrix(target: ModelProbs, rho: number, start: [number, number]): number[][] {
  const loss = (v0: number, v1: number) => {
    const lam = Math.exp(Math.max(-2.5, Math.min(2.0, v0)));
    const nu = Math.exp(Math.max(-2.5, Math.min(2.0, v1)));
    const mk = fromMatrix(scoreMatrix(lam, nu, rho));
    const dh = mk.home - target.home;
    const da = mk.away - target.away;
    const do25 = mk.over[2.5] - target.over25;
    const dbt = mk.btts - target.btts;
    return dh * dh + da * da + do25 * do25 + dbt * dbt;
  };

  let simplex: Array<[number, number, number]> = [
    [Math.log(Math.max(0.15, start[0])), Math.log(Math.max(0.15, start[1])), 0],
    [Math.log(Math.max(0.15, start[0])) + 0.08, Math.log(Math.max(0.15, start[1])), 0],
    [Math.log(Math.max(0.15, start[0])), Math.log(Math.max(0.15, start[1])) + 0.08, 0],
  ];
  for (const pt of simplex) pt[2] = loss(pt[0], pt[1]);

  for (let iter = 0; iter < 120; iter++) {
    simplex.sort((a, b) => a[2] - b[2]);
    if (simplex[2][2] - simplex[0][2] < 1e-9) break;
    const c0 = 0.5 * (simplex[0][0] + simplex[1][0]);
    const c1 = 0.5 * (simplex[0][1] + simplex[1][1]);

    // Reflection
    const r0 = c0 + (c0 - simplex[2][0]);
    const r1 = c1 + (c1 - simplex[2][1]);
    const fr = loss(r0, r1);
    if (fr < simplex[1][2] && fr >= simplex[0][2]) {
      simplex[2] = [r0, r1, fr];
    } else if (fr < simplex[0][2]) {
      const e0 = c0 + 2 * (r0 - c0);
      const e1 = c1 + 2 * (r1 - c1);
      const fe = loss(e0, e1);
      simplex[2] = fe < fr ? [e0, e1, fe] : [r0, r1, fr];
    } else {
      const k0 = c0 + 0.5 * (simplex[2][0] - c0);
      const k1 = c1 + 0.5 * (simplex[2][1] - c1);
      const fk = loss(k0, k1);
      if (fk < simplex[2][2]) {
        simplex[2] = [k0, k1, fk];
      } else {
        for (let i = 1; i < 3; i++) {
          simplex[i][0] = simplex[0][0] + 0.5 * (simplex[i][0] - simplex[0][0]);
          simplex[i][1] = simplex[0][1] + 0.5 * (simplex[i][1] - simplex[0][1]);
          simplex[i][2] = loss(simplex[i][0], simplex[i][1]);
        }
      }
    }
  }
  simplex.sort((a, b) => a[2] - b[2]);
  return scoreMatrix(Math.exp(simplex[0][0]), Math.exp(simplex[0][1]), rho);
}

export function kellyStake(p: number, odds: number): number {
  if (odds <= 1) return 0;
  const f = (p * odds - 1) / (odds - 1);
  return Math.min(Math.max(f, 0) * cfg.KELLY_FRACTION, cfg.MAX_STAKE);
}

export function assess(sel: {
  candidate_id: string;
  market: string;
  selection: string;
  price: number | null;
  book: string;
  p_model: number;
  p_dc: number | null;
  p_xgb: number | null;
  p_market: number | null;
}): SelectionAssessment {
  const { price, p_model: pm, p_market: pmk } = sel;
  const p_bet = pmk === null ? pm : (1 - cfg.MARKET_SHRINK) * pm + cfg.MARKET_SHRINK * pmk;
  const checks: boolean[] = [];
  if (pmk !== null) {
    if (sel.p_dc !== null) checks.push(sel.p_dc > pmk);
    if (sel.p_xgb !== null) checks.push(sel.p_xgb > pmk);
  }
  const agree = checks.length ? checks.every(Boolean) : true;

  if (price === null) {
    return {
      ...sel,
      p_bet,
      edge: null,
      raw_edge: null,
      agree,
      value: false,
      confidence: "Low",
      stake: 0,
      no_price: true,
    };
  }

  const edge = p_bet * price - 1;
  const raw_edge = pm * price - 1;
  let value = edge >= cfg.MIN_EDGE && price <= cfg.MAX_ODDS && agree;
  if (pmk === null) {
    value = value && edge >= 2 * cfg.MIN_EDGE;
  }
  const spread = sel.p_dc !== null && sel.p_xgb !== null ? Math.abs(sel.p_dc - sel.p_xgb) : 0;
  let confidence: "High" | "Medium" | "Low" = "Low";
  if (value) {
    confidence = edge >= 0.07 && spread <= 0.05 ? "High" : edge >= 0.05 ? "Medium" : "Low";
  }

  return {
    ...sel,
    p_bet,
    edge,
    raw_edge,
    agree,
    value,
    confidence,
    stake: value ? kellyStake(p_bet, price) : 0,
  };
}
