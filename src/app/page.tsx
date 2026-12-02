import Link from "next/link";
import { ArrowRight, CalendarCheck, Camera, Download, QrCode, Sparkles, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { HeroFolder } from "@/components/site/hero-folder";
import { CityPicker } from "@/components/site/city-picker";
import { publicCities } from "@/lib/cities";
import { JsonLd } from "@/components/seo/json-ld";
import { HOME_TITLE, SLOGAN, areaPhrase, faqLd, homeDescription, organizationLd, websiteLd } from "@/lib/seo";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const [cities, cheapest] = await Promise.all([
    db.city.findMany({ where: { active: true }, select: { name: true } }),
    db.price.findFirst({ where: { active: true, packageId: { not: null }, city: { active: true } }, orderBy: { amount: "asc" }, select: { amount: true } }),
  ]);
  const description = homeDescription(cities, cheapest?.amount);
  const kw = cities.flatMap((c) => [`fotografer ${c.name.toLowerCase()}`, `foto wisuda ${c.name.toLowerCase()}`]);
  return {
    title: { absolute: HOME_TITLE },
    description,
    keywords: ["jasa fotografer", "foto jadi besok", "Fazt Photo", ...kw],
    alternates: { canonical: "/" },
    openGraph: { title: HOME_TITLE, description: `Jasa fotografer ${areaPhrase(cities)}. ${SLOGAN} Galeri siap 24 jam.`, url: "/", type: "website", locale: "id_ID" },
    twitter: { card: "summary_large_image", title: HOME_TITLE, description },
  };
}
import { Testimonials } from "@/components/site/testimonials";
import { publicReviews, ratingSummary } from "@/lib/reviews";
import { PromoPopup } from "@/components/site/promo-popup";
import { PromoCard } from "@/components/site/promo-card";
import { FaqList } from "@/components/site/faq-list";
import { SafeFigure } from "@/components/site/safe-img";
import { activePromos, toView } from "@/lib/promo";
import { db } from "@/lib/db";
import { portfolioPhotos } from "@/lib/portfolio";
import { rupiah } from "@/lib/pricing";

export const dynamic = "force-dynamic";

const STEPS = [
  { icon: CalendarCheck, title: "Booking & DP", text: "Pilih paket, tanggal, dan lokasi. Jadwal terkunci setelah DP." },
  { icon: QrCode, title: "Check-in QR", text: "Tunjukkan QR di HP kamu. Waktu sesi dihitung adil sejak di-scan." },
  { icon: Sparkles, title: "Di-tone Fazt style", text: "Semua foto diedit dengan warna khas Fazt, bukan cuma beberapa." },
  { icon: Download, title: "Siap dalam 24 jam", text: "Galeri pribadi: love, pilih, komentar, download semua sekaligus." },
];

