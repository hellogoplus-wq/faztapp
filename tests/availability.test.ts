import { describe, expect, it } from "vitest";
import { checkSlotPure, slotTimes, type Iv, type Photog } from "../src/lib/availability-pure";

const H = 3_600_000;
const day = Date.UTC(2026, 11, 2, 0, 0); // 2 Des, pakai jam UTC agar sederhana
const at = (h: number, m = 0) => day + h * H + m * 60_000;
const iv = (a: number, b: number): Iv => ({ start: at(a), end: at(b) });
const P = (id: string, p: Partial<Photog> = {}): Photog => ({ id, blocks: [], sessions: [], load: 0, ...p });
const base = { unassigned: [] as Iv[], cityBlocks: [] as Iv[], bufferMs: 60 * 60_000 };

describe("slot & kapasitas fotografer", () => {
  it("contoh owner: A tidak bisa 15:00–18:00, B bisa → slot 15:00 tetap tersedia & diberikan ke B", () => {
    const r = checkSlotPure({ ...base, slot: iv(15, 16), people: [P("A", { blocks: [iv(15, 18)] }), P("B")] });
    expect(r).toMatchObject({ ok: true, photographerId: "B", free: 1, freeIds: ["B"] });
  });
  it("A dan B sama-sama tidak bisa → slot tertutup", () => {
    const r = checkSlotPure({ ...base, slot: iv(15, 16), people: [P("A", { blocks: [iv(15, 18)] }), P("B", { blocks: [iv(14, 17)] })] });
    expect(r).toEqual({ ok: false, reason: "TAKEN" });
  });
  it("jeda antar sesi: B selesai 13:00, jeda 60 menit → 13:30 tidak bisa untuk B, 14:00 bisa", () => {
    const people = [P("B", { sessions: [iv(12, 13)] })];
    expect(checkSlotPure({ ...base, slot: { start: at(13, 30), end: at(14, 30) }, people }).ok).toBe(false);
    expect(checkSlotPure({ ...base, slot: iv(14, 15), people }).ok).toBe(true);
  });
  it("pembagian adil: fotografer dengan beban paling sedikit dipilih", () => {
    const r = checkSlotPure({ ...base, slot: iv(9, 10), people: [P("A", { load: 5 }), P("B", { load: 2 }), P("C", { load: 2 })] });
    expect(r.ok && r.photographerId).toBe("B");
  });
  it("booking yang belum punya fotografer ikut memakan kapasitas", () => {
    const people = [P("A"), P("B")];
    expect(checkSlotPure({ ...base, slot: iv(9, 10), people, unassigned: [iv(9, 10)] })).toMatchObject({ ok: true, free: 1 });
    expect(checkSlotPure({ ...base, slot: iv(9, 10), people, unassigned: [iv(9, 10), iv(9, 10)] }).ok).toBe(false);
  });
  it("hari libur kota, di luar jam operasional, dan terlalu mepet ditolak", () => {
    const people = [P("A")];
    expect(checkSlotPure({ ...base, slot: iv(9, 10), people, cityBlocks: [iv(0, 24)] })).toEqual({ ok: false, reason: "OFF_DAY" });
    expect(checkSlotPure({ ...base, slot: iv(17, 19), people, open: iv(7, 18) })).toEqual({ ok: false, reason: "CLOSED" });
    expect(checkSlotPure({ ...base, slot: iv(9, 10), people, earliest: at(11) })).toEqual({ ok: false, reason: "PAST" });
  });
  it("kota tanpa fotografer terdaftar: mode lama, 1 sesi sekaligus", () => {
    expect(checkSlotPure({ ...base, slot: iv(9, 10), people: [] })).toMatchObject({ ok: true, photographerId: null, free: 1 });
    expect(checkSlotPure({ ...base, slot: iv(10, 11), people: [], unassigned: [iv(9, 10)] }).ok).toBe(false); // jeda 60 mnt
  });
  it("daftar jam mulai mengikuti jam buka/tutup, interval, dan durasi paket", () => {
    expect(slotTimes("07:00", "10:00", 30, 60)).toEqual(["07:00", "07:30", "08:00", "08:30", "09:00"]);
    expect(slotTimes("07:00", "10:00", 60, 120)).toEqual(["07:00", "08:00"]);
  });
});
