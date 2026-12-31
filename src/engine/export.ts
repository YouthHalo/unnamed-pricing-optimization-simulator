import type { ArrivalLogEntry } from "./types";

const CSV_HEADER = "arrival_t,seasonality,static_price,static_profit,ab_price,ab_profit,ts_price,ts_profit,oracle_profit";

export function buildArrivalCsv(rows: ArrivalLogEntry[]): string {
  const records = rows.map((row) => [
    row.arrival,
    row.seasonality.toFixed(3),
    row.staticPrice.toFixed(2),
    row.staticProfit.toFixed(2),
    row.abPrice.toFixed(2),
    row.abProfit.toFixed(2),
    row.tsPrice.toFixed(2),
    row.tsProfit.toFixed(2),
    row.oracleProfit.toFixed(2),
  ].join(","));
  return [CSV_HEADER, ...records].join("\r\n");
}
