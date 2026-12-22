// Finds bills that were probably issued but never recorded: holes between two records, and bills that
// should have arrived since the last one. Every bill is entered by hand, so a forgotten one would
// otherwise show up only as a month that looks cheap. Pure functions on YYYY-MM-DD strings (UTC).

import { UTILITY_ORDER, type Building, type Reading, type Utility } from "./domain";

const DAY_MS = 86_400_000;

/** A shorter hole is a rounding of the reading dates, not a missing bill. */
const MIN_GAP_DAYS = 10;
/** Days between the end of a reading period and the bill being available. */
const BILL_DELAY_DAYS = 14;
/** After this long without a record the contract is taken as ended, so the notice does not stay forever. */
const ENDED_AFTER_DAYS = 365;

export interface MissingBills {
  utility: Utility;
  buildingId: string;
  /** First day without a record. */
  from: string;
  /** Last day without a record; null when the bills since `from` have not been recorded yet. */
  to: string | null;
  /** Estimated number of bills, from the usual length of a reading period. */
  bills: number;
}

function toDay(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

function toIso(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Usual length of a reading period in days. The median ignores a short first bill after moving in. */
function usualLength(periods: Array<[number, number]>): number {
  const lengths = periods.map(([start, end]) => end - start + 1).sort((a, b) => a - b);
  return lengths[Math.floor(lengths.length / 2)];
}

/**
 * Lists the missing bills per home and utility, homes in the given order and utilities in display order.
 * Days before the first record are not reported (records may simply start later than the move-in).
 */
export function findMissingBills(readings: Reading[], buildings: Building[], today: Date): MissingBills[] {
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / DAY_MS;
  const out: MissingBills[] = [];

  for (const building of buildings) {
    for (const utility of UTILITY_ORDER) {
      const periods = readings
        .filter((r) => r.buildingId === building.id && r.utility === utility && r.periodStart <= r.periodEnd)
        .map((r): [number, number] => [toDay(r.periodStart), toDay(r.periodEnd)])
        .sort((a, b) => a[0] - b[0]);
      if (periods.length === 0) continue;

      const length = usualLength(periods);
      const push = (from: number, to: number) =>
        out.push({
          utility,
          buildingId: building.id,
          from: toIso(from),
          to: toIso(to),
          bills: Math.max(1, Math.round((to - from + 1) / length)),
        });

      let end = periods[0][1];
      for (const [nextStart, nextEnd] of periods) {
        if (nextStart - end - 1 >= MIN_GAP_DAYS) push(end + 1, nextStart - 1);
        end = Math.max(end, nextEnd);
      }

      if (building.movedOutOn !== null) {
        const movedOut = toDay(building.movedOutOn);
        if (movedOut - end >= MIN_GAP_DAYS && now >= movedOut + BILL_DELAY_DAYS) push(end + 1, movedOut);
        continue;
      }
      const bills = Math.floor((now - end - BILL_DELAY_DAYS) / length);
      if (bills >= 1 && now - end <= ENDED_AFTER_DAYS) {
        out.push({ utility, buildingId: building.id, from: toIso(end + 1), to: null, bills });
      }
    }
  }
  return out;
}
