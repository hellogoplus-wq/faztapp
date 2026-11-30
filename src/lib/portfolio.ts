import "server-only";
import { db } from "./db";

/** Foto portfolio untuk landing page: dipilih tim + diizinkan klien + galeri terbit. */
export async function portfolioPhotos(take = 18) {
  return db.photo.findMany({
    where: {
      portfolio: true,
      gallery: { booking: { portfolioConsent: true, status: { in: ["PUBLISHED", "COMPLETED"] } } },
    },
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true,
      width: true,
      height: true,
      gallery: { select: { booking: { select: { package: { select: { service: { select: { name: true } } } } , city: { select: { name: true } } } } } },
    },
  });
}
