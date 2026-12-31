import { useMemo } from "react";
import type { PolicyKey, SimulationSnapshot } from "../engine/types";

const WIDTH = 760;
const HEIGHT = 302;
const PAD = { left: 54, right: 52, top: 20, bottom: 20 };
const COLORS: Record<PolicyKey, string> = { static: "#64748b", ab: "#b45309", thompson: "#0f766e" };
const LABELS: Record<PolicyKey, string> = { static: "Static", ab: "A/B test", thompson: "Thompson sampling" };
const money = (value: number) => `$${Math.round(value).toLocaleString()}`;

function pathFor(values: number[], max: number, min: number, areaHeight: number, width: number, offsetY: number): string {
  if (values.length < 2) return "";
  const stride = Math.max(1, Math.floor(values.length / 300));
  const sampled = values.filter((_, index) => index % stride === 0 || index === values.length - 1);
  return sampled.map((value, index) => {
    const x = PAD.left + (index / Math.max(1, sampled.length - 1)) * (width - PAD.left - PAD.right);
    const y = offsetY + areaHeight - ((value - min) / Math.max(1, max - min)) * areaHeight;
    return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
}

export default function ProfitChart({ data }: { data: SimulationSnapshot }) {
  const chart = useMemo(() => {
    const policies = data.policies;
    const allProfit = Object.values(policies).flatMap((policy) => policy.profitHistory);
    const maxProfit = Math.max(1, ...allProfit) * 1.08;
    const prices = Object.values(policies).flatMap((policy) => policy.priceHistory);
    const minPrice = Math.floor(Math.min(...prices) * 0.9);
    const maxPrice = Math.ceil(Math.max(...prices) * 1.1);
    const profitHeight = 178;
    const priceOffset = 224;
    const priceHeight = 44;
    return { maxProfit, minPrice, maxPrice, profitHeight, priceOffset, priceHeight };
  }, [data]);
  const ticks = [0, 0.5, 1];
  return <div className="chart-wrap">
    <div className="chart-legend">
      {(["thompson", "ab", "static"] as PolicyKey[]).map((key) => <span key={key}><i style={{ backgroundColor: COLORS[key] }} />{LABELS[key]} <b className="numeric">{money(data.policies[key].profit)}</b></span>)}
    </div>
    <svg className="profit-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Cumulative profit and selected price by customer arrival">
      {ticks.map((fraction) => {
        const y = PAD.top + (1 - fraction) * chart.profitHeight;
        const value = chart.maxProfit * fraction;
        return <g key={fraction}>
          <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y} y2={y} className="grid-line" />
          <text x={PAD.left - 10} y={y + 4} textAnchor="end" className="axis-label">{money(value)}</text>
        </g>;
      })}
      <line x1={PAD.left} x2={WIDTH - PAD.right} y1={208} y2={208} className="section-rule" />
      {(["static", "ab", "thompson"] as PolicyKey[]).map((key) => <g key={key}>
        <path d={pathFor(data.policies[key].profitHistory, chart.maxProfit, 0, chart.profitHeight, WIDTH, PAD.top)} fill="none" stroke={COLORS[key]} strokeWidth={key === "thompson" ? 2.5 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
        <path d={pathFor(data.policies[key].priceHistory, chart.maxPrice, chart.minPrice, chart.priceHeight, WIDTH, chart.priceOffset)} fill="none" stroke={COLORS[key]} strokeWidth={1.6} strokeDasharray={key === "thompson" ? undefined : "4 4"} opacity={0.75} />
      </g>)}
      <line x1={WIDTH - PAD.right} x2={WIDTH - PAD.right} y1={chart.priceOffset} y2={chart.priceOffset + chart.priceHeight} className="section-rule" />
      {ticks.map((fraction) => {
        const price = chart.minPrice + fraction * (chart.maxPrice - chart.minPrice);
        const y = chart.priceOffset + chart.priceHeight * (1 - fraction);
        const formattedPrice = Number.isInteger(price) ? price.toFixed(0) : price.toFixed(1);
        return <g key={`price-${fraction}`}>
          <line x1={WIDTH - PAD.right} x2={WIDTH - PAD.right + 4} y1={y} y2={y} className="section-rule" />
          <text x={WIDTH - 5} y={y + 3} textAnchor="end" className="axis-label">${formattedPrice}</text>
        </g>;
      })}
      {ticks.map((fraction) => <text key={`x${fraction}`} x={PAD.left + fraction * (WIDTH - PAD.left - PAD.right)} y={HEIGHT - 2} textAnchor={fraction === 0 ? "start" : fraction === 1 ? "end" : "middle"} className="axis-label">{Math.round(data.tick * fraction).toLocaleString()}</text>)}
    </svg>
    <div className="chart-footnote"><span>Profit per simulated customer arrival</span><span>Selected price · dashed tracks</span></div>
  </div>;
}