export default async function Home() {
  const [cities, services, photos] = await Promise.all([
    db.city.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.service.findMany({
      where: { active: true },
      orderBy: { sort: "asc" },
      include: { packages: { where: { active: true }, include: { prices: { where: { active: true, city: { active: true } } } } } },
    }),
    portfolioPhotos(18),
  ]);
  const cityList = await publicCities();
  const [promos, faqs, reviews, rating] = await Promise.all([
    activePromos().then(toView),
    db.faq.findMany({ where: { active: true }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }], take: 6 }),
    publicReviews({ take: 6 }),
    ratingSummary(),
  ]);
  const popup = promos.filter((p) => p.cities.length === 0);
  const firstCity = cities[0];
  const startFrom = (s: (typeof services)[number]) => {
    const all = s.packages.flatMap((p) => p.prices.map((x) => x.amount));
    return all.length ? Math.min(...all) : null;
  };

  return (
    <div className="bg-background">
      <JsonLd data={[organizationLd(cities), websiteLd(), ...(faqs.length ? [faqLd(faqs)] : [])]} />
      <SiteHeader tone="dark" />

      {/* Hero */}
      <section className="relative overflow-hidden bg-brand text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{ backgroundImage: "radial-gradient(currentColor 1px, transparent 1.3px)", backgroundSize: "22px 22px" }}
        />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pt-14 pb-10 md:grid-cols-[1.4fr_1fr] md:pt-20">
          <div className="space-y-6">
            <Badge className="rounded-full border-white/20 bg-white/10 px-3 py-1 text-white">
              <Zap className="size-3.5" /> Galeri siap dalam 24 jam
            </Badge>
            <h1 className="text-4xl leading-[1.05] sm:text-5xl xl:text-6xl">
              Fazt jadinya,
              <br />
              abadi kenangannya.
            </h1>
            <p className="max-w-lg text-lg text-white/80">
              Family, couple, wisuda, portrait, dan event. Semua foto di-tone Fazt style, galeri pribadi siap kamu download besok.
            </p>
            <div className="flex flex-wrap gap-3">
              {firstCity && (
                <Button asChild size="lg" className="h-12 rounded-full bg-white px-6 text-base text-brand hover:bg-white/90">
                  <Link href={cities.length === 1 ? `/kota/${firstCity.slug}` : "#kota"}>
                    Booking sekarang <ArrowRight />
                  </Link>
                </Button>
              )}
              <Button asChild size="lg" variant="ghost" className="h-12 rounded-full px-6 text-base text-white hover:bg-white/10 hover:text-white">
                <Link href="#portfolio">Lihat portfolio</Link>
              </Button>
            </div>
          </div>
          <div className="flex justify-center md:justify-end">
            <HeroFolder photos={photos.map((p) => ({ src: `${p.src}/thumb`, label: p.label }))} />
          </div>
        </div>
        {/* Pilih kota langsung di atas: maks. 8 kota, sisanya lewat "+N kota lainnya" → /kota (peta). */}
        <div id="kota" className="relative mx-auto max-w-6xl scroll-mt-20 px-4 pb-14">
          <div className="rounded-3xl bg-white/[0.07] p-5 ring-1 ring-white/15 backdrop-blur md:p-7">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="font-sans text-xl font-bold tracking-normal md:text-2xl">Booking di kota kamu</h2>
                <p className="text-sm text-white/70">Harga dan jadwal menyesuaikan kota.</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {cityList.some((c) => c.overseas) && (
                  <Link href="/kota#overseas" data-testid="overseas-link" className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold text-white ring-1 ring-white/30 hover:bg-white/25">
                    ✈ Overseas · {cityList.filter((c) => c.overseas).length} kota
                  </Link>
                )}
                {cities.length > 1 && (
                  <Link href="/kota" className="inline-flex items-center gap-1 text-sm font-semibold text-white/90 hover:underline">
                    Lihat peta kota <ArrowRight className="size-4" />
                  </Link>
                )}
              </div>
            </div>
            <CityPicker cities={cityList.map((c) => ({ slug: c.slug, name: c.name, lat: c.lat, lng: c.lng, province: c.province }))} />
          </div>
        </div>
      </section>

      {promos.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-16" id="promo">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-3xl md:text-4xl">Promo berjalan 🔥</h2>
            <Link href="/promo" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">Semua promo <ArrowRight className="size-4" /></Link>
          </div>
          <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {promos.slice(0, 3).map((p) => <PromoCard key={p.id} promo={p} />)}
          </div>
        </section>
      )}

      {/* Cara kerja */}
      <section id="cara-kerja" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20">
        <p className="text-sm font-semibold tracking-widest text-primary uppercase">Cara kerja</p>
        <h2 className="mt-2 text-4xl md:text-5xl">Dari jepret sampai download, cepat & jelas.</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <div key={s.title} className="rounded-2xl border p-5">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <s.icon className="size-5" />
                </span>
                <span className="font-display text-3xl text-muted-foreground/40">0{i + 1}</span>
              </div>
              <p className="mt-6 font-semibold">{s.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Portfolio */}
      {photos.length > 0 && (
        <section id="portfolio" className="scroll-mt-20 bg-paper py-20">
          <div className="mx-auto max-w-6xl px-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm font-semibold tracking-widest text-primary uppercase">Portfolio</p>
                <h2 className="mt-2 text-4xl md:text-5xl">Momen klien Fazt.</h2>
              </div>
              <div className="flex flex-col items-start gap-2 md:items-end">
                <p className="max-w-sm text-sm text-muted-foreground">Ditampilkan dengan izin klien. Semua di-tone Fazt style.</p>
                <Link href="/portfolio" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
                  Lihat semua <ArrowRight className="size-4" />
                </Link>
              </div>
            </div>
            <div className="mt-10 columns-2 gap-3 md:columns-3">
              {photos.map((p) => (
                <SafeFigure key={p.key} figureClassName="group relative mb-3 break-inside-avoid overflow-hidden rounded-xl bg-muted" src={`${p.src}/web`}
                    alt={p.label}
                    width={p.width}
                    height={p.height}
                    loading="lazy"
                    className="w-full transition-transform duration-500 group-hover:scale-[1.03]">
                  <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-3 text-xs font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                    {p.label}
                  </figcaption>
                </SafeFigure>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Layanan */}
      <section id="layanan" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20">
        <p className="text-sm font-semibold tracking-widest text-primary uppercase">Layanan</p>
        <h2 className="mt-2 text-4xl md:text-5xl">Pilih sesi kamu.</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {services.map((s) => {
            const from = startFrom(s);
            return (
              <div key={s.id} className="flex flex-col rounded-2xl border p-6">
                <Camera className="size-6 text-primary" />
                <h3 className="mt-5 text-2xl">{s.name}</h3>
                <p className="mt-1 flex-1 text-sm text-muted-foreground">{s.description}</p>
                {from !== null && (
                  <p className="mt-6 text-sm text-muted-foreground">
                    mulai <span className="font-display text-3xl text-foreground">{rupiah(from)}</span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {faqs.length > 0 && (
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-4 pb-20">
          <p className="text-sm font-semibold tracking-widest text-primary uppercase">FAQ</p>
          <h2 className="mt-2 text-4xl md:text-5xl">Yang sering ditanyakan</h2>
          <div className="mt-8"><FaqList items={faqs} /></div>
          <Link href="/faq" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">Semua FAQ <ArrowRight className="size-4" /></Link>
        </section>
      )}

      <Testimonials reviews={reviews} summary={rating} />

      <SiteFooter />
      <PromoPopup promos={popup} />
    </div>
  );
}
