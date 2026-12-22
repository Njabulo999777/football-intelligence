import * as cfg from "./config.ts";
import type { MatchRow } from "./types.ts";

const FACTORIAL = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800, 39916800];

export function poissonPmf(k: number, lam: number): number {
  if (lam <= 0) return k === 0 ? 1 : 0;
  return (Math.exp(-lam) * Math.pow(lam, k)) / (FACTORIAL[k] ?? 1);
}

/**
 * Dixon-Coles (1997) scoreline probability matrix P(home=i, away=j)
 * with low-score correlation adjustment tau(i, j; lam, nu, rho).
 */
export function scoreMatrix(
  lam: number,
  nu: number,
  rho: number,
  maxGoals = cfg.DC_MAX_GOALS
): number[][] {
  const n = maxGoals + 1;
  const px = Array.from({ length: n }, (_, g) => poissonPmf(g, lam));
  const py = Array.from({ length: n }, (_, g) => poissonPmf(g, nu));
  const M: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => px[i] * py[j])
  );

  // Clamp tau factors to stay strictly positive even at extreme lambdas
  const t00 = Math.max(0.05, 1 - lam * nu * rho);
  const t01 = Math.max(0.05, 1 + lam * rho);
  const t10 = Math.max(0.05, 1 + nu * rho);
  const t11 = Math.max(0.05, 1 - rho);
  M[0][0] *= t00;
  M[0][1] *= t01;
  M[1][0] *= t10;
  M[1][1] *= t11;

  let sum = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) sum += M[i][j];
  }
  if (sum > 0) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) M[i][j] /= sum;
    }
  }
  return M;
}

/**
 * Karlis-Ntzoufras (2003) Bivariate Poisson scoreline matrix:
 * X = X1 + X3, Y = X2 + X3 where X3 ~ Poisson(lambda3) captures shared match tempo.
 */
export function bivariatePoissonMatrix(
  lam: number,
  nu: number,
  lambda3 = 0.08,
  maxGoals = cfg.DC_MAX_GOALS
): number[][] {
  const cov = Math.max(0, Math.min(lambda3, lam * 0.25, nu * 0.25));
  const l1 = Math.max(0.05, lam - cov);
  const l2 = Math.max(0.05, nu - cov);
  const n = maxGoals + 1;
  const p1 = Array.from({ length: n }, (_, g) => poissonPmf(g, l1));
  const p2 = Array.from({ length: n }, (_, g) => poissonPmf(g, l2));
  const p3 = Array.from({ length: n }, (_, g) => poissonPmf(g, cov));

  const M: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  let sum = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const m = Math.min(i, j);
      let prob = 0;
      for (let k = 0; k <= m; k++) {
        prob += p1[i - k] * p2[j - k] * p3[k];
      }
      M[i][j] = prob;
      sum += prob;
    }
  }
  if (sum > 0) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) M[i][j] /= sum;
    }
  }
  return M;
}

export class DixonColes {
  xi: number;
  reg: number;
  att: Record<string, number> = {};
  dfn: Record<string, number> = {};
  n_eff: Record<string, number> = {};
  home_adv: Record<string, number> = {};
  mu = Math.log(1.35);
  rho = -0.045;
  fitted_until = "";
  team_comp: Record<string, string> = {};
  converged = false;

  constructor(xi = cfg.DC_XI, reg = cfg.DC_REG) {
    this.xi = xi;
    this.reg = reg;
  }

