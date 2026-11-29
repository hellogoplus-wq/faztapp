// Check-in QR. Token = bookingId + waktu terbit, ditandatangani HMAC.
// Fungsi murni (secret & waktu dikirim sebagai argumen) supaya mudah dites.
import { createHmac, timingSafeEqual } from "node:crypto";

export const QR_TTL_SECONDS = 60;
/** Kelonggaran setelah scan untuk menekan tombol "Mulai sesi". */
export const CONFIRM_GRACE_SECONDS = 120;
/** Check-in dibuka 2 jam sebelum jadwal sampai 6 jam setelah jadwal selesai. */
export const OPEN_BEFORE_MIN = 120;
export const OPEN_AFTER_MIN = 360;
/** Klien boleh menambah waktu mulai 10 menit sebelum sesi berakhir. */
export const EXTEND_WINDOW_MIN = 10;

const b64 = (s: string) => Buffer.from(s).toString("base64url");
const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest("base64url");

export function signCheckin(bookingId: string, now: number, secret: string): string {
  const payload = b64(`${bookingId}:${Math.floor(now / 1000)}`);
  return `${payload}.${sign(payload, secret)}`;
}

export type VerifyResult =
  | { ok: true; bookingId: string; issuedAt: number }
  | { ok: false; reason: "invalid" | "expired" };

export function verifyCheckin(token: string, now: number, secret: string, maxAgeSeconds = QR_TTL_SECONDS): VerifyResult {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return { ok: false, reason: "invalid" };
  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: "invalid" };
  const [bookingId, ts] = Buffer.from(payload, "base64url").toString().split(":");
  const issuedAt = Number(ts) * 1000;
  if (!bookingId || !Number.isFinite(issuedAt)) return { ok: false, reason: "invalid" };
  const age = (now - issuedAt) / 1000;
  if (age < -5 || age > maxAgeSeconds) return { ok: false, reason: "expired" };
  return { ok: true, bookingId, issuedAt };
}

export function checkinOpen(startAt: Date, endAt: Date, now: number): boolean {
  return now >= startAt.getTime() - OPEN_BEFORE_MIN * 60_000 && now <= endAt.getTime() + OPEN_AFTER_MIN * 60_000;
}

/** Waktu sesi dihitung penuh sejak check-in: durasi paket + tambahan waktu. */
export function sessionEndsAt(checkedInAt: Date, durationMin: number, extraMinutes: number): Date {
  return new Date(checkedInAt.getTime() + (durationMin + extraMinutes) * 60_000);
}

export type SessionPhase = "waiting" | "running" | "ended" | "done";

export function sessionPhase(
  b: { checkedInAt: Date | null; checkedOutAt: Date | null; extraMinutes: number },
  durationMin: number,
  now: number,
): SessionPhase {
  if (!b.checkedInAt) return "waiting";
  if (b.checkedOutAt) return "done";
  return now >= sessionEndsAt(b.checkedInAt, durationMin, b.extraMinutes).getTime() ? "ended" : "running";
}

export function canExtend(
  b: { checkedInAt: Date | null; checkedOutAt: Date | null; extraMinutes: number },
  durationMin: number,
  now: number,
): boolean {
  if (!b.checkedInAt || b.checkedOutAt) return false;
  const ends = sessionEndsAt(b.checkedInAt, durationMin, b.extraMinutes).getTime();
  return now >= ends - EXTEND_WINDOW_MIN * 60_000;
}
