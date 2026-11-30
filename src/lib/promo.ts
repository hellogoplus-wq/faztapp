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
  const name = new Map(cities.map((c) => [c.id, c.name]));
  return promos.map((p) => ({
    id: p.id,
    title: p.title,
    body: p.body,
    badge: p.badge,
    ctaLabel: p.ctaLabel,
    ctaUrl: p.ctaUrl,
    couponCode: p.couponCode,
    image: p.imageKey ? `/api/promo/${p.id}/image?v=${p.imageKey.split("/").pop()}` : null,
    endAt: p.endAt.toISOString(),
    cities: p.cityIds.map((id) => name.get(id) ?? "").filter(Boolean),
  }));
}