  fit(matches: MatchRow[], asofMs?: number): this {
    const completed = matches.filter((m) => m.hg !== null && m.ag !== null);
    if (!completed.length) return this;

    const maxDateMs = completed.reduce((acc, m) => Math.max(acc, m.dateMs), 0);
    const refMs = asofMs !== undefined ? asofMs : maxDateMs + 86400_000;

    const rows: MatchRow[] = [];
    const weights: number[] = [];
    for (const m of completed) {
      if (m.dateMs >= refMs) continue;
      const daysAgo = (refMs - m.dateMs) / 86400_000;
      const w = Math.exp(-this.xi * daysAgo);
      if (w > 0.02) {
        rows.push(m);
        weights.push(w);
      }
    }
    if (!rows.length) return this;

    const teamSet = new Set<string>();
    const compSet = new Set<string>();
    for (const r of rows) {
      teamSet.add(r.home);
      teamSet.add(r.away);
      compSet.add(r.comp);
    }
    const teams = Array.from(teamSet).sort();
    const comps = Array.from(compSet).sort();
    const tix = new Map<string, number>();
    const cix = new Map<string, number>();
    teams.forEach((t, i) => tix.set(t, i));
    comps.forEach((c, i) => cix.set(c, i));

    const T = teams.length;
    const C = comps.length;
    const N = rows.length;
    const hi = new Int32Array(N);
    const ai = new Int32Array(N);
    const ci = new Int32Array(N);
    const x = new Float64Array(N);
    const y = new Float64Array(N);
    const w = new Float64Array(N);

    let sumWX = 0;
    let sumW = 0;
    for (let k = 0; k < N; k++) {
      hi[k] = tix.get(rows[k].home)!;
      ai[k] = tix.get(rows[k].away)!;
      ci[k] = cix.get(rows[k].comp)!;
      x[k] = rows[k].hg!;
      y[k] = rows[k].ag!;
      w[k] = weights[k];
      sumWX += w[k] * x[k];
      sumW += w[k];
    }

    // Parameter vector: [mu0, hadv[0..C-1], att[0..T-1], dfn[0..T-1], rho]
    const D = 1 + C + 2 * T + 1;
    const p = new Float64Array(D);
    p[0] = Math.log(Math.max(sumWX / Math.max(sumW, 1e-9), 0.5)) - 0.1;
    for (let c = 0; c < C; c++) p[1 + c] = 0.24;
    p[D - 1] = -0.04;

    const grad = new Float64Array(D);
    const mAdam = new Float64Array(D);
    const vAdam = new Float64Array(D);

    const evalGrad = (params: Float64Array, outGrad: Float64Array): number => {
      outGrad.fill(0);
      const mu0 = params[0];
      const rho = params[D - 1];
      let nll = 0;

      for (let k = 0; k < N; k++) {
        const h = hi[k];
        const a = ai[k];
        const c = ci[k];
        const xk = x[k];
        const yk = y[k];
        const wk = w[k];

        const logLam = Math.max(-3, Math.min(3, mu0 + params[1 + c] + params[1 + C + h] - params[1 + C + T + a]));
        const logNu = Math.max(-3, Math.min(3, mu0 + params[1 + C + a] - params[1 + C + T + h]));
        const lam = Math.exp(logLam);
        const nu = Math.exp(logNu);

        let tau = 1;
        let dl = 0;
        let dn = 0;
        let dr = 0;
        if (xk === 0 && yk === 0) {
          tau = Math.max(1e-6, 1 - lam * nu * rho);
          dl = (-lam * nu * rho) / tau;
          dn = dl;
          dr = (-lam * nu) / tau;
        } else if (xk === 0 && yk === 1) {
          tau = Math.max(1e-6, 1 + lam * rho);
          dl = (lam * rho) / tau;
          dr = lam / tau;
        } else if (xk === 1 && yk === 0) {
          tau = Math.max(1e-6, 1 + nu * rho);
          dn = (nu * rho) / tau;
          dr = nu / tau;
        } else if (xk === 1 && yk === 1) {
          tau = Math.max(1e-6, 1 - rho);
          dr = -1 / tau;
        }

        nll -= wk * (Math.log(tau) + xk * logLam - lam + yk * logNu - nu);
        const gl = wk * (xk - lam + dl);
        const gn = wk * (yk - nu + dn);

        outGrad[0] -= gl + gn;
        outGrad[1 + c] -= gl;
        outGrad[1 + C + h] -= gl;
        outGrad[1 + C + a] -= gn;
        outGrad[1 + C + T + a] += gl;
        outGrad[1 + C + T + h] += gn;
        outGrad[D - 1] -= wk * dr;
      }

      let pen = 0;
      for (let t = 0; t < T; t++) {
        const at = params[1 + C + t];
        const df = params[1 + C + T + t];
        pen += 0.5 * this.reg * (at * at + df * df);
        outGrad[1 + C + t] += this.reg * at;
        outGrad[1 + C + T + t] += this.reg * df;
      }
      return nll + pen;
    };

    // Fast Adam optimization with cosine decay (converges cleanly in ~180 steps in <25ms)
    const beta1 = 0.9;
    const beta2 = 0.999;
    const eps = 1e-8;
    let prevLoss = Infinity;
    const maxIter = 200;

    for (let iter = 1; iter <= maxIter; iter++) {
      const loss = evalGrad(p, grad);
      const lr = 0.045 * (0.2 + 0.8 * Math.cos((Math.PI * iter) / (2 * maxIter)));
      const b1c = 1 - Math.pow(beta1, iter);
      const b2c = 1 - Math.pow(beta2, iter);

      for (let d = 0; d < D; d++) {
        const g = grad[d];
        mAdam[d] = beta1 * mAdam[d] + (1 - beta1) * g;
        vAdam[d] = beta2 * vAdam[d] + (1 - beta2) * g * g;
        const mHat = mAdam[d] / b1c;
        const vHat = vAdam[d] / b2c;
        p[d] -= (lr * mHat) / (Math.sqrt(vHat) + eps);
      }
      // Clamp rho to [-0.2, 0.2] as in dixon_coles.py
      p[D - 1] = Math.max(-0.2, Math.min(0.2, p[D - 1]));

      // Re-center attack ratings around 0 for identifiability
      let meanAtt = 0;
      for (let t = 0; t < T; t++) meanAtt += p[1 + C + t];
      meanAtt /= T;
      for (let t = 0; t < T; t++) {
        p[1 + C + t] -= meanAtt;
        p[1 + C + T + t] -= meanAtt;
      }

      if (Math.abs(prevLoss - loss) < 1e-5 && iter > 40) {
        this.converged = true;
        break;
      }
      prevLoss = loss;
    }

    this.mu = p[0];
    this.rho = p[D - 1];
    this.home_adv = {};
    for (let c = 0; c < C; c++) this.home_adv[comps[c]] = p[1 + c];
    this.att = {};
    this.dfn = {};
    const neff = new Float64Array(T);
    for (let k = 0; k < N; k++) {
      neff[hi[k]] += w[k];
      neff[ai[k]] += w[k];
    }
    this.n_eff = {};
    for (let t = 0; t < T; t++) {
      this.att[teams[t]] = p[1 + C + t];
      this.dfn[teams[t]] = p[1 + C + T + t];
      this.n_eff[teams[t]] = neff[t];
    }

    this.team_comp = {};
    const dom = rows.filter((r) => r.comp !== "UCL").sort((a, b) => a.dateMs - b.dateMs);
    for (const r of dom) {
      this.team_comp[r.home] = r.comp;
      this.team_comp[r.away] = r.comp;
    }
    this.fitted_until = new Date(refMs).toISOString().slice(0, 10);
    return this;
  }

