import * as cfg from "./config.ts";
import { FEATURE_KEYS, type TeamFeatureVector } from "./features.ts";
import type { MatchRow, ModelProbs } from "./types.ts";

interface StandardizedStats {
  means: number[];
  stds: number[];
}

function vectorize(f: TeamFeatureVector): number[] {
  return FEATURE_KEYS.map((k) => {
    const v = f[k];
    return Number.isFinite(v) ? v : 0;
  });
}

function fitStandardizer(X: number[][]): StandardizedStats {
  const d = FEATURE_KEYS.length;
  const n = Math.max(1, X.length);
  const means = new Array(d).fill(0);
  const stds = new Array(d).fill(1);
  for (let i = 0; i < X.length; i++) {
    for (let j = 0; j < d; j++) means[j] += X[i][j];
  }
  for (let j = 0; j < d; j++) means[j] /= n;
  for (let i = 0; i < X.length; i++) {
    for (let j = 0; j < d; j++) {
      const diff = X[i][j] - means[j];
      stds[j] += diff * diff;
    }
  }
  for (let j = 0; j < d; j++) {
    stds[j] = Math.sqrt(stds[j] / n);
    if (stds[j] < 1e-6) stds[j] = 1;
  }
  return { means, stds };
}

function applyStandardizer(x: number[], s: StandardizedStats): number[] {
  return x.map((v, j) => Math.max(-4, Math.min(4, (v - s.means[j]) / s.stds[j])));
}

function sigmoid(z: number): number {
  const c = Math.max(-20, Math.min(20, z));
  return 1 / (1 + Math.exp(-c));
}

function softmax3(z0: number, z1: number, z2: number): [number, number, number] {
  const m = Math.max(z0, z1, z2);
  const e0 = Math.exp(z0 - m);
  const e1 = Math.exp(z1 - m);
  const e2 = Math.exp(z2 - m);
  const s = e0 + e1 + e2;
  return [e0 / s, e1 / s, e2 / s];
}

/**
 * Independent feature-driven model (Elo, rolling goals, shots, SoT, Pythagorean expectation,
 * venue form, rest days) trained with L2-regularized multinomial softmax (1X2) and binary
 * logistic regression (O/U 2.5 & BTTS). Never sees bookmaker odds.
 */
export class FormFeatureModel {
  private stats: StandardizedStats = {
    means: new Array(FEATURE_KEYS.length).fill(0),
    stds: new Array(FEATURE_KEYS.length).fill(1),
  };
  private w1x2: [number[], number[], number[]] = [[], [], []];
  private b1x2: [number, number, number] = [0.22, -0.18, -0.04];
  private wOu: number[] = [];
  private bOu = 0.0;
  private wBtts: number[] = [];
  private bBtts = 0.0;
  public meta: {
    trained_until: string;
    n_train: number;
    valid_logloss: Record<string, number>;
    base_logloss: Record<string, number>;
  } = {
    trained_until: "",
    n_train: 0,
    valid_logloss: {},
    base_logloss: {},
  };

