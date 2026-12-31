import { conversionProbability, estimateElasticity, expectedDemandOverHorizon, expectedGrossProfit, makePriceArms, seasonalityMultiplier } from "./demand";
import { betaSample, createRandom } from "./random";
import type { ArrivalLogEntry, ArmSnapshot, PolicyKey, PolicySnapshot, SimulationConfig, SimulationSnapshot } from "./types";

interface MutableArm {
  price: number;
  margin: number;
  expectedDemand: number;
  expectedProfit: number;
  conversions: number;
  samples: number;
  alpha: number;
  beta: number;
}

interface MutablePolicy {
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

export class PricingSimulation {
  readonly config: SimulationConfig;
  readonly baseDemand: number;
  readonly prices: number[];
  readonly oracle: number;
  private readonly random: () => number;
  private readonly shocks: number[];
  private readonly arms: MutableArm[];
  private readonly policies: Record<PolicyKey, MutablePolicy>;
  private readonly observations: Array<{ price: number; demand: number; samples?: number; conversions?: number }> = [];
  private readonly abSamples = new Array<number>(7).fill(0);
  private readonly abConversions = new Array<number>(7).fill(0);
  private readonly abProfit = new Array<number>(7).fill(0);
  private readonly decisionLog: SimulationSnapshot["decisionLog"] = [];
  private readonly arrivalLog: ArrivalLogEntry[] = [];
  private tick = 0;
  private oracleProfit = 0;
  private oracleStockRemaining: number;
  private elasticityFitted = false;

  constructor(config: SimulationConfig, baseDemand: number) {
    this.config = { ...config };
    this.baseDemand = baseDemand;
    const shockRandom = createRandom(config.seed);
    this.shocks = Array.from({ length: config.arrivals }, () => shockRandom());
    this.random = createRandom(config.seed ^ 0x6d2b79f5);
    this.prices = makePriceArms(config);
    this.oracleStockRemaining = config.inventory;
    this.oracle = this.prices.reduce((best, price) =>
      expectedGrossProfit(price, config, baseDemand) > expectedGrossProfit(best, config, baseDemand) ? price : best,
    this.prices[0]);
    this.arms = this.prices.map((price) => ({
      price,
      margin: (price - config.unitCost) / price,
      expectedDemand: expectedDemandOverHorizon(price, config, baseDemand),
      expectedProfit: expectedGrossProfit(price, config, baseDemand),
      conversions: 0,
      samples: 0,
      alpha: 0.25,
      beta: 8,
    }));
    this.policies = {
      static: this.createPolicy(Math.max(config.initialPrice, this.minimumAllowedPrice())),
      ab: this.createPolicy(this.prices[0]),
      thompson: this.createPolicy(this.prices[0]),
    };
  }

  get progress(): number {
    return this.tick;
  }

  step(count = 1): SimulationSnapshot {
    const until = Math.min(this.config.arrivals, this.tick + Math.max(1, count));
    while (this.tick < until) {
      this.processArrival(this.tick);
      this.tick += 1;
    }
    return this.snapshot();
  }

  runToEnd(): SimulationSnapshot {
    return this.step(this.config.arrivals - this.tick || 1);
  }

