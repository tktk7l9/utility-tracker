// Splits a year-over-year difference into "used more" and "each unit cost more". Without it a higher bill
// looks the same whether the household used more or the rates went up. Pure functions.

import { UTILITY_ORDER, type Reading, type Utility } from "./domain";
import { daysPerMonth, type MonthlyBucket } from "./aggregate";

/** Effective price (amount / usage) and usage of one side of the comparison. */
export interface CauseSide {
  usage: number;
  /** Yen per unit over the compared months, base charge included. */
  unitPrice: number;
}

export interface ChangeCause {
  utility: Utility;
  /** Months that have both the amount and the usage in both years. */
  months: number;
  /** Difference in yen over those months; always usageEffect + priceEffect. */
  delta: number;
  /** Part of the difference that comes from using more or less. */
  usageEffect: number;
  /** Part that comes from the effective unit price going up or down. */
  priceEffect: number;
  current: CauseSide;
  previous: CauseSide;
}

/** "YYYY-MM|utility" of every month touched by a bill without a usage value; its monthly usage is understated. */
function monthsWithoutUsage(readings: Reading[]): Set<string> {
  const out = new Set<string>();
  for (const r of readings) {
    if (r.usageValue !== null) continue;
    for (const month of Object.keys(daysPerMonth(r.periodStart, r.periodEnd))) out.add(`${month}|${r.utility}`);
  }
  return out;
}

/**
 * For each utility, compares the months of `baseYear` with the same months a year earlier. Each month's
 * difference is split at the midpoint of both years (Bennet's decomposition), so the two parts add up to the
 * difference exactly and swapping the years only flips the signs. Utilities without a comparable month are left out.
 */
export function changeCauses(monthly: MonthlyBucket[], readings: Reading[], baseYear: string): ChangeCause[] {
  const byMonth = new Map(monthly.map((b) => [b.month, b]));
  const unknown = monthsWithoutUsage(readings);
  const lastYear = String(Number(baseYear) - 1);

  return UTILITY_ORDER.flatMap((utility) => {
    let months = 0;
    let usageEffect = 0;
    let priceEffect = 0;
    const amount = { current: 0, previous: 0 };
    const usage = { current: 0, previous: 0 };
    for (const [month, cur] of byMonth) {
      if (!month.startsWith(baseYear)) continue;
      const prevMonth = lastYear + month.slice(4);
      const prev = byMonth.get(prevMonth);
      if (!prev || unknown.has(`${month}|${utility}`) || unknown.has(`${prevMonth}|${utility}`)) continue;
      const q1 = cur.usage[utility];
      const q0 = prev.usage[utility];
      if (q1 <= 0 || q0 <= 0) continue;
      const p1 = cur[utility] / q1;
      const p0 = prev[utility] / q0;
      months += 1;
      usageEffect += ((q1 - q0) * (p1 + p0)) / 2;
      priceEffect += ((p1 - p0) * (q1 + q0)) / 2;
      amount.current += cur[utility];
      amount.previous += prev[utility];
      usage.current += q1;
      usage.previous += q0;
    }
    if (months === 0) return [];
    return [
      {
        utility,
        months,
        delta: amount.current - amount.previous,
        usageEffect,
        priceEffect,
        current: { usage: usage.current, unitPrice: amount.current / usage.current },
        previous: { usage: usage.previous, unitPrice: amount.previous / usage.previous },
      },
    ];
  });
}
