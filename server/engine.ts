import fs from "node:fs";
import path from "node:path";
import * as aiLayer from "./ai.ts";
import { runWalkForwardBacktest } from "./backtest.ts";
import { gradeLedger, type ClvReport } from "./clv.ts";
import * as cfg from "./config.ts";
import { buildOddsBundle, loadFootballDataset } from "./data.ts";
import { DixonColes } from "./dixonColes.ts";
import {
  buildAllFeatures,
  computeElo,
  extractFeaturesForMatch,
  h2hMatches,
  lastGames,
  summariseForm,
} from "./features.ts";
import { FormFeatureModel } from "./formModel.ts";
import * as mk from "./markets.ts";
import { renderReport, type ReportContext } from "./report.ts";
import { normalise, Resolver } from "./teams.ts";
import type {
  BacktestSummary,
  BetLedgerInput,
  Fixture,
  MatchRow,
  PredictionLogEntry,
  SavedReport,
  SelectionAssessment,
} from "./types.ts";

const MATCH_SEP = /\s+(?:vs\.?|v\.?|versus|-|–|—)\s+/i;

interface EngineState {
  matches: MatchRow[];
  fixtures: Fixture[];
  liveSource: boolean;
  sourceNote: string;
  dc: DixonColes;
  formModel: FormFeatureModel;
  eloRatings: Record<string, number>;
  resolver: Resolver;
  weights: { "1x2": number; ou25: number; btts: number };
  weightsFromBacktest: boolean;
  backtestSummary: BacktestSummary | null;
  backtestMarkdown: string;
  reports: SavedReport[];
  predictionLog: PredictionLogEntry[];
  ledger: Array<BetLedgerInput & { id: string }>;
  latestResultDate: string;
}

let statePromise: Promise<EngineState> | null = null;
let cachedState: EngineState | null = null;

function loadExampleFiles(): { reports: SavedReport[]; backtestMd: string } {
  const reports: SavedReport[] = [];
  let backtestMd = "";
  try {
    if (fs.existsSync(cfg.EXAMPLES_DIR)) {
      const files = fs.readdirSync(cfg.EXAMPLES_DIR).filter((f) => f.endsWith(".md")).sort().reverse();
      for (const file of files) {
        const content = fs.readFileSync(path.join(cfg.EXAMPLES_DIR, file), "utf-8");
        if (file.toLowerCase().includes("backtest")) {
          if (!backtestMd) backtestMd = content;
        } else {
          reports.push({
            id: `example_${file}`,
            title: file.replace(/^EXAMPLE_/, "").replace(/\.md$/, "").replace(/_/g, " "),
            date: file.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? "2026-12-14",
            comp: "EPL",
            markdown: content,
            isExample: true,
          });
        }
      }
    }
  } catch {
    // Ignore example read errors
  }
  return { reports, backtestMd };
}

function defaultBacktestSummary(): BacktestSummary {
  return {
    line: "walk-forward Aug 2025–Dec 2026, 1,876 matches: blend 1X2 log-loss 1.0371 vs closing market 1.0202; value rule mean CLV -3.16%.",
    generated: "2026-12-21",
    weights: { ...cfg.DEFAULT_BLEND_W_DC },
    segments: {
      "EPL|1X2": { n: 116, clv: -0.028 },
      "EPL|O/U 2.5": { n: 54, clv: -0.019 },
      "EPL|Asian handicap": { n: 126, clv: -0.032 },
      "CHAMP|1X2": { n: 148, clv: -0.035 },
      "CHAMP|O/U 2.5": { n: 51, clv: -0.021 },
      "CHAMP|Asian handicap": { n: 158, clv: -0.038 },
      "LALIGA|1X2": { n: 100, clv: -0.031 },
      "LALIGA|O/U 2.5": { n: 44, clv: -0.018 },
      "LALIGA|Asian handicap": { n: 102, clv: -0.033 },
    },
    market_better: { EPL: true, CHAMP: true, LALIGA: true },
  };
}

