import * as cfg from "./config.ts";
import type { ResearchResult, SynthesisResult } from "./ai.ts";
import type {
  FormSummary,
  MatchRow,
  MatrixMarkets,
  ModelProbs,
  OddsBundle,
  SelectionAssessment,
  TeamGameRow,
} from "./types.ts";

export interface ReportContext {
  home: string;
  away: string;
  comp: string;
  comp_name: string;
  kickoff: string;
  time: string;
  asof: boolean;
  generated: string;
  data_cut: string;
  dc: {
    lam: number;
    nu: number;
    rho: number;
    markets: MatrixMarkets;
    bivariateMarkets: MatrixMarkets;
    ratings: [string, string];
  };
  xgb: ModelProbs;
  blend: ModelProbs;
  blend_markets: MatrixMarkets;
  blend_matrix: number[][];
  margins: {
    home2Plus: number;
    home1: number;
    draw: number;
    away1: number;
    away2Plus: number;
    homeWinToNil: number;
    awayWinToNil: number;
    dnbHome: number;
    dnbAway: number;
    dc1X: number;
    dcX2: number;
    dc12: number;
  };
  weights: { "1x2": number; ou25: number; btts: number };
  weights_from_backtest: boolean;
  market_fair: Record<string, number>;
  market_overround: number | null;
  odds: OddsBundle;
  odds_age_h: number | null;
  odds_stale: string[];
  selections: SelectionAssessment[];
  ah_fair: Array<[number, number]>;
  form: {
    home: FormSummary;
    away: FormSummary;
    home_venue: FormSummary;
    away_venue: FormSummary;
  };
  form_df: { home: TeamGameRow[]; away: TeamGameRow[] };
  h2h: MatchRow[];
  elo: [number, number];
  pyth: [number, number];
  flags: string[];
  auto_trends: string[];
  auto_verdict: string;
  auto_action: string;
  backtest_line: string | null;
  dc_fitted: string;
  xgb_trained: string;
  research: ResearchResult | null;
  ai: SynthesisResult | null;
  sources: string;
  result?: [number, number];
  closing?: Record<string, number>;
}

function pct(p: number | null | undefined, d = 1): string {
  if (p === null || p === undefined || !Number.isFinite(p)) return "–";
  return `${(100 * p).toFixed(d)}%`;
}

function num(x: number | null | undefined, d = 2): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return "–";
  return x.toFixed(d);
}

function signed(x: number | null | undefined, d = 1, pctg = true): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return "–";
  const val = pctg ? 100 * x : x;
  return `${val >= 0 ? "+" : ""}${val.toFixed(d)}${pctg ? "%" : ""}`;
}

function table(headers: string[], rows: string[][]): string {
  const head = "| " + headers.join(" | ") + " |";
  const sep = "|" + headers.map(() => "---").join("|") + "|";
  const body = rows.map((r) => "| " + r.join(" | ") + " |");
  return [head, sep, ...body].join("\n");
}

