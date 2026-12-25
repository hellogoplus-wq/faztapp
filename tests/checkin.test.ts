import { describe, expect, it } from "vitest";
import { canExtend, checkinOpen, lateMinutes, sessionBase, sessionEndsAt, sessionPhase, signCheckin, verifyCheckin } from "../src/lib/checkin";

const SECRET = "x".repeat(40);
const T = Date.UTC(2026, 11, 20, 1, 0, 0);

describe("token QR", () => {
  it("valid dalam 60 detik", () => {
    const t = signCheckin("bk1", T, SECRET);
    expect(verifyCheckin(t, T + 59_000, SECRET)).toEqual({ ok: true, bookingId: "bk1", issuedAt: T });
  });
  it("kedaluwarsa setelah 60 detik", () => {
    const t = signCheckin("bk1", T, SECRET);
    expect(verifyCheckin(t, T + 61_000, SECRET)).toEqual({ ok: false, reason: "expired" });
  });
  it("kelonggaran konfirmasi bisa diperpanjang", () => {
    const t = signCheckin("bk1", T, SECRET);
    expect(verifyCheckin(t, T + 100_000, SECRET, 120).ok).toBe(true);
  });
  it("menolak token diubah atau secret lain", () => {
    const t = signCheckin("bk1", T, SECRET);
    const forged = Buffer.from(`bk2:${T / 1000}`).toString("base64url") + "." + t.split(".")[1];
    expect(verifyCheckin(forged, T, SECRET)).toEqual({ ok: false, reason: "invalid" });
    expect(verifyCheckin(t, T, "y".repeat(40))).toEqual({ ok: false, reason: "invalid" });
    expect(verifyCheckin("ngawur", T, SECRET)).toEqual({ ok: false, reason: "invalid" });
  });
  it("menolak token dari masa depan", () => {
    const t = signCheckin("bk1", T + 60_000, SECRET);
    expect(verifyCheckin(t, T, SECRET)).toEqual({ ok: false, reason: "expired" });
  });
});

describe("jendela & fase sesi", () => {
  const start = new Date(T);
  const end = new Date(T + 60 * 60_000);
  it("check-in dibuka 2 jam sebelum s/d 6 jam setelah jadwal", () => {
    expect(checkinOpen(start, end, T - 121 * 60_000)).toBe(false);
    expect(checkinOpen(start, end, T - 119 * 60_000)).toBe(true);
    expect(checkinOpen(start, end, end.getTime() + 361 * 60_000)).toBe(false);
  });
  it("fase sesi", () => {
    const b = { checkedInAt: new Date(T), checkedOutAt: null, extraMinutes: 0 };
    expect(sessionPhase({ ...b, checkedInAt: null }, 60, T)).toBe("waiting");
    expect(sessionPhase(b, 60, T + 30 * 60_000)).toBe("running");
    expect(sessionPhase(b, 60, T + 60 * 60_000)).toBe("ended");
    expect(sessionPhase({ ...b, extraMinutes: 30 }, 60, T + 60 * 60_000)).toBe("running");
    expect(sessionPhase({ ...b, checkedOutAt: new Date(T) }, 60, T)).toBe("done");
  });
  it("waktu habis dihitung dari check-in + tambahan", () => {
    expect(sessionEndsAt(new Date(T), 60, 30).getTime()).toBe(T + 90 * 60_000);
  });
  it("tambah waktu hanya ≤10 menit sebelum berakhir", () => {
    const b = { checkedInAt: new Date(T), checkedOutAt: null, extraMinutes: 0 };
    expect(canExtend(b, 60, T + 49 * 60_000)).toBe(false);
    expect(canExtend(b, 60, T + 51 * 60_000)).toBe(true);
    expect(canExtend({ ...b, checkedOutAt: new Date() }, 60, T + 70 * 60_000)).toBe(false);
  });
});

describe("waktu sesi dihitung dari jadwal booking", () => {
  const start = new Date(T);
  it("klien terlambat 15 menit: tetap selesai sesuai jadwal", () => {
    const b = { checkedInAt: new Date(T + 15 * 60_000), checkedOutAt: null, extraMinutes: 0, startAt: start };
    expect(sessionBase(b).getTime()).toBe(T);
    expect(lateMinutes(b)).toBe(15);
    expect(sessionPhase(b, 60, T + 59 * 60_000)).toBe("running");
    expect(sessionPhase(b, 60, T + 60 * 60_000)).toBe("ended");
  });
  it("check-in lebih awal: dihitung dari check-in", () => {
    const b = { checkedInAt: new Date(T - 10 * 60_000), checkedOutAt: null, extraMinutes: 0, startAt: start };
    expect(sessionBase(b).getTime()).toBe(T - 10 * 60_000);
    expect(lateMinutes(b)).toBe(0);
  });
  it("terlambat karena fotografer: dihitung dari check-in", () => {
    const b = { checkedInAt: new Date(T + 20 * 60_000), checkedOutAt: null, extraMinutes: 0, startAt: start, timerFromCheckin: true };
    expect(sessionPhase(b, 60, T + 70 * 60_000)).toBe("running");
    expect(sessionEndsAt(sessionBase(b), 60, 0).getTime()).toBe(T + 80 * 60_000);
  });
});
