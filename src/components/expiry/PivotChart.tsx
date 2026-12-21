import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatINR } from "../../lib/format";
import type { PivotLevels } from "../../types/options";
import { DataBadge } from "../system/DataBadge";

interface PivotChartProps {
  spot: number;
  levels: PivotLevels;
}

const LEVELS: Array<{ key: keyof PivotLevels; label: string; tone: "resistance" | "pivot" | "support" }> = [
  { key: "r3", label: "R3", tone: "resistance" },
  { key: "r2", label: "R2", tone: "resistance" },
  { key: "r1", label: "R1", tone: "resistance" },
  { key: "p", label: "Pivot", tone: "pivot" },
  { key: "s1", label: "S1", tone: "support" },
  { key: "s2", label: "S2", tone: "support" },
  { key: "s3", label: "S3", tone: "support" },
];

const LEVEL_COLOR: Record<string, string> = {
  resistance: "#f87171",
  pivot: "#fbbf24",
  support: "#34d399",
};

function buildIntradayPath(spot: number): Array<{ time: string; price: number }> {
  const points: Array<{ time: string; price: number }> = [];
  const start = spot * 0.996;
  const steps = 16;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const drift = start + (spot - start) * t;
    const wave = Math.sin(t * Math.PI * 3) * spot * 0.0016 * (1 - t * 0.5);
    const minutes = 9 * 60 + 15 + i * 20;
    const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
    const mm = String(minutes % 60).padStart(2, "0");
    points.push({ time: `${hh}:${mm}`, price: Number((drift + wave).toFixed(2)) });
  }
  return points;
}

export function PivotChart({ spot, levels }: PivotChartProps) {
  const data = buildIntradayPath(spot);
  const values = LEVELS.map((level) => levels[level.key]);
  const min = Math.min(...values, ...data.map((point) => point.price));
  const max = Math.max(...values, ...data.map((point) => point.price));
  const padding = (max - min) * 0.08 || spot * 0.002;
  const domain: [number, number] = [Number((min - padding).toFixed(2)), Number((max + padding).toFixed(2))];

  return (
    <section className="card card--wide">
      <div className="card__header">
        <div>
          <h2>Pivot Ladder</h2>
          <p className="card__subtitle">Classic floor-trader pivots from the simulated session high, low and close.</p>
        </div>
        <DataBadge />
      </div>

      <div className="pivot-layout">
        <div className="pivot-chart" role="img" aria-label="Simulated intraday price with pivot reference levels">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="#1f2a44" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="time"
                tick={{ fill: "#7c8aa5", fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: "#1f2a44" }}
                interval={4}
              />
              <YAxis
                domain={domain}
                tick={{ fill: "#7c8aa5", fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={64}
                tickFormatter={(value: number) => formatINR(value)}
              />
              <Tooltip
                contentStyle={{
                  background: "#0f172a",
                  border: "1px solid #24314d",
                  borderRadius: 10,
                  color: "#e5e7eb",
                  fontSize: 12,
                }}
                labelStyle={{ color: "#94a3b8" }}
                formatter={(value: number | string) => [formatINR(Number(value)), "Price"]}
              />
              {LEVELS.map((level) => (
                <ReferenceLine
                  key={level.key}
                  y={levels[level.key]}
                  stroke={LEVEL_COLOR[level.tone]}
                  strokeDasharray={level.tone === "pivot" ? "6 4" : "2 4"}
                  strokeOpacity={0.75}
                />
              ))}
              <ReferenceLine y={spot} stroke="#60a5fa" strokeWidth={1.5} />
              <Line
                type="monotone"
                dataKey="price"
                stroke="#60a5fa"
                strokeWidth={2.2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <ul className="pivot-ladder" aria-label="Pivot levels">
          {LEVELS.map((level) => {
            const value = levels[level.key];
            const distance = value ? ((value - spot) / spot) * 100 : 0;
            return (
              <li key={level.key} className={`pivot-ladder__row pivot-ladder__row--${level.tone}`}>
                <span className="pivot-ladder__label">{level.label}</span>
                <span className="pivot-ladder__value">{formatINR(value)}</span>
                <span className="pivot-ladder__dist">
                  {distance >= 0 ? "+" : ""}
                  {distance.toFixed(2)}%
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