  expectedGoals(home: string, away: string, comp: string): [number, number] {
    const advVals = Object.values(this.home_adv);
    const meanAdv = advVals.length ? advVals.reduce((a, b) => a + b, 0) / advVals.length : 0.24;
    const hadv = this.home_adv[comp] ?? meanAdv;
    const lam = Math.exp(this.mu + hadv + (this.att[home] ?? 0) - (this.dfn[away] ?? 0));
    const nu = Math.exp(this.mu + (this.att[away] ?? 0) - (this.dfn[home] ?? 0));
    return [lam, nu];
  }

  predict(home: string, away: string, comp: string) {
    const [lam, nu] = this.expectedGoals(home, away, comp);
    const flags: string[] = [];
    for (const t of [home, away]) {
      if ((this.n_eff[t] ?? 0) < cfg.DC_LOW_DATA) {
        flags.push(`${t}: little recent data (Dixon-Coles leans on the league average)`);
      }
    }
    return {
      lam,
      nu,
      rho: this.rho,
      matrix: scoreMatrix(lam, nu, this.rho),
      bivariateMatrix: bivariatePoissonMatrix(lam, nu, 0.08),
      flags,
    };
  }

  ratingLine(team: string): string {
    const comp = this.team_comp[team];
    if (this.att[team] === undefined || !comp) return `${team}: no rating`;
    const peers = Object.entries(this.team_comp)
      .filter(([t, c]) => c === comp && (this.n_eff[t] ?? 0) > 2)
      .map(([t]) => t);
    const ra = 1 + peers.filter((t) => (this.att[t] ?? 0) > this.att[team]).length;
    const rd = 1 + peers.filter((t) => (this.dfn[t] ?? 0) > this.dfn[team]).length;
    const fmt = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}`;
    return `${team}: attack ${fmt(this.att[team])} (#${ra}), defence ${fmt(this.dfn[team])} (#${rd}) among ${peers.length} ${comp} teams`;
  }
}
