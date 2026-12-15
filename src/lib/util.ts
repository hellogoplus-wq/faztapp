import { randomBytes } from "node:crypto";
import { db } from "./db";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // tanpa 0/O/1/I agar mudah dibaca

export function bookingCode(): string {
  const bytes = randomBytes(8);
  let s = "";
  for (const b of bytes) s += CODE_CHARS[b % CODE_CHARS.length];
  return `FZ-${s}`;
}

export function galleryToken(): string {
  return randomBytes(24).toString("base64url");
}

export async function audit(userId: string | null, action: string, entity: string, entityId?: string, data?: unknown) {
  await db.auditLog.create({
    data: { userId, action, entity, entityId, data: data === undefined ? undefined : (data as object) },
  });
}

/** Normalisasi nomor HP Indonesia ke format 62xxx untuk link wa.me */
export function waNumber(phone: string): string {
  let p = phone.replace(/[^0-9]/g, "");
  if (p.startsWith("0")) p = "62" + p.slice(1);
  return p;
}

export function waLink(phone: string, text: string): string {
  // api.whatsapp.com (bukan wa.me): redirect wa.me merusak emoji 4-byte jadi "�".
  return `https://api.whatsapp.com/send?phone=${waNumber(phone)}&text=${encodeURIComponent(text)}`;
}

/** Format tanggal/jam di zona waktu kota. */
export function fmtDateTime(d: Date, tz: string, intl = "id-ID"): string {
  return d.toLocaleString(intl, {
    timeZone: tz,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function fmtDate(d: Date, tz: string): string {
  return d.toLocaleDateString("id-ID", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/** "2026-12-20" + "09:30" di zona waktu kota → Date (UTC). */
export function localToUtc(date: string, time: string, tz: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
  // Selisih offset zona waktu pada saat itu.
  const asLocal = new Date(guess.toLocaleString("en-US", { timeZone: tz }));
  const asUtc = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess.getTime() - (asLocal.getTime() - asUtc.getTime()));
}
