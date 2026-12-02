import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Clock, MessageCircle, Star, Users, Zap } from "lucide-react";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { db } from "@/lib/db";
import { cityAddOns, cityCatalog, durationLabel } from "@/lib/catalog";
import { percentFromBp, rupiah } from "@/lib/pricing";
import { activePromos, toView } from "@/lib/promo";
import { PromoPopup } from "@/components/site/promo-popup";
import { PromoCard } from "@/components/site/promo-card";
import { SafeFigure } from "@/components/site/safe-img";
import { portfolioPhotos } from "@/lib/portfolio";
import { Testimonials } from "@/components/site/testimonials";
import { CitySwitcher } from "@/components/site/city-switcher";
import { FaqList } from "@/components/site/faq-list";
import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { TrackEvent } from "@/components/marketing/track-event";
import { abs, breadcrumbLd, cityBusinessLd, faqLd } from "@/lib/seo";
import { publicReviews, ratingSummary } from "@/lib/reviews";
import { autoCityIntro, publicCities } from "@/lib/cities";
import { waLink } from "@/lib/util";
import { formatForeign, isForeign, priceLabel } from "@/lib/money";

export const dynamic = "force-dynamic";

const minPrice = (services: Awaited<ReturnType<typeof cityCatalog>>) => {
  const prices = services.flatMap((s) => s.packages.map((p) => p.price));
  return prices.length ? Math.min(...prices) : null;
};

/** "Rp360.000" atau, untuk kota luar negeri, "250 USD". */
function fromLabel(city: { currency: string }, services: Awaited<ReturnType<typeof cityCatalog>>) {
  const pk = services.flatMap((s) => s.packages);
  if (!pk.length) return null;
  if (isForeign(city.currency)) {
    const f = pk.map((p) => p.foreign).filter((x): x is number => !!x);
    if (f.length) return formatForeign(Math.min(...f), city.currency);
  }
  return rupiah(Math.min(...pk.map((p) => p.price)));
}

const deliveryText = (days: number) => (days <= 1 ? "Galeri jadi besok" : `Foto dikirim ≤ ${days} hari kerja`);

/** FAQ khusus kota: jawaban memakai data asli kota (harga, DP, jam, galeri) → konten unik per kota untuk SEO. */
function cityFaq(city: { name: string; depositPercent: number; openTime: string; closeTime: string; currency: string; deliveryDays: number; serviceNote: string | null }, services: Awaited<ReturnType<typeof cityCatalog>>, from: string | null) {
  const list = services.map((s) => s.name).join(", ");
  return [
    {
      question: `Berapa harga jasa fotografer di ${city.name}?`,
      answer: from
        ? `Harga sesi foto Fazt Photo di ${city.name} mulai ${from}. Pilihan paket: ${list}. Harga lengkap per paket tercantum di halaman ini.${isForeign(city.currency) ? " Pembayaran dilakukan dalam Rupiah sesuai kurs yang tertera saat booking." : ""}`
        : `Fazt Photo segera hadir di ${city.name}. Hubungi admin via WhatsApp untuk info jadwal dan harga.`,
    },
    {
      question: `Berapa lama foto jadi setelah sesi di ${city.name}?`,
      answer:
        city.deliveryDays <= 1
          ? "Galeri foto hasil edit Fazt style siap di link galeri pribadi keesokan hari (±24 jam setelah sesi selesai). Kamu bisa love, pilih, dan download semua foto."
          : `Semua foto high-res yang sudah di-tone Fazt style dikirim lewat link galeri pribadi dalam ${city.deliveryDays} hari kerja setelah sesi.`,
    },
    {
      question: `Bagaimana cara booking fotografer Fazt di ${city.name}?`,
      answer: `Pilih paket di halaman ini, pilih tanggal dan jam yang masih tersedia (${city.openTime}–${city.closeTime}), isi lokasi, lalu bayar DP ${city.depositPercent}% untuk mengunci jadwal. Konfirmasi dan invoice dikirim ke email.`,
    },
    {
      question: `Apakah fotografer bisa datang ke lokasi mana saja di ${city.name}?`,
      answer: `Bisa. Fotografer datang ke lokasi pilihanmu di area ${city.name}: kampus untuk foto wisuda, rumah, taman, pantai, kafe, atau studio sewaan. Satu lokasi per sesi.`,
    },
    ...(city.serviceNote ? [{ question: `Apa saja biaya di luar paket di ${city.name}?`, answer: city.serviceNote }] : []),
    {
      question: "Apakah jadwal bisa diubah?",
      answer: "Bisa reschedule 1 kali per booking melalui halaman booking sebelum sesi dimulai, sesuai jadwal fotografer yang tersedia.",
    },
  ];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const city = await db.city.findUnique({ where: { slug } });
  if (!city || !city.active) return { title: "Kota tidak ditemukan", robots: { index: false } };
  const [services, rating] = await Promise.all([cityCatalog(city.id), ratingSummary({ cityId: city.id })]);
  const from = minPrice(services);
  const fromText = fromLabel(city, services);
  const overseas = isForeign(city.currency);
  const title = overseas
    ? `Fotografer ${city.name}${fromText ? ` Mulai ${fromText}` : ""} – Foto Liburan, Couple & Prewedding`
    : `Jasa Fotografer ${city.name}${fromText ? ` Mulai ${fromText}` : ""} – Foto Wisuda, Keluarga & Couple`;
  const stars = rating.count ? ` ★${rating.avg?.toFixed(1)} dari ${rating.count} review.` : "";
  const description = from
    ? overseas
      ? `Fotografer Indonesia di ${city.name}, ${city.country}: sesi foto liburan, couple, keluarga & prewedding. Mulai ${fromText}, booking online, bayar dalam Rupiah, foto dikirim ≤ ${city.deliveryDays} hari kerja.${stars}`
      : `Fotografer ${city.name} untuk ${services.map((s) => s.name.toLowerCase()).join(", ")}. Mulai ${fromText}, booking online, DP ${city.depositPercent}%, galeri jadi besok.${stars}`
    : `Fazt Photo segera hadir di ${city.name}. Jasa fotografer wisuda, keluarga & couple dengan galeri jadi besok.`;
  return {
    title,
    description,
    keywords: (overseas
      ? [`fotografer ${city.name}`, `fotografer indonesia di ${city.name}`, `jasa foto ${city.name}`, `${city.name} photographer`, `prewedding ${city.name}`, `foto liburan ${city.name}`, `photoshoot ${city.name}`]
      : [`fotografer ${city.name}`, `jasa fotografer ${city.name}`, `jasa foto ${city.name}`, `foto wisuda ${city.name}`, `foto keluarga ${city.name}`, `fotografer prewedding ${city.name}`, `harga fotografer ${city.name}`]
    ).map((k) => k.toLowerCase()),
    alternates: { canonical: `/kota/${city.slug}` },
    // Kota tanpa paket = halaman tipis → jangan diindeks dulu.
    robots: from ? undefined : { index: false, follow: true },
    openGraph: { title: `Fotografer ${city.name} · Fazt Photo`, description, url: `/kota/${city.slug}`, type: "website", locale: "id_ID" },
    twitter: { card: "summary_large_image", title: `Fotografer ${city.name} · Fazt Photo`, description },
  };
}

