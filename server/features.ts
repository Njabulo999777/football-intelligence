import * as cfg from "./config.ts";
import type { FormSummary, MatchRow, TeamGameRow } from "./types.ts";

export interface TeamFeatureVector {
  elo_h: number;
  elo_a: number;
  elo_diff: number;
  h_gf: number;
  h_ga: number;
  a_gf: number;
  a_ga: number;
  h_sf: number;
  h_sa: number;
  a_sf: number;
  a_sa: number;
  h_sotf: number;
  h_sota: number;
  a_sotf: number;
  a_sota: number;
  h_pts: number;
  a_pts: number;
  h_pts5: number;
  a_pts5: number;
  h_venue_pts5: number;
  a_venue_pts5: number;
  h_venue_gd5: number;
  a_venue_gd5: number;
  h_rest: number;
  a_rest: number;
  h_sotd: number;
  a_sotd: number;
  h_pyth: number;
  a_pyth: number;
  league_goals: number;
  is_ucl: number;
}

export const FEATURE_KEYS: Array<keyof TeamFeatureVector> = [
  "elo_diff",
  "h_gf",
  "h_ga",
  "a_gf",
  "a_ga",
  "h_sf",
  "h_sa",
  "a_sf",
  "a_sa",
  "h_sotf",
  "h_sota",
  "a_sotf",
  "a_sota",
  "h_pts",
  "a_pts",
  "h_pts5",
  "a_pts5",
  "h_venue_pts5",
  "a_venue_pts5",
  "h_venue_gd5",
  "a_venue_gd5",
  "h_rest",
  "a_rest",
  "h_sotd",
  "a_sotd",
  "h_pyth",
  "a_pyth",
  "league_goals",
  "is_ucl",
];

/**
 * World Football Elo with goal-difference multiplier (matches features.py exactly).
 */
export function computeElo(matches: MatchRow[], k = 20.0, hfa = 60.0) {
  const sorted = [...matches].sort((a, b) => a.dateMs - b.dateMs || a.matchId - b.matchId);
  const ratings: Record<string, number> = {};
  const preByMatchId = new Map<number, [number, number]>();

  for (const m of sorted) {
    const start = cfg.ELO_START[m.comp] ?? 1450;
    const rh = ratings[m.home] ?? start;
    const ra = ratings[m.away] ?? start;
    ratings[m.home] = rh;
    ratings[m.away] = ra;
    preByMatchId.set(m.matchId, [rh, ra]);

    if (m.hg === null || m.ag === null) continue;
    const expH = 1.0 / (1.0 + Math.pow(10, (ra - rh - hfa) / 400));
    const s = m.hg > m.ag ? 1.0 : m.hg === m.ag ? 0.5 : 0.0;
    const gd = Math.abs(m.hg - m.ag);
    const mult = gd <= 1 ? 1.0 : gd === 2 ? 1.5 : (11 + gd) / 8;
    const delta = k * mult * (s - expH);
    ratings[m.home] = rh + delta;
    ratings[m.away] = ra - delta;
  }

  return { preByMatchId, ratings };
}

export function buildTeamLog(matches: MatchRow[]): TeamGameRow[] {
  const out: TeamGameRow[] = [];
  for (const m of matches) {
    if (m.hg === null || m.ag === null) continue;
    const hPts = m.hg > m.ag ? 3 : m.hg === m.ag ? 1 : 0;
    const aPts = m.ag > m.hg ? 3 : m.ag === m.hg ? 1 : 0;
    out.push({
      matchId: m.matchId,
      date: m.date,
      dateMs: m.dateMs,
      comp: m.comp,
      season: m.season,
      team: m.home,
      opp: m.away,
      venue: "H",
      gf: m.hg,
      ga: m.ag,
      sf: m.h_shots,
      sa: m.a_shots,
      sotf: m.h_sot,
      sota: m.a_sot,
      cf: m.h_corners,
      ca: m.a_corners,
      xgf: m.h_xg,
      xga: m.a_xg,
      pts: hPts,
      gd: m.hg - m.ag,
      res: m.hg > m.ag ? "W" : m.hg === m.ag ? "D" : "L",
    });
    out.push({
      matchId: m.matchId,
      date: m.date,
      dateMs: m.dateMs,
      comp: m.comp,
      season: m.season,
      team: m.away,
      opp: m.home,
      venue: "A",
      gf: m.ag,
      ga: m.hg,
      sf: m.a_shots,
      sa: m.h_shots,
      sotf: m.a_sot,
      sota: m.h_sot,
      cf: m.a_corners,
      ca: m.h_corners,
      xgf: m.a_xg,
      xga: m.h_xg,
      pts: aPts,
      gd: m.ag - m.hg,
      res: m.ag > m.hg ? "W" : m.ag === m.hg ? "D" : "L",
    });
  }
  out.sort((a, b) => a.dateMs - b.dateMs || a.matchId - b.matchId);
  return out;
}

