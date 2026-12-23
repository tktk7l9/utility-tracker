import { describe, it, expect } from "vitest";
import type { Reading, Utility } from "./domain";
import { toMonthlySeries } from "./aggregate";
import { changeCauses } from "./causes";

/** A bill for one whole calendar month. */
function bill(month: string, amountYen: number, usageValue: number | null, utility: Utility = "electricity"): Reading {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    id: `${utility}-${month}`,
    utility,
    provider: "テスト",
    buildingId: "b1",
    periodStart: `${month}-01`,
    periodEnd: `${month}-${last}`,
    amountYen,
    usageValue,
    usageUnit: null,
    note: null,
    source: "manual",
  };
}

function causes(readings: Reading[], year = "2026") {
  return changeCauses(toMonthlySeries(readings), readings, year);
}

describe("changeCauses", () => {
  it("puts the whole difference on usage when the unit price did not change", () => {
    const [c] = causes([bill("2025-06", 3000, 100), bill("2026-06", 3600, 120)]);
    expect(c.delta).toBeCloseTo(600);
    expect(c.usageEffect).toBeCloseTo(600);
    expect(c.priceEffect).toBeCloseTo(0);
  });

  it("puts the whole difference on the price when the usage did not change", () => {
    const [c] = causes([bill("2025-06", 3000, 100), bill("2026-06", 3500, 100)]);
    expect(c.usageEffect).toBeCloseTo(0);
    expect(c.priceEffect).toBeCloseTo(500);
    expect(c.previous.unitPrice).toBeCloseTo(30);
    expect(c.current.unitPrice).toBeCloseTo(35);
  });

  it("splits a mixed change so that both parts add up, also when they point in opposite directions", () => {
    // 100 at 30 yen -> 80 at 40 yen: less used, dearer per unit.
    const [c] = causes([bill("2025-06", 3000, 100), bill("2026-06", 3200, 80)]);
    expect(c.usageEffect).toBeCloseTo(-700);
    expect(c.priceEffect).toBeCloseTo(900);
    expect(c.usageEffect + c.priceEffect).toBeCloseTo(c.delta);
  });

  it("adds up the months that both years share and ignores the rest", () => {
    const [c] = causes([
      bill("2025-06", 3000, 100),
      bill("2025-07", 3300, 110),
      bill("2026-05", 9999, 300),
      bill("2026-06", 3100, 100),
      bill("2026-07", 3500, 110),
    ]);
    expect(c.months).toBe(2);
    expect(c.delta).toBeCloseTo(300);
    expect(c.current.usage).toBeCloseTo(210);
    expect(c.previous.usage).toBeCloseTo(210);
  });

  it("leaves out months whose usage is unknown in either year", () => {
    const readings = [
      bill("2025-06", 3000, null),
      bill("2026-06", 3100, 100),
      bill("2025-07", 3300, 110),
      bill("2026-07", 3500, null),
      bill("2025-08", 3000, 100),
      bill("2026-08", 3300, 110),
    ];
    const [c] = causes(readings);
    expect(c.months).toBe(1);
    expect(c.delta).toBeCloseTo(300);
  });

  it("reports each utility on its own and drops those without a month to compare", () => {
    const list = causes([
      bill("2025-06", 3000, 100),
      bill("2026-06", 3600, 120),
      bill("2025-06", 2000, 10, "water"),
      bill("2026-06", 2000, 10, "water"),
      bill("2026-06", 4000, 20, "gas"),
    ]);
    expect(list.map((c) => c.utility)).toEqual(["electricity", "water"]);
  });

  it("returns nothing without a year to compare with", () => {
    expect(causes([bill("2026-06", 3000, 100)])).toEqual([]);
  });
});
