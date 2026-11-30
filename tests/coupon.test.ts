import { describe, expect, it } from "vitest";
import { birthdayWindow, checkCoupon, couponDiscount, type CouponRule } from "../src/lib/coupon";
import { quote } from "../src/lib/pricing";

const base: CouponRule = {
  type: "PERCENT", value: 10, maxDiscount: null, minSubtotal: null, validFrom: null, validUntil: null,
  usageLimit: null, perClientLimit: 1, cityId: null, clientId: null, active: true,
};
const ctx = { now: new Date("2026-12-10T00:00:00Z"), cityId: "mdo", clientId: "c1", subtotal: 830_000, usedTotal: 0, usedByClient: 0 };

describe("potongan kupon", () => {
  it("persen, dibulatkan ke bawah", () => expect(couponDiscount(base, 830_000)).toBe(83_000));
  it("persen dengan batas maksimum", () => expect(couponDiscount({ ...base, value: 50, maxDiscount: 100_000 }, 830_000)).toBe(100_000));
  it("nominal tidak melebihi subtotal", () => expect(couponDiscount({ ...base, type: "AMOUNT", value: 500_000 }, 360_000)).toBe(360_000));
});

describe("validasi kupon", () => {
  it("lolos", () => expect(checkCoupon(base, ctx)).toEqual({ ok: true, discount: 83_000 }));
  it("tidak aktif / belum berlaku / kedaluwarsa", () => {
    expect(checkCoupon({ ...base, active: false }, ctx).ok).toBe(false);
    expect(checkCoupon({ ...base, validFrom: new Date("2027-01-01") }, ctx)).toMatchObject({ reason: "Kupon belum berlaku" });
    expect(checkCoupon({ ...base, validUntil: new Date("2026-12-01") }, ctx)).toMatchObject({ reason: "Kupon sudah kedaluwarsa" });
  });
  it("kota, pemilik, minimum, kuota", () => {
    expect(checkCoupon({ ...base, cityId: "btg" }, ctx).ok).toBe(false);
    expect(checkCoupon({ ...base, clientId: "c2" }, ctx).ok).toBe(false);
    expect(checkCoupon({ ...base, clientId: "c1" }, ctx).ok).toBe(true);
    expect(checkCoupon({ ...base, minSubtotal: 1_000_000 }, ctx).ok).toBe(false);
    expect(checkCoupon({ ...base, usageLimit: 5 }, { ...ctx, usedTotal: 5 }).ok).toBe(false);
    expect(checkCoupon(base, { ...ctx, usedByClient: 1 })).toMatchObject({ reason: "Kupon sudah kamu pakai" });
  });
});

describe("diskon sebelum pajak", () => {
  it("pajak eksklusif dihitung dari harga setelah diskon", () => {
    const q = quote([830_000], { enabled: true, name: "PPN", rateBp: 1100, inclusive: false }, 50, 83_000);
    expect(q).toMatchObject({ subtotal: 830_000, discountAmount: 83_000, taxAmount: 82_170, total: 829_170, depositAmount: 415_000 });
  });
  it("tanpa pajak", () => expect(quote([480_000], { enabled: false, name: "PPN", rateBp: 0, inclusive: true }, 50, 48_000).total).toBe(432_000));
  it("diskon tidak bisa melebihi subtotal", () => expect(quote([100_000], { enabled: false, name: "", rateBp: 0, inclusive: true }, 50, 999_999).total).toBe(0));
});

describe("jendela ulang tahun", () => {
  const bd = new Date("1995-12-20T00:00:00Z");
  it("7 hari sebelum s/d 30 hari sesudah", () => {
    expect(birthdayWindow(bd, new Date("2026-12-12T00:00:00Z"))).toBeNull();
    expect(birthdayWindow(bd, new Date("2026-12-13T00:00:00Z"))?.year).toBe(2026);
    expect(birthdayWindow(bd, new Date("2027-01-19T12:00:00Z"))?.year).toBe(2026);
    expect(birthdayWindow(bd, new Date("2027-01-20T00:00:01Z"))).toBeNull();
  });
  it("29 Februari di tahun biasa", () => {
    expect(birthdayWindow(new Date("2000-02-29T00:00:00Z"), new Date("2027-02-28T10:00:00Z"))?.year).toBe(2027);
  });
});

import { daysTouched, monthGrid, shiftMonth } from "../src/lib/calendar";

describe("kalender", () => {
  it("grid mulai Senin, 42 sel", () => {
    const g = monthGrid("2026-12");
    expect(g).toHaveLength(42);
    expect(g[0].key).toBe("2026-11-30"); // 1 Des 2026 hari Selasa
    expect(g.filter((d) => d.inMonth)).toHaveLength(31);
  });
  it("geser bulan melewati tahun", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
  it("hari yang tersentuh rentang (zona WITA)", () => {
    // 24 Des 00:00 WITA s/d 26 Des 00:00 WITA = 24 & 25 Des
    expect(daysTouched(new Date("2026-12-23T16:00:00Z"), new Date("2026-12-25T16:00:00Z"), "Asia/Makassar")).toEqual(["2026-12-24", "2026-12-25"]);
  });
});