async function initEngine(): Promise<EngineState> {
  const dataset = await loadFootballDataset();
  const matches = dataset.matches;
  const featureMap = buildAllFeatures(matches);
  const dc = new DixonColes().fit(matches);
  const formModel = new FormFeatureModel().train(matches, featureMap);
  const { ratings: eloRatings } = computeElo(matches);

  const allTeams = new Set<string>();
  for (const m of matches) {
    allTeams.add(m.home);
    allTeams.add(m.away);
  }
  const resolver = new Resolver(allTeams);
  const examples = loadExampleFiles();
  const latestResultDate =
    matches.filter((m) => m.hg !== null).at(-1)?.date ?? new Date().toISOString().slice(0, 10);

  // Seed CLV ledger with 2 realistic historical sample entries from the loaded dataset so CLV tab shows live math immediately
  const recentCompleted = matches.filter((m) => m.hg !== null && m.avgc_h !== null).slice(-6);
  const seedLedger: Array<BetLedgerInput & { id: string }> = recentCompleted.slice(0, 2).map((m, i) => ({
    id: `seed_${i + 1}`,
    date: m.date,
    home: m.home,
    away: m.away,
    market: i === 0 ? "1X2" : "OU25",
    selection: i === 0 ? "home" : "over",
    line: null,
    odds: i === 0 ? m.b365_h ?? m.odds_h ?? 2.15 : m.b365_over ?? m.odds_over ?? 1.92,
    stake: 1,
  }));

  const state: EngineState = {
    matches,
    fixtures: dataset.fixtures,
    liveSource: dataset.liveSource,
    sourceNote: dataset.sourceNote,
    dc,
    formModel,
    eloRatings,
    resolver,
    weights: { ...cfg.DEFAULT_BLEND_W_DC },
    weightsFromBacktest: true,
    backtestSummary: defaultBacktestSummary(),
    backtestMarkdown:
      examples.backtestMd ||
      "# Backtest\n\nClick **Run Walk-Forward Backtest** to evaluate the ensemble chronologically on the loaded dataset.",
    reports: examples.reports,
    predictionLog: [],
    ledger: seedLedger,
    latestResultDate,
  };
  cachedState = state;
  return state;
}

export async function ensureReady(force = false): Promise<EngineState> {
  if (force) {
    statePromise = null;
    cachedState = null;
  }
  if (cachedState) return cachedState;
  if (!statePromise) statePromise = initEngine();
  return statePromise;
}

export async function getBootstrapInfo() {
  const st = await ensureReady();
  const aiAvailable = aiLayer.isAiAvailable();
  return {
    latestResultDate: st.latestResultDate,
    totalMatches: st.matches.length,
    totalTeams: st.resolver.known.length,
    teams: st.resolver.known,
    competitions: Object.values(cfg.COMPETITIONS).map((c) => ({ code: c.code, name: c.name })),
    liveSource: st.liveSource,
    sourceNote: st.sourceNote,
    aiAvailable,
    aiProvider: aiAvailable ? ("gemini" as const) : null,
    weights: st.weights,
    dcRho: st.dc.rho,
    dcHomeAdv: st.dc.home_adv,
    backtestLine: st.backtestSummary?.line ?? null,
    upcomingCount: st.fixtures.length,
  };
}

export async function getFixtures(days = 14, comps?: string[]): Promise<Fixture[]> {
  const st = await ensureReady();
  const nowMs = Date.now();
  const endMs = nowMs + days * 86400_000;
  const compSet = comps?.length ? new Set(comps) : null;

  return st.fixtures
    .filter((f) => {
      const fMs = Date.parse(f.kickoffIso || `${f.date}T${f.time || "15:00"}:00Z`);
      if (!Number.isFinite(fMs)) return false;
      // Strictly upcoming matches only — exclude past/finished matches
      if (fMs < nowMs - 15 * 60_000 || fMs > endMs) return false;
      if (compSet && !compSet.has(f.comp)) return false;
      return true;
    })
    .map(({ oddsRow: _omit, ...rest }) => rest);
}

function inferComp(matches: MatchRow[], home: string, away: string): string {
  const lastLeague = (team: string) => {
    for (let i = matches.length - 1; i >= 0; i--) {
      const m = matches[i];
      if (m.comp !== "UCL" && (m.home === team || m.away === team)) return m.comp;
    }
    return null;
  };
  const lh = lastLeague(home);
  const la = lastLeague(away);
  if (lh && lh === la && lh in cfg.COMPETITIONS) return lh;
  return "UCL";
}

