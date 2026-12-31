import { useMemo } from "react";
import type { PolicyKey, SimulationSnapshot } from "../engine/types";

const COLORS: Record<PolicyKey, string> = { static: "#64748b", ab: "#b45309", thompson: "#0f766e" };
const WIDTH = 520;
const HEIGHT = 288;

export default function DemandCurveChart({ data }: { data: SimulationSnapshot }) {
  const layout = useMemo(() => {
    const maxProfit = Math.max(1, ...data.demandCurve.map((point) => point.profit)) * 1.12;
    const minPrice = data.demandCurve[0]?.price ?? 0;
    const maxPrice = data.demandCurve[data.demandCurve.length - 1]?.price ?? 1;
    const x = (price: number) => 46 + ((price - minPrice) / Math.max(1, maxPrice - minPrice)) * 448;
    const y = (profit: number) => 225 - (profit / maxProfit) * 188;
    const path = data.demandCurve.map((point, index) => `${index ? "L" : "M"}${x(point.price).toFixed(1)},${y(point.profit).toFixed(1)}`).join(" ");
    return { maxProfit, minPrice, maxPrice, x, y, path };
  }, [data.demandCurve]);
  return <div className="demand-chart-wrap">
    <div className="chart-legend compact">
      <span><i style={{ backgroundColor: "#0f766e" }} />Expected profit</span>
      <span><i className="oracle-marker" />Oracle optimum</span>
    </div>
    <svg className="demand-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Expected profit by price, with selected policy prices">
      {[0, 0.5, 1].map((fraction) => {
        const y = 225 - fraction * 188;
        return <g key={fraction}>
          <line x1="46" x2="494" y1={y} y2={y} className="grid-line" />
          <text x="38" y={y + 4} textAnchor="end" className="axis-label">${Math.round(layout.maxProfit * fraction)}</text>
        </g>;
      })}
      <path d={layout.path} fill="none" stroke="#0f766e" strokeWidth="2.5" strokeLinecap="round" />
      {(["static", "ab", "thompson"] as PolicyKey[]).map((key) => {
        const price = data.policies[key].selectedPrice;
        const point = data.demandCurve.reduce((nearest, current) => Math.abs(current.price - price) < Math.abs(nearest.price - price) ? current : nearest);
        const cx = layout.x(price);
        const cy = layout.y(point.profit);
        return <g key={key}>
          <line x1={cx} x2={cx} y1="37" y2="225" stroke={COLORS[key]} strokeDasharray="3 4" opacity="0.55" />
          <circle cx={cx} cy={cy} r={key === "thompson" ? 5 : 4} fill={COLORS[key]} stroke="white" strokeWidth="1.5" />
        </g>;
      })}
      <line x1={layout.x(data.theoreticalOptimum)} x2={layout.x(data.theoreticalOptimum)} y1="25" y2="225" stroke="#1f2937" strokeDasharray="2 4" />
      <text x={layout.x(data.theoreticalOptimum)} y="17" textAnchor="middle" className="curve-optimum-label">OPTIMAL ${data.theoreticalOptimum.toFixed(2)}</text>
      {[0, 0.5, 1].map((fraction) => {
        const price = layout.minPrice + fraction * (layout.maxPrice - layout.minPrice);
        return <text key={fraction} x={layout.x(price)} y="250" textAnchor={fraction === 0 ? "start" : fraction === 1 ? "end" : "middle"} className="axis-label">${price.toFixed(0)}</text>;
      })}
      <text x="270" y="278" textAnchor="middle" className="axis-title">PRICE</text>
      <text x="12" y="135" textAnchor="middle" className="axis-title" transform="rotate(-90 12 135)">EXPECTED PROFIT · HORIZON</text>
    </svg>
    <div className="price-markers">
      {(["thompson", "ab", "static"] as PolicyKey[]).map((key) => <span key={key}><i style={{ backgroundColor: COLORS[key] }} />{key === "thompson" ? "TS" : key === "ab" ? "A/B" : "Static"} <b className="numeric">${data.policies[key].selectedPrice.toFixed(2)}</b></span>)}
    </div>
  </div>;
}
