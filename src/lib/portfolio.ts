import "server-only";
import { db } from "./db";
import { storage } from "./storage";

// Cache hasil cek file di storage supaya halaman portfolio tidak HEAD/stat setiap request.
const seen = new Map<string, { ok: boolean; at: number }>();
async function fileExists(key: string): Promise<boolean> {
  const hit = seen.get(key);
  const ttl = hit?.ok ? 10 * 60_000 : 60_000;
  if (hit && Date.now() - hit.at < ttl) return hit.ok;
  const ok = await storage().exists(key).catch(() => false);
  if (seen.size > 5000) seen.clear();
  seen.set(key, { ok, at: Date.now() });
  return ok;
}

/** Buang foto yang filenya sudah tidak ada di storage (mis. hilang karena redeploy tanpa volume). */
async function onlyExisting<T extends { checkKey: string }>(rows: T[]): Promise<T[]> {
  const ok = await Promise.all(rows.map((r) => fileExists(r.checkKey)));
  return rows.filter((_, i) => ok[i]);
}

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
async function clientPortfolio(serviceSlug?: string, citySlug?: string) {
  const galleries = await db.gallery.findMany({
    where: {
      booking: {
        ...consented,
        ...(serviceSlug ? { package: { service: { slug: serviceSlug } } } : {}),
        ...(citySlug ? { city: { slug: citySlug } } : {}),
      },
    },
    orderBy: { booking: { publishedAt: "desc" } },
    take: 60,
    select: {
      booking: { select: { city: { select: { name: true } }, package: { select: { service: { select: { name: true, slug: true } } } } } },
      photos: {
        orderBy: [{ portfolio: "desc" }, { loved: "desc" }, { sort: "asc" }],
        select: { id: true, width: true, height: true, portfolio: true, createdAt: true, thumbKey: true, webKey: true },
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
      checkKey: p.webKey,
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
export async function portfolioPhotos(take = 18, serviceSlug?: string, citySlug?: string): Promise<PortfolioPhoto[]> {
  const [manualRaw, clientRaw] = await Promise.all([
    db.portfolioItem.findMany({
      where: {
        active: true,
        albumId: null, // foto album tampil lewat kartu album, bukan grid campuran
        ...(serviceSlug ? { service: { slug: serviceSlug } } : {}),
        ...(citySlug ? { city: { slug: citySlug } } : {}),
      },
      orderBy: [{ sort: "asc" }, { createdAt: "desc" }],
      include: { service: true, city: true },
    }),
    clientPortfolio(serviceSlug, citySlug),
  ]);
  const [manual, client] = await Promise.all([
    onlyExisting(manualRaw.map((i) => ({ ...i, checkKey: i.webKey }))),
    onlyExisting(clientRaw),
  ]);
  const m = manual.map((i) => ({
    key: `m-${i.id}`,
    src: `/api/portfolio/m/${i.id}`,
    width: i.width,
    height: i.height,
    label: i.title || [i.service?.name, i.city?.name].filter(Boolean).join(" · ") || "Fazt Photo",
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
  return out.slice(0, take).map((p) => ({
    key: p.key,
    src: p.src,
    width: p.width,
    height: p.height,
    label: p.label,
    service: p.service,
    serviceSlug: p.serviceSlug,
  }));
}
