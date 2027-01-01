import { describe, expect, it } from "vitest";
import { parseShootRates, shootRatesText } from "../src/lib/shoot-rate";

const form = (v: Record<string, string>) => {
  const f = new FormData();
  for (const [k, x] of Object.entries(v)) f.set(k, x);
  return f;
};

describe("rate shoot only", () => {
  it("membaca berbagai format Rupiah; kosong = null", () => {
    expect(parseShootRates(form({ shootRate30: "150.000", shootRate60: "Rp 250000", shootRate120: " " }))).toEqual({ shootRate30: 150_000, shootRate60: 250_000, shootRate120: null });
    expect(parseShootRates(form({}))).toEqual({ shootRate30: null, shootRate60: null, shootRate120: null });
  });
  it("menolak isian yang ambigu atau di luar batas", () => {
    for (const bad of ["250rb", "-250000", "250.00", "250", "999999999999"]) expect(() => parseShootRates(form({ shootRate60: bad })), bad).toThrow(/60 menit/);
  });
  it("menampilkan hanya durasi yang diisi", () => {
    expect(shootRatesText({ shootRate30: 150_000, shootRate60: null, shootRate120: 450_000 })).toBe("30 menit Rp150.000 · 120 menit Rp450.000");
    expect(shootRatesText({ shootRate30: null, shootRate60: null, shootRate120: null })).toBeNull();
  });
});
