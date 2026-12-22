import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ProbabilityPoint } from "../types.ts";

interface Props {
  data: ProbabilityPoint[];
}

export function ProbabilityChart({ data }: Props) {
  const chartData = data.map((d) => ({
    outcome: d.outcome,
    "Dixon-Coles": Number((d.dc * 100).toFixed(1)),
    "Elo / Form": Number((d.form * 100).toFixed(1)),
    "Ensemble Blend": Number((d.blend * 100).toFixed(1)),
    "Market (Shin)": d.market !== null ? Number((d.market * 100).toFixed(1)) : null,
  }));

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col h-full">
      <div className="flex items-baseline justify-between gap-4 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Model probabilities vs market</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Dixon-Coles, Elo/Form classifier, calibrated ensemble blend, and Shin de-vigged market
          </p>
        </div>
      </div>

      <div className="flex-1 min-h-[260px] w-full">
        <ResponsiveContainer width="100%" height={270}>
          <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 4 }} barGap={2}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis
              dataKey="outcome"
              tick={{ fill: "#334155", fontSize: 11 }}
              axisLine={{ stroke: "#CBD5E1" }}
              tickLine={false}
            />
            <YAxis
              domain={[0, 100]}
              tickFormatter={(v) => `${v}%`}
              tick={{ fill: "#64748B", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(value) => (value === null || value === undefined ? "–" : `${value}%`)}
              contentStyle={{
                backgroundColor: "#FFFFFF",
                borderColor: "#CBD5E1",
                borderRadius: "6px",
                fontSize: "12px",
                fontFamily: "'JetBrains Mono', monospace",
              }}
            />
            <Legend
              wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }}
              iconType="square"
              iconSize={9}
            />
            <Bar dataKey="Dixon-Coles" fill="#2563EB" radius={[2, 2, 0, 0]} />
            <Bar dataKey="Elo / Form" fill="#D97706" radius={[2, 2, 0, 0]} />
            <Bar dataKey="Ensemble Blend" fill="#047857" radius={[2, 2, 0, 0]} />
            <Bar dataKey="Market (Shin)" fill="#94A3B8" radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
