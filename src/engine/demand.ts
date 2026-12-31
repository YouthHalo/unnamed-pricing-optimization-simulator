import type { SimulationConfig } from "./types";

const DAY_PATTERN = [0.88, 0.94, 1.02, 0.98, 1.08, 1.16, 1.1];

export function seasonalityMultiplier(tick: number, enabled: boolean): number {
  if (!enabled) return 1;
  return DAY_PATTERN[Math.floor(tick / 200) % DAY_PATTERN.length];
}

/**
 * Constant-elasticity demand: Q(P,t) = a * (P / P0)^epsilon * S(t).
 * The anchor demand a is measured over 2,000 arrivals and scales with the horizon.
 */
export function expectedDemand(
  price: number,
  config: Pick<SimulationConfig, "initialPrice" | "elasticity" | "arrivals">,
  baseDemand: number,
  tick: number,
  seasonality = true,
): number {
  const safePrice = Math.max(price, 0.01);
  return baseDemand
    * (config.arrivals / 2000)
    * Math.pow(safePrice / config.initialPrice, config.elasticity)
    * seasonalityMultiplier(tick, seasonality);
}

/**
 * Sums Bernoulli expected dollar profit across the full horizon. Demand is constant
 * within each 200-arrival seasonality phase, so phase aggregation preserves the sum.
 */
export function expectedGrossProfit(
  price: number,
  config: SimulationConfig,
  baseDemand: number,
): number {
  const unitProfit = Math.max(0, price - config.unitCost);
  let horizonProfit = 0;
  for (let tick = 0; tick < config.arrivals; tick += 200) {
    const phaseArrivals = Math.min(200, config.arrivals - tick);
    horizonProfit += phaseArrivals * unitProfit * conversionProbability(price, config, baseDemand, tick);
  }
  return horizonProfit;
}

/** Sums expected units across the horizon using each repeating seasonality phase. */
export function expectedDemandOverHorizon(
  price: number,
  config: SimulationConfig,
  baseDemand: number,
): number {
  let horizonDemand = 0;
  for (let tick = 0; tick < config.arrivals; tick += 200) {
    const phaseArrivals = Math.min(200, config.arrivals - tick);
    horizonDemand += phaseArrivals * expectedDemand(price, config, baseDemand, tick, config.seasonality);
  }
  return horizonDemand;
}

export function conversionProbability(
  price: number,
  config: SimulationConfig,
  baseDemand: number,
  tick: number,
): number {
  const expectedUnitsPerArrival = expectedDemand(price, config, baseDemand, tick, config.seasonality) / config.arrivals;
  return -Math.expm1(-Math.max(0, expectedUnitsPerArrival));
}

export function makePriceArms(config: SimulationConfig): number[] {
  const floor = Math.max(config.initialPrice * 0.55, config.unitCost / (1 - config.marginFloor / 100));
  const ceiling = Math.max(floor + 1, config.initialPrice * 1.65);
  return Array.from({ length: 7 }, (_, index) => floor + ((ceiling - floor) * index) / 6)
    .map((price) => Math.round(price * 100) / 100);
}

/**
 * A two-arm A/B readout uses a log-rate ratio and binomial delta-method error.
 * Multi-arm observations use OLS; its standard error is residual variance / price variance.
 */
export function estimateElasticity(
  observations: Array<{ price: number; demand: number; samples?: number; conversions?: number }>,
  anchorPrice: number,
): { estimate: number | null; interval: [number, number] | null } {
  if (observations.length < 2) return { estimate: null, interval: null };
  if (observations.length === 2 && observations.every((observation) => observation.samples !== undefined && observation.conversions !== undefined)) {
    const [left, right] = observations;
    if (left.samples === undefined || right.samples === undefined
      || left.conversions === undefined || right.conversions === undefined
      || left.samples === 0 || right.samples === 0 || left.price === right.price) {
      return { estimate: null, interval: null };
    }
    const logPriceGap = Math.log(right.price / left.price);
    const leftRate = (left.conversions + 0.5) / (left.samples + 1);
    const rightRate = (right.conversions + 0.5) / (right.samples + 1);
    const estimate = Math.log(rightRate / leftRate) / logPriceGap;
    const leftVariance = 1 / (left.conversions + 0.5) - 1 / (left.samples + 1);
    const rightVariance = 1 / (right.conversions + 0.5) - 1 / (right.samples + 1);
    const standardError = Math.sqrt(Math.max(0, leftVariance + rightVariance)) / Math.abs(logPriceGap);
    return { estimate, interval: [estimate - 1.96 * standardError, estimate + 1.96 * standardError] };
  }
  const xs = observations.map(({ price }) => Math.log(price / anchorPrice));
  const ys = observations.map(({ demand }) => Math.log(Math.max(demand, 0.01)));
  const meanX = xs.reduce((sum, value) => sum + value, 0) / xs.length;
  const meanY = ys.reduce((sum, value) => sum + value, 0) / ys.length;
  const sxx = xs.reduce((sum, value) => sum + (value - meanX) ** 2, 0);
  if (sxx < 1e-8) return { estimate: null, interval: null };
  const slope = xs.reduce((sum, value, index) => sum + (value - meanX) * (ys[index] - meanY), 0) / sxx;
  const intercept = meanY - slope * meanX;
  const residualSumSquares = xs.reduce((sum, value, index) => sum + (ys[index] - intercept - slope * value) ** 2, 0);
  const standardError = Math.sqrt((residualSumSquares / Math.max(1, xs.length - 2)) / sxx);
  return {
    estimate: slope,
    interval: [slope - 1.96 * standardError, slope + 1.96 * standardError],
  };
}
