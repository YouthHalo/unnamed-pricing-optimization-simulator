# Pricing Decision Simulator

An interactive browser-based simulator for comparing static pricing, classical A/B testing, and Thompson Sampling under synthetic demand assumptions. It is a pricing decision simulator, not a production pricing optimizer or a real-world demand forecast.

**Live Demo (GitHub Pages):** [https://example.github.io/unnamed-pricing-optimization-simulator/](https://example.github.io/unnamed-pricing-optimization-simulator/)

![Dashboard screenshot](./docs/screenshot.png)

## What This Explores

The simulator makes the exploration-vs-exploitation trade-off visible: a policy can test prices to learn demand or concentrate on the arm that appears profitable now, while inventory and a margin floor constrain every decision. Runs use shared seeded random shocks and execute entirely in the browser, so a fixed seed replay is reproducible without a server or customer dataset.

## Sample Seeded Results

Results below come from the actual engine with `N = 2,000` arrivals, weekly seasonality enabled, and seed `41`. Values are realized gross profit in dollars.

| SKU preset | Static | A/B Test | Thompson Sampling | Fixed-Arm Oracle |
|---|---:|---:|---:|---:|
| Commodified USB-C Cable | $585.00 | $642.80 | $506.60 | $703.80 |
| Specialty Pour-Over Kettle | $1,360.00 | $1,133.73 | $1,438.17 | $1,515.60 |

The oracle is a fixed expected-profit-maximizing arm evaluated on the same arrival shocks, with its own inventory cap.

## How the Simulation Works

- **Constant-elasticity demand:** `Q(P,t) = a * (P / P0)^epsilon * S(t)`. The latent demand is divided by the horizon, converted to `p(convert) = 1 - exp(-lambda)`, and sampled against a pre-generated customer shock.
- **Thompson Sampling:** Each arm starts with `Beta(0.25, 8)`. Stocked arrivals update alpha with conversions and beta with non-conversions; Thompson selects the arm with the highest sampled Bernoulli rate times dollar unit profit (`price - cost`).
- **Inventory and censoring:** An arrival is censored after a policy's stock reaches zero. Stockouts do not count as failed conversions or contribute to policy learning.
- **Common Random Numbers:** Every policy and the oracle receive the same shock stream, so differences in realized results mostly reflect policy behavior.
- **Oracle:** A fixed arm maximizing expected gross profit over the horizon is tested separately under its own inventory cap.
- **Export:** `Build Arrival CSV` downloads an arrival-by-arrival log, including seasonality, prices, profits, and stockout flags for each policy.
- **Layout:** `/src/engine/` holds demand, random, SKU, export, and simulation logic; `/src/components/` contains the React UI and `/src/engine/simulation.test.ts` covers demand and policy behavior.

## Known Limitations & Assumptions

- SKU presets and elasticity values are synthetic, not fitted to real transaction logs.
- "Weekly seasonality" is a repeating 7-phase arrival-block multiplier (200 arrivals per block), not a calendar-day model.
- The A/B baseline tests two discrete arms for 30% of arrivals before committing to the observed winner.
- The theoretical optimum marker ignores inventory caps, while realized policy profits enforce them.
- Converting latent Poisson-style demand to a Bernoulli arrival probability makes realized expected units slightly lower than the latent demand curve.
- Elasticity is stationary; demand is single-item and myopic. There is no competitor retaliation, repeat purchasing, customer heterogeneity, or operating cost beyond unit cost and inventory.
- The elasticity interval is a delta-method approximation, not a guaranteed finite-sample confidence interval.

## Running Locally & Tests

```bash
npm install
npm run dev
npm run build
npm test
```

The test suite currently passes **14 tests**.

## Next Steps

Calibrate demand parameters on a public retail dataset, such as UCI Online Retail II, to replace the synthetic presets with empirically fitted elasticities.
