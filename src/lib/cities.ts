import "server-only";
import { db } from "./db";

export type PublicCity = { slug: string; name: string; province: string | null; lat: number | null; lng: number | null; from: number | null; hasHero: boolean; v: number };

/** Kota aktif + harga termurah (untuk pemilih kota, peta, daftar, SEO). */
export async function publicCities(): Promise<PublicCity[]> {
  const [cities, prices] = await Promise.all([
    db.city.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.price.groupBy({ by: ["cityId"], where: { active: true, package: { active: true, service: { active: true } } }, _min: { amount: true } }),
  ]);
  const min = Object.fromEntries(prices.map((p) => [p.cityId, p._min.amount]));
  return cities.map((c) => ({
    slug: c.slug,
    name: c.name,
    province: c.province,
    lat: c.latitude,
    lng: c.longitude,
    from: min[c.id] ?? null,
    hasHero: !!c.heroKey,
    v: c.updatedAt.getTime(),
  }));
}

/** Teks SEO otomatis untuk halaman kota bila owner belum menulis sendiri. */
export function autoCityIntro(c: { name: string; province: string | null }, services: string[], from: number | null, rating: { avg: number | null; count: number }) {
  const area = c.province ? `${c.name}, ${c.province}` : c.name;
  const list = services.length ? services.join(", ").toLowerCase() : "wisuda, keluarga, couple, dan personal";
  return [
    `Cari jasa fotografer di ${area}? Fazt Photo melayani sesi foto ${list} di lokasi pilihanmu di ${c.name}.`,
    `${from ? `Harga mulai Rp${from.toLocaleString("id-ID")} per sesi, ` : ""}booking online dengan jadwal yang bisa kamu pilih sendiri, dan galeri foto hasil edit Fazt style siap download besok (±24 jam).`,
    rating.count ? `Rating ${rating.avg?.toFixed(1)} dari ${rating.count} review klien Fazt.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
