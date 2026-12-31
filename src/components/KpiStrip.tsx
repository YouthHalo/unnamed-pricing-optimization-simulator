import type { SimulationConfig, SimulationSnapshot } from "../engine/types";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

function delta(current: number, baseline: number, mode: "relative" | "absolute" = "relative"): string {
  if (mode === "absolute") return `${current - baseline >= 0 ? "+" : "−"}${currency.format(Math.abs(current - baseline))}`;
  if (baseline === 0) return "—";
  const value = ((current - baseline) / Math.abs(baseline)) * 100;
  return `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(1)}%`;
}

export default function KpiStrip({ data, config }: { data: SimulationSnapshot; config: SimulationConfig }) {
  const dynamicProfit = data.policies.thompson.profit;
  const staticProfit = data.policies.static.profit;
  const regret = data.oracleProfit - dynamicProfit;
  const estimate = data.estimatedElasticity;
  const interval = data.elasticityInterval;
  const remaining = data.policies.thompson.stockRemaining;
  const staticRemaining = data.policies.static.stockRemaining;
  const items = [
    { title: "Cumulative gross profit", value: currency.format(dynamicProfit), meta: `${delta(dynamicProfit, staticProfit)} vs static`, tone: "green", note: `Static ${currency.format(staticProfit)}` },
    { title: "Regret vs. oracle", value: currency.format(Math.max(0, regret)), meta: `${delta(Math.max(0, regret), Math.max(0, data.oracleProfit - staticProfit), "absolute")} vs static`, tone: "amber", note: `Oracle ${currency.format(data.oracleProfit)}` },
    { title: "Estimated elasticity", value: `ε̂ = ${estimate === null ? "—" : estimate.toFixed(2)}`, meta: `True ε = ${config.elasticity.toFixed(1)}`, tone: "ink", note: interval ? `95% CI ${interval[0].toFixed(2)} to ${interval[1].toFixed(2)}` : "Awaiting A/B exploration readout" },
    { title: "Inventory remaining", value: remaining.toLocaleString(), meta: `${delta(remaining, staticRemaining)} vs static`, tone: "ink", note: `of ${config.inventory.toLocaleString()} units` },
  ];
  return <section className="kpi-grid" aria-label="Simulation key performance indicators">
    {items.map((item) => <article className="kpi-card" key={item.title}>
      <div className="kpi-title">{item.title}</div>
      <div className={`kpi-value numeric ${item.tone}`}>{item.value}</div>
      <div className="kpi-bottom"><span className={`kpi-delta ${item.tone}`}>{item.meta}</span><span>{item.note}</span></div>
    </article>)}
  </section>;
}