  snapshot(): SimulationSnapshot {
    const elasticity = estimateElasticity(this.observations, this.config.initialPrice);
    const curve = Array.from({ length: 41 }, (_, index) => {
      const minPrice = Math.max(this.config.unitCost * 1.02, this.config.initialPrice * 0.5);
      const maxPrice = this.config.initialPrice * 1.75;
      const price = minPrice + ((maxPrice - minPrice) * index) / 40;
      return {
        price,
        demand: expectedDemandOverHorizon(price, this.config, this.baseDemand),
        profit: expectedGrossProfit(price, this.config, this.baseDemand),
      };
    });
    const arms = this.arms.map((arm): ArmSnapshot => ({
      price: arm.price,
      margin: arm.margin,
      expectedDemand: arm.expectedDemand,
      expectedProfit: arm.expectedProfit,
      conversions: arm.conversions,
      samples: arm.samples,
      conversionRate: arm.samples ? arm.conversions / arm.samples : 0,
      posteriorAlpha: arm.alpha,
      posteriorBeta: arm.beta,
      selectionProbability: 0,
    }));
    const selectionProbabilities = this.selectionProbabilities();
    arms.forEach((arm, index) => { arm.selectionProbability = selectionProbabilities[index]; });
    return {
      tick: this.tick,
      totalArrivals: this.config.arrivals,
      completed: this.tick >= this.config.arrivals,
      policies: {
        static: this.snapshotPolicy("static"),
        ab: this.snapshotPolicy("ab"),
        thompson: this.snapshotPolicy("thompson"),
      },
      arms,
      abArmSamples: this.abSamples.slice(),
      estimatedElasticity: elasticity.estimate,
      elasticityInterval: elasticity.interval,
      oracleProfit: this.oracleProfit,
      theoreticalOptimum: this.oracle,
      demandCurve: curve,
      decisionLog: this.decisionLog.slice(),
      arrivalLog: this.arrivalLog,
    };
  }

  private createPolicy(price: number): MutablePolicy {
    return {
      revenue: 0,
      profit: 0,
      customers: 0,
      unitsSold: 0,
      stockRemaining: this.config.inventory,
      selectedPrice: price,
      selectedArmIndex: 0,
      profitHistory: [0],
      priceHistory: [price],
    };
  }

  private processArrival(tick: number): void {
    const seasonality = this.config.seasonality;
    const shock = this.shocks[tick];
    const abExploring = tick < Math.floor(this.config.arrivals * 0.3);
    const abIndex = abExploring ? (tick % 2 === 0 ? 1 : 5) : this.bestObservedArm();
    const thompsonIndex = this.chooseThompsonArm();
    const prices: Record<PolicyKey, number> = {
      static: Math.max(this.config.initialPrice, this.minimumAllowedPrice()),
      ab: this.arms[abIndex].price,
      thompson: this.arms[thompsonIndex].price,
    };
    const selected: Record<PolicyKey, number> = {
      static: -1,
      ab: abIndex,
      thompson: thompsonIndex,
    };
    const units: Record<PolicyKey, number> = { static: 0, ab: 0, thompson: 0 };
    const arrivalProfits: Record<PolicyKey, number> = { static: 0, ab: 0, thompson: 0 };
    const hadInventory: Record<PolicyKey, boolean> = {
      static: this.policies.static.stockRemaining > 0,
      ab: this.policies.ab.stockRemaining > 0,
      thompson: this.policies.thompson.stockRemaining > 0,
    };
    (Object.keys(this.policies) as PolicyKey[]).forEach((key) => {
      const policy = this.policies[key];
      const price = prices[key];
      policy.selectedPrice = price;
      policy.selectedArmIndex = selected[key];
      if (policy.stockRemaining <= 0) {
        policy.profitHistory.push(policy.profit);
        policy.priceHistory.push(price);
        return;
      }
      units[key] = shock < conversionProbability(price, this.config, this.baseDemand, tick)
        ? Math.min(1, policy.stockRemaining)
        : 0;
      const revenue = units[key] * price;
      const profit = units[key] * (price - this.config.unitCost);
      arrivalProfits[key] = profit;
      policy.revenue += revenue;
      policy.profit += profit;
      policy.customers += units[key];
      policy.unitsSold += units[key];
      policy.stockRemaining -= units[key];
      policy.profitHistory.push(policy.profit);
      policy.priceHistory.push(price);
    });

    // Stocked Thompson arrivals update a Bernoulli conversion posterior; stockouts
    // are not counted as failed conversions.
    const thompsonArm = this.arms[thompsonIndex];
    const converted = units.thompson > 0;
    if (hadInventory.thompson) {
      thompsonArm.samples += 1;
      thompsonArm.conversions += Number(converted);
      thompsonArm.alpha += Number(converted);
      thompsonArm.beta += Number(!converted);
    }

    if (hadInventory.ab) {
      this.abSamples[abIndex] += 1;
      this.abConversions[abIndex] += Number(units.ab > 0);
      this.abProfit[abIndex] += units.ab * (prices.ab - this.config.unitCost);
    }
    const explorationEnds = tick + 1 >= Math.floor(this.config.arrivals * 0.3);
    if (explorationEnds && !this.elasticityFitted) {
      [1, 5].forEach((index) => {
        const samples = this.abSamples[index];
        const conversions = this.abConversions[index];
        if (samples === 0) return;
        const observedDemand = this.config.arrivals * conversions / samples;
        this.observations.push({ price: this.arms[index].price, demand: Math.max(0.01, observedDemand), samples, conversions });
      });
      this.elasticityFitted = true;
    }
    const oracleConverted = this.oracleStockRemaining > 0
      && shock < conversionProbability(this.oracle, this.config, this.baseDemand, tick);
    const oracleUnits = Number(oracleConverted);
    const oracleArrivalProfit = oracleUnits * (this.oracle - this.config.unitCost);
    this.oracleProfit += oracleArrivalProfit;
    this.oracleStockRemaining -= oracleUnits;
    this.arrivalLog.push({
      arrival: tick + 1,
      seasonality: seasonalityMultiplier(tick, seasonality),
      staticCensored: !hadInventory.static,
      staticPrice: prices.static,
      staticProfit: arrivalProfits.static,
      abCensored: !hadInventory.ab,
      abPrice: prices.ab,
      abProfit: arrivalProfits.ab,
      tsCensored: !hadInventory.thompson,
      tsPrice: prices.thompson,
      tsProfit: arrivalProfits.thompson,
      oracleProfit: oracleArrivalProfit,
    });
    if (this.decisionLog.length < 2000) {
      this.decisionLog.push({
        tick: tick + 1,
        policy: "thompson",
        price: prices.thompson,
        converted,
        censored: !hadInventory.thompson,
        profit: this.policies.thompson.profit,
      });
    }
  }

