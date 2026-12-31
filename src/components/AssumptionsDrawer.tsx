import { X } from "lucide-react";

export default function AssumptionsDrawer({ onClose }: { onClose: () => void }) {
  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="assumptions-drawer" role="dialog" aria-modal="true" aria-labelledby="assumptions-title">
      <div className="drawer-header"><div><div className="eyebrow">Methodology</div><h2 id="assumptions-title">Model assumptions &amp; math</h2></div><button className="icon-button" onClick={onClose} aria-label="Close assumptions"><X size={17} /></button></div>
      <div className="drawer-content">
        <section><h3>Demand response</h3><div className="equation">Q(P,t) = a · (P / P₀)<sup>ε</sup> · S(t)<br />λ(P,t) = Q(P,t) / N<br />p<sub>conv</sub>(P,t) = 1 − e<sup>−λ(P,t)</sup></div><p>Demand is anchored at the starting price and scaled to the traffic horizon. A customer converts when the shared arrival shock u<sub>t</sub> falls below p<sub>conv</sub>; each arrival can purchase at most one unit. S(t) cycles through the seven-day multiplier.</p></section>
        <section><h3>Price arms &amp; margin floor</h3><p>Seven discrete candidate prices span 55%–165% of the starting price. The lower bound is clipped to the minimum price that satisfies the selected contribution-margin floor. The static policy retains its starting price unless that floor requires a higher value.</p></section>
        <section><h3>Classical A/B test</h3><p>The first 30% of arrivals are allocated 50/50 to two separated price arms. The test then commits to whichever arm produced the higher mean gross profit per assigned arrival.</p></section>
        <section><h3>Thompson sampling</h3><p>Each price arm has a Beta(1, 1) prior for conversion probability. A posterior draw is multiplied by unit margin; the arm with the highest sampled profit rate is selected. For the selected arm k, the binary conversion y<sub>t</sub> updates:</p><div className="equation">α<sub>k</sub> ← α<sub>k</sub> + y<sub>t</sub><br />β<sub>k</sub> ← β<sub>k</sub> + (1 − y<sub>t</sub>)<br />p<sub>k</sub> | data ~ Beta(α<sub>k</sub>, β<sub>k</sub>)</div></section>
        <section><h3>Elasticity &amp; uncertainty</h3><p>The 50/50 A/B readout estimates elasticity from the log ratio of observed demand at the two tested prices. Its 95% interval uses a delta-method approximation to binomial conversion-rate uncertainty. The general multi-price estimator uses ordinary least squares on log price and log demand.</p><div className="equation">ε̂ = log(Q₂ / Q₁) / log(P₂ / P₁)<br />SE(ε̂) ≈ √(V₁ + V₂) / |log(P₂ / P₁)|<br />Vᵢ ≈ 1 / (xᵢ + 0.5) − 1 / (nᵢ + 1)</div></section>
        <section><h3>Oracle &amp; common random numbers</h3><p>All policies share the same pre-generated customer shock u<sub>t</sub>. The chart marker is the feasible arm with the highest expected gross profit. Reported oracle profit is a pathwise upper bound: for each shared shock, it takes the highest-margin arm that would convert, without an inventory constraint. This guarantees nonnegative regret but is more optimistic than a fixed expected-profit policy.</p></section>
        <section><h3>Assumptions &amp; limitations</h3><ul className="assumption-list"><li>Price elasticity is stationary during a run.</li><li>Competitors do not retaliate or change their prices.</li><li>Demand is myopic and single-item; cross-sell and repeat behavior are omitted.</li><li>Inventory constrains each tested policy, but not the pathwise oracle upper bound.</li></ul></section>
        <div className="disclaimer">Illustrative decision-support model. Real demand includes customer heterogeneity, competition, and operational constraints not represented here.</div>
      </div>
    </aside>
  </div>;
}