  train(matches: MatchRow[], featureMap: Map<number, TeamFeatureVector>, asofMs?: number): this {
    const completed = matches
      .filter(
        (m) =>
          m.hg !== null &&
          m.ag !== null &&
          featureMap.has(m.matchId) &&
          (asofMs === undefined || m.dateMs < asofMs)
      )
      .sort((a, b) => a.dateMs - b.dateMs);

    if (completed.length < 40) return this;

    const minDateMs = completed[0].dateMs;
    const burnInMs = minDateMs + cfg.XGB_BURN_IN_DAYS * 86400_000;
    let trainRows = completed.filter((m) => m.dateMs >= burnInMs);
    if (trainRows.length < 60) trainRows = completed;

    const rawX = trainRows.map((m) => vectorize(featureMap.get(m.matchId)!));
    this.stats = fitStandardizer(rawX);
    const X = rawX.map((row) => applyStandardizer(row, this.stats));

    const y1x2 = trainRows.map((m) => (m.hg! > m.ag! ? 0 : m.hg! === m.ag! ? 1 : 2));
    const yOu = trainRows.map((m) => (m.hg! + m.ag! > 2.5 ? 1 : 0));
    const yBtts = trainRows.map((m) => (m.hg! > 0 && m.ag! > 0 ? 1 : 0));

    const D = FEATURE_KEYS.length;
    const N = X.length;
    const reg = 0.04;

    // Fit 3-class softmax (1X2) via batch L2-regularized gradient descent
    const W: [number[], number[], number[]] = [
      new Array(D).fill(0),
      new Array(D).fill(0),
      new Array(D).fill(0),
    ];
    const B: [number, number, number] = [0.2, -0.2, 0.0];
    const lr = 0.14;
    for (let epoch = 0; epoch < 140; epoch++) {
      const gW: [number[], number[], number[]] = [
        new Array(D).fill(0),
        new Array(D).fill(0),
        new Array(D).fill(0),
      ];
      const gB: [number, number, number] = [0, 0, 0];
      for (let i = 0; i < N; i++) {
        const xi = X[i];
        let z0 = B[0], z1 = B[1], z2 = B[2];
        for (let j = 0; j < D; j++) {
          z0 += W[0][j] * xi[j];
          z1 += W[1][j] * xi[j];
          z2 += W[2][j] * xi[j];
        }
        const probs = softmax3(z0, z1, z2);
        const yi = y1x2[i];
        for (let c = 0; c < 3; c++) {
          const diff = probs[c] - (yi === c ? 1 : 0);
          gB[c] += diff;
          for (let j = 0; j < D; j++) gW[c][j] += diff * xi[j];
        }
      }
      const step = lr / (1 + epoch * 0.015);
      for (let c = 0; c < 3; c++) {
        B[c] -= (step * gB[c]) / N;
        for (let j = 0; j < D; j++) {
          W[c][j] -= step * (gW[c][j] / N + reg * W[c][j]);
        }
      }
    }
    this.w1x2 = W;
    this.b1x2 = B;

    // Helper for binary logistic regression
    const fitBinary = (y: number[]): { w: number[]; b: number } => {
      const w = new Array(D).fill(0);
      const meanY = y.reduce((s, v) => s + v, 0) / N;
      let b = Math.log(Math.max(0.05, meanY) / Math.max(0.05, 1 - meanY));
      for (let epoch = 0; epoch < 130; epoch++) {
        const gw = new Array(D).fill(0);
        let gb = 0;
        for (let i = 0; i < N; i++) {
          const xi = X[i];
          let z = b;
          for (let j = 0; j < D; j++) z += w[j] * xi[j];
          const diff = sigmoid(z) - y[i];
          gb += diff;
          for (let j = 0; j < D; j++) gw[j] += diff * xi[j];
        }
        const step = 0.14 / (1 + epoch * 0.015);
        b -= (step * gb) / N;
        for (let j = 0; j < D; j++) {
          w[j] -= step * (gw[j] / N + reg * w[j]);
        }
      }
      return { w, b };
    };

    const ouFit = fitBinary(yOu);
    this.wOu = ouFit.w;
    this.bOu = ouFit.b;

    const bttsFit = fitBinary(yBtts);
    this.wBtts = bttsFit.w;
    this.bBtts = bttsFit.b;

    // Hold-out metrics on final 15%
    const cut = Math.floor(N * 0.85);
    const valN = Math.max(1, N - cut);
    let ll1 = 0, llOu = 0, llBt = 0;
    for (let i = cut; i < N; i++) {
      const p = this.predictStandardized(X[i]);
      const p1 = [p.home, p.draw, p.away][y1x2[i]];
      ll1 -= Math.log(Math.max(1e-9, p1));
      llOu -= yOu[i] ? Math.log(Math.max(1e-9, p.over25)) : Math.log(Math.max(1e-9, 1 - p.over25));
      llBt -= yBtts[i] ? Math.log(Math.max(1e-9, p.btts)) : Math.log(Math.max(1e-9, 1 - p.btts));
    }

    this.meta = {
      trained_until: trainRows[trainRows.length - 1].date,
      n_train: N,
      valid_logloss: {
        "1x2": ll1 / valN,
        ou25: llOu / valN,
        btts: llBt / valN,
      },
      base_logloss: { "1x2": 1.07, ou25: 0.692, btts: 0.688 },
    };

    return this;
  }

  private predictStandardized(x: number[]): ModelProbs {
    const D = FEATURE_KEYS.length;
    if (!this.w1x2[0].length) {
      return { home: 0.44, draw: 0.27, away: 0.29, over25: 0.51, btts: 0.52 };
    }
    let z0 = this.b1x2[0], z1 = this.b1x2[1], z2 = this.b1x2[2];
    let zOu = this.bOu;
    let zBt = this.bBtts;
    for (let j = 0; j < D; j++) {
      z0 += this.w1x2[0][j] * x[j];
      z1 += this.w1x2[1][j] * x[j];
      z2 += this.w1x2[2][j] * x[j];
      zOu += this.wOu[j] * x[j];
      zBt += this.wBtts[j] * x[j];
    }
    const [home, draw, away] = softmax3(z0, z1, z2);
    return {
      home,
      draw,
      away,
      over25: sigmoid(zOu),
      btts: sigmoid(zBt),
    };
  }

  predictOne(f: TeamFeatureVector): ModelProbs {
    const x = applyStandardizer(vectorize(f), this.stats);
    return this.predictStandardized(x);
  }
}