function avgNums(vals: Array<number | null | undefined>, fallback: number): number {
  let s = 0;
  let c = 0;
  for (const v of vals) {
    if (v !== null && v !== undefined && Number.isFinite(v)) {
      s += v;
      c++;
    }
  }
  return c > 0 ? s / c : fallback;
}

function avgNumsNullable(vals: Array<number | null | undefined>): number | null {
  let s = 0;
  let c = 0;
  for (const v of vals) {
    if (v !== null && v !== undefined && Number.isFinite(v)) {
      s += v;
      c++;
    }
  }
  return c > 0 ? s / c : null;
}

/**
 * Football Pythagorean Expectation (exponent gamma = 1.35 empirically optimal for soccer).
 */
function pythagoreanExpectation(gf: number, ga: number, gamma = 1.35): number {
  const g1 = Math.pow(Math.max(gf, 0.1), gamma);
  const g2 = Math.pow(Math.max(ga, 0.1), gamma);
  return g1 / (g1 + g2);
}

export function extractFeaturesForMatch(
  historyBefore: MatchRow[],
  home: string,
  away: string,
  comp: string,
  kickoffMs: number,
  precomputedElo?: Record<string, number>
): TeamFeatureVector {
  const ratings = precomputedElo ?? computeElo(historyBefore).ratings;
  const start = cfg.ELO_START[comp] ?? 1450;
  const elo_h = ratings[home] ?? start;
  const elo_a = ratings[away] ?? start;

  const hGames = lastGames(historyBefore, home, kickoffMs, cfg.FORM_WINDOW);
  const aGames = lastGames(historyBefore, away, kickoffMs, cfg.FORM_WINDOW);
  const h5 = hGames.slice(-5);
  const a5 = aGames.slice(-5);
  const hVen = lastGames(historyBefore, home, kickoffMs, 5, "H");
  const aVen = lastGames(historyBefore, away, kickoffMs, 5, "A");

  const h_gf = avgNums(hGames.map((g) => g.gf), 1.35);
  const h_ga = avgNums(hGames.map((g) => g.ga), 1.35);
  const a_gf = avgNums(aGames.map((g) => g.gf), 1.35);
  const a_ga = avgNums(aGames.map((g) => g.ga), 1.35);

  const h_sf = avgNums(hGames.map((g) => g.sf), 12.5);
  const h_sa = avgNums(hGames.map((g) => g.sa), 12.5);
  const a_sf = avgNums(aGames.map((g) => g.sf), 12.5);
  const a_sa = avgNums(aGames.map((g) => g.sa), 12.5);

  const h_sotf = avgNums(hGames.map((g) => g.sotf), 4.4);
  const h_sota = avgNums(hGames.map((g) => g.sota), 4.4);
  const a_sotf = avgNums(aGames.map((g) => g.sotf), 4.4);
  const a_sota = avgNums(aGames.map((g) => g.sota), 4.4);

  const hLast = hGames.length ? hGames[hGames.length - 1].dateMs : null;
  const aLast = aGames.length ? aGames[aGames.length - 1].dateMs : null;
  const h_rest = hLast !== null ? Math.min(21, Math.max(2, (kickoffMs - hLast) / 86400_000)) : 7;
  const a_rest = aLast !== null ? Math.min(21, Math.max(2, (kickoffMs - aLast) / 86400_000)) : 7;

  const compMatches = historyBefore.filter((m) => m.comp === comp && m.hg !== null && m.ag !== null).slice(-300);
  const league_goals = avgNums(
    compMatches.map((m) => (m.hg ?? 0) + (m.ag ?? 0)),
    2.68
  );

  return {
    elo_h,
    elo_a,
    elo_diff: elo_h - elo_a,
    h_gf,
    h_ga,
    a_gf,
    a_ga,
    h_sf,
    h_sa,
    a_sf,
    a_sa,
    h_sotf,
    h_sota,
    a_sotf,
    a_sota,
    h_pts: avgNums(hGames.map((g) => g.pts), 1.38),
    a_pts: avgNums(aGames.map((g) => g.pts), 1.38),
    h_pts5: avgNums(h5.map((g) => g.pts), 1.38),
    a_pts5: avgNums(a5.map((g) => g.pts), 1.38),
    h_venue_pts5: avgNums(hVen.map((g) => g.pts), 1.55),
    a_venue_pts5: avgNums(aVen.map((g) => g.pts), 1.15),
    h_venue_gd5: avgNums(hVen.map((g) => g.gd), 0.25),
    a_venue_gd5: avgNums(aVen.map((g) => g.gd), -0.25),
    h_rest,
    a_rest,
    h_sotd: h_sotf - h_sota,
    a_sotd: a_sotf - a_sota,
    h_pyth: pythagoreanExpectation(h_gf, h_ga),
    a_pyth: pythagoreanExpectation(a_gf, a_ga),
    league_goals,
    is_ucl: comp === "UCL" ? 1 : 0,
  };
}

