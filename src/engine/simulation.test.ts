import { describe, expect, it } from "vitest";
import { conversionProbability, estimateElasticity, expectedDemand, expectedGrossProfit, makePriceArms } from "./demand";
import { buildArrivalCsv } from "./export";
import { PricingSimulation } from "./simulation";
import { SKU_PRESETS } from "./skus";
import type { SimulationConfig } from "./types";

const config: SimulationConfig = {
  unitCost: 4.2,
  initialPrice: 12,
  elasticity: -2.4,
  inventory: 1500,
  marginFloor: 18,
  arrivals: 2000,
  seasonality: false,
  seed: 42,
};

describe("demand model", () => {
  it("decreases demand as price increases for negative elasticity", () => {
    const baseline = expectedDemand(12, config, 82, 10, false);
    const premium = expectedDemand(14, config, 82, 10, false);
    expect(baseline).toBeCloseTo(82);
    expect(premium).toBeLessThan(baseline);
  });

  it("sums expected profit over all seasonal arrival phases", () => {
    const seasonalConfig = { ...config, arrivals: 400, seasonality: true };
    const price = makePriceArms(seasonalConfig)[0];
    let expectedTotal = 0;
    for (let tick = 0; tick < seasonalConfig.arrivals; tick += 1) {
      expectedTotal += (price - seasonalConfig.unitCost) * conversionProbability(price, seasonalConfig, 82, tick);
    }
    expect(expectedGrossProfit(price, seasonalConfig, 82)).toBeCloseTo(expectedTotal, 10);
  });

  it("maps expected units to a monotone binary conversion probability", () => {
    const baseline = conversionProbability(12, config, 82, 10);
    const higherPrice = conversionProbability(14, config, 82, 10);
    expect(baseline).toBeCloseTo(1 - Math.exp(-82 / 2000));
    expect(higherPrice).toBeLessThan(baseline);
  });

  it("recovers a log-linear elasticity from noiseless observations", () => {
    const observations = [8, 10, 12, 14, 16].map((price) => ({
      price,
      demand: 82 * (price / 12) ** -2.4,
    }));
    expect(estimateElasticity(observations, 12).estimate).toBeCloseTo(-2.4, 8);
  });

  it("uses binomial conversion uncertainty for a two-arm elasticity estimate", () => {
    const observations = [
      { price: 10, demand: 100, samples: 1000, conversions: 100 },
      { price: 20, demand: 25, samples: 1000, conversions: 25 },
    ];
    const estimate = estimateElasticity(observations, 12);
    if (estimate.estimate === null || estimate.interval === null) throw new Error("Expected an elasticity estimate from two price arms");
    expect(estimate.estimate).toBeCloseTo(-2, 1);
    expect(estimate.interval[0]).toBeLessThan(estimate.estimate);
    expect(estimate.interval[1]).toBeGreaterThan(estimate.estimate);
  });

  it("keeps all price arms above the configured margin floor", () => {
    const minimum = config.unitCost / (1 - config.marginFloor / 100);
    expect(makePriceArms(config).every((price) => price >= minimum)).toBe(true);
  });
});

