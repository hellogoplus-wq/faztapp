import { describe, expect, it } from "vitest";
import { quote, rupiah } from "../src/lib/pricing";
import { findConflict, onTimeRate, overlaps, slaState } from "../src/lib/schedule";
import { can, citiesFor } from "../src/lib/permissions";

const noTax = { enabled: false, name: "PPN", rateBp: 0, inclusive: true };

describe("quote", () => {
  it("tanpa pajak: total = subtotal, DP 50%", () => {
    const q = quote([480_000], noTax, 50);
    expect(q).toMatchObject({ subtotal: 480_000, taxAmount: 0, total: 480_000, depositAmount: 240_000, taxName: null });
  });

  it("pajak inklusif: total tetap, pajak dihitung mundur", () => {
    const q = quote([830_000], { enabled: true, name: "PPN", rateBp: 1100, inclusive: true }, 50);
    expect(q.total).toBe(830_000);
    expect(q.dpp).toBe(747_748); // 830000 / 1.11
    expect(q.taxAmount).toBe(82_252);
    expect(q.dpp + q.taxAmount).toBe(q.total);
  });

  it("pajak eksklusif: pajak ditambahkan", () => {
    const q = quote([630_000, 100_000], { enabled: true, name: "PPN", rateBp: 1100, inclusive: false }, 50);
    expect(q.subtotal).toBe(730_000);
    expect(q.taxAmount).toBe(80_300);
    expect(q.total).toBe(810_300);
    expect(q.depositAmount).toBe(406_000); // 405.150 dibulatkan ke atas ribuan
  });

  it("pajak aktif tapi tarif 0 dianggap tanpa pajak", () => {
    expect(quote([360_000], { enabled: true, name: "PPN", rateBp: 0, inclusive: false }, 50).taxName).toBeNull();
  });

  it("DP tidak melebihi total", () => {
    expect(quote([1_500], noTax, 100).depositAmount).toBe(1_500);
  });

  it("menolak harga negatif / pecahan dan persen DP aneh", () => {
    expect(() => quote([-1], noTax, 50)).toThrow();
    expect(() => quote([1.5], noTax, 50)).toThrow();
    expect(() => quote([1000], noTax, 120)).toThrow();
  });

  it("format rupiah", () => {
    expect(rupiah(1_480_000)).toBe("Rp1.480.000");
  });
});

describe("jadwal", () => {
  const d = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 20, h, m));
  const s = { startAt: d(8), endAt: d(9) };

  it("bentrok langsung", () => {
    expect(overlaps(s, { startAt: d(8, 30), endAt: d(9, 30) }, 0)).toBe(true);
  });
  it("berurutan tanpa jeda boleh, dengan jeda 60 menit bentrok", () => {
    const next = { startAt: d(9), endAt: d(10) };
    expect(overlaps(s, next, 0)).toBe(false);
    expect(overlaps(s, next, 60)).toBe(true);
    expect(overlaps(s, { startAt: d(10), endAt: d(11) }, 60)).toBe(false);
  });
  it("findConflict mengembalikan sesi yang bentrok", () => {
    const other = { id: "x", startAt: d(7), endAt: d(8, 15) };
    expect(findConflict(s, [other], 0)?.id).toBe("x");
  });
});

describe("SLA", () => {
  const shot = new Date("2026-12-20T10:00:00Z");
  it("berjalan dan peringatan < 6 jam", () => {
    expect(slaState(shot, null, new Date("2026-12-20T12:00:00Z"))).toMatchObject({ kind: "running", level: "ok" });
    expect(slaState(shot, null, new Date("2026-12-21T06:00:00Z"))).toMatchObject({ kind: "running", level: "warn" });
    expect(slaState(shot, null, new Date("2026-12-21T11:00:00Z"))).toMatchObject({ kind: "running", level: "late" });
  });
  it("persentase tepat waktu", () => {
    const rows = [
      { shotAt: shot, publishedAt: new Date("2026-12-21T09:00:00Z") },
      { shotAt: shot, publishedAt: new Date("2026-12-21T11:00:00Z") },
      { shotAt: shot, publishedAt: null },
    ];
    expect(onTimeRate(rows)).toBe(50);
    expect(onTimeRate([])).toBeNull();
  });
});

describe("izin", () => {
  const grants = [
    { permissions: ["bookings.view"], cityId: null },
    { permissions: ["payments.manage"], cityId: "manado" },
  ];
  it("izin global dan per kota", () => {
    expect(can(grants, "bookings.view", "bitung")).toBe(true);
    expect(can(grants, "payments.manage", "manado")).toBe(true);
    expect(can(grants, "payments.manage", "bitung")).toBe(false);
    expect(can(grants, "users.manage")).toBe(false);
  });
  it("citiesFor", () => {
    expect(citiesFor(grants, "bookings.view")).toBe("all");
    expect(citiesFor(grants, "payments.manage")).toEqual(["manado"]);
  });
});