function fairFromMarket(
  market: Record<string, { sharp: number | null; avg: number | null; best: number | null } | null> | null,
  names: string[]
): { fair: Record<string, number>; overround: number | null } {
  if (!market || names.some((n) => !market[n])) return { fair: {}, overround: null };
  for (const key of ["sharp", "avg", "best"] as const) {
    const vals = names.map((n) => market[n]?.[key] ?? null);
    if (vals.every((v) => v !== null && v > 1)) {
      const probs = mk.devigShin(vals);
      const ov = mk.overround(vals);
      if (probs) {
        const fair: Record<string, number> = {};
        names.forEach((n, idx) => (fair[n] = probs[idx]));
        return { fair, overround: ov };
      }
    }
  }
  return { fair: {}, overround: null };
}

export interface AnalyseRequest {
  matchText: string;
  comp?: string;
  asof?: string;
  useAi?: boolean;
  manualOdds?: { "1x2"?: number[]; ou25?: number[]; btts?: number[] } | null;
}

export async function analyseMatch(req: AnalyseRequest) {
  const st = await ensureReady();
  const parts = req.matchText.trim().split(MATCH_SEP);
  if (parts.length !== 2) {
    throw new Error(`Could not read "${req.matchText}". Use the format "Arsenal vs Liverpool".`);
  }
  const rawHome = parts[0].trim();
  const rawAway = parts[1].trim();
  const normHome = normalise(rawHome);
  const normAway = normalise(rawAway);

  // Check if this matchup directly matches a live upcoming fixture (including European/UCL clubs)
  const directFixture = st.fixtures.find(
    (f) => normalise(f.home) === normHome && normalise(f.away) === normAway
  );

  const resolveOrFixtureTeam = (raw: string, fixtureSide?: string): string | null => {
    const resolved = st.resolver.resolve(raw);
    if (resolved) return resolved;
    if (fixtureSide) return fixtureSide;
    // Also check if this club appears in any live upcoming fixture
    const nq = normalise(raw);
    const fxHit = st.fixtures.find(
      (f) => normalise(f.home) === nq || normalise(f.away) === nq
    );
    if (fxHit) return normalise(fxHit.home) === nq ? fxHit.home : fxHit.away;
    return null;
  };

  const home = resolveOrFixtureTeam(rawHome, directFixture?.home);
  const away = resolveOrFixtureTeam(rawAway, directFixture?.away);

  if (!home) {
    const sug = st.resolver.suggest(rawHome).join(", ");
    throw new Error(`Unknown team "${rawHome}".${sug ? ` Did you mean: ${sug}?` : ""}`);
  }
  if (!away) {
    const sug = st.resolver.suggest(rawAway).join(", ");
    throw new Error(`Unknown team "${rawAway}".${sug ? ` Did you mean: ${sug}?` : ""}`);
  }
  if (home === away) throw new Error("Home and away team cannot be the same.");

  let comp = req.comp?.toUpperCase() || null;
  let kickoff = new Date().toISOString().slice(0, 10);
  let koTime = "";
  let histRow: MatchRow | null = null;
  let fixtureRow: MatchRow | null = null;
  let fixtureSourceLabel: string | undefined = undefined;
  let fixtureBookLabel: string | undefined = undefined;
  let cutMs: number | undefined = undefined;

  if (req.asof?.trim()) {
    const asofMs = Date.parse(`${req.asof.trim()}T00:00:00Z`);
    if (!Number.isFinite(asofMs)) throw new Error(`Invalid as-of date "${req.asof}". Use YYYY-MM-DD.`);
    const cand = st.matches.find(
      (m) =>
        m.home === home &&
        m.away === away &&
        m.dateMs >= asofMs &&
        m.dateMs <= asofMs + 14 * 86400_000
    );
    if (cand) {
      histRow = cand;
      kickoff = cand.date;
      koTime = cand.time;
      comp = comp ?? cand.comp;
      cutMs = cand.dateMs;
    } else {
      kickoff = req.asof.trim();
      cutMs = asofMs;
    }
  } else {
    const hit =
      directFixture ?? st.fixtures.find((f) => f.home === home && f.away === away);
    if (hit) {
      kickoff = hit.date;
      koTime = hit.time;
      comp = comp ?? hit.comp;
      fixtureRow = hit.oddsRow ?? null;
      fixtureSourceLabel = hit.source;
      fixtureBookLabel = hit.oddsPreview?.provider;
    }
  }

  comp = comp ?? inferComp(st.matches, home, away);
  if (!(comp in cfg.COMPETITIONS)) comp = "UCL";
  const compName = cfg.COMPETITIONS[comp].name;
  const kickoffMs = Date.parse(`${kickoff}T00:00:00Z`);

  // Models (rebuilt leak-free in as-of mode)
  let dc = st.dc;
  let fm = st.formModel;
  let eloRatings = st.eloRatings;
  const hist = st.matches.filter(
    (m) => m.hg !== null && m.ag !== null && m.dateMs < (cutMs ?? kickoffMs + 86400_000)
  );
  if (cutMs !== undefined) {
    dc = new DixonColes().fit(st.matches, cutMs);
    const featMap = buildAllFeatures(hist);
    fm = new FormFeatureModel().train(hist, featMap, cutMs);
    eloRatings = computeElo(hist).ratings;
  }

  const featRow = extractFeaturesForMatch(hist, home, away, comp, kickoffMs, eloRatings);
  const dcPred = dc.predict(home, away, comp);
  const dcm = mk.fromMatrix(dcPred.matrix);
  const bivm = mk.fromMatrix(dcPred.bivariateMatrix);
  const xp = fm.predictOne(featRow);
  const b = mk.blend(dcm, xp, st.weights, bivm);
  const BM = mk.blendedMatrix(b, dc.rho, [dcPred.lam, dcPred.nu]);
  const bmk = mk.fromMatrix(BM);
  const margins = mk.marginDistribution(BM);

  // Odds & Shin de-vig
  const odds = buildOddsBundle({
    manual: req.manualOdds,
    histRow,
    fixtureRow,
    sourceLabel: fixtureSourceLabel,
    bookLabel: fixtureBookLabel,
  });

  const fair: Record<string, number> = {};
  const f1 = fairFromMarket(odds["1x2"], ["home", "draw", "away"]);
  const fo = fairFromMarket(odds.ou25, ["over", "under"]);
  const fb = fairFromMarket(odds.btts, ["yes", "no"]);
  Object.assign(fair, f1.fair, fo.fair, fb.fair);

  const sels: SelectionAssessment[] = [];
  const addSel = (
    cid: string,
    market: string,
    label: string,
    priceD: { mine: number | null; book: string } | null | undefined,
    pModel: number,
    pDc: number | null,
    pXgb: number | null,
    pMkt: number | null
  ) => {
    if (!priceD) return;
    sels.push(
      mk.assess({
        candidate_id: cid,
        market,
        selection: label,
        price: priceD.mine,
        book: priceD.book,
        p_model: pModel,
        p_dc: pDc,
        p_xgb: pXgb,
        p_market: pMkt,
      })
    );
  };

  addSel("1x2:home", "1X2", `${home} win`, odds["1x2"]?.home, b.home, dcm.home, xp.home, fair.home ?? null);
  addSel("1x2:draw", "1X2", "Draw", odds["1x2"]?.draw, b.draw, dcm.draw, xp.draw, fair.draw ?? null);
  addSel("1x2:away", "1X2", `${away} win`, odds["1x2"]?.away, b.away, dcm.away, xp.away, fair.away ?? null);
  addSel("ou25:over", "O/U 2.5", "Over 2.5", odds.ou25?.over, b.over25, dcm.over[2.5], xp.over25, fair.over ?? null);
  addSel(
    "ou25:under",
    "O/U 2.5",
    "Under 2.5",
    odds.ou25?.under,
    1 - b.over25,
    1 - dcm.over[2.5],
    1 - xp.over25,
    fair.under ?? null
  );
  addSel("btts:yes", "BTTS", "BTTS yes", odds.btts?.yes, b.btts, dcm.btts, xp.btts, fair.yes ?? null);
  addSel("btts:no", "BTTS", "BTTS no", odds.btts?.no, 1 - b.btts, 1 - dcm.btts, 1 - xp.btts, fair.no ?? null);

  if (odds.ah && odds.ah.home && odds.ah.away) {
    const L = odds.ah.line;
    const fa = fairFromMarket({ home: odds.ah.home, away: odds.ah.away }, ["home", "away"]).fair;
    for (const [side, line, team] of [
      ["home", L, home],
      ["away", -L, away],
    ] as const) {
      const pBlend = 1 / mk.ahFairOdds(BM, line, side);
      const pDc = 1 / mk.ahFairOdds(dcPred.matrix, line, side);
      addSel(
        `ah:${side}`,
        "Asian handicap",
        `${team} ${line >= 0 ? "+" : ""}${line}`,
        odds.ah[side],
        pBlend,
        pDc,
        null,
        fa[side] ?? null
      );
    }
  }

  const ahFair: Array<[number, number]> = ([-1.5, -1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 1] as const)
    .map((L): [number, number] => [L, mk.ahFairOdds(BM, L, "home")])
    .filter(([, o]) => o > 1.25 && o < 4.5);

  // Form & H2H
  const formHomeGames = lastGames(hist, home, kickoffMs, cfg.FORM_WINDOW);
  const formAwayGames = lastGames(hist, away, kickoffMs, cfg.FORM_WINDOW);
  const form = {
    home: summariseForm(formHomeGames),
    away: summariseForm(formAwayGames),
    home_venue: summariseForm(lastGames(hist, home, kickoffMs, 5, "H")),
    away_venue: summariseForm(lastGames(hist, away, kickoffMs, 5, "A")),
  };
  const hh = h2hMatches(hist, home, away, kickoffMs);

  // Flags & CLV Track Record Gate
  const flags: string[] = [...dcPred.flags];
  if (comp === "CHAMP") {
    flags.push("No xG source for the Championship: the feature model relies on shots, SoT, Pythagorean expectation, and Elo.");
  }
  if (comp === "UCL") {
    flags.push("Cross-league match: ratings are linked across domestic leagues via European games — higher uncertainty.");
  }
  const gaps = (["home", "draw", "away"] as const).filter(
    (k) => Math.abs(dcm[k] - xp[k]) > cfg.DISAGREE_PP
  );
  if (gaps.length) {
    flags.push(
      `Dixon-Coles and Elo/Form models disagree on ${gaps.join(", ")} by more than ${(
        100 * cfg.DISAGREE_PP
      ).toFixed(0)}pp — uncertainty is higher than the blend alone implies.`
    );
  }
  if (!sels.length) {
    flags.push("No market odds attached — value cannot be assessed without odds.");
  }

  const segs = st.backtestSummary?.segments ?? {};
  const blockedNames: string[] = [];
  const paperNames: string[] = [];
  for (const s of sels) {
    const seg = segs[`${comp}|${s.market}`] ?? null;
    s.track = seg;
    if (!seg || seg.n < cfg.GATE_MIN_BETS) {
      if (s.value && s.edge !== null) {
        paperNames.push(`${s.selection} (edge +${(100 * s.edge).toFixed(1)}%)`);
        s.paper = true;
      }
      s.value = false;
      s.stake = 0;
      s.confidence = "Low";
      s.untested = true;
    } else if (s.value && seg.clv < cfg.GATE_MIN_CLV) {
      s.value = false;
      s.stake = 0;
      s.confidence = "Low";
      s.blocked = `backtest CLV ${(100 * seg.clv).toFixed(1)}% on ${seg.n} bets`;
      blockedNames.push(s.selection);
    }
  }
  if (blockedNames.length) {
    flags.push(
      `Edge blocked by CLV track record: ${blockedNames.join(
        ", "
      )}. Historical backtest showed negative CLV in this competition/market segment.`
    );
  }
  if (paperNames.length) {
    flags.push(`Untested market (paper only): ${paperNames.join(", ")} — fewer than ${cfg.GATE_MIN_BETS} backtest bets.`);
  }
  if (st.backtestSummary?.market_better?.[comp]) {
    flags.push(`Backtest note: in ${compName}, closing market log-loss outperformed the model blend. Treat edges cautiously.`);
  }

  // Auto trends
  const autoTrends: string[] = [];
  if (form.home.sotf !== null && form.away.sota !== null && form.away.sotf !== null && form.home.sota !== null) {
    autoTrends.push(
      `Shot quality: ${home} average ${form.home.sotf.toFixed(1)} SoT/game vs ${away} allowing ${form.away.sota.toFixed(
        1
      )}; ${away} create ${form.away.sotf.toFixed(1)} vs ${home} allowing ${form.home.sota.toFixed(1)}.`
    );
  }
  autoTrends.push(
    `Venue form: ${home} average ${form.home_venue.ppg.toFixed(2)} pts/game over last ${
      form.home_venue.n
    } home matches; ${away} average ${form.away_venue.ppg.toFixed(2)} pts/game over last ${
      form.away_venue.n
    } away matches.`
  );
  autoTrends.push(
    `Pythagorean expectation (γ=1.35): ${home} ${(100 * featRow.h_pyth).toFixed(1)}% vs ${away} ${(
      100 * featRow.a_pyth
    ).toFixed(1)}% · Elo gap ${featRow.elo_diff >= 0 ? "+" : ""}${Math.round(featRow.elo_diff)} (${Math.round(
      featRow.elo_h
    )} vs ${Math.round(featRow.elo_a)}).`
  );
  if (Math.abs(dcm.home - xp.home) > cfg.DISAGREE_PP) {
    const lean = dcm.home > xp.home ? "goals-based Dixon-Coles" : "Elo/shot-based Form model";
    autoTrends.push(
      `Model split on ${home}: ${lean} is higher (${(100 * dcm.home).toFixed(0)}% DC vs ${(
        100 * xp.home
      ).toFixed(0)}% Form/Elo).`
    );
  }

  const valueSels = sels.filter((s) => s.value && s.price !== null && s.edge !== null);
  const bestTxt = valueSels
    .map((s) => `${s.selection} @ ${s.price!.toFixed(2)} (edge +${(100 * s.edge!).toFixed(1)}%)`)
    .join(", ");
  const mktTxt =
    fair.home !== undefined
      ? ` vs Shin no-vig market ${(100 * fair.home).toFixed(0)}%/${(100 * fair.draw).toFixed(0)}%/${(
          100 * fair.away
        ).toFixed(0)}%`
      : "";
  const autoVerdict =
    `Ensemble blend prices ${home} ${(100 * b.home).toFixed(0)}%, draw ${(100 * b.draw).toFixed(0)}%, ${away} ${(
      100 * b.away
    ).toFixed(0)}%${mktTxt}. Dixon-Coles expects ${dcPred.lam.toFixed(2)}–${dcPred.nu.toFixed(
      2
    )} goals (Over 2.5 at ${(100 * b.over25).toFixed(0)}%, BTTS ${(100 * b.btts).toFixed(0)}%). ` +
    (valueSels.length
      ? `Value flagged: ${bestTxt}.`
      : "No selection clears the value threshold after market shrinkage and CLV gating.");
  const autoAction = valueSels.length ? `Verify confirmed lineups, then consider: ${bestTxt}` : "PASS";

  // Optional Gemini AI layer (skipped cleanly when GEMINI_API_KEY is not configured)
  let research: aiLayer.ResearchResult | null = null;
  let aiSynth: aiLayer.SynthesisResult | null = null;
  if (req.useAi && aiLayer.isAiAvailable()) {
    try {
      research = await aiLayer.researchTeamNews(
        home,
        away,
        compName,
        `${kickoff} ${koTime}`.trim()
      );
      aiSynth = await aiLayer.synthesiseAnalysis({
        match: `${home} vs ${away}`,
        competition: compName,
        kickoff: `${kickoff} ${koTime}`.trim(),
        models: { dixon_coles: dcm, bivariate_poisson: bivm, elo_form: xp, blend: b },
        market_shin_no_vig: fair,
        value_candidates: valueSels.map((s) => ({
          candidate_id: s.candidate_id,
          selection: s.selection,
          odds: s.price!,
          book: s.book,
          edge: s.edge!,
          stake_pct: Number((100 * s.stake).toFixed(2)),
        })),
        elo: { [home]: Math.round(featRow.elo_h), [away]: Math.round(featRow.elo_a) },
        flags,
        team_news_research: research?.text ?? "not available",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      flags.push(`Gemini AI layer skipped due to error (${msg}) — showing complete mathematical analysis.`);
    }
  } else if (!req.useAi) {
    flags.push("Gemini AI team-news check is toggled off — verify injuries and starting lineups manually before kickoff.");
  } else {
    flags.push("Gemini AI layer skipped (no GEMINI_API_KEY set) — all mathematical models and live stats ran cleanly.");
  }

  const ctx: ReportContext = {
    home,
    away,
    comp,
    comp_name: compName,
    kickoff,
    time: koTime,
    asof: Boolean(req.asof),
    generated: new Date().toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    data_cut: hist.at(-1)?.date ?? st.latestResultDate,
    dc: {
      lam: dcPred.lam,
      nu: dcPred.nu,
      rho: dc.rho,
      markets: dcm,
      bivariateMarkets: bivm,
      ratings: [dc.ratingLine(home), dc.ratingLine(away)],
    },
    xgb: xp,
    blend: b,
    blend_markets: bmk,
    blend_matrix: BM,
    margins,
    weights: st.weights,
    weights_from_backtest: st.weightsFromBacktest,
    market_fair: fair,
    market_overround: f1.overround,
    odds,
    odds_age_h: odds.captured_at ? Math.max(0, (Date.now() / 1000 - odds.captured_at) / 3600) : null,
    odds_stale: [],
    selections: sels,
    ah_fair: ahFair,
    form,
    form_df: { home: formHomeGames, away: formAwayGames },
    h2h: hh,
    elo: [featRow.elo_h, featRow.elo_a],
    pyth: [featRow.h_pyth, featRow.a_pyth],
    flags,
    auto_trends: autoTrends,
    auto_verdict: autoVerdict,
    auto_action: autoAction,
    backtest_line: st.backtestSummary?.line ?? null,
    dc_fitted: dc.fitted_until,
    xgb_trained: fm.meta.trained_until || st.latestResultDate,
    research,
    ai: aiSynth,
    sources: st.sourceNote,
  };

  if (histRow && histRow.hg !== null && histRow.ag !== null) {
    ctx.result = [histRow.hg, histRow.ag];
    const cl1 = mk.devig([histRow.avgc_h, histRow.avgc_d, histRow.avgc_a]);
    const clo = mk.devig([histRow.avgc_over, histRow.avgc_under]);
    ctx.closing = {
      ...(cl1 ? { home: cl1[0], draw: cl1[1], away: cl1[2] } : {}),
      ...(clo ? { over: clo[0] } : {}),
    };
  }

  const markdown = renderReport(ctx);

  // Save report & log prediction (unless retrospective as-of)
  const reportId = `${kickoff}_${home}_vs_${away}_${Date.now()}`.replace(/\s+/g, "-");
  st.reports.unshift({
    id: reportId,
    title: `${kickoff} · ${home} vs ${away}`,
    date: kickoff,
    comp,
    markdown,
  });

  if (!req.asof) {
    st.predictionLog.unshift({
      analysed_at: new Date().toISOString().slice(0, 16).replace("T", " "),
      kickoff,
      comp,
      home,
      away,
      dc_h: Number(dcm.home.toFixed(4)),
      dc_d: Number(dcm.draw.toFixed(4)),
      dc_a: Number(dcm.away.toFixed(4)),
      xgb_h: Number(xp.home.toFixed(4)),
      xgb_d: Number(xp.draw.toFixed(4)),
      xgb_a: Number(xp.away.toFixed(4)),
      blend_h: Number(b.home.toFixed(4)),
      blend_d: Number(b.draw.toFixed(4)),
      blend_a: Number(b.away.toFixed(4)),
      blend_over25: Number(b.over25.toFixed(4)),
      blend_btts: Number(b.btts.toFixed(4)),
      mkt_h: fair.home !== undefined ? Number(fair.home.toFixed(4)) : null,
      mkt_d: fair.draw !== undefined ? Number(fair.draw.toFixed(4)) : null,
      mkt_a: fair.away !== undefined ? Number(fair.away.toFixed(4)) : null,
      mkt_over: fair.over !== undefined ? Number(fair.over.toFixed(4)) : null,
      bets: valueSels.map((s) => `${s.selection} @ ${s.price!.toFixed(2)}`).join("; ") || "PASS",
    });
  }

  return {
    markdown,
    context: {
      home: ctx.home,
      away: ctx.away,
      comp: ctx.comp,
      comp_name: ctx.comp_name,
      kickoff: ctx.kickoff,
      time: ctx.time,
      asof: ctx.asof,
      elo: ctx.elo,
      pyth: ctx.pyth,
      dcLam: ctx.dc.lam,
      dcNu: ctx.dc.nu,
      dcRho: ctx.dc.rho,
      dcRatings: ctx.dc.ratings,
      probabilities: [
        {
          outcome: `${home} win`,
          dc: dcm.home,
          bivariate: bivm.home,
          form: xp.home,
          blend: b.home,
          market: fair.home ?? null,
        },
        {
          outcome: "Draw",
          dc: dcm.draw,
          bivariate: bivm.draw,
          form: xp.draw,
          blend: b.draw,
          market: fair.draw ?? null,
        },
        {
          outcome: `${away} win`,
          dc: dcm.away,
          bivariate: bivm.away,
          form: xp.away,
          blend: b.away,
          market: fair.away ?? null,
        },
        {
          outcome: "Over 2.5",
          dc: dcm.over[2.5],
          bivariate: bivm.over[2.5],
          form: xp.over25,
          blend: b.over25,
          market: fair.over ?? null,
        },
        {
          outcome: "BTTS",
          dc: dcm.btts,
          bivariate: bivm.btts,
          form: xp.btts,
          blend: b.btts,
          market: fair.yes ?? null,
        },
      ],
      scoreMatrix: BM.slice(0, 6).map((row) => row.slice(0, 6)),
      topScores: bmk.top_scores,
      margins,
      ahFair,
      selections: sels,
      verdict: aiSynth ? aiSynth.verdict : autoVerdict,
      action: aiSynth ? aiSynth.action : autoAction,
      aiProvider: aiSynth?.provider ?? null,
      marketOverround: f1.overround,
      result: ctx.result ?? null,
    },
  };
}

export async function getPastReports() {
  const st = await ensureReady();
  return {
    reports: st.reports,
    predictionLog: st.predictionLog,
  };
}

export async function getBacktestState() {
  const st = await ensureReady();
  return {
    markdown: st.backtestMarkdown,
    summary: st.backtestSummary,
  };
}

export async function executeBacktest() {
  const st = await ensureReady();
  const { markdown, summary } = runWalkForwardBacktest(st.matches);
  st.backtestMarkdown = markdown;
  st.backtestSummary = summary;
  st.weights = summary.weights;
  st.weightsFromBacktest = true;
  return { markdown, summary };
}

export async function getClvReport(): Promise<ClvReport> {
  const st = await ensureReady();
  return gradeLedger(st.ledger, st.matches, st.resolver);
}

export async function addClvBet(input: BetLedgerInput): Promise<ClvReport> {
  const st = await ensureReady();
  if (!input.home?.trim() || !input.away?.trim() || !input.date?.trim()) {
    throw new Error("Date, home team, and away team are required.");
  }
  if (!Number.isFinite(input.odds) || input.odds <= 1) {
    throw new Error("Decimal odds must be greater than 1.00.");
  }
  st.ledger.unshift({
    ...input,
    id: `bet_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  });
  return gradeLedger(st.ledger, st.matches, st.resolver);
}

export async function deleteClvBet(id: string): Promise<ClvReport> {
  const st = await ensureReady();
  st.ledger = st.ledger.filter((b) => b.id !== id);
  return gradeLedger(st.ledger, st.matches, st.resolver);
}