describe("pricing simulation", () => {
  it("is deterministic for a fixed seed and returns all three policies", () => {
    const first = new PricingSimulation(config, SKU_PRESETS[0].baseDemand).runToEnd();
    const second = new PricingSimulation(config, SKU_PRESETS[0].baseDemand).runToEnd();
    expect(first.policies.thompson.profit).toBe(second.policies.thompson.profit);
    expect(first.policies.static.profit).toBeGreaterThan(0);
    expect(first.policies.ab.profit).toBeGreaterThan(0);
    expect(first.completed).toBe(true);
    expect(first.arms).toHaveLength(7);
    expect(first.arms.reduce((sum, arm) => sum + arm.selectionProbability, 0)).toBeCloseTo(1);
  });

  it("initializes every arm with the low-conversion Beta prior", () => {
    const result = new PricingSimulation(config, SKU_PRESETS[0].baseDemand).snapshot();
    expect(result.arms.every((arm) => arm.posteriorAlpha === 0.25 && arm.posteriorBeta === 8)).toBe(true);
  });

  it("steps forward without exceeding the arrival budget", () => {
    const simulation = new PricingSimulation({ ...config, arrivals: 12 }, SKU_PRESETS[0].baseDemand);
    expect(simulation.snapshot().estimatedElasticity).toBeNull();
    expect(simulation.step(4).tick).toBe(4);
    expect(simulation.step(20).tick).toBe(12);
    expect(simulation.snapshot().completed).toBe(true);
  });

  it("evaluates one fixed expected-profit-best oracle arm with its own inventory cap", () => {
    const result = new PricingSimulation({ ...config, arrivals: 240, inventory: 2 }, SKU_PRESETS[0].baseDemand).runToEnd();
    const totals = result.arrivalLog.reduce((sum, row) => sum + row.oracleProfit, 0);
    expect(result.arrivalLog).toHaveLength(240);
    expect(result.oracleProfit).toBe(totals);
    expect(totals / (result.theoreticalOptimum - config.unitCost)).toBeLessThanOrEqual(2);
    expect(result.arrivalLog.every((row) =>
      row.oracleProfit === 0 || row.oracleProfit === result.theoreticalOptimum - config.unitCost,
    )).toBe(true);
  });

  it("uses the feasible arm with the highest horizon expected profit as the optimum", () => {
    const simulation = new PricingSimulation(config, SKU_PRESETS[0].baseDemand);
    const bestExpectedPrice = makePriceArms(config).reduce((best, price) =>
      expectedGrossProfit(price, config, SKU_PRESETS[0].baseDemand) > expectedGrossProfit(best, config, SKU_PRESETS[0].baseDemand) ? price : best,
    makePriceArms(config)[0]);
    expect(simulation.snapshot().theoreticalOptimum).toBe(bestExpectedPrice);
  });

  it("censors stockout arrivals for every policy's learning observations", () => {
    const result = new PricingSimulation({ ...config, arrivals: 240, inventory: 1 }, SKU_PRESETS[0].baseDemand).runToEnd();
    const firstCensoredArrival = result.decisionLog.find((entry) => entry.censored)?.tick;
    expect(firstCensoredArrival).toBeDefined();
    expect(result.decisionLog.filter((entry) => entry.censored).length).toBeGreaterThan(0);
    expect(result.arms.reduce((sum, arm) => sum + arm.samples, 0)).toBe(firstCensoredArrival! - 1);
    expect(result.decisionLog.find((entry) => entry.censored)?.converted).toBe(false);
    expect(result.arms.reduce((sum, arm) => sum + arm.samples, 0))
      .toBe(result.arrivalLog.filter((row) => !row.tsCensored).length);
    expect(result.abArmSamples.reduce((sum, samples) => sum + samples, 0))
      .toBe(result.arrivalLog.filter((row) => !row.abCensored).length);
    expect(result.arrivalLog.some((row) => row.staticCensored)).toBe(true);
    expect(result.arrivalLog.some((row) => row.abCensored)).toBe(true);
    expect(result.arrivalLog.some((row) => row.tsCensored)).toBe(true);
  });

  it("converges on the theoretical dollar-profit-maximizing arm without stockouts", () => {
    const longRunConfig = { ...config, elasticity: -3, arrivals: 40000, inventory: 1000000 };
    const result = new PricingSimulation(longRunConfig, SKU_PRESETS[0].baseDemand).runToEnd();
    const optimumIndex = result.arms.reduce((bestIndex, arm, index, arms) =>
      arm.expectedProfit > arms[bestIndex].expectedProfit ? index : bestIndex,
    0);
    const mostPulledIndex = result.arms.reduce((bestIndex, arm, index, arms) =>
      arm.samples > arms[bestIndex].samples ? index : bestIndex,
    0);
    const highestProbabilityIndex = result.arms.reduce((bestIndex, arm, index, arms) =>
      arm.selectionProbability > arms[bestIndex].selectionProbability ? index : bestIndex,
    0);

    expect(result.arms[optimumIndex].expectedProfit).toBeGreaterThan(
      Math.max(...result.arms.filter((_, index) => index !== optimumIndex).map((arm) => arm.expectedProfit)),
    );
    expect(mostPulledIndex).toBe(optimumIndex);
    expect(highestProbabilityIndex).toBe(optimumIndex);
    expect(result.arms.reduce((sum, arm) => sum + arm.samples, 0)).toBe(longRunConfig.arrivals);
    expect(result.arms[optimumIndex].samples).toBeGreaterThan(longRunConfig.arrivals / 2);
    expect(result.policies.thompson.stockRemaining).toBeGreaterThan(0);
  });

  it("exports the required arrival-by-arrival CSV columns and values", () => {
    const csv = buildArrivalCsv([{
      arrival: 1,
      seasonality: 0.88,
      staticCensored: false,
      staticPrice: 12,
      staticProfit: 7.8,
      abCensored: false,
      abPrice: 8.8,
      abProfit: 0,
      tsCensored: false,
      tsPrice: 6.6,
      tsProfit: 2.4,
      oracleProfit: 15.8,
    }]);
    expect(csv.split("\r\n")).toEqual([
      "arrival_t,seasonality,static_price,static_profit,ab_price,ab_profit,ts_price,ts_profit,oracle_profit",
      "1,0.880,12.00,7.80,8.80,0.00,6.60,2.40,15.80",
    ]);
  });
});