/**
 * Fast single-pass feature builder across all historical matches (no look-ahead).
 */
export function buildAllFeatures(matches: MatchRow[]): Map<number, TeamFeatureVector> {
  const sorted = [...matches]
    .filter((m) => m.hg !== null && m.ag !== null)
    .sort((a, b) => a.dateMs - b.dateMs || a.matchId - b.matchId);
  const { preByMatchId } = computeElo(sorted);
  const teamHist = new Map<string, TeamGameRow[]>();
  const compGoals = new Map<string, number[]>();
  const out = new Map<number, TeamFeatureVector>();

  for (const m of sorted) {
    const [elo_h, elo_a] = preByMatchId.get(m.matchId) ?? [1500, 1500];
    const hAll = teamHist.get(m.home) ?? [];
    const aAll = teamHist.get(m.away) ?? [];
    const hGames = hAll.slice(-cfg.FORM_WINDOW);
    const aGames = aAll.slice(-cfg.FORM_WINDOW);
    const h5 = hAll.slice(-5);
    const a5 = aAll.slice(-5);
    const hVen = hAll.filter((g) => g.venue === "H").slice(-5);
    const aVen = aAll.filter((g) => g.venue === "A").slice(-5);

    const h_gf = avgNums(hGames.map((g) => g.gf), 1.35);
    const h_ga = avgNums(hGames.map((g) => g.ga), 1.35);
    const a_gf = avgNums(aGames.map((g) => g.gf), 1.35);
    const a_ga = avgNums(aGames.map((g) => g.ga), 1.35);

    const h_sf = avgNums(hGames.map((g) => g.sf), 12.5);
    const h_sa = avgNums(hGames.map((g) => g.sa), 12.5);
    const a_sf = avgNums(aGames.map((g) => g.sf), 12.5);
    const a_sa = avgNums(aGames.map((g) => g.sa), 12.5);

    const h_sotf = avgNums(hGames.map((g) => g.sotf), 4.4);
    const h_sota = avgNums(hGames.map((g) => g.sota), 4.4);
    const a_sotf = avgNums(aGames.map((g) => g.sotf), 4.4);
    const a_sota = avgNums(aGames.map((g) => g.sota), 4.4);

    const hLast = hAll.length ? hAll[hAll.length - 1].dateMs : null;
    const aLast = aAll.length ? aAll[aAll.length - 1].dateMs : null;
    const h_rest = hLast !== null ? Math.min(21, Math.max(2, (m.dateMs - hLast) / 86400_000)) : 7;
    const a_rest = aLast !== null ? Math.min(21, Math.max(2, (m.dateMs - aLast) / 86400_000)) : 7;

    const cg = compGoals.get(m.comp) ?? [];
    const league_goals = cg.length >= 20 ? avgNums(cg.slice(-300), 2.68) : 2.68;

    out.set(m.matchId, {
      elo_h,
      elo_a,
      elo_diff: elo_h - elo_a,
      h_gf,
      h_ga,
      a_gf,
      a_ga,
      h_sf,
      h_sa,
      a_sf,
      a_sa,
      h_sotf,
      h_sota,
      a_sotf,
      a_sota,
      h_pts: avgNums(hGames.map((g) => g.pts), 1.38),
      a_pts: avgNums(aGames.map((g) => g.pts), 1.38),
      h_pts5: avgNums(h5.map((g) => g.pts), 1.38),
      a_pts5: avgNums(a5.map((g) => g.pts), 1.38),
      h_venue_pts5: avgNums(hVen.map((g) => g.pts), 1.55),
      a_venue_pts5: avgNums(aVen.map((g) => g.pts), 1.15),
      h_venue_gd5: avgNums(hVen.map((g) => g.gd), 0.25),
      a_venue_gd5: avgNums(aVen.map((g) => g.gd), -0.25),
      h_rest,
      a_rest,
      h_sotd: h_sotf - h_sota,
      a_sotd: a_sotf - a_sota,
      h_pyth: pythagoreanExpectation(h_gf, h_ga),
      a_pyth: pythagoreanExpectation(a_gf, a_ga),
      league_goals,
      is_ucl: m.comp === "UCL" ? 1 : 0,
    });

    // Update histories AFTER computing pre-match features (strict no look-ahead)
    const hg = m.hg!;
    const ag = m.ag!;
    const hRow: TeamGameRow = {
      matchId: m.matchId,
      date: m.date,
      dateMs: m.dateMs,
      comp: m.comp,
      season: m.season,
      team: m.home,
      opp: m.away,
      venue: "H",
      gf: hg,
      ga: ag,
      sf: m.h_shots,
      sa: m.a_shots,
      sotf: m.h_sot,
      sota: m.a_sot,
      cf: m.h_corners,
      ca: m.a_corners,
      xgf: m.h_xg,
      xga: m.a_xg,
      pts: hg > ag ? 3 : hg === ag ? 1 : 0,
      gd: hg - ag,
      res: hg > ag ? "W" : hg === ag ? "D" : "L",
    };
    const aRow: TeamGameRow = {
      matchId: m.matchId,
      date: m.date,
      dateMs: m.dateMs,
      comp: m.comp,
      season: m.season,
      team: m.away,
      opp: m.home,
      venue: "A",
      gf: ag,
      ga: hg,
      sf: m.a_shots,
      sa: m.h_shots,
      sotf: m.a_sot,
      sota: m.h_sot,
      cf: m.a_corners,
      ca: m.h_corners,
      xgf: m.a_xg,
      xga: m.h_xg,
      pts: ag > hg ? 3 : ag === hg ? 1 : 0,
      gd: ag - hg,
      res: ag > hg ? "W" : ag === hg ? "D" : "L",
    };
    hAll.push(hRow);
    aAll.push(aRow);
    teamHist.set(m.home, hAll);
    teamHist.set(m.away, aAll);
    cg.push(hg + ag);
    compGoals.set(m.comp, cg);
  }

  return out;
}

