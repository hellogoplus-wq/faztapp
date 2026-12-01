import "server-only";
import { db } from "./db";
import { getSetting } from "./settings";

/** Apakah user ini mitra fotografer (role Fotografer) yang wajib menyetujui S&K versi terbaru? */
export async function termsStatus(userId: string) {
  const [u, rules] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { termsVersion: true, termsAcceptedAt: true, roles: { select: { role: { select: { key: true } } } } } }),
    getSetting("partner"),
  ]);
  const isPartner = !!u?.roles.some((r) => r.role.key === "photographer");
  const accepted = !!u && u.termsVersion === rules.termsVersion;
  return { isPartner, accepted, needed: isPartner && !accepted, version: rules.termsVersion, acceptedAt: u?.termsAcceptedAt ?? null, rules };
}

export const TERMS_REQUIRED = "Setujui dulu Syarat & Ketentuan Mitra Fotografer (menu Jadwal → banner kuning) sebelum menerima sesi.";

/** Tandai file foto sudah diserahkan (dipanggil saat RAW / foto / link Drive pertama masuk). */
export async function markFilesDelivered(bookingId: string) {
  await db.booking.updateMany({ where: { id: bookingId, filesDeliveredAt: null }, data: { filesDeliveredAt: new Date() } });
}

/** Batas penyerahan file untuk satu sesi. */
export function uploadDeadline(shotAt: Date | null, uploadHours: number) {
  return shotAt ? new Date(shotAt.getTime() + uploadHours * 3_600_000) : null;
}
