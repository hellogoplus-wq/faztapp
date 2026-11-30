import "server-only";
import { db } from "./db";

/** Berapa foto yang otomatis tampil dari galeri yang diizinkan klien tapi belum dipilih (★) tim. */
export const AUTO_PICK = 3;

export type PortfolioPhoto = {
  key: string;
  src: string; // tanpa varian: tambahkan /thumb atau /web
  width: number;
  height: number;
  label: string;
  service: string | null;
  serviceSlug: string | null;
};

const consented = { portfolioConsent: true, status: { in: ["PUBLISHED", "COMPLETED"] as ("PUBLISHED" | "COMPLETED")[] } };

/**
 * Foto klien untuk portfolio publik. Syarat mutlak: klien mengizinkan & galeri terbit.
 * Jika tim sudah memberi ★ di galeri itu → hanya foto ber-★. Jika belum → 3 foto pertama (favorit klien didahulukan).
 */
async function clientPortfolio(serviceSlug?: string) {
  const galleries = await db.gallery.findMany({
    where: { booking: { ...consented, ...(serviceSlug ? { package: { service: { slug: serviceSlug } } } : {}) } },
    orderBy: { booking: { publishedAt: "desc" } },
    take: 60,
    select: {
      booking: { select: { city: { select: { name: true } }, package: { select: { service: { select: { name: true, slug: true } } } } } },
      photos: {
        orderBy: [{ portfolio: "desc" }, { loved: "desc" }, { sort: "asc" }],
        select: { id: true, width: true, height: true, portfolio: true, createdAt: true },
      },
    },
  });
  return galleries.flatMap((g) => {
    const starred = g.photos.filter((p) => p.portfolio);
    const picked = starred.length ? starred : g.photos.slice(0, AUTO_PICK);
    const svc = g.booking.package.service;
    return picked.map((p) => ({
      key: `c-${p.id}`,
      src: `/api/portfolio/${p.id}`,
      width: p.width,
      height: p.height,
      label: `${svc.name} · ${g.booking.city.name}`,
      service: svc.name,
      serviceSlug: svc.slug,
      at: p.createdAt,
    }));
  });
}

/** Apakah foto klien ini boleh tampil publik sebagai portfolio (dipakai endpoint gambar). */
export async function isPublicClientPhoto(photoId: string): Promise<boolean> {
  const photo = await db.photo.findFirst({ where: { id: photoId, gallery: { booking: consented } }, select: { id: true, galleryId: true, portfolio: true } });
  if (!photo) return false;
  if (photo.portfolio) return true;
  const starred = await db.photo.count({ where: { galleryId: photo.galleryId, portfolio: true } });
  if (starred > 0) return false;
  const top = await db.photo.findMany({
    where: { galleryId: photo.galleryId },
    orderBy: [{ loved: "desc" }, { sort: "asc" }],
    take: AUTO_PICK,
    select: { id: true },
  });
  return top.some((p) => p.id === photo.id);
}

/** Gabungan portfolio manual (upload tim) + foto klien, terbaru dulu. */
export async function portfolioPhotos(take = 18, serviceSlug?: string): Promise<PortfolioPhoto[]> {
  const [manual, client] = await Promise.all([
    db.portfolioItem.findMany({
      where: { active: true, ...(serviceSlug ? { service: { slug: serviceSlug } } : {}) },
      orderBy: [{ sort: "asc" }, { createdAt: "desc" }],
      include: { service: true },
    }),
    clientPortfolio(serviceSlug),
  ]);
  const m = manual.map((i) => ({
    key: `m-${i.id}`,
    src: `/api/portfolio/m/${i.id}`,
    width: i.width,
    height: i.height,
    label: i.title ?? i.service?.name ?? "Fazt Photo",
    service: i.service?.name ?? null,
    serviceSlug: i.service?.slug ?? null,
    at: i.createdAt,
  }));
  // Manual dulu (sudah dikurasi tim), lalu foto klien terbaru; diselang-seling agar variatif.
  const out: (PortfolioPhoto & { at: Date })[] = [];
  for (let i = 0; out.length < take && (i < m.length || i < client.length); i++) {
    if (m[i]) out.push(m[i]);
    if (client[i] && out.length < take) out.push(client[i]);
  }
  return out.slice(0, take).map(({ at: _at, ...p }) => p);
}
