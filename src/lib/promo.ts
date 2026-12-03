import "server-only";
import { db } from "./db";

/**
 * Promo yang sedang berjalan.
 * cityId null  → semua promo aktif (untuk halaman /promo), atau hanya promo "semua kota" bila onlyGlobal.
 * cityId terisi → promo untuk kota itu + promo semua kota.
 */
export async function activePromos(opts: { cityId?: string | null; onlyGlobal?: boolean; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const promos = await db.promo.findMany({
    where: { active: true, startAt: { lte: now }, endAt: { gte: now } },
    orderBy: [{ sort: "asc" }, { startAt: "desc" }],
  });
  return promos.filter((p) =>
    opts.cityId ? p.cityIds.length === 0 || p.cityIds.includes(opts.cityId) : opts.onlyGlobal ? p.cityIds.length === 0 : true,
  );
}

export type PromoView = {
  id: string;
  title: string;
  body: string | null;
  badge: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  couponCode: string | null;
  image: string | null;
  endAt: string;
  cities: string[];
};

export async function toView(promos: Awaited<ReturnType<typeof activePromos>>): Promise<PromoView[]> {
  const ids = [...new Set(promos.flatMap((p) => p.cityIds))];
  const cities = ids.length ? await db.city.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : [];
  // Teks promo sesuai bahasa halaman (terjemahan diisi di admin, fallback Bahasa Indonesia).
  const { getLocale } = await import("@/i18n/server");
  const { tr } = await import("@/i18n/content");
  const { lp } = await import("@/i18n/config");
  const { cityName } = await import("@/i18n/places");
  const locale = await getLocale();
  const name = new Map(cities.map((c) => [c.id, cityName(locale, c.name)]));
  return promos.map((p) => ({
    id: p.id,
    title: tr(p, locale, "title"),
    body: tr(p, locale, "body") || null,
    badge: tr(p, locale, "badge") || null,
    ctaLabel: tr(p, locale, "ctaLabel") || null,
    ctaUrl: p.ctaUrl ? lp(locale, p.ctaUrl) : p.ctaUrl,
    couponCode: p.couponCode,
    image: p.imageKey ? `/api/promo/${p.id}/image?v=${p.imageKey.split("/").pop()}` : null,
    endAt: p.endAt.toISOString(),
    cities: p.cityIds.map((id) => name.get(id) ?? "").filter(Boolean),
  }));
}