export function lastGames(
  matches: MatchRow[],
  team: string,
  beforeMs: number,
  n = 10,
  venue?: "H" | "A"
): TeamGameRow[] {
  const rows: TeamGameRow[] = [];
  for (const m of matches) {
    if (m.hg === null || m.ag === null || m.dateMs >= beforeMs) continue;
    if (m.home === team && (!venue || venue === "H")) {
      rows.push({
        matchId: m.matchId,
        date: m.date,
        dateMs: m.dateMs,
        comp: m.comp,
        season: m.season,
        team,
        opp: m.away,
        venue: "H",
        gf: m.hg,
        ga: m.ag,
        sf: m.h_shots,
        sa: m.a_shots,
        sotf: m.h_sot,
        sota: m.a_sot,
        cf: m.h_corners,
        ca: m.a_corners,
        xgf: m.h_xg,
        xga: m.a_xg,
        pts: m.hg > m.ag ? 3 : m.hg === m.ag ? 1 : 0,
        gd: m.hg - m.ag,
        res: m.hg > m.ag ? "W" : m.hg === m.ag ? "D" : "L",
      });
    } else if (m.away === team && (!venue || venue === "A")) {
      rows.push({
        matchId: m.matchId,
        date: m.date,
        dateMs: m.dateMs,
        comp: m.comp,
        season: m.season,
        team,
        opp: m.home,
        venue: "A",
        gf: m.ag,
        ga: m.hg,
        sf: m.a_shots,
        sa: m.h_shots,
        sotf: m.a_sot,
        sota: m.h_sot,
        cf: m.a_corners,
        ca: m.h_corners,
        xgf: m.a_xg,
        xga: m.h_xg,
        pts: m.ag > m.hg ? 3 : m.ag === m.hg ? 1 : 0,
        gd: m.ag - m.hg,
        res: m.ag > m.hg ? "W" : m.ag === m.hg ? "D" : "L",
      });
    }
  }
  rows.sort((a, b) => a.dateMs - b.dateMs || a.matchId - b.matchId);
  return rows.slice(-n);
}

