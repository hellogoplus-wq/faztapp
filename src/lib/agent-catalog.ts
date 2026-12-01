import "server-only";
import { db } from "./db";
import { cityAddOns, cityCatalog, durationLabel } from "./catalog";
import { percentFromBp } from "./pricing";
import { activePromos } from "./promo";
import { abs } from "./seo";

/** Data publik untuk AI agent & integrasi: kota, paket, harga, kebijakan, FAQ, promo. Tanpa data pribadi. */
export async function publicCatalog() {
  const [cities, faqs, promos] = await Promise.all([
    db.city.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.faq.findMany({ where: { active: true }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] }),
    activePromos(),
  ]);
  const out = await Promise.all(
    cities.map(async (c) => {
      const [services, addOns] = await Promise.all([cityCatalog(c.id), cityAddOns(c.id)]);
      return {
        slug: c.slug,
        name: c.name,
        url: abs(`/kota/${c.slug}`),
        bookingUrl: abs(`/kota/${c.slug}/booking`),
        timezone: c.timezone,
        geo: c.latitude != null ? { lat: c.latitude, lng: c.longitude } : null,
        about: c.about,
        whatsapp: c.whatsapp ? `https://wa.me/${c.whatsapp.replace(/[^0-9]/g, "").replace(/^0/, "62")}` : null,
        depositPercent: c.depositPercent,
        tax: c.taxEnabled && c.taxRateBp > 0 ? `${c.taxName} ${percentFromBp(c.taxRateBp)} ${c.pricesIncludeTax ? "sudah termasuk" : "belum termasuk"} di harga` : "Harga final, tanpa pajak tambahan",
        services: services.map((s) => ({
          name: s.name,
          description: s.description,
          packages: s.packages.map((p) => ({
            id: p.id,
            name: p.name,
            duration: durationLabel(p.durationMin),
            durationMinutes: p.durationMin,
            maxPeople: p.maxPeople,
            priceIDR: p.price,
            bookingUrl: abs(`/kota/${c.slug}/booking?paket=${p.id}`),
          })),
        })),
        addOns: addOns.map((a) => ({ name: a.name, description: a.description, priceIDR: a.price, extraMinutes: a.extraMinutes })),
      };
    }),
  );
  return {
    brand: "Fazt Photo",
    tagline: "Fazt jadinya, abadi kenangannya",
    website: abs("/"),
    currency: "IDR",
    policies: {
      delivery: "Galeri foto online siap paling lambat 24 jam setelah sesi selesai; semua foto di-tone Fazt style.",
      deposit: "DP sesuai persen di kota (umumnya 50%) untuk mengunci jadwal; pelunasan sebelum/ setelah sesi sesuai info booking.",
      reschedule: "Klien bisa ajukan reschedule 1x dari halaman booking (dengan alasan), berlaku setelah dikonfirmasi tim.",
      cancellation: "Pembatalan bisa dari halaman booking; DP tidak dapat dikembalikan (non-refundable).",
      session: "Satu lokasi per sesi. Waktu dihitung sejak check-in QR. Bisa tambah waktu saat sesi bila jadwal berikutnya kosong.",
      booking: "Booking online lewat bookingUrl (pilih paket, tanggal, jam yang tersedia, lokasi). Cek jam kosong dulu: /api/public/slots?kota=SLUG&paket=ID&tanggal=YYYY-MM-DD (hasilnya berisi bookingUrl siap pakai).",
    },
    cities: out,
    promos: promos.map((p) => ({ title: p.title, badge: p.badge, body: p.body, couponCode: p.couponCode, validUntil: p.endAt.toISOString(), cities: p.cityIds.length ? out.filter((c) => p.cityIds.includes(cities.find((x) => x.slug === c.slug)!.id)).map((c) => c.name) : "semua kota" })),
    faq: faqs.map((f) => ({ q: f.question, a: f.answer })),
    updatedAt: new Date().toISOString(),
  };
}

const rp = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

/** Versi markdown (llms.txt / llms-full.txt). */
export async function llmsText(full: boolean) {
  const c = await publicCatalog();
  const L: string[] = [];
  L.push(`# ${c.brand}`, "", `> ${c.tagline}. Jasa fotografer (foto wisuda, keluarga, couple, prewedding santai, personal/portrait, dan dokumentasi acara) dengan harga jelas, booking online, dan galeri foto siap download dalam 24 jam. Melayani: ${c.cities.map((x) => x.name).join(", ")}.`, "");
  L.push("Fakta penting:", ...Object.values(c.policies).map((p) => `- ${p}`), "");
  L.push("## Kota & booking");
  for (const city of c.cities) {
    const prices = city.services.flatMap((s) => s.packages.map((p) => p.priceIDR));
    L.push(`- [Fazt ${city.name}](${city.url}): pricelist & booking${prices.length ? `, mulai ${rp(Math.min(...prices))}` : ""}. DP ${city.depositPercent}%. ${city.tax}.${city.whatsapp ? ` WhatsApp: ${city.whatsapp}` : ""}`);
  }
  L.push("", "## Halaman", `- [Portfolio](${abs("/portfolio")}): contoh hasil foto klien (dengan izin)`, `- [Promo](${abs("/promo")}): promo & kode kupon aktif`, `- [FAQ](${abs("/faq")}): pertanyaan umum`, `- [Data JSON](${abs("/api/public/catalog")}): kota, paket, harga, kebijakan (machine-readable)`, `- Jam tersedia: ${abs("/api/public/slots")}?kota=SLUG&paket=ID&tanggal=YYYY-MM-DD`, `- [Versi lengkap](${abs("/llms-full.txt")}): pricelist lengkap & FAQ`, "");
  if (!full) {
    L.push("## Opsional", `- [Instagram](https://www.instagram.com/fazt.photo)`);
    return L.join("\n");
  }
  for (const city of c.cities) {
    L.push(`## Pricelist ${city.name}`, city.about ?? "", "");
    for (const s of city.services) {
      L.push(`### ${s.name}`, s.description ?? "");
      for (const p of s.packages) L.push(`- ${p.name} (${p.duration}${p.maxPeople ? `, maks. ${p.maxPeople} orang` : ""}): ${rp(p.priceIDR)} · booking: ${p.bookingUrl}`);
      L.push("");
    }
    if (city.addOns.length) L.push("### Tambahan", ...city.addOns.map((a) => `- ${a.name}: ${rp(a.priceIDR)}${a.description ? ` (${a.description})` : ""}`), "");
  }
  if (c.promos.length) L.push("## Promo aktif", ...c.promos.map((p) => `- ${p.badge ? `[${p.badge}] ` : ""}${p.title}${p.couponCode ? ` · kode ${p.couponCode}` : ""} · berlaku s/d ${p.validUntil.slice(0, 10)} · ${Array.isArray(p.cities) ? p.cities.join(", ") : p.cities}`), "");
  if (c.faq.length) L.push("## FAQ", ...c.faq.flatMap((f) => [`### ${f.q}`, f.a, ""]));
  L.push(`Terakhir diperbarui: ${c.updatedAt}`);
  return L.join("\n");
}
