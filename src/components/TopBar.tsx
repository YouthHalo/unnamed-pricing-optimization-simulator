import { Activity, BookOpen, Download, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import type { SkuPreset } from "../engine/types";

interface TopBarProps {
  skus: SkuPreset[];
  selectedSku: string;
  onSkuChange: (id: string) => void;
  isPlaying: boolean;
  completed: boolean;
  onTogglePlay: () => void;
  onStep: () => void;
  onReset: () => void;
  onOpenAssumptions: () => void;
  onExportCsv: () => void;
  hasExportData: boolean;
}

export default function TopBar({
  skus,
  selectedSku,
  onSkuChange,
  isPlaying,
  completed,
  onTogglePlay,
  onStep,
  onReset,
  onOpenAssumptions,
  onExportCsv,
  hasExportData,
}: TopBarProps) {
  return (
    <header className="topbar">
      <a className="brand-lockup" href="./" aria-label="Pricing lab home">
        <span className="brand-mark"><Activity size={16} strokeWidth={2.2} /></span>
        <span>Pricing lab <span className="brand-divider">/</span> <span className="brand-subtitle">Elasticity workbench</span></span>
      </a>
      <div className="topbar-controls">
        <label className="sku-select-wrap">
          <span className="sr-only">Product preset</span>
          <select value={selectedSku} onChange={(event) => onSkuChange(event.target.value)} aria-label="Product preset">
            {skus.map((sku) => <option key={sku.id} value={sku.id}>{sku.name}</option>)}
          </select>
        </label>
        <div className="transport" aria-label="Simulation controls">
          <button className="transport-button primary" onClick={onTogglePlay} aria-label={isPlaying ? "Pause simulation" : completed ? "Run simulation again" : "Run simulation"}>
            {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
            <span>{isPlaying ? "Pause" : completed ? "Run again" : "Run"}</span>
          </button>
          <button className="icon-button" onClick={onStep} disabled={completed} aria-label="Step simulation forward">
            <SkipForward size={15} />
          </button>
          <button className="icon-button" onClick={onReset} aria-label="Reset simulation">
            <RotateCcw size={14} />
          </button>
        </div>
        <button className="method-button" onClick={onOpenAssumptions} aria-label="Model assumptions and math"><BookOpen size={14} /> <span>Model assumptions</span></button>
        <button className="method-button export-button" onClick={onExportCsv} disabled={!hasExportData} aria-label="Export CSV" title="Export arrival-by-arrival simulation data"><Download size={14} /> <span>Export CSV</span></button>
      </div>
    </header>
  );
}
