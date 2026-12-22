import { Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { ClvReportResponse } from "../types.ts";

interface Props {
  clv: ClvReportResponse | null;
  teams: string[];
  loading: boolean;
  onAddBet: (payload: {
    date: string;
    home: string;
    away: string;
    market: "1X2" | "OU25" | "AH";
    selection: string;
    line: string;
    odds: string;
    stake: string;
  }) => Promise<void>;
  onDeleteBet: (id: string) => Promise<void>;
}

export function ClvLedgerView({ clv, teams, loading, onAddBet, onDeleteBet }: Props) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [home, setHome] = useState("");
  const [away, setAway] = useState("");
  const [market, setMarket] = useState<"1X2" | "OU25" | "AH">("1X2");
  const [selection, setSelection] = useState("home");
  const [line, setLine] = useState("");
  const [odds, setOdds] = useState("2.10");
  const [stake, setStake] = useState("1");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const selectionOptions =
    market === "1X2"
      ? ["home", "draw", "away"]
      : market === "OU25"
      ? ["over", "under"]
      : ["home", "away"];

  const handleMarketChange = (m: "1X2" | "OU25" | "AH") => {
    setMarket(m);
    if (m === "OU25") setSelection("over");
    else setSelection("home");
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSubmitting(true);
    try {
      await onAddBet({ date, home, away, market, selection, line, odds, stake });
      setHome("");
      setAway("");
      setLine("");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to log bet");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-base font-semibold text-slate-900">Closing-Line Value (CLV) ledger</h2>
        <p className="text-xs text-slate-500 mt-1 max-w-3xl">
          ROI over small samples is noise. Closing-line value compares the price you took against the no-vig
          closing market average. Consistently positive mean CLV over 100+ bets is the fastest reliable signal of edge.
        </p>

        {clv && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-5 pt-4 border-t border-slate-200">
            <div>
              <div className="text-xs text-slate-500">Settled bets</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {clv.settledCount}
                <span className="text-xs font-normal text-slate-500 ml-1.5">
                  ({clv.totalStaked.toFixed(1)}u staked)
                </span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Profit / ROI</div>
              <div
                className={`text-lg font-semibold font-mono tabular-nums mt-0.5 ${
                  clv.totalProfit > 0
                    ? "text-emerald-700"
                    : clv.totalProfit < 0
                    ? "text-rose-700"
                    : "text-slate-900"
                }`}
              >
                {clv.totalProfit >= 0 ? "+" : ""}
                {clv.totalProfit.toFixed(2)}u
                {clv.roi !== null && (
                  <span className="text-xs font-normal text-slate-500 ml-1.5">
                    ({clv.roi >= 0 ? "+" : ""}
                    {(clv.roi * 100).toFixed(1)}%)
                  </span>
                )}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Mean CLV (vs avg close)</div>
              <div
                className={`text-lg font-semibold font-mono tabular-nums mt-0.5 ${
                  (clv.meanClv ?? 0) > 0
                    ? "text-emerald-700"
                    : (clv.meanClv ?? 0) < 0
                    ? "text-rose-700"
                    : "text-slate-900"
                }`}
              >
                {clv.meanClv !== null
                  ? `${clv.meanClv >= 0 ? "+" : ""}${(clv.meanClv * 100).toFixed(2)}%`
                  : "–"}
                {clv.clvCi95 !== null && (
                  <span className="text-xs font-normal text-slate-500 ml-1">
                    ±{(clv.clvCi95 * 100).toFixed(2)}%
                  </span>
                )}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Beat closing line</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {clv.beatClosePct !== null ? `${(clv.beatClosePct * 100).toFixed(0)}%` : "–"}
                <span className="text-xs font-normal text-slate-500 ml-1.5">
                  ({clv.clvCount} graded)
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Add bet form */}
      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="text-sm font-semibold text-slate-900">Log a placed bet</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Match date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Home team</label>
            <input
              type="text"
              list="clv-teams-list"
              value={home}
              onChange={(e) => setHome(e.target.value)}
              placeholder="Arsenal"
              required
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Away team</label>
            <input
              type="text"
              list="clv-teams-list"
              value={away}
              onChange={(e) => setAway(e.target.value)}
              placeholder="Liverpool"
              required
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Market</label>
            <select
              value={market}
              onChange={(e) => handleMarketChange(e.target.value as "1X2" | "OU25" | "AH")}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="1X2">1X2</option>
              <option value="OU25">O/U 2.5</option>
              <option value="AH">Asian Handicap</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Selection</label>
            <select
              value={selection}
              onChange={(e) => setSelection(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {selectionOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              AH Line {market !== "AH" ? "(AH only)" : ""}
            </label>
            <input
              type="number"
              step="0.25"
              value={line}
              onChange={(e) => setLine(e.target.value)}
              disabled={market !== "AH"}
              placeholder="-0.5"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Decimal odds</label>
            <input
              type="number"
              step="0.01"
              min="1.01"
              value={odds}
              onChange={(e) => setOdds(e.target.value)}
              required
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Stake (units)</label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              value={stake}
              onChange={(e) => setStake(e.target.value)}
              required
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <datalist id="clv-teams-list">
          {teams.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>

        {err && <p className="text-xs text-rose-700">{err}</p>}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {submitting ? "Grading..." : "Add Bet to Ledger"}
          </button>
        </div>
      </form>

      {/* Graded bets table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Graded ledger</h3>
          <span className="text-xs text-slate-500">
            {clv ? `${clv.bets.length} recorded entries` : "Loading..."}
          </span>
        </div>

        {loading && !clv ? (
          <div className="p-6 text-xs text-slate-500">Loading ledger...</div>
        ) : !clv?.bets.length ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No bets recorded yet. Log a bet above to grade it against closing odds.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-3 text-left font-medium">Date</th>
                  <th className="py-2.5 px-3 text-left font-medium">Match</th>
                  <th className="py-2.5 px-3 text-left font-medium">Bet</th>
                  <th className="py-2.5 px-3 text-right font-medium">Odds</th>
                  <th className="py-2.5 px-3 text-right font-medium">Stake</th>
                  <th className="py-2.5 px-3 text-center font-medium">Score</th>
                  <th className="py-2.5 px-3 text-right font-medium">Profit</th>
                  <th className="py-2.5 px-3 text-right font-medium">CLV (avg)</th>
                  <th className="py-2.5 px-3 text-left font-medium">Note</th>
                  <th className="py-2.5 px-3 text-right font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {clv.bets.map((b) => (
                  <tr key={b.id} className="border-b border-slate-100 hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {b.date}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                      {b.matchLabel}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">{b.betLabel}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                      {b.odds.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {b.stake}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-700">
                      {b.score}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                        b.profit === null
                          ? "text-slate-400"
                          : b.profit > 0
                          ? "text-emerald-700"
                          : b.profit < 0
                          ? "text-rose-700"
                          : "text-slate-600"
                      }`}
                    >
                      {b.profit === null ? "–" : `${b.profit >= 0 ? "+" : ""}${b.profit.toFixed(2)}`}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                        b.clv === null
                          ? "text-slate-400"
                          : b.clv > 0
                          ? "text-emerald-700"
                          : "text-rose-700"
                      }`}
                    >
                      {b.clv === null ? "–" : `${b.clv >= 0 ? "+" : ""}${(b.clv * 100).toFixed(1)}%`}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 max-w-[200px] truncate">{b.note}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteBet(b.id)}
                        title="Remove entry"
                        className="p-1 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