export default async function CityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const city = await db.city.findUnique({ where: { slug } });
  if (!city || !city.active) notFound();
  const [services, addOns, promos, photos, all] = await Promise.all([
    cityCatalog(city.id),
    cityAddOns(city.id),
    activePromos({ cityId: city.id }).then(toView),
    portfolioPhotos(6, undefined, city.slug),
    publicCities(),
  ]);
  const [reviews, rating] = await Promise.all([publicReviews({ citySlug: city.slug, take: 6 }), ratingSummary({ cityId: city.id })]);
  const from = minPrice(services);
  const fromText = fromLabel(city, services);
  const faqs = cityFaq(city, services, fromText);
  const intro = city.seoIntro || autoCityIntro(city, services.map((s) => s.name), fromText, rating);
  const heroSrc = city.heroKey ? `/api/kota/${city.slug}/hero?v=${city.updatedAt.getTime()}` : null;
  const others = all.filter((c) => c.slug !== city.slug);
  const taxNote =
    city.taxEnabled && city.taxRateBp > 0
      ? `Harga ${city.pricesIncludeTax ? "sudah" : "belum"} termasuk ${city.taxName} ${percentFromBp(city.taxRateBp)}.`
      : null;
  const area = city.province ? `${city.name}, ${city.province}` : city.name;

  return (
    <div className="bg-background">
      <JsonLd
        data={[
          cityBusinessLd({ ...city, services, rating }, heroSrc ? abs(heroSrc) : abs(`/kota/${city.slug}/opengraph-image`)),
          breadcrumbLd([{ name: "Fazt Photo", path: "/" }, { name: "Kota", path: "/kota" }, { name: `Fotografer ${city.name}`, path: `/kota/${city.slug}` }]),
          faqLd(faqs),
        ]}
      />
      <TrackEvent event="ViewContent" params={{ content_name: `Kota ${city.name}`, content_category: "city" }} />
      <SiteHeader />

      {/* Hero kota: foto contoh di kota itu (bila ada) */}
      <section className={heroSrc ? "relative isolate overflow-hidden text-white" : "border-b bg-paper"} data-testid="city-hero">
        {heroSrc && (
          <>
            <img src={heroSrc} alt={city.heroAlt || `Foto sesi Fazt Photo di ${city.name}`} fetchPriority="high" className="absolute inset-0 -z-20 size-full object-cover" />
            <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/45 to-black/25" />
          </>
        )}
        <div className={`mx-auto max-w-6xl px-4 ${heroSrc ? "pt-8 pb-14 md:pt-10 md:pb-24" : "py-10 md:py-14"}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="Breadcrumb" className={`text-sm ${heroSrc ? "text-white/75" : "text-muted-foreground"}`}>
              <Link href="/" className="hover:underline">Beranda</Link> / <Link href="/kota" className="hover:underline">Kota</Link> / <span>{city.name}</span>
            </nav>
            <CitySwitcher current={{ slug: city.slug, name: city.name }} cities={all.map((c) => ({ slug: c.slug, name: c.name, province: c.province }))} tone={heroSrc ? "dark" : "light"} />
          </div>
          <p className={`mt-8 text-sm font-semibold tracking-widest uppercase ${heroSrc ? "text-white/80" : "text-primary"}`}>Fazt Photo {city.name}</p>
          <h1 className={`mt-2 max-w-3xl text-4xl leading-[1.05] md:text-6xl ${heroSrc ? "md:mt-24" : ""}`}>Jasa Fotografer {city.name}</h1>
          {city.about && <p className={`mt-3 max-w-xl text-lg whitespace-pre-line ${heroSrc ? "text-white/90" : ""}`}>{city.about}</p>}
          <ul className={`mt-5 flex flex-wrap gap-2 text-sm ${heroSrc ? "" : "text-foreground"}`}>
            {fromText && <li className={`rounded-full px-3 py-1 font-semibold ${heroSrc ? "bg-white text-brand" : "bg-primary text-primary-foreground"}`} data-testid="city-from">mulai {fromText}</li>}
            {rating.count > 0 && (
              <li className={`flex items-center gap-1 rounded-full px-3 py-1 ${heroSrc ? "bg-white/15 ring-1 ring-white/30" : "border bg-background"}`}>
                <Star className="size-3.5 fill-amber-400 text-amber-400" /> {rating.avg?.toFixed(1)} ({rating.count} review)
              </li>
            )}
            <li className={`flex items-center gap-1 rounded-full px-3 py-1 ${heroSrc ? "bg-white/15 ring-1 ring-white/30" : "border bg-background"}`}><Zap className="size-3.5" /> {deliveryText(city.deliveryDays)}</li>
            <li className={`rounded-full px-3 py-1 ${heroSrc ? "bg-white/15 ring-1 ring-white/30" : "border bg-background"}`}>DP {city.depositPercent}%</li>
          </ul>
          {from && (
            <a href="#paket" className={`mt-6 inline-flex h-12 items-center gap-2 rounded-full px-6 font-semibold transition-colors ${heroSrc ? "bg-white text-brand hover:bg-white/90" : "bg-primary text-primary-foreground hover:bg-primary/90"}`}>
              Lihat paket & booking <ArrowRight className="size-4" />
            </a>
          )}
        </div>
      </section>

      {/* Portfolio kecil: contoh hasil di kota ini */}
      {photos.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-10" data-testid="city-portfolio">
          <div className="flex items-end justify-between gap-3">
            <h2 className="font-sans text-lg font-bold tracking-normal">Hasil foto di {city.name}</h2>
            <Link href={`/portfolio?kota=${city.slug}`} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
              Lihat semua <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 md:grid-cols-6">
            {photos.map((p) => (
              <SafeFigure key={p.key} figureClassName="aspect-square overflow-hidden rounded-xl bg-muted" src={`${p.src}/thumb`} alt={`${p.label} – fotografer ${city.name}`} width={p.width} height={p.height} loading="lazy" className="size-full object-cover" />
            ))}
          </div>
        </section>
      )}

      <section id="paket" className="mx-auto max-w-6xl scroll-mt-20 space-y-10 px-4 py-12">
        {promos.length > 0 && (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {promos.slice(0, 3).map((p) => <PromoCard key={p.id} promo={p} />)}
          </div>
        )}
        {services.length === 0 && (
          <div className="rounded-3xl border border-dashed p-8 text-center" data-testid="city-soon">
            <p className="text-2xl font-semibold">Fazt segera hadir di {city.name} 🚀</p>
            <p className="mt-2 text-muted-foreground">Paket untuk kota ini sedang disiapkan. Tanya jadwal & harga lewat WhatsApp, atau pilih kota terdekat.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {city.whatsapp && (
                <a href={waLink(city.whatsapp, `Halo Fazt ${city.name}, saya mau tanya jadwal foto.`)} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full bg-emerald-600 px-5 font-semibold text-white hover:bg-emerald-700">
                  <MessageCircle className="size-4" /> Tanya via WhatsApp
                </a>
              )}
              <Link href="/kota" className="inline-flex h-11 items-center rounded-full border px-5 font-semibold hover:bg-muted">Pilih kota lain</Link>
            </div>
          </div>
        )}
        {services.map((s) => (
          <div key={s.id} className="grid gap-6 md:grid-cols-[280px_1fr]">
            <div>
              <h2 className="text-3xl">{s.name}</h2>
              <p className="mt-1 text-sm font-medium text-primary">di {city.name}</p>
              <p className="mt-2 text-sm text-muted-foreground">{s.description}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {s.packages.map((p) => (
                <div key={p.id} data-testid="package">
                  {/* Seluruh kartu bisa diklik (bukan hanya tombol), supaya pengunjung tidak bingung. */}
                  <Link
                    href={`/kota/${city.slug}/booking?paket=${p.id}`}
                    aria-label={`Booking ${s.name} ${p.name}, ${priceLabel({ amount: p.price, foreignAmount: p.foreign }, city.currency).main}`}
                    className="group flex h-full flex-col justify-between gap-6 rounded-2xl border p-5 transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:bg-primary/[0.04] hover:shadow-md focus-visible:ring-3 focus-visible:ring-primary/40 focus-visible:outline-none active:translate-y-0"
                  >
                    <div>
                      <p className="font-semibold">{p.name}</p>
                      <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><Clock className="size-3.5" /> {durationLabel(p.durationMin)}</span>
                        {p.maxPeople && <span className="flex items-center gap-1"><Users className="size-3.5" /> maks. {p.maxPeople} orang</span>}
                      </div>
                    </div>
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <p className="font-display text-2xl">{priceLabel({ amount: p.price, foreignAmount: p.foreign }, city.currency).main}</p>
                        {priceLabel({ amount: p.price, foreignAmount: p.foreign }, city.currency).sub && (
                          <p className="text-xs text-muted-foreground">{priceLabel({ amount: p.price, foreignAmount: p.foreign }, city.currency).sub}</p>
                        )}
                      </div>
                      <span aria-hidden className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors group-hover:bg-primary/90">
                        Booking <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </Link>
                </div>
              ))}
            </div>
          </div>
        ))}

        {addOns.length > 0 && (
          <div className="grid gap-6 md:grid-cols-[280px_1fr]">
            <h2 className="text-3xl">Tambahan</h2>
            <div className="divide-y rounded-2xl border">
              {addOns.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-4 p-4 text-sm">
                  <span>{a.name}</span>
                  <span className="font-semibold">{rupiah(a.price)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {city.serviceNote && services.length > 0 && (
          <p className="rounded-2xl border border-amber-500/40 bg-amber-500/5 px-4 py-3 text-sm" data-testid="service-note">{city.serviceNote}</p>
        )}
        {services.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Satu lokasi per sesi. DP {city.depositPercent}% untuk mengunci jadwal.{" "}
            {city.deliveryDays <= 1 ? "Galeri siap dalam 24 jam setelah sesi." : `Semua foto high-res di-tone Fazt style dikirim dalam ${city.deliveryDays} hari kerja.`}
            {isForeign(city.currency) ? " Harga dalam USD, dibayar dalam Rupiah sesuai kurs saat booking." : ""}
            {taxNote ? ` ${taxNote}` : ""}
          </p>
        )}
      </section>

      <Testimonials reviews={reviews} summary={rating} title={`Kata klien Fazt ${city.name}`} />

      {/* Konten SEO: siapa kami di kota ini + FAQ khusus kota */}
      <section className="border-t bg-paper" data-testid="city-seo">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-[1fr_1.2fr]">
          <div>
            <h2 className="text-3xl">Fotografer {area}</h2>
            <p className="mt-3 leading-relaxed whitespace-pre-line text-muted-foreground">{intro}</p>
          </div>
          <div>
            <h2 className="font-sans text-lg font-bold tracking-normal">Pertanyaan seputar foto di {city.name}</h2>
            <div className="mt-3">
              <FaqList items={faqs.map((f, i) => ({ id: `cf-${i}`, ...f }))} />
            </div>
          </div>
        </div>
      </section>

      {others.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-12" data-testid="other-cities">
          <h2 className="font-sans text-lg font-bold tracking-normal">Fazt di kota lain</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {others.slice(0, 24).map((c) => (
              <li key={c.slug}>
                <Link href={`/kota/${c.slug}`} className="inline-flex rounded-full border px-4 py-1.5 text-sm hover:border-primary/50 hover:bg-primary/[0.04]">
                  Fotografer {c.name}
                </Link>
              </li>
            ))}
            {others.length > 24 && (
              <li>
                <Link href="/kota" className="inline-flex rounded-full px-4 py-1.5 text-sm font-semibold text-primary hover:underline">Semua kota →</Link>
              </li>
            )}
          </ul>
        </section>
      )}
      <SiteFooter />
      <PromoPopup promos={promos} />
    </div>
  );
}
