import "server-only";
import { db } from "./db";
import { currentUser, userCan } from "./auth";

/**
 * Akses galeri lewat token rahasia. Klien hanya bisa melihat galeri yang sudah terbit;
 * staf dengan izin bookings.view bisa melihat pratinjau sebelum terbit.
 */
export async function galleryAccess(token: string) {
  const gallery = await db.gallery.findUnique({
    where: { token },
    include: { booking: { include: { client: true, city: true, package: { include: { service: true } } } } },
  });
  if (!gallery) return null;
  const user = await currentUser();
  const isStaff = !!user && userCan(user, "bookings.view", gallery.booking.cityId);
  const published = gallery.booking.status === "PUBLISHED" || gallery.booking.status === "COMPLETED";
  if (!published && !isStaff) return null;
  // Belum lunas → klien hanya dapat pratinjau ber-watermark, tanpa download. Staf tidak dikunci.
  const due = Math.max(0, gallery.booking.total - gallery.booking.paidAmount);
  const locked = due > 0 && !isStaff;
  return { gallery, booking: gallery.booking, isStaff, user, published, due, locked };
}

export const VARIANTS = { thumb: 600, web: 2048 } as const;