function fmtDateShort(iso: string): string {
  const dt = new Date(`${iso}T12:00:00Z`);
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

function fmtDateFull(iso: string): string {
  const dt = new Date(`${iso}T12:00:00Z`);
  return dt.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
}

function formTable(games: TeamGameRow[]): string {
  const hasXg = games.some((g) => g.xgf !== null);
  const head = ["Date", "Comp", "H/A", "Opponent", "Result"];
  if (hasXg) head.push("xG", "xGA");
  head.push("Shots", "SoT", "Corners");

  const sorted = [...games].sort((a, b) => b.dateMs - a.dateMs);
  const rows = sorted.map((g) => {
    const r = [fmtDateShort(g.date), g.comp, g.venue, g.opp, `**${g.res}** ${g.gf}-${g.ga}`];
    if (hasXg) r.push(num(g.xgf), num(g.xga));
    r.push(
      `${num(g.sf, 0)}-${num(g.sa, 0)}`,
      `${num(g.sotf, 0)}-${num(g.sota, 0)}`,
      `${num(g.cf, 0)}-${num(g.ca, 0)}`
    );
    return r;
  });

  const avg = (fn: (g: TeamGameRow) => number | null) => {
    const vals = games.map(fn).filter((v): v is number => v !== null && Number.isFinite(v));
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };
  const avgRow = [
    "**Avg**",
    "",
    "",
    "",
    `${num(avg((g) => g.gf), 1)}-${num(avg((g) => g.ga), 1)}`,
  ];
  if (hasXg) avgRow.push(num(avg((g) => g.xgf)), num(avg((g) => g.xga)));
  avgRow.push(
    `${num(avg((g) => g.sf), 1)}-${num(avg((g) => g.sa), 1)}`,
    `${num(avg((g) => g.sotf), 1)}-${num(avg((g) => g.sota), 1)}`,
    `${num(avg((g) => g.cf), 1)}-${num(avg((g) => g.ca), 1)}`
  );
  rows.push(avgRow);
  return table(head, rows);
}

export function renderReport(c: ReportContext): string {
  const parts: string[] = [];

  // Header
  const when = fmtDateFull(c.kickoff) + (c.time ? `, ${c.time}` : "");
  const headerLines = [
    `# ${c.home} vs ${c.away}`,
    `**${c.comp_name}** · ${when} · generated ${c.generated}`,
    `Data up to ${c.data_cut} · Odds: ${c.odds.source}` +
      (c.market_overround !== null ? ` (overround ${(100 * c.market_overround).toFixed(1)}%, Shin de-vigged)` : ""),
  ];
  if (c.asof) {
    headerLines.push("> **Retrospective (as-of) analysis** - models rebuilt using only data before kickoff.");
  }
  parts.push(headerLines.join("\n\n"));

  // 1. Verdict
  const verdict = c.ai ? c.ai.verdict : c.auto_verdict;
  const action = c.ai ? c.ai.action : c.auto_action;
  parts.push(`## 1. Quick verdict\n\n${verdict}\n\n**Action:** ${action}`);

  // 2. Last 10 games
  const last10 = ["## 2. Last 10 games", "_Shots / SoT / corners shown as for-against._"];
  for (const side of ["home", "away"] as const) {
    const team = c[side];
    const s = c.form[side];
    const df = c.form_df[side];
    last10.push(
      `### ${team} (${side}) - W${s.w} D${s.d} L${s.l} · goals ${s.gf}-${s.ga} · ${s.ppg.toFixed(2)} pts/game`
    );
    if (!df.length) {
      last10.push("_No recent games in the data._");
    } else {
      last10.push(formTable(df));
      const v = side === "home" ? c.form.home_venue : c.form.away_venue;
      last10.push(
        `**Last ${v.n} ${side} games:** W${v.w} D${v.d} L${v.l}, goals ${v.gf}-${v.ga}, ${v.ppg.toFixed(2)} pts/game`
      );
    }
  }
  parts.push(last10.join("\n\n"));

  // 3. Trends & mismatches
  const h = c.form.home;
  const a = c.form.away;
  const trendsList = c.ai?.trends?.length ? c.ai.trends : c.auto_trends;
  const trendsSec = [
    "## 3. Key trends & mismatches",
    trendsList.map((t) => `- ${t}`).join("\n"),
    `**Per-game averages, last ${cfg.FORM_WINDOW}**\n\n` +
      table(
        ["Metric", c.home, c.away],
        [
          ["Goals for / against", `${num(h.gf_pg)} / ${num(h.ga_pg)}`, `${num(a.gf_pg)} / ${num(a.ga_pg)}`],
          ["xG for / against", `${num(h.xgf)} / ${num(h.xga)}`, `${num(a.xgf)} / ${num(a.xga)}`],
          ["Pythagorean win share (γ=1.35)", pct(c.pyth[0]), pct(c.pyth[1])],
          ["Shots for / against", `${num(h.sf, 1)} / ${num(h.sa, 1)}`, `${num(a.sf, 1)} / ${num(a.sa, 1)}`],
          ["On target for / against", `${num(h.sotf, 1)} / ${num(h.sota, 1)}`, `${num(a.sotf, 1)} / ${num(a.sota, 1)}`],
          ["Corners for / against", `${num(h.cf, 1)} / ${num(h.ca, 1)}`, `${num(a.cf, 1)} / ${num(a.ca, 1)}`],
          ["World Football Elo", `${Math.round(c.elo[0])}`, `${Math.round(c.elo[1])}`],
        ]
      ),
    `**Dixon-Coles ratings:** ${c.dc.ratings[0]} · ${c.dc.ratings[1]}`,
  ];

  if (c.h2h.length) {
    const h2hSorted = [...c.h2h].sort((x, y) => y.dateMs - x.dateMs);
    const winsH = h2hSorted.filter(
      (r) => (r.home === c.home && (r.hg ?? 0) > (r.ag ?? 0)) || (r.away === c.home && (r.ag ?? 0) > (r.hg ?? 0))
    ).length;
    const winsA = h2hSorted.filter(
      (r) => (r.home === c.away && (r.hg ?? 0) > (r.ag ?? 0)) || (r.away === c.away && (r.ag ?? 0) > (r.hg ?? 0))
    ).length;
    const avgG =
      h2hSorted.reduce((s, r) => s + (r.hg ?? 0) + (r.ag ?? 0), 0) / h2hSorted.length;
    const ov25 = h2hSorted.filter((r) => (r.hg ?? 0) + (r.ag ?? 0) > 2.5).length;
    const bttsCnt = h2hSorted.filter((r) => (r.hg ?? 0) > 0 && (r.ag ?? 0) > 0).length;
    trendsSec.push(
      `**Head-to-head (last ${h2hSorted.length} in data):** ${c.home} ${winsH} · draws ${
        h2hSorted.length - winsH - winsA
      } · ${c.away} ${winsA} · ${avgG.toFixed(1)} goals/game · over 2.5 ${ov25}/${
        h2hSorted.length
      } · BTTS ${bttsCnt}/${h2hSorted.length}\n\n` +
        table(
          ["Date", "Comp", "Home", "Score", "Away"],
          h2hSorted.map((r) => [fmtDateShort(r.date), r.comp, r.home, `${r.hg}-${r.ag}`, r.away])
        ) +
        "\n\n_H2H is weak evidence; the models deliberately do not use it._"
    );
  } else {
    trendsSec.push("**Head-to-head:** no meetings in the data window.");
  }
  parts.push(trendsSec.join("\n\n"));

  // 4. Injuries & lineup notes
  const injSec = ["## 4. Injuries & lineup notes"];
  if (c.ai?.injury_notes) {
    const inj = c.ai.injury_notes;
    for (const side of ["home", "away"] as const) {
      const items = inj[side]?.length ? inj[side] : ["Nothing significant found."];
      injSec.push(`**${c[side]}**\n` + items.map((x) => `- ${x}`).join("\n"));
    }
    if (inj.lineups) injSec.push(`**Lineups:** ${inj.lineups}`);
    if (inj.impact) injSec.push(`**Impact vs the models:** ${inj.impact}`);
  } else if (c.research) {
    injSec.push(c.research.text);
  } else {
    injSec.push(
      "> **Gemini AI team news skipped.** Set a free `GEMINI_API_KEY` from Google AI Studio to enable Google Search–grounded injury & lineup checks. All quantitative ratings, models, and live odds calculations run fully without an API key; verify confirmed starting XIs ~60 minutes before kickoff."
    );
  }
  parts.push(injSec.join("\n\n"));

  // 5. Model probabilities
  const dc = c.dc.markets;
  const biv = c.dc.bivariateMarkets;
  const xg = c.xgb;
  const b = c.blend;
  const mkt = c.market_fair;
  const agreeStr = (p1: number, p2: number) =>
    Math.abs(p1 - p2) <= cfg.DISAGREE_PP
      ? "agree"
      : `**differ ${(100 * Math.abs(p1 - p2)).toFixed(0)}pp**`;

  const modSec = [
    "## 5. Model probabilities",
    table(
      ["Market", "Dixon-Coles", "Biv. Poisson", "Elo / Form", "Ensemble Blend", "Market (Shin)", "DC vs Form"],
      [
        [`${c.home} win`, pct(dc.home), pct(biv.home), pct(xg.home), pct(b.home), pct(mkt.home), agreeStr(dc.home, xg.home)],
        ["Draw", pct(dc.draw), pct(biv.draw), pct(xg.draw), pct(b.draw), pct(mkt.draw), agreeStr(dc.draw, xg.draw)],
        [`${c.away} win`, pct(dc.away), pct(biv.away), pct(xg.away), pct(b.away), pct(mkt.away), agreeStr(dc.away, xg.away)],
        ["Over 2.5", pct(dc.over[2.5]), pct(biv.over[2.5]), pct(xg.over25), pct(b.over25), pct(mkt.over), agreeStr(dc.over[2.5], xg.over25)],
        ["Under 2.5", pct(1 - dc.over[2.5]), pct(1 - biv.over[2.5]), pct(1 - xg.over25), pct(1 - b.over25), pct(mkt.under), ""],
        ["BTTS yes", pct(dc.btts), pct(biv.btts), pct(xg.btts), pct(b.btts), pct(mkt.yes), agreeStr(dc.btts, xg.btts)],
        ["BTTS no", pct(1 - dc.btts), pct(1 - biv.btts), pct(1 - xg.btts), pct(1 - b.btts), pct(mkt.no), ""],
      ]
    ),
    `Blend weights (goals-model share): 1X2 ${(100 * c.weights["1x2"]).toFixed(0)}% · O/U ${(
      100 * c.weights.ou25
    ).toFixed(0)}% · BTTS ${(100 * c.weights.btts).toFixed(0)}% (${
      c.weights_from_backtest ? "from walk-forward backtest" : "calibrated defaults"
    }).`,
    `**Dixon-Coles expected goals:** ${c.home} ${c.dc.lam.toFixed(2)} - ${c.dc.nu.toFixed(2)} ${
      c.away
    } (rho ${c.dc.rho >= 0 ? "+" : ""}${c.dc.rho.toFixed(3)}) · clean sheet ${c.home} ${pct(
      dc.clean_sheet_home,
      0
    )}, ${c.away} ${pct(dc.clean_sheet_away, 0)}`,
    `**Most likely scores (blend):** ${c.blend_markets.top_scores
      .slice(0, 5)
      .map(([s, p]) => `${s} ${pct(p)}`)
      .join(", ")}`,
    `**Goal lines (blend):** ${Object.entries(c.blend_markets.over)
      .map(([l, p]) => `O${l} ${pct(p, 0)}`)
      .join(" · ")}`,
    `**Secondary markets (blend):** Double Chance 1X ${pct(c.margins.dc1X)} / X2 ${pct(
      c.margins.dcX2
    )} · Draw No Bet ${c.home} ${pct(c.margins.dnbHome)} / ${c.away} ${pct(
      c.margins.dnbAway
    )} · Win to Nil ${c.home} ${pct(c.margins.homeWinToNil)} / ${c.away} ${pct(c.margins.awayWinToNil)}`,
    `**Fair Asian handicap odds (blend, home line):** ${c.ah_fair
      .map(([line, o]) => `${line >= 0 ? "+" : ""}${line} @ ${o.toFixed(2)}`)
      .join(" · ")}`,
  ];
  if (c.ai?.model_disagreement) {
    modSec.push(`**Why the models differ:** ${c.ai.model_disagreement}`);
  }
  parts.push(modSec.join("\n\n"));

  // 6. Odds & value assessment
  const valSec = ["## 6. Odds & value assessment", `**Odds:** ${c.odds.source}`];
  if (!c.selections.length) {
    valSec.push("_No odds available. Enter manual 1X2, O/U 2.5, or BTTS odds in the toolbar above to assess value._");
  } else {
    const rows = c.selections.map((s) => {
      let flag = "";
      if (s.no_price) flag = "n/a – no price";
      else if (s.untested) flag = "untested – paper only";
      else if (s.value) flag = "**VALUE**";
      else if (s.blocked) flag = `blocked: ${s.blocked}`;

      return [
        s.selection,
        s.price ? `${s.price.toFixed(2)} (${s.book})` : "–",
        pct(s.p_market),
        pct(s.p_model),
        pct(s.p_bet),
        s.edge === null ? "n/a" : signed(s.edge),
        s.stake ? `${(100 * s.stake).toFixed(1)}%` : "–",
        flag,
      ];
    });
    valSec.push(table(["Selection", "Odds (book)", "Market", "Blend", "Bet prob*", "Edge", "Stake", "Status"], rows));
    valSec.push(
      `_*Bet prob = ${(100 * (1 - cfg.MARKET_SHRINK)).toFixed(0)}% blend + ${(
        100 * cfg.MARKET_SHRINK
      ).toFixed(0)}% Shin de-vigged market. VALUE requires EV ≥ +${(100 * cfg.MIN_EDGE).toFixed(
        0
      )}% after shrinkage, both Dixon-Coles and Form/Elo models above the market, odds ≤ ${cfg.MAX_ODDS.toFixed(
        1
      )}, and non-negative backtest CLV in this competition/market segment. Stake = ${(
        100 * cfg.KELLY_FRACTION
      ).toFixed(0)}% Kelly, max ${(100 * cfg.MAX_STAKE).toFixed(0)}% bankroll._`
    );
  }
  parts.push(valSec.join("\n\n"));

  // 7. Recommended markets
  const recsSec = ["## 7. Recommended markets"];
  const recs = c.ai
    ? c.ai.recommendations
    : c.selections
        .filter((s) => s.value && s.price !== null && s.edge !== null)
        .map((s) => ({
          selection: s.selection,
          odds: s.price!,
          book: s.book,
          confidence: s.confidence,
          stake_pct: Number((100 * s.stake).toFixed(2)),
          edge: s.edge!,
          reasons: [
            `EV ${signed(s.edge)} after 50% market shrink; DC ${pct(s.p_dc)}, Form/Elo ${pct(
              s.p_xgb
            )} vs market ${pct(s.p_market)}`,
          ],
        }));

  if (!recs.length) {
    const blocked = c.selections.filter((s) => s.blocked).map((s) => `${s.selection} (${s.blocked})`);
    const paper = c.selections
      .filter((s) => s.paper && s.price)
      .map((s) => `${s.selection} @ ${s.price!.toFixed(2)} (edge ${signed(s.edge)})`);
    recsSec.push(
      "**No bet.** Nothing clears the disciplined value threshold after shrinking toward the Shin de-vigged market" +
        (blocked.length ? ` and checking the walk-forward CLV gate (blocked: ${blocked.join("; ")})` : "") +
        ". Passing is a valid, disciplined outcome." +
        (paper.length ? ` Untested market, paper only: ${paper.join("; ")}.` : "")
    );
  } else {
    recsSec.push(
      table(
        ["Bet", "Odds", "Confidence", "Stake", "Edge", "Why"],
        recs.map((r) => [
          r.selection,
          `${r.odds.toFixed(2)} (${r.book})`,
          r.confidence,
          `${r.stake_pct.toFixed(2)}%`,
          signed(r.edge),
          r.reasons.join("; "),
        ])
      )
    );
  }
  parts.push(recsSec.join("\n\n"));

  // 8. Risks
  const risks = [...(c.ai?.risks ?? []), ...c.flags];
  parts.push("## 8. Risks / reasons to pass\n\n" + risks.map((x) => `- ${x}`).join("\n"));

  // Footer
  const footer = ["---"];
  if (c.result) {
    const [hg, ag] = c.result;
    const cl = c.closing;
    footer.push(
      `**Post-match (as-of mode):** final score ${c.home} ${hg}-${ag} ${c.away}.` +
        (cl?.home
          ? ` Closing no-vig market average: ${pct(cl.home)} / ${pct(cl.draw)} / ${pct(cl.away)}` +
            (cl.over ? `, over 2.5 ${pct(cl.over)}.` : ".")
          : "")
    );
  }
  if (c.research?.sources?.length) {
    footer.push(
      "**Research sources:** " +
        c.research.sources.map((s) => `[${s.title.slice(0, 60)}](${s.url})`).join(" · ")
    );
  }
  if (c.backtest_line) {
    footer.push(`**Track record:** ${c.backtest_line}`);
  }
  const aiLabel = c.ai
    ? "AI synthesis active (Gemini free tier)"
    : "Gemini AI layer skipped (pure mathematical mode)";
  footer.push(
    `_Models: Dixon-Coles fitted to ${c.dc_fitted}; Form/Elo trained to ${c.xgb_trained}. Sources: ${c.sources}. ${aiLabel}._`
  );
  parts.push(footer.join("\n\n"));

  return parts.join("\n\n") + "\n";
}
