export type PolicyKey = "static" | "ab" | "thompson";

export interface SkuPreset {
  id: string;
  name: string;
  category: string;
  description: string;
  unitCost: number;
  initialPrice: number;
  baseDemand: number;
  elasticity: number;
  inventory: number;
  marginFloor: number;
}

export interface SimulationConfig {
  unitCost: number;
  initialPrice: number;
  elasticity: number;
  inventory: number;
  marginFloor: number;
  arrivals: number;
  seasonality: boolean;
  seed: number;
}

export interface PriceArm {
  price: number;
  margin: number;
  expectedDemand: number;
  expectedProfit: number;
}

export interface ArmSnapshot extends PriceArm {
  conversions: number;
  samples: number;
  conversionRate: number;
  posteriorAlpha: number;
  posteriorBeta: number;
  selectionProbability: number;
}

export interface PolicySnapshot {
  revenue: number;
  profit: number;
  customers: number;
  unitsSold: number;
  stockRemaining: number;
  selectedPrice: number;
  selectedArmIndex: number;
  profitHistory: number[];
  priceHistory: number[];
}

export interface ArrivalLogEntry {
  arrival: number;
  seasonality: number;
  staticCensored: boolean;
  staticPrice: number;
  staticProfit: number;
  abCensored: boolean;
  abPrice: number;
  abProfit: number;
  tsCensored: boolean;
  tsPrice: number;
  tsProfit: number;
  oracleProfit: number;
}

export interface SimulationSnapshot {
  tick: number;
  totalArrivals: number;
  completed: boolean;
  policies: Record<PolicyKey, PolicySnapshot>;
  arms: ArmSnapshot[];
  abArmSamples: number[];
  estimatedElasticity: number | null;
  elasticityInterval: [number, number] | null;
  oracleProfit: number;
  theoreticalOptimum: number;
  demandCurve: Array<{ price: number; demand: number; profit: number }>;
  decisionLog: Array<{ tick: number; policy: PolicyKey; price: number; converted: boolean; censored: boolean; profit: number }>;
  arrivalLog: ArrivalLogEntry[];
}
