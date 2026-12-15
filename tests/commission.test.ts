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

import { resolveRule, sessionCommission, resolvedLabel } from "../src/lib/commission";

describe("rate per paket per cabang", () => {
  const def = { type: "PERCENT" as const, value: 40 };
  const noUser = { commissionType: null, commissionValue: null };
  const rates = [
    { cityId: "mdo", packageId: "p1", userId: null, type: "FLAT", value: 150_000, addonPercent: 50 },
    { cityId: "mdo", packageId: "p1", userId: "andi", type: "FLAT", value: 200_000, addonPercent: 50 },
    { cityId: "bali", packageId: "p1", userId: null, type: "PERCENT", value: 35, addonPercent: 0 },
  ];
  it("prioritas: fotografer+paket > cabang > komisi umum > default", () => {
    expect(resolveRule({ cityId: "mdo", packageId: "p1", userId: "andi" }, rates, noUser, def)).toMatchObject({ type: "FLAT", value: 200_000, source: "fotografer-paket" });
    expect(resolveRule({ cityId: "mdo", packageId: "p1", userId: "budi" }, rates, noUser, def)).toMatchObject({ value: 150_000, source: "cabang-paket" });
    expect(resolveRule({ cityId: "bali", packageId: "p1", userId: "andi" }, rates, noUser, def)).toMatchObject({ type: "PERCENT", value: 35, source: "cabang-paket" });
    expect(resolveRule({ cityId: "mdo", packageId: "p2", userId: "budi" }, rates, { commissionType: "FLAT", commissionValue: 120_000 }, def)).toMatchObject({ value: 120_000, source: "fotografer" });
    expect(resolveRule({ cityId: "mdo", packageId: "p2", userId: "budi" }, rates, noUser, def)).toMatchObject({ value: 40, source: "default" });
  });
  it("flat + persen add-on; persen dari seluruh nilai sesi", () => {
    const flat = resolveRule({ cityId: "mdo", packageId: "p1", userId: "budi" }, rates, noUser, def);
    expect(sessionCommission({ total: 980_000, taxAmount: 0, addonAmount: 150_000 }, flat)).toBe(225_000);
    expect(sessionCommission({ total: 830_000, taxAmount: 0, addonAmount: 0 }, flat)).toBe(150_000);
    expect(resolvedLabel(flat)).toBe("Rp150.000/sesi + 50% add-on");
    const pct = resolveRule({ cityId: "bali", packageId: "p1", userId: "x" }, rates, noUser, def);
    expect(sessionCommission({ total: 1_110_000, taxAmount: 110_000, addonAmount: 100_000 }, pct)).toBe(350_000);
  });
});

import { balanceDueAt, needsBalanceDueReminder, needsBalanceReminder } from "../src/lib/balance-pure";

describe("tagihan pelunasan H-7", () => {
  const now = new Date("2026-12-15T02:00:00Z");
  const day = 86_400_000;
  const base = { status: "CONFIRMED", total: 1_000_000, paidAmount: 500_000, balanceReminderAt: null as Date | null };
  it("tenggat = H-7 sebelum sesi", () => {
    expect(balanceDueAt(new Date("2026-12-22T02:00:00Z"), 7).toISOString()).toBe("2026-12-15T02:00:00.000Z");
  });
  it("kirim saat sudah masuk H-7, belum lunas, DP sudah masuk, belum pernah dikirim", () => {
    expect(needsBalanceReminder({ ...base, startAt: new Date(now.getTime() + 6 * day) }, 7, now)).toBe(true);
    expect(needsBalanceReminder({ ...base, startAt: new Date(now.getTime() + 7 * day) }, 7, now)).toBe(true);
    expect(needsBalanceReminder({ ...base, startAt: new Date(now.getTime() + 8 * day) }, 7, now)).toBe(false);
  });
  it("tidak dikirim bila lunas, masih menunggu DP, sudah dikirim, atau sesi sudah lewat", () => {
    const soon = new Date(now.getTime() + 2 * day);
    expect(needsBalanceReminder({ ...base, startAt: soon, paidAmount: 1_000_000 }, 7, now)).toBe(false);
    expect(needsBalanceReminder({ ...base, startAt: soon, status: "PENDING_DP" }, 7, now)).toBe(false);
    expect(needsBalanceReminder({ ...base, startAt: soon, balanceReminderAt: now }, 7, now)).toBe(false);
    expect(needsBalanceReminder({ ...base, startAt: new Date(now.getTime() - day) }, 7, now)).toBe(false);
  });
});

describe("tagihan dikirim sebelum tenggat + pengingat di jam tenggat", () => {
  const day = 86_400_000;
  const start = new Date("2026-12-23T03:00:00Z"); // tenggat H-7 = 16 Des 03:00
  const base = { status: "CONFIRMED", total: 1_000_000, paidAmount: 500_000, startAt: start, balanceReminderAt: null as Date | null, balanceDueReminderAt: null as Date | null };
  it("tagihan pertama dikirim 3 hari sebelum tenggat (H-10)", () => {
    expect(needsBalanceReminder(base, 7, new Date(start.getTime() - 10 * day - 1000), 3)).toBe(false);
    expect(needsBalanceReminder(base, 7, new Date(start.getTime() - 10 * day), 3)).toBe(true);
  });
  it("pengingat kedua tepat saat tenggat tiba, sekali saja", () => {
    const sent = { ...base, balanceReminderAt: new Date(start.getTime() - 10 * day) };
    expect(needsBalanceDueReminder(sent, 7, new Date(start.getTime() - 7 * day - 60_000))).toBe(false);
    expect(needsBalanceDueReminder(sent, 7, new Date(start.getTime() - 7 * day))).toBe(true);
    expect(needsBalanceDueReminder({ ...sent, balanceDueReminderAt: new Date() }, 7, new Date(start.getTime() - 6 * day))).toBe(false);
    expect(needsBalanceDueReminder({ ...sent, paidAmount: 1_000_000 }, 7, new Date(start.getTime() - 6 * day))).toBe(false);
  });
  it("booking yang baru ditagih setelah tenggat tidak dikirimi pengingat kedua", () => {
    const late = { ...base, balanceReminderAt: new Date(start.getTime() - 3 * day) };
    expect(needsBalanceDueReminder(late, 7, new Date(start.getTime() - 2 * day))).toBe(false);
  });
});
