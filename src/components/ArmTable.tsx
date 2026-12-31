import type { SimulationSnapshot } from "../engine/types";

const pct = (value: number) => `${(value * 100).toFixed(1)}%`;

export default function ArmTable({ data }: { data: SimulationSnapshot }) {
  const decisions = data.decisionLog.slice(-5).reverse();
  return <div className="bottom-grid">
    <section className="panel arm-panel">
      <div className="panel-heading table-heading">
        <div><div className="eyebrow">Thompson posterior</div><h2>Price arm performance</h2></div>
        <span className="sample-total numeric">{data.arms.reduce((sum, arm) => sum + arm.samples, 0).toLocaleString()} arm observations</span>
      </div>
      <div className="table-scroll">
        <table>
          <thead><tr>
            <th>Price arm</th><th>Gross margin %</th><th>Conv. rate</th><th>Sample count</th><th>TS selection prob.</th><th className="posterior-header">POSTERIOR α / β</th>
          </tr></thead>
          <tbody>{data.arms.map((arm, index) => <tr key={arm.price} className={index === data.policies.thompson.selectedArmIndex ? "selected-arm" : ""}>
            <td className="numeric arm-price">${arm.price.toFixed(2)}{index === data.policies.thompson.selectedArmIndex && <span className="selected-tag">SELECTED</span>}</td>
            <td className="numeric">{pct(arm.margin)}</td>
            <td className="numeric">{arm.samples ? pct(arm.conversionRate) : "—"}</td>
            <td className="numeric">{arm.samples.toLocaleString()}</td>
            <td><div className="probability-cell numeric"><span>{pct(arm.selectionProbability)}</span><i><b style={{ width: `${arm.selectionProbability * 100}%` }} /></i></div></td>
            <td className="numeric muted-cell">{arm.posteriorAlpha.toLocaleString("en-US", { maximumFractionDigits: 2 })} / {arm.posteriorBeta.toLocaleString("en-US", { maximumFractionDigits: 2 })}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </section>
    <section className="panel decision-panel">
      <div className="panel-heading table-heading">
        <div><div className="eyebrow">Latest decisions</div><h2>Arrival log</h2></div>
        <span className="live-indicator"><i />LIVE</span>
      </div>
      <div className="decision-list">
        {decisions.length ? decisions.map((decision) => <div className="decision-row numeric" key={decision.tick}>
          <span className="decision-tick">#{decision.tick.toLocaleString()}</span>
          <span className="decision-price">${decision.price.toFixed(2)}</span>
          <span className={decision.censored ? "decision-no-convert" : decision.converted ? "decision-converted" : "decision-no-convert"}>{decision.censored ? "Stockout · censored" : decision.converted ? "Converted" : "No conversion"}</span>
          <span className="decision-profit">${Math.round(decision.profit).toLocaleString()}</span>
        </div>) : <div className="empty-log">Run the simulation to populate the decision log.</div>}
      </div>
    </section>
  </div>;
}
