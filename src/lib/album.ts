import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";

/**
 * Album portfolio: dilihat bebas (foto ukuran web), download file asli butuh password album.
 * Setelah password benar, browser menyimpan cookie bertanda tangan per album (berlaku 7 hari).
 * Tanda tangan ikut hash password → ganti password = semua akses lama gugur.
 */
const COOKIE_PREFIX = "fazt_album_";
const MAX_AGE = 7 * 24 * 3600;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET belum diisi");
  return s;
}

const VIEW_PREFIX = "fazt_albumv_";

function sign(albumId: string, downloadHash: string, scope = "album") {
  return createHmac("sha256", secret()).update(`${scope}:${albumId}:${downloadHash}`).digest("base64url");
}

async function hasCookie(name: string, want: string) {
  const got = (await cookies()).get(name)?.value;
  if (!got) return false;
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Album internal: setelah password lihat benar, cookie bertanda tangan 7 hari (ganti password = akses lama gugur). */
export async function grantAlbumView(albumId: string, viewHash: string) {
  (await cookies()).set(VIEW_PREFIX + albumId, sign(albumId, viewHash, "albumv"), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE,
    path: "/",
  });
}

/** Boleh melihat foto album? Tanpa password lihat: ya. Berpassword: cookie benar, atau staf portfolio yang login. */
export async function canViewAlbum(album: { id: string; viewHash: string | null }) {
  if (!album.viewHash) return true;
  if (await hasCookie(VIEW_PREFIX + album.id, sign(album.id, album.viewHash, "albumv"))) return true;
  const { currentUser } = await import("./auth");
  const { can } = await import("./permissions");
  const me = await currentUser();
  return !!me && can(me.grants, "portfolio.manage");
}

export async function grantAlbumDownload(albumId: string, downloadHash: string) {
  (await cookies()).set(COOKIE_PREFIX + albumId, sign(albumId, downloadHash), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE,
    path: "/",
  });
}

/** Apakah pengunjung ini sudah membuka download album (password benar). */
export async function canDownloadAlbum(album: { id: string; downloadHash: string | null }) {
  if (!album.downloadHash) return false;
  return hasCookie(COOKIE_PREFIX + album.id, sign(album.id, album.downloadHash));
}

// Batas percobaan password per IP + album (in-memory; cukup untuk satu instance).
const tries = new Map<string, { n: number; reset: number }>();
export const MAX_TRIES = 8;
const WINDOW = 15 * 60_000;

export function albumTryAllowed(key: string) {
  const now = Date.now();
  const t = tries.get(key);
  if (!t || t.reset < now) return true;
  return t.n < MAX_TRIES;
}
export function albumTryFailed(key: string) {
  const now = Date.now();
  const t = tries.get(key);
  if (!t || t.reset < now) tries.set(key, { n: 1, reset: now + WINDOW });
  else t.n++;
  if (tries.size > 5000) tries.clear();
}
export function albumTryReset(key: string) {
  tries.delete(key);
}

/** Slug URL dari judul album. */
export function albumSlug(s: string) {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/&/g, " dan ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "album"
  );
}

export type AlbumCard = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  i18n: unknown;
  cover: string | null; // tanpa varian
  count: number;
  service: { name: string; slug: string; i18n: unknown } | null;
  city: { name: string; slug: string } | null;
  eventDate: Date | null;
};

/** Album publik untuk kartu (landing, /portfolio, halaman kota). */
export async function publicAlbums(opts: { featured?: boolean; serviceSlug?: string; citySlug?: string; take?: number } = {}): Promise<AlbumCard[]> {
  const rows = await db.portfolioAlbum.findMany({
    where: {
      active: true,
      internal: false,
      items: { some: { active: true } },
      ...(opts.featured ? { featured: true } : {}),
      ...(opts.serviceSlug ? { service: { slug: opts.serviceSlug } } : {}),
      ...(opts.citySlug ? { city: { slug: opts.citySlug } } : {}),
    },
    orderBy: [{ sort: "asc" }, { eventDate: "desc" }, { createdAt: "desc" }],
    take: opts.take,
    include: {
      service: { select: { name: true, slug: true, i18n: true } },
      city: { select: { name: true, slug: true } },
      items: { where: { active: true }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }], select: { id: true }, take: 1 },
      _count: { select: { items: { where: { active: true } } } },
    },
  });
  return rows.map((a) => ({
    id: a.id,
    slug: a.slug,
    title: a.title,
    subtitle: a.subtitle,
    i18n: a.i18n,
    cover: `/api/portfolio/m/${a.coverId ?? a.items[0]?.id}`,
    count: a._count.items,
    service: a.service,
    city: a.city,
    eventDate: a.eventDate,
  }));
}
