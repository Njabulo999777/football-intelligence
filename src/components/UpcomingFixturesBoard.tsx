import { Calendar, ChevronDown, ChevronUp, Loader2, Play, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { FixtureItem } from "../types.ts";

interface Props {
  fixtures: FixtureItem[];
  days: number;
  activeMatch: string;
  analysing: boolean;
  onPredict: (fixture: FixtureItem) => void;
  onExpandHorizon: () => void;
}

function fmtKickoff(dateIso: string, timeUtc: string): string {
  const dt = new Date(`${dateIso}T12:00:00Z`);
  const day = dt.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" });
  return `${day} · ${timeUtc} UTC`;
}

export function UpcomingFixturesBoard({
  fixtures,
  days,
  activeMatch,
  analysing,
  onPredict,
  onExpandHorizon,
}: Props) {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return fixtures;
    return fixtures.filter(
      (f) =>
        f.home.toLowerCase().includes(q) ||
        f.away.toLowerCase().includes(q) ||
        f.comp.toLowerCase().includes(q) ||
        f.date.includes(q)
    );
  }, [fixtures, search]);

  const visible = expanded ? filtered : filtered.slice(0, 8);
  const hasMore = filtered.length > 8;

  return (
    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-emerald-700 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900">
              Upcoming fixtures ({filtered.length})
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Live pre-match schedule over the next {days} days · Click Predict on any upcoming game
          </p>
        </div>

        <div className="relative w-full sm:w-56">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter club or league..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-6 text-center space-y-2.5">
          <p className="text-xs text-slate-500">
            No upcoming fixtures match the current {days}-day window and competition filters.
          </p>
          {days < 30 && (
            <button
              type="button"
              onClick={onExpandHorizon}
              className="inline-flex items-center px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors cursor-pointer"
            >
              Expand window to 30 days
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2 px-4 text-left font-medium whitespace-nowrap">Kickoff</th>
                  <th className="py-2 px-3 text-left font-medium whitespace-nowrap">League</th>
                  <th className="py-2 px-3 text-left font-medium">Matchup</th>
                  <th className="py-2 px-3 text-right font-medium whitespace-nowrap">Live 1X2 Odds</th>
                  <th className="py-2 px-3 text-right font-medium whitespace-nowrap">O/U 2.5</th>
                  <th className="py-2 px-4 text-right font-medium whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((f) => {
                  const matchStr = `${f.home} vs ${f.away}`;
                  const isActive = activeMatch === matchStr;
                  const o = f.oddsPreview;
                  const has1x2 = o && (o.home || o.draw || o.away);
                  const hasOu = o && (o.over25 || o.under25);

                  return (
                    <tr
                      key={`${f.kickoffIso}_${f.comp}_${matchStr}`}
                      className={`border-b border-slate-100 transition-colors ${
                        isActive ? "bg-emerald-50/60" : "hover:bg-slate-50/80"
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {fmtKickoff(f.date, f.time)}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-700 whitespace-nowrap">
                        {f.comp}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                        {f.home} <span className="font-normal text-slate-400">vs</span> {f.away}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {has1x2
                          ? `${o.home?.toFixed(2) ?? "–"} / ${o.draw?.toFixed(2) ?? "–"} / ${o.away?.toFixed(2) ?? "–"}`
                          : "—"}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {hasOu
                          ? `${o.over25?.toFixed(2) ?? "–"} / ${o.under25?.toFixed(2) ?? "–"}`
                          : "—"}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={analysing}
                          onClick={() => onPredict(f)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                            isActive
                              ? "bg-emerald-700 text-white"
                              : "bg-slate-900 hover:bg-slate-800 text-white"
                          }`}
                        >
                          {analysing && isActive ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Play className="w-3 h-3" />
                          )}
                          {isActive ? "Predicted" : "Predict"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {hasMore && (
            <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span>
                Showing {visible.length} of {filtered.length} upcoming fixtures
              </span>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1 font-medium text-slate-800 hover:text-emerald-700 cursor-pointer"
              >
                {expanded ? (
                  <>
                    Show fewer <ChevronUp className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    Show all {filtered.length} upcoming matches <ChevronDown className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
