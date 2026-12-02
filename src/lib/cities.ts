import "server-only";
import { db } from "./db";

export type PublicCity = {
  slug: string;
  name: string;
  province: string | null;
  country: string;
  overseas: boolean;
  lat: number | null;
  lng: number | null;
  from: number | null; // Rupiah termurah
  fromLabel: string | null; // "Rp360.000" / "250 USD"
  hasHero: boolean;
  v: number;
};

/** Kota aktif + harga termurah (untuk pemilih kota, peta, daftar, SEO). */
export async function publicCities(): Promise<PublicCity[]> {
  const [cities, prices] = await Promise.all([
    db.city.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.price.groupBy({ by: ["cityId"], where: { active: true, package: { active: true, service: { active: true } } }, _min: { amount: true, foreignAmount: true } }),
  ]);
  const min = Object.fromEntries(prices.map((p) => [p.cityId, p._min]));
  return cities
    .map((c) => {
      const overseas = c.currency !== "IDR";
      const m = min[c.id];
      const fromLabel = !m ? null : overseas && m.foreignAmount ? `${m.foreignAmount.toLocaleString("en-US")} ${c.currency}` : m.amount ? `Rp${m.amount.toLocaleString("id-ID")}` : null;
      return {
        slug: c.slug,
        name: c.name,
        province: overseas ? c.country : c.province,
        country: c.country,
        overseas,
        lat: c.latitude,
        lng: c.longitude,
        from: m?.amount ?? null,
        fromLabel,
        hasHero: !!c.heroKey,
        v: c.updatedAt.getTime(),
      };
    })
    .sort((a, b) => Number(a.overseas) - Number(b.overseas) || a.name.localeCompare(b.name)); // dalam negeri dulu
}

/** Teks SEO otomatis untuk halaman kota bila owner belum menulis sendiri. */
export function autoCityIntro(
  c: { name: string; province: string | null; country?: string; currency?: string; deliveryDays?: number },
  services: string[],
  from: string | null,
  rating: { avg: number | null; count: number },
) {
  const stars = rating.count ? `Rating ${rating.avg?.toFixed(1)} dari ${rating.count} review klien Fazt.` : "";
  if (c.currency && c.currency !== "IDR") {
    return [
      `Liburan ke ${c.name}? Fazt Photo menyediakan fotografer untuk sesi foto liburan, couple, keluarga, dan prewedding di ${c.name}, ${c.country ?? c.province ?? ""}.`,
      `${from ? `Harga mulai ${from} per sesi, ` : ""}booking online dari Indonesia dan bayar dalam Rupiah. Semua foto high-res di-tone Fazt style dikirim dalam ${c.deliveryDays ?? 7} hari kerja.`,
      stars,
    ]
      .filter(Boolean)
      .join(" ");
  }
  const area = c.province ? `${c.name}, ${c.province}` : c.name;
  const list = services.length ? services.join(", ").toLowerCase() : "wisuda, keluarga, couple, dan personal";
  return [
    `Cari jasa fotografer di ${area}? Fazt Photo melayani sesi foto ${list} di lokasi pilihanmu di ${c.name}.`,
    `${from ? `Harga mulai ${from} per sesi, ` : ""}booking online dengan jadwal yang bisa kamu pilih sendiri, dan galeri foto hasil edit Fazt style siap download besok (±24 jam).`,
    stars,
  ]
    .filter(Boolean)
    .join(" ");
}
