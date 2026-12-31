import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, CircleHelp } from "lucide-react";
import ArmTable from "./components/ArmTable";
import AssumptionsDrawer from "./components/AssumptionsDrawer";
import ControlRail from "./components/ControlRail";
import DemandCurveChart from "./components/DemandCurveChart";
import KpiStrip from "./components/KpiStrip";
import ProfitChart from "./components/ProfitChart";
import TopBar from "./components/TopBar";
import { PricingSimulation } from "./engine/simulation";
import { buildArrivalCsv } from "./engine/export";
import { SKU_PRESETS } from "./engine/skus";
import type { SimulationConfig, SimulationSnapshot, SkuPreset } from "./engine/types";

function configFor(preset: SkuPreset, seed = 41): SimulationConfig {
  return {
    unitCost: preset.unitCost,
    initialPrice: preset.initialPrice,
    elasticity: preset.elasticity,
    inventory: preset.inventory,
    marginFloor: preset.marginFloor,
    arrivals: 2000,
    seasonality: true,
    seed,
  };
}

function runFresh(config: SimulationConfig, preset: SkuPreset, seed: number, complete = false) {
  const nextConfig = { ...config, seed };
  const simulation = new PricingSimulation(nextConfig, preset.baseDemand);
  return { simulation, snapshot: complete ? simulation.runToEnd() : simulation.snapshot() };
}

export default function App() {
  const [selectedSku, setSelectedSku] = useState(SKU_PRESETS[0].id);
  const preset = useMemo(() => SKU_PRESETS.find((sku) => sku.id === selectedSku) ?? SKU_PRESETS[0], [selectedSku]);
  const [config, setConfig] = useState(() => configFor(SKU_PRESETS[0]));
  const [initialRun] = useState(() => runFresh(configFor(SKU_PRESETS[0]), SKU_PRESETS[0], 41, true));
  const simulationRef = useRef<PricingSimulation>(initialRun.simulation);
  const seedRef = useRef(42);
  const [snapshot, setSnapshot] = useState<SimulationSnapshot>(initialRun.snapshot);
  const [isPlaying, setIsPlaying] = useState(false);
  const [assumptionsOpen, setAssumptionsOpen] = useState(false);

  const resetWith = useCallback((nextConfig: SimulationConfig, nextPreset: SkuPreset, complete = false) => {
    setIsPlaying(false);
    seedRef.current += 1;
    const seededConfig = { ...nextConfig, seed: seedRef.current };
    setConfig(seededConfig);
    const result = runFresh(seededConfig, nextPreset, seedRef.current, complete);
    simulationRef.current = result.simulation;
    setSnapshot(result.snapshot);
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      const current = simulationRef.current;
      const batchSize = Math.max(1, Math.ceil(current.config.arrivals / 240));
      const next = current.step(batchSize);
      setSnapshot(next);
      if (next.completed) setIsPlaying(false);
    }, 25);
    return () => window.clearInterval(interval);
  }, [isPlaying]);

  const onConfigChange = (key: keyof SimulationConfig, value: number | boolean) => {
    const nextConfig = { ...config, [key]: value };
    setConfig(nextConfig);
    resetWith(nextConfig, preset);
  };

  const onSkuChange = (id: string) => {
    const nextPreset = SKU_PRESETS.find((sku) => sku.id === id);
    if (!nextPreset) return;
    setSelectedSku(id);
    const nextConfig = { ...configFor(nextPreset, seedRef.current + 1), arrivals: 2000, seasonality: config.seasonality };
    setConfig(nextConfig);
    resetWith(nextConfig, nextPreset, true);
  };

  const onReset = () => {
    const defaults = configFor(preset, seedRef.current + 1);
    setConfig(defaults);
    resetWith(defaults, preset);
  };

  const onTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (snapshot.completed) {
      seedRef.current += 1;
      const result = runFresh(config, preset, seedRef.current);
      simulationRef.current = result.simulation;
      setSnapshot(result.snapshot);
    }
    setIsPlaying(true);
  };

  const onStep = () => {
    setIsPlaying(false);
    if (snapshot.completed) {
      seedRef.current += 1;
      const result = runFresh(config, preset, seedRef.current);
      simulationRef.current = result.simulation;
      setSnapshot(result.snapshot);
    }
    setSnapshot(simulationRef.current.step(1));
  };

  const onExportCsv = () => {
    const file = new Blob([buildArrivalCsv(snapshot.arrivalLog)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `pricing-simulation-${preset.id}-seed-${config.seed}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return <div className="app-shell">
    <TopBar
      skus={SKU_PRESETS}
      selectedSku={selectedSku}
      onSkuChange={onSkuChange}
      isPlaying={isPlaying}
      completed={snapshot.completed}
      onTogglePlay={onTogglePlay}
      onStep={onStep}
      onReset={onReset}
      onOpenAssumptions={() => setAssumptionsOpen(true)}
      onExportCsv={onExportCsv}
      hasExportData={snapshot.arrivalLog.length > 0}
    />
    <div className="workbench">
      <ControlRail config={config} preset={preset} onChange={onConfigChange} onResetDefaults={onReset} />
      <main className="analysis-canvas">
        <div className="page-heading">
          <div>
            <div className="eyebrow">PRICING EXPERIMENT <span className="heading-dot">·</span> {preset.category.toUpperCase()}</div>
            <h1>{preset.name}<span className="sku-id">SKU / {preset.id.toUpperCase()}</span></h1>
          </div>
          <div className="run-status">
            <span className={isPlaying ? "status-pulse" : "status-dot"} />
            <span>{isPlaying ? "SIMULATING" : snapshot.completed ? "RUN COMPLETE" : "READY TO RUN"}</span>
            <b className="numeric">{snapshot.tick.toLocaleString()} <i>/</i> {snapshot.totalArrivals.toLocaleString()}</b>
          </div>
        </div>
        <div className="progress-track"><span style={{ width: `${snapshot.totalArrivals ? (snapshot.tick / snapshot.totalArrivals) * 100 : 0}%` }} /></div>
        <KpiStrip data={snapshot} config={config} />
        <div className="charts-grid">
          <section className="panel profit-panel">
            <div className="panel-heading">
              <div><div className="eyebrow">POLICY PERFORMANCE</div><h2>Cumulative profit &amp; price convergence</h2></div>
              <span className="panel-context numeric">{snapshot.tick.toLocaleString()} arrivals</span>
            </div>
            <ProfitChart data={snapshot} />
          </section>
          <section className="panel demand-panel">
            <div className="panel-heading">
              <div><div className="eyebrow">UNIT ECONOMICS</div><h2>Expected profit by price</h2></div>
              <button className="help-button" title="Expected gross profit per customer arrival, based on the configured demand function." aria-label="About expected profit curve"><CircleHelp size={15} /></button>
            </div>
            <DemandCurveChart data={snapshot} />
          </section>
        </div>
        <ArmTable data={snapshot} />
        <footer className="page-footer">
          <span>Deterministic replay <b className="numeric">· seed {config.seed}</b> <span className="footer-separator">·</span> No customer or order data used</span>
          <span>Demand &amp; pricing sandbox <ArrowUpRight size={12} /></span>
        </footer>
      </main>
    </div>
    {assumptionsOpen && <AssumptionsDrawer onClose={() => setAssumptionsOpen(false)} />}
  </div>;
}
