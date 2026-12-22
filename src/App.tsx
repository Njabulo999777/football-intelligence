import { AlertCircle, Loader2, Play, RefreshCw, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ClvLedgerView } from "./components/ClvLedgerView.tsx";
import { MarkdownReport } from "./components/MarkdownReport.tsx";
import { ProbabilityChart } from "./components/ProbabilityChart.tsx";
import { ScorelineGrid } from "./components/ScorelineGrid.tsx";
import { UpcomingFixturesBoard } from "./components/UpcomingFixturesBoard.tsx";
import type {
  AnalysisResponse,
  BootstrapInfo,
  ClvReportResponse,
  FixtureItem,
  PredictionLogRow,
  SavedReportItem,
} from "./types.ts";

type TabId = "analyse" | "reports" | "backtest" | "clv";

const ALL_COMPS = ["EPL", "CHAMP", "LALIGA", "UCL"] as const;

function parseOddsCsv(raw: string, expectedLen: number): number[] | undefined {
  if (!raw.trim()) return undefined;
  const nums = raw
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 1);
  return nums.length === expectedLen ? nums : undefined;
}

export default function App() {
  const [tab, setTab] = useState<TabId>("analyse");
  const [boot, setBoot] = useState<BootstrapInfo | null>(null);
  const [fixtures, setFixtures] = useState<FixtureItem[]>([]);
  const [days, setDays] = useState(14);
  const [selectedComps, setSelectedComps] = useState<string[]>([...ALL_COMPS]);
  const [useAi, setUseAi] = useState(false);

  // Analyse form state
  const [activeMatch, setActiveMatch] = useState("");
  const [typedMatch, setTypedMatch] = useState("");
  const [odds1x2, setOdds1x2] = useState("");
  const [oddsOu, setOddsOu] = useState("");
  const [oddsBtts, setOddsBtts] = useState("");
  const [showAdvancedOdds, setShowAdvancedOdds] = useState(false);
  const analysisAnchorRef = useRef<HTMLDivElement | null>(null);

  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [analysing, setAnalysing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Past reports & prediction log
  const [reports, setReports] = useState<SavedReportItem[]>([]);
  const [selectedReportId, setSelectedReportId] = useState<string>("");
  const [predictionLog, setPredictionLog] = useState<PredictionLogRow[]>([]);

  // Backtest
  const [backtestMd, setBacktestMd] = useState("");
  const [runningBacktest, setRunningBacktest] = useState(false);

  // CLV ledger
  const [clv, setClv] = useState<ClvReportResponse | null>(null);
  const [loadingClv, setLoadingClv] = useState(false);

  const loadFixtures = useCallback(async (horizon: number, comps: string[]) => {
    const qs = new URLSearchParams({
      days: String(horizon),
      comps: comps.join(","),
    });
    const res = await fetch(`/api/fixtures?${qs}`);
    if (res.ok) {
      const data = (await res.json()) as { fixtures: FixtureItem[] };
      setFixtures(data.fixtures);
      return data.fixtures;
    }
    return [];
  }, []);

  const loadReports = useCallback(async () => {
    const res = await fetch("/api/reports");
    if (res.ok) {
      const data = (await res.json()) as {
        reports: SavedReportItem[];
        predictionLog: PredictionLogRow[];
      };
      setReports(data.reports);
      setPredictionLog(data.predictionLog);
      const firstLive = data.reports.find((r) => !r.isExample);
      setSelectedReportId((prev) => {
        if (prev && data.reports.some((r) => r.id === prev && !r.isExample)) return prev;
        return firstLive?.id || data.reports[0]?.id || "";
      });
    }
  }, []);

  const loadBacktest = useCallback(async () => {
    const res = await fetch("/api/backtest");
    if (res.ok) {
      const data = (await res.json()) as { markdown: string };
      setBacktestMd(data.markdown);
    }
  }, []);

  const loadClv = useCallback(async () => {
    setLoadingClv(true);
    try {
      const res = await fetch("/api/clv");
      if (res.ok) setClv((await res.json()) as ClvReportResponse);
    } finally {
      setLoadingClv(false);
    }
  }, []);

  const runMatchAnalysis = useCallback(
    async (matchText: string, opts?: { comp?: string; useAiOverride?: boolean }) => {
      setAnalysisError(null);
      setActiveMatch(matchText);
      setAnalysing(true);
      try {
        const manualOdds: { "1x2"?: number[]; ou25?: number[]; btts?: number[] } = {};
        const p1 = parseOddsCsv(odds1x2, 3);
        const po = parseOddsCsv(oddsOu, 2);
        const pb = parseOddsCsv(oddsBtts, 2);
        if (p1) manualOdds["1x2"] = p1;
        if (po) manualOdds.ou25 = po;
        if (pb) manualOdds.btts = pb;

        const res = await fetch("/api/analyse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            matchText,
            comp: opts?.comp,
            useAi: opts?.useAiOverride ?? useAi,
            manualOdds: Object.keys(manualOdds).length ? manualOdds : null,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Analysis failed");
        }
        setAnalysis(data as AnalysisResponse);
        loadReports();
      } catch (err) {
        setAnalysisError(err instanceof Error ? err.message : "Analysis failed");
      } finally {
        setAnalysing(false);
      }
    },
    [loadReports, odds1x2, oddsBtts, oddsOu, useAi]
  );

  // Initial bootstrap + auto-predict the next upcoming live fixture
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/bootstrap");
        if (!res.ok) return;
        const info = (await res.json()) as BootstrapInfo;
        if (!active) return;
        setBoot(info);
        setUseAi(info.aiAvailable);

        const [fxList] = await Promise.all([
          loadFixtures(14, [...ALL_COMPS]),
          loadReports(),
          loadBacktest(),
          loadClv(),
        ]);

        if (active && fxList.length > 0) {
          const first = `${fxList[0].home} vs ${fxList[0].away}`;
          await runMatchAnalysis(first, { comp: fxList[0].comp, useAiOverride: false });
        }
      } catch {
        // Handled cleanly in UI
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-fetch fixtures when horizon or competition filter changes
  useEffect(() => {
    if (!boot) return;
    loadFixtures(days, selectedComps);
  }, [boot, days, selectedComps, loadFixtures]);

  const toggleComp = (code: string) => {
    setSelectedComps((prev) =>
      prev.includes(code)
        ? prev.length > 1
          ? prev.filter((c) => c !== code)
          : prev
        : [...prev, code]
    );
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/refresh", { method: "POST" });
      if (res.ok) {
        const info = (await res.json()) as BootstrapInfo;
        setBoot(info);
        await loadFixtures(days, selectedComps);
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handlePredictFixture = async (f: FixtureItem) => {
    const matchStr = `${f.home} vs ${f.away}`;
    setTypedMatch("");
    await runMatchAnalysis(matchStr, { comp: f.comp });
    analysisAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleAnalyseSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const query = typedMatch.trim() || activeMatch;
    if (!query) {
      setAnalysisError("Pick an upcoming fixture above or type a matchup (e.g. Arsenal vs Liverpool).");
      return;
    }
    await runMatchAnalysis(query);
  };

  const handleRunBacktest = async () => {
    setRunningBacktest(true);
    try {
      const res = await fetch("/api/backtest/run", { method: "POST" });
      if (res.ok) {
        const data = (await res.json()) as { markdown: string };
        setBacktestMd(data.markdown);
        const bRes = await fetch("/api/bootstrap");
        if (bRes.ok) setBoot((await bRes.json()) as BootstrapInfo);
      }
    } finally {
      setRunningBacktest(false);
    }
  };

  const handleAddBet = async (payload: {
    date: string;
    home: string;
    away: string;
    market: "1X2" | "OU25" | "AH";
    selection: string;
    line: string;
    odds: string;
    stake: string;
  }) => {
    const res = await fetch("/api/clv/bets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not add bet");
    setClv(data as ClvReportResponse);
  };

  const handleDeleteBet = async (id: string) => {
    const res = await fetch(`/api/clv/bets/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) setClv((await res.json()) as ClvReportResponse);
  };

  const selectedReport = reports.find((r) => r.id === selectedReportId) ?? reports[0] ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-6 h-14 flex items-center justify-between gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setTab("analyse");
          }}
          className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          Match Intelligence
        </a>

        <nav className="flex items-center gap-6 text-sm font-medium overflow-x-auto">
          {(
            [
              ["analyse", "Upcoming & Predict"],
              ["reports", "Saved Predictions"],
              ["backtest", "Backtest"],
              ["clv", "CLV Ledger"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === id
                  ? "border-emerald-700 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Refreshing..." : "Refresh Schedule"}
          </button>
        </div>
      </header>

      {/* Main Workspace: Sidebar + Content Viewport */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto flex flex-col lg:flex-row">
        {/* Left Sidebar */}
        <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white p-5 space-y-6">
          <div>
            <div className="text-xs font-semibold text-slate-900 mb-2">Upcoming horizon</div>
            <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
              <span>Next days</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">{days}d</span>
            </div>
            <input
              type="range"
              min={1}
              max={30}
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="w-full accent-emerald-700 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-400 font-mono mt-1">
              <span>1d</span>
              <span>14d</span>
              <span>30d</span>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-900 mb-2">Competitions</div>
            <div className="grid grid-cols-2 gap-1.5">
              {ALL_COMPS.map((code) => {
                const active = selectedComps.includes(code);
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => toggleComp(code)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md border text-center transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    {code}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-slate-900">Gemini AI team news</div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                  {boot?.aiAvailable
                    ? "Active via free-tier Gemini (Google Search grounded)."
                    : "Optional — add a free GEMINI_API_KEY in Secrets to enable injury & lineup checks."}
                </p>
              </div>
              <input
                type="checkbox"
                checked={useAi && Boolean(boot?.aiAvailable)}
                disabled={!boot?.aiAvailable}
                onChange={(e) => setUseAi(e.target.checked)}
                className="mt-0.5 accent-emerald-700 disabled:opacity-40 cursor-pointer"
              />
            </label>
          </div>

          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <div className="text-xs font-semibold text-slate-900">Quantitative stack</div>
            <ul className="text-[11px] text-slate-600 space-y-1.5 leading-relaxed">
              <li>
                <span className="font-medium text-slate-800">Dixon-Coles (1997):</span> Time-decayed MLE
                (ξ=0.0019, ρ={boot ? boot.dcRho.toFixed(3) : "-0.045"})
              </li>
              <li>
                <span className="font-medium text-slate-800">Bivariate Poisson:</span> Karlis-Ntzoufras shared
                tempo covariance
              </li>
              <li>
                <span className="font-medium text-slate-800">Elo + Form Classifier:</span> World Football Elo,
                rolling SoT, Pythagorean γ=1.35
              </li>
              <li>
                <span className="font-medium text-slate-800">Shin De-Vig & Kelly:</span> Insider-bias margin
                removal, 50% shrink, 0.25x Kelly
              </li>
            </ul>
          </div>

          {boot && (
            <div className="pt-4 border-t border-slate-200 text-[11px] text-slate-500 space-y-1">
              <div>
                Trained through <span className="font-mono text-slate-700">{boot.latestResultDate}</span>
              </div>
              <div>
                <span className="font-mono tabular-nums text-slate-700">{boot.totalMatches}</span> results ·{" "}
                <span className="font-mono tabular-nums text-slate-700">{boot.upcomingCount ?? fixtures.length}</span>{" "}
                upcoming
              </div>
              <div className="text-slate-400">
                Blend DC share: {(boot.weights["1x2"] * 100).toFixed(0)}% 1X2 ·{" "}
                {(boot.weights.ou25 * 100).toFixed(0)}% O/U
              </div>
            </div>
          )}
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 p-6 space-y-6">
          {tab === "analyse" && (
            <>
              {/* Live Upcoming Fixtures Board */}
              <UpcomingFixturesBoard
                fixtures={fixtures}
                days={days}
                activeMatch={activeMatch}
                analysing={analysing}
                onPredict={handlePredictFixture}
                onExpandHorizon={() => setDays(30)}
              />

              {/* Custom Matchup & Optional Manual Odds Bar */}
              <form
                onSubmit={handleAnalyseSubmit}
                className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-8">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Custom matchup predictor (any two clubs)
                    </label>
                    <input
                      type="text"
                      value={typedMatch}
                      onChange={(e) => setTypedMatch(e.target.value)}
                      placeholder="Type any upcoming pairing, e.g. Aston Villa vs Leeds"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
                    />
                  </div>

                  <div className="md:col-span-4 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAdvancedOdds((v) => !v)}
                      title="Override live odds with your own sportsbook prices"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Custom Odds
                    </button>
                    <button
                      type="submit"
                      disabled={analysing}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {analysing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      {analysing ? "Predicting..." : "Predict Match"}
                    </button>
                  </div>
                </div>

                {showAdvancedOdds && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Manual 1X2 odds (H,D,A)
                      </label>
                      <input
                        type="text"
                        value={odds1x2}
                        onChange={(e) => setOdds1x2(e.target.value)}
                        placeholder="2.10,3.40,3.60"
                        className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Manual O/U 2.5 (Over,Under)
                      </label>
                      <input
                        type="text"
                        value={oddsOu}
                        onChange={(e) => setOddsOu(e.target.value)}
                        placeholder="1.90,1.95"
                        className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Manual BTTS (Yes,No)
                      </label>
                      <input
                        type="text"
                        value={oddsBtts}
                        onChange={(e) => setOddsBtts(e.target.value)}
                        placeholder="1.80,2.00"
                        className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      />
                    </div>
                  </div>
                )}

                {analysisError && (
                  <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{analysisError}</span>
                  </div>
                )}
              </form>

              <div ref={analysisAnchorRef} />

              {/* Loading skeleton or Populated Match Intelligence View */}
              {analysing && !analysis ? (
                <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-500">
                  Fitting Dixon-Coles MLE, Bivariate Poisson, and Elo/Form models...
                </div>
              ) : analysis ? (
                <div className="space-y-6">
                  {/* Headline Quantitative Strip */}
                  <section className="bg-white border border-slate-200 rounded-lg p-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-4">
                      <div>
                        <div className="text-xs text-slate-500 flex items-center gap-2">
                          <span>{analysis.context.comp_name}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {analysis.context.kickoff}
                            {analysis.context.time ? ` ${analysis.context.time}` : ""}
                          </span>
                          {analysis.context.asof && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-700 font-medium">Retrospective as-of</span>
                            </>
                          )}
                        </div>
                        <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">
                          {analysis.context.home} vs {analysis.context.away}
                        </h1>
                      </div>

                      <div className="text-right">
                        <div className="text-xs text-slate-500">Disciplined action</div>
                        <div
                          className={`text-sm font-semibold mt-0.5 ${
                            analysis.context.action === "PASS" ? "text-slate-800" : "text-emerald-700"
                          }`}
                        >
                          {analysis.context.action}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-5 pt-4 border-t border-slate-200">
                      <div>
                        <div className="text-xs text-slate-500">Expected goals (Dixon-Coles)</div>
                        <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                          {analysis.context.dcLam.toFixed(2)} – {analysis.context.dcNu.toFixed(2)}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          Total {(analysis.context.dcLam + analysis.context.dcNu).toFixed(2)} · ρ{" "}
                          {analysis.context.dcRho.toFixed(3)}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-slate-500">World Football Elo</div>
                        <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                          {Math.round(analysis.context.elo[0])} vs {Math.round(analysis.context.elo[1])}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          Diff {analysis.context.elo[0] - analysis.context.elo[1] >= 0 ? "+" : ""}
                          {Math.round(analysis.context.elo[0] - analysis.context.elo[1])}
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-slate-500">Ensemble 1X2 blend</div>
                        <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                          {(analysis.context.probabilities[0].blend * 100).toFixed(1)}% /{" "}
                          {(analysis.context.probabilities[1].blend * 100).toFixed(1)}% /{" "}
                          {(analysis.context.probabilities[2].blend * 100).toFixed(1)}%
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          O2.5 {(analysis.context.probabilities[3].blend * 100).toFixed(1)}% · BTTS{" "}
                          {(analysis.context.probabilities[4].blend * 100).toFixed(1)}%
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-slate-500">Pythagorean share (γ=1.35)</div>
                        <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                          {(analysis.context.pyth[0] * 100).toFixed(1)}% vs{" "}
                          {(analysis.context.pyth[1] * 100).toFixed(1)}%
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {analysis.context.marketOverround !== null
                            ? `Market overround ${(analysis.context.marketOverround * 100).toFixed(1)}%`
                            : "No market odds loaded"}
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* 2-Column Visual Grid (items-stretch) */}
                  <section className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
                    <ProbabilityChart data={analysis.context.probabilities} />
                    <ScorelineGrid
                      home={analysis.context.home}
                      away={analysis.context.away}
                      matrix={analysis.context.scoreMatrix}
                      topScores={analysis.context.topScores}
                      margins={analysis.context.margins}
                    />
                  </section>

                  {/* Interactive Markets & Value Assessment Table */}
                  {analysis.context.selections.length > 0 && (
                    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                      <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            Odds & disciplined value assessment
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            50% ensemble blend + 50% Shin de-vigged market · Quarter-Kelly staking capped at 2%
                          </p>
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                              <th className="py-2.5 px-4 text-left font-medium">Selection</th>
                              <th className="py-2.5 px-3 text-right font-medium">Odds</th>
                              <th className="py-2.5 px-3 text-right font-medium">Market (Shin)</th>
                              <th className="py-2.5 px-3 text-right font-medium">Blend</th>
                              <th className="py-2.5 px-3 text-right font-medium">Bet Prob</th>
                              <th className="py-2.5 px-3 text-right font-medium">EV Edge</th>
                              <th className="py-2.5 px-3 text-right font-medium">Stake</th>
                              <th className="py-2.5 px-4 text-left font-medium">Decision</th>
                            </tr>
                          </thead>
                          <tbody>
                            {analysis.context.selections.map((s) => (
                              <tr
                                key={s.candidate_id}
                                className="border-b border-slate-100 hover:bg-slate-50/70"
                              >
                                <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                                  {s.selection}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                                  {s.price ? s.price.toFixed(2) : "–"}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                                  {s.p_market !== null ? `${(s.p_market * 100).toFixed(1)}%` : "–"}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                                  {(s.p_model * 100).toFixed(1)}%
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                                  {(s.p_bet * 100).toFixed(1)}%
                                </td>
                                <td
                                  className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                                    s.edge === null
                                      ? "text-slate-400"
                                      : s.edge >= 0.04
                                      ? "text-emerald-700"
                                      : s.edge > 0
                                      ? "text-slate-700"
                                      : "text-rose-700"
                                  }`}
                                >
                                  {s.edge === null
                                    ? "n/a"
                                    : `${s.edge >= 0 ? "+" : ""}${(s.edge * 100).toFixed(1)}%`}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                                  {s.stake > 0 ? `${(s.stake * 100).toFixed(1)}%` : "–"}
                                </td>
                                <td className="py-2.5 px-4 text-left whitespace-nowrap">
                                  {s.value ? (
                                    <span className="font-semibold text-emerald-700">VALUE ({s.confidence})</span>
                                  ) : s.blocked ? (
                                    <span className="text-amber-700">Blocked · {s.blocked}</span>
                                  ) : s.untested ? (
                                    <span className="text-slate-500">Untested · paper only</span>
                                  ) : (
                                    <span className="text-slate-400">Pass</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}

                  {/* Full 8-Section Markdown Report */}
                  <MarkdownReport
                    markdown={analysis.markdown}
                    filename={`${analysis.context.kickoff}_${analysis.context.home}_vs_${analysis.context.away}.md`}
                  />
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-500">
                  Pick an upcoming fixture above or enter any matchup (e.g. Arsenal vs Liverpool) to generate a
                  complete quantitative analysis.
                </div>
              )}
            </>
          )}

          {tab === "reports" && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Saved upcoming predictions</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Every upcoming fixture prediction you run during this session is archived here for export.
                  </p>
                </div>
                <select
                  value={selectedReport?.id ?? ""}
                  onChange={(e) => setSelectedReportId(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md min-w-[260px] focus:outline-none focus:ring-2 focus:ring-emerald-700"
                >
                  {reports.some((r) => !r.isExample) && (
                    <optgroup label="Upcoming predictions (this session)">
                      {reports
                        .filter((r) => !r.isExample)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title}
                          </option>
                        ))}
                    </optgroup>
                  )}
                  {reports.some((r) => r.isExample) && (
                    <optgroup label="Reference examples">
                      {reports
                        .filter((r) => r.isExample)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title}
                          </option>
                        ))}
                    </optgroup>
                  )}
                </select>
              </div>

              {selectedReport ? (
                <MarkdownReport
                  markdown={selectedReport.markdown}
                  filename={`${selectedReport.id}.md`}
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500">
                  No predictions saved yet. Click Predict on any upcoming match to archive its full report here.
                </div>
              )}

              {/* Prediction Log */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">Session prediction log</h3>
                  <span className="text-xs text-slate-500">{predictionLog.length} logged runs</span>
                </div>
                {!predictionLog.length ? (
                  <div className="p-6 text-xs text-slate-500">
                    Each live (non-retrospective) analysis is automatically logged here for track-record auditing.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <th className="py-2 px-3 text-left font-medium">Kickoff</th>
                          <th className="py-2 px-3 text-left font-medium">Comp</th>
                          <th className="py-2 px-3 text-left font-medium">Match</th>
                          <th className="py-2 px-3 text-right font-medium">Blend H/D/A</th>
                          <th className="py-2 px-3 text-right font-medium">O2.5</th>
                          <th className="py-2 px-3 text-right font-medium">BTTS</th>
                          <th className="py-2 px-3 text-left font-medium">Bets</th>
                        </tr>
                      </thead>
                      <tbody>
                        {predictionLog.map((row, idx) => (
                          <tr key={idx} className="border-b border-slate-100">
                            <td className="py-2 px-3 font-mono tabular-nums text-slate-600">{row.kickoff}</td>
                            <td className="py-2 px-3 text-slate-600">{row.comp}</td>
                            <td className="py-2 px-3 font-medium text-slate-900">
                              {row.home} vs {row.away}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                              {(row.blend_h * 100).toFixed(0)}% / {(row.blend_d * 100).toFixed(0)}% /{" "}
                              {(row.blend_a * 100).toFixed(0)}%
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                              {(row.blend_over25 * 100).toFixed(0)}%
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                              {(row.blend_btts * 100).toFixed(0)}%
                            </td>
                            <td className="py-2 px-3 text-slate-700">{row.bets}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "backtest" && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Walk-forward backtest</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Chronological out-of-sample evaluation estimating optimal blend weights and updating the CLV gate.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRunBacktest}
                  disabled={runningBacktest}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {runningBacktest ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  {runningBacktest ? "Running walk-forward..." : "Run Walk-Forward Backtest"}
                </button>
              </div>

              {backtestMd ? (
                <MarkdownReport markdown={backtestMd} filename="backtest-report.md" />
              ) : (
                <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500">
                  Loading backtest report...
                </div>
              )}
            </div>
          )}

          {tab === "clv" && (
            <ClvLedgerView
              clv={clv}
              teams={boot?.teams ?? []}
              loading={loadingClv}
              onAddBet={handleAddBet}
              onDeleteBet={handleDeleteBet}
            />
          )}
        </main>
      </div>
    </div>
  );
}
