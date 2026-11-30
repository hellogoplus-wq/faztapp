import { describe, expect, it } from "vitest";
import { commissionFor, ruleLabel, ruleOf, sessionBase } from "../src/lib/commission";

describe("komisi fotografer", () => {
  it("nilai sesi = total tanpa pajak (inklusif maupun eksklusif)", () => {
    expect(sessionBase({ total: 1_110_000, taxAmount: 110_000 })).toBe(1_000_000);
    expect(sessionBase({ total: 830_000, taxAmount: 0 })).toBe(830_000);
  });
  it("persen & flat", () => {
    expect(commissionFor(830_000, { type: "PERCENT", value: 40 })).toBe(332_000);
    expect(commissionFor(830_000, { type: "FLAT", value: 150_000 })).toBe(150_000);
    expect(commissionFor(830_000, { type: "PERCENT", value: 150 })).toBe(830_000);
  });
  it("aturan per fotografer menimpa default", () => {
    const def = { type: "PERCENT" as const, value: 40 };
    expect(ruleOf({ commissionType: null, commissionValue: null }, def)).toEqual(def);
    expect(ruleOf({ commissionType: "FLAT", commissionValue: 200_000 }, def)).toEqual({ type: "FLAT", value: 200_000 });
    expect(ruleLabel({ type: "FLAT", value: 200_000 })).toBe("Rp200.000/sesi");
    expect(ruleLabel(def)).toBe("40%");
  });
});