  private minimumAllowedPrice(): number {
    return this.config.unitCost / (1 - this.config.marginFloor / 100);
  }

  private bestObservedArm(): number {
    let bestIndex = 0;
    let bestRate = -1;
    this.arms.forEach((_, index) => {
      if (this.abSamples[index] > 0) {
        const score = this.abProfit[index] / this.abSamples[index];
        if (score > bestRate) {
          bestRate = score;
          bestIndex = index;
        }
      }
    });
    return bestIndex;
  }

  private chooseThompsonArm(): number {
    let selectedIndex = 0;
    let selectedScore = -Infinity;
    this.arms.forEach((arm, index) => {
      const sampledConversion = betaSample(arm.alpha, arm.beta, this.random);
      // Thompson draws are ranked by expected dollar contribution, not margin rate.
      const score = sampledConversion * (arm.price - this.config.unitCost);
      if (score > selectedScore) {
        selectedScore = score;
        selectedIndex = index;
      }
    });
    return selectedIndex;
  }

  private selectionProbabilities(): number[] {
    const probabilities = new Array<number>(this.arms.length).fill(0);
    const random = createRandom((this.config.seed ^ Math.imul(this.tick + 1, 0x9e3779b1)) >>> 0);
    const draws = 128;
    for (let draw = 0; draw < draws; draw += 1) {
      let bestIndex = 0;
      let bestScore = -Infinity;
      this.arms.forEach((arm, index) => {
        const score = betaSample(arm.alpha, arm.beta, random) * (arm.price - this.config.unitCost);
        if (score > bestScore) {
          bestScore = score;
          bestIndex = index;
        }
      });
      probabilities[bestIndex] += 1 / draws;
    }
    return probabilities;
  }

  private snapshotPolicy(key: PolicyKey): PolicySnapshot {
    const policy = this.policies[key];
    return {
      revenue: policy.revenue,
      profit: policy.profit,
      customers: policy.customers,
      unitsSold: policy.unitsSold,
      stockRemaining: policy.stockRemaining,
      selectedPrice: policy.selectedPrice,
      selectedArmIndex: policy.selectedArmIndex,
      profitHistory: policy.profitHistory,
      priceHistory: policy.priceHistory,
    };
  }
}