export function h2hMatches(matches: MatchRow[], a: string, b: string, beforeMs: number, n = 8): MatchRow[] {
  return matches
    .filter(
      (m) =>
        m.hg !== null &&
        m.ag !== null &&
        m.dateMs < beforeMs &&
        ((m.home === a && m.away === b) || (m.home === b && m.away === a))
    )
    .sort((x, y) => x.dateMs - y.dateMs)
    .slice(-n);
}

export function summariseForm(games: TeamGameRow[]): FormSummary {
  const n = games.length;
  if (!n) {
    return {
      n: 0,
      w: 0,
      d: 0,
      l: 0,
      gf: 0,
      ga: 0,
      ppg: 0,
      gf_pg: null,
      ga_pg: null,
      xgf: null,
      xga: null,
      sf: null,
      sa: null,
      sotf: null,
      sota: null,
      cf: null,
      ca: null,
      g_minus_xg: null,
    };
  }
  const w = games.filter((g) => g.res === "W").length;
  const d = games.filter((g) => g.res === "D").length;
  const l = games.filter((g) => g.res === "L").length;
  const gf = games.reduce((s, g) => s + g.gf, 0);
  const ga = games.reduce((s, g) => s + g.ga, 0);
  const xgGames = games.filter((g) => g.xgf !== null && Number.isFinite(g.xgf));
  const g_minus_xg = xgGames.length
    ? (xgGames.reduce((s, g) => s + g.gf, 0) - xgGames.reduce((s, g) => s + (g.xgf ?? 0), 0)) /
      xgGames.length
    : null;

  return {
    n,
    w,
    d,
    l,
    gf,
    ga,
    ppg: games.reduce((s, g) => s + g.pts, 0) / n,
    gf_pg: gf / n,
    ga_pg: ga / n,
    xgf: avgNumsNullable(games.map((g) => g.xgf)),
    xga: avgNumsNullable(games.map((g) => g.xga)),
    sf: avgNumsNullable(games.map((g) => g.sf)),
    sa: avgNumsNullable(games.map((g) => g.sa)),
    sotf: avgNumsNullable(games.map((g) => g.sotf)),
    sota: avgNumsNullable(games.map((g) => g.sota)),
    cf: avgNumsNullable(games.map((g) => g.cf)),
    ca: avgNumsNullable(games.map((g) => g.ca)),
    g_minus_xg,
  };
}
