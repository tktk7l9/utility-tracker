import { describe, it, expect } from "vitest";
import type { Building, Reading, Utility } from "./domain";
import { findMissingBills } from "./missing";

const home: Building = { id: "b1", name: "甲", movedInOn: "2024-04-01", movedOutOn: null };
const today = new Date(2026, 11, 23); // 2026-12-23 local

let seq = 0;
const r = (utility: Utility, periodStart: string, periodEnd: string, buildingId = "b1"): Reading => ({
  id: `r${++seq}`,
  utility,
  provider: "P",
  buildingId,
  periodStart,
  periodEnd,
  amountYen: 1000,
  usageValue: null,
  usageUnit: null,
  source: "manual",
});

describe("findMissingBills", () => {
  it("reports nothing when the records are contiguous and up to date", () => {
    const readings = [r("electricity", "2026-10-19", "2026-11-18"), r("electricity", "2026-11-19", "2026-12-18")];
    expect(findMissingBills(readings, [home], today)).toEqual([]);
  });

  it("reports nothing for a utility without records or a home without readings", () => {
    expect(findMissingBills([], [home], today)).toEqual([]);
  });

  it("finds a hole between two records and estimates how many bills are in it", () => {
    const readings = [
      r("electricity", "2026-11-01", "2026-11-30"),
      r("electricity", "2026-06-01", "2026-06-30"),
      r("electricity", "2026-07-01", "2026-07-31"),
      r("electricity", "2026-10-01", "2026-10-31"),
    ];
    expect(findMissingBills(readings, [home], today)).toEqual([
      { utility: "electricity", buildingId: "b1", from: "2026-08-01", to: "2026-09-30", bills: 2 },
    ]);
  });

  it("ignores holes of a few days and records that share or overlap their boundary day", () => {
    const readings = [
      r("gas", "2026-09-04", "2026-10-06"),
      r("gas", "2026-10-06", "2026-11-05"), // shares the boundary day (LPIO)
      r("gas", "2026-11-15", "2026-12-14"), // nine uncovered days
    ];
    expect(findMissingBills(readings, [home], today)).toEqual([]);
  });

  it("does not report a hole that a longer, earlier record already covers", () => {
    const readings = [
      r("water", "2026-08-01", "2026-12-10"),
      r("water", "2026-08-05", "2026-08-31"),
      r("water", "2026-10-01", "2026-10-31"),
    ];
    expect(findMissingBills(readings, [home], today)).toEqual([]);
  });

  it("counts the bills that should have arrived since the last record", () => {
    // Monthly: 2026-08-18 + 14 days, then three full periods by December 23.
    const readings = [r("electricity", "2026-06-19", "2026-07-18"), r("electricity", "2026-07-19", "2026-08-18")];
    expect(findMissingBills(readings, [home], today)).toEqual([
      { utility: "electricity", buildingId: "b1", from: "2026-08-19", to: null, bills: 3 },
    ]);
  });

  it("waits a whole period plus the delivery delay before reporting, and knows bimonthly bills", () => {
    const water = [r("water", "2026-08-11", "2026-10-10")]; // 61 days
    expect(findMissingBills(water, [home], new Date(2026, 11, 23))).toEqual([]);
    expect(findMissingBills(water, [home], new Date(2026, 11, 24))).toEqual([
      { utility: "water", buildingId: "b1", from: "2026-10-11", to: null, bills: 1 },
    ]);
  });

  it("does not let a short first bill shrink the usual period", () => {
    const readings = [
      r("electricity", "2026-09-18", "2026-09-18"),
      r("electricity", "2026-09-19", "2026-10-18"),
      r("electricity", "2026-10-19", "2026-11-18"),
    ];
    expect(findMissingBills(readings, [home], today)).toEqual([]);
  });

  it("takes the contract as ended after a year without records", () => {
    const readings = [r("gas", "2025-11-23", "2025-12-22")];
    expect(findMissingBills(readings, [home], today)).toEqual([]);
    expect(findMissingBills(readings, [home], new Date(2026, 11, 22))).toHaveLength(1);
  });

  it("checks a former home up to the move-out date only", () => {
    const old: Building = { id: "b0", name: "乙", movedInOn: "2022-04-01", movedOutOn: "2026-09-30" };
    const readings = [r("gas", "2026-07-01", "2026-07-31", "b0"), r("electricity", "2026-09-01", "2026-09-25", "b0")];
    expect(findMissingBills(readings, [old], today)).toEqual([
      { utility: "gas", buildingId: "b0", from: "2026-08-01", to: "2026-09-30", bills: 2 },
    ]);
    // The final bill is not out yet right after moving.
    expect(findMissingBills(readings, [old], new Date(2026, 9, 5))).toEqual([]);
  });

  it("lists homes in the given order and utilities in display order, skipping reversed periods", () => {
    const second: Building = { ...home, id: "b2", name: "丙" };
    const readings = [
      r("water", "2026-05-01", "2026-06-30"),
      r("electricity", "2026-09-01", "2026-09-30"),
      r("electricity", "2026-09-01", "2026-09-30", "b2"),
      r("gas", "2026-09-30", "2026-09-01"),
    ];
    expect(findMissingBills(readings, [second, home], today).map((m) => `${m.buildingId}:${m.utility}`)).toEqual([
      "b2:electricity",
      "b1:electricity",
      "b1:water",
    ]);
  });
});
