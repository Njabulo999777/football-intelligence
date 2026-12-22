interface Props {
  home: string;
  away: string;
  matrix: number[][];
  topScores: Array<[string, number]>;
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
}

export function ScorelineGrid({ home, away, matrix, topScores, margins }: Props) {
  let maxVal = 0.01;
  for (const row of matrix) {
    for (const cell of row) {
      if (cell > maxVal) maxVal = cell;
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-baseline justify-between gap-4 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Calibrated scoreline matrix</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              % chance of each exact score · rows = {home}, columns = {away}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-1.5 px-2 text-left font-medium">H \ A</th>
                {[0, 1, 2, 3, 4, 5].map((c) => (
                  <th key={c} className="py-1.5 px-2 text-right font-medium">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.map((row, i) => (
                <tr key={i} className="border-b border-slate-100 last:border-b-0">
                  <td className="py-1.5 px-2 font-semibold text-slate-700">{i}</td>
                  {row.map((prob, j) => {
                    const pct = prob * 100;
                    const alpha = Math.min(0.32, (prob / maxVal) * 0.3);
                    const isPeak = prob >= maxVal * 0.96;
                    return (
                      <td
                        key={j}
                        className={`py-1.5 px-2 text-right transition-colors ${
                          isPeak ? "font-semibold text-emerald-950" : "text-slate-700"
                        }`}
                        style={{
                          backgroundColor: `rgba(4, 120, 87, ${alpha.toFixed(3)})`,
                        }}
                      >
                        {pct.toFixed(1)}%
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-200 space-y-2 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-slate-900">Top scores:</span>
          {topScores.slice(0, 5).map(([score, p], idx) => (
            <span key={score} className="font-mono tabular-nums">
              {score} ({(p * 100).toFixed(1)}%)
              {idx < 4 ? " ·" : ""}
            </span>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-slate-900">Skellam margins:</span>
          <span className="font-mono tabular-nums">
            {home} 2+ {(margins.home2Plus * 100).toFixed(1)}%
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {home} by 1 {(margins.home1 * 100).toFixed(1)}%
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">Draw {(margins.draw * 100).toFixed(1)}%</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {away} by 1 {(margins.away1 * 100).toFixed(1)}%
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {away} 2+ {(margins.away2Plus * 100).toFixed(1)}%
          </span>
        </div>
      </div>
    </div>
  );
}
