import { RefreshCw, SlidersHorizontal } from "lucide-react";
import type { SimulationConfig, SkuPreset } from "../engine/types";

interface ControlRailProps {
  config: SimulationConfig;
  preset: SkuPreset;
  onChange: (key: keyof SimulationConfig, value: number | boolean) => void;
  onResetDefaults: () => void;
}

function Control({
  label,
  value,
  min,
  max,
  step,
  prefix,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  prefix?: string;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="control-group">
      <div className="control-heading">
        <label>{label}</label>
        <div className="number-input numeric">
          {prefix && <span>{prefix}</span>}
          <input type="number" value={value} min={min} max={max} step={step} onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next)));
          }} aria-label={label} />
          {suffix && <span>{suffix}</span>}
        </div>
      </div>
      <input className="range-input" type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} aria-label={`${label} slider`} />
      <div className="range-labels numeric"><span>{prefix}{min}{suffix}</span><span>{prefix}{max}{suffix}</span></div>
    </div>
  );
}

export default function ControlRail({ config, preset, onChange, onResetDefaults }: ControlRailProps) {
  return (
    <aside className="control-rail">
      <div className="rail-heading">
        <div><SlidersHorizontal size={15} /><h2>Model inputs</h2></div>
        <button className="subtle-icon-button" onClick={onResetDefaults} aria-label="Restore preset values" title="Restore preset values"><RefreshCw size={13} /></button>
      </div>
      <div className="preset-summary">
        <div className="eyebrow">{preset.category}</div>
        <p>{preset.description}</p>
      </div>
      <div className="controls-list">
        <Control label="Unit cost" value={config.unitCost} min={1} max={80} step={0.1} prefix="$" onChange={(value) => onChange("unitCost", value)} />
        <Control label="Starting price" value={config.initialPrice} min={5} max={180} step={0.5} prefix="$" onChange={(value) => onChange("initialPrice", value)} />
        <Control label="True elasticity" value={config.elasticity} min={-3.5} max={-0.2} step={0.1} onChange={(value) => onChange("elasticity", value)} />
        <Control label="Inventory cap" value={config.inventory} min={100} max={10000} step={100} onChange={(value) => onChange("inventory", value)} />
        <Control label="Minimum margin" value={config.marginFloor} min={5} max={60} step={1} suffix="%" onChange={(value) => onChange("marginFloor", value)} />
      </div>
      <div className="rail-divider" />
      <div className="advanced-controls">
        <div className="small-label">Simulation horizon</div>
        <label className="horizon-select">
          <span className="sr-only">Customer arrivals</span>
          <select value={config.arrivals} onChange={(event) => onChange("arrivals", Number(event.target.value))}>
            {[1000, 2000, 5000, 10000].map((value) => <option key={value} value={value}>{value.toLocaleString()} customer arrivals</option>)}
          </select>
        </label>
        <label className="toggle-row">
          <span><strong>Weekly seasonality</strong><small>Repeating 7-phase arrival blocks</small></span>
          <input type="checkbox" checked={config.seasonality} onChange={(event) => onChange("seasonality", event.target.checked)} />
        </label>
      </div>
      <div className="rail-footnote"><span className="live-dot" /> Client-side simulation <span className="numeric">· seeded</span></div>
    </aside>
  );
}
