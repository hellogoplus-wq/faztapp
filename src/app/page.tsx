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
import { getI18n } from "@/i18n/server";
import { LOCALE_META, languageAlternates, lp } from "@/i18n/config";
import { areaLocalized } from "@/i18n/area";
import { cityName, countryName } from "@/i18n/places";
import { tr } from "@/i18n/content";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  const [cities, cheapest] = await Promise.all([
    db.city.findMany({ where: { active: true }, select: { name: true, currency: true } }),
    db.price.findFirst({ where: { active: true, packageId: { not: null }, city: { active: true } }, orderBy: { amount: "asc" }, select: { amount: true } }),
  ]);
  const title = t("home.title");
  const description =
    locale === "id"
      ? homeDescription(cities, cheapest?.amount)
      : {
          en: `Photographers ${areaLocalized(t, cities)}: graduation, family, couple, prewedding, travel & events. Every photo toned in the Fazt style, gallery ready tomorrow. Book online.`,
          ko: `${areaLocalized(t, cities)} 포토그래퍼: 졸업, 가족, 커플, 웨딩, 여행, 이벤트 촬영. 모든 사진 Fazt 스타일 보정, 내일 갤러리 전달. 온라인 예약.`,
          zh: `${areaLocalized(t, cities)}摄影服务：毕业照、全家福、情侣照、婚纱照、旅拍和活动拍摄。每张照片 Fazt 风格调色，相册次日交付。在线预订。`,
        }[locale];
  const kw =
    locale === "id"
      ? cities.flatMap((c) => [`fotografer ${c.name.toLowerCase()}`, `foto wisuda ${c.name.toLowerCase()}`])
      : locale === "en"
        ? cities.map((c) => `${c.name} photographer`)
        : locale === "ko"
          ? cities.map((c) => `${c.name} 스냅 사진`)
          : cities.map((c) => `${c.name} 旅拍`);
  return {
    title: { absolute: title },
    description,
    keywords: [locale === "id" ? "jasa fotografer" : locale === "en" ? "photographer" : locale === "ko" ? "포토그래퍼" : "摄影师", "Fazt Photo", ...kw],
    alternates: { canonical: lp(locale, "/"), languages: languageAlternates("/") },
    openGraph: { title, description, url: lp(locale, "/"), type: "website", locale: LOCALE_META[locale].og },
    twitter: { card: "summary_large_image", title, description },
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
  { icon: CalendarCheck, n: 1 },
  { icon: QrCode, n: 2 },
  { icon: Sparkles, n: 3 },
  { icon: Download, n: 4 },
] as const;

export default async function Home() {
  const { locale, t, lp: L } = await getI18n();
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
              <Zap className="size-3.5" /> {t("home.badge")}
            </Badge>
            <h1 className="text-4xl leading-[1.05] sm:text-5xl xl:text-6xl">
              {t("home.h1a")}
              <br />
              {t("home.h1b")}
            </h1>
            <p className="max-w-lg text-lg text-white/80">
              {t("home.lead")}
            </p>
            <div className="flex flex-wrap gap-3">
              {firstCity && (
                <Button asChild size="lg" className="h-12 rounded-full bg-white px-6 text-base text-brand hover:bg-white/90">
                  <Link href={cities.length === 1 ? L(`/kota/${firstCity.slug}`) : "#kota"}>
                    {t("home.bookNow")} <ArrowRight />
                  </Link>
                </Button>
              )}
              <Button asChild size="lg" variant="ghost" className="h-12 rounded-full px-6 text-base text-white hover:bg-white/10 hover:text-white">
                <Link href="#portfolio">{t("home.seePortfolio")}</Link>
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
                <h2 className="font-sans text-xl font-bold tracking-normal md:text-2xl">{t("home.bookInCity")}</h2>
                <p className="text-sm text-white/70">{t("home.pricesByCity")}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {cityList.some((c) => c.overseas) && (
                  <Link href={L("/kota#overseas")} data-testid="overseas-link" className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold text-white ring-1 ring-white/30 hover:bg-white/25">
                    {t("home.overseas", { n: cityList.filter((c) => c.overseas).length })}
                  </Link>
                )}
                {cities.length > 1 && (
                  <Link href={L("/kota")} className="inline-flex items-center gap-1 text-sm font-semibold text-white/90 hover:underline">
                    {t("home.seeMap")} <ArrowRight className="size-4" />
                  </Link>
                )}
              </div>
            </div>
            <CityPicker cities={cityList.map((c) => ({ slug: c.slug, name: cityName(locale, c.name), lat: c.lat, lng: c.lng, province: c.overseas ? countryName(locale, c.country) : c.province }))} />
          </div>
        </div>
      </section>

      {promos.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-16" id="promo">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-3xl md:text-4xl">{t("home.promos")}</h2>
            <Link href={L("/promo")} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">{t("home.allPromos")} <ArrowRight className="size-4" /></Link>
          </div>
          <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {promos.slice(0, 3).map((p) => <PromoCard key={p.id} promo={p} />)}
          </div>
        </section>
      )}

      {/* Cara kerja */}
      <section id="cara-kerja" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20">
        <p className="text-sm font-semibold tracking-widest text-primary uppercase">{t("home.howEyebrow")}</p>
        <h2 className="mt-2 text-4xl md:text-5xl">{t("home.howTitle")}</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <div key={s.n} className="rounded-2xl border p-5">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <s.icon className="size-5" />
                </span>
                <span className="font-display text-3xl text-muted-foreground/40">0{i + 1}</span>
              </div>
              <p className="mt-6 font-semibold">{t(`home.s${s.n}t`)}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t(`home.s${s.n}d`)}</p>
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
                <h2 className="mt-2 text-4xl md:text-5xl">{t("home.momentsTitle")}</h2>
              </div>
              <div className="flex flex-col items-start gap-2 md:items-end">
                <p className="max-w-sm text-sm text-muted-foreground">{t("home.momentsNote")}</p>
                <Link href={L("/portfolio")} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
                  {t("common.seeAll")} <ArrowRight className="size-4" />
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
        <p className="text-sm font-semibold tracking-widest text-primary uppercase">{t("nav.services")}</p>
        <h2 className="mt-2 text-4xl md:text-5xl">{t("home.servicesTitle")}</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {services.map((s) => {
            const from = startFrom(s);
            return (
              <div key={s.id} className="flex flex-col rounded-2xl border p-6">
                <Camera className="size-6 text-primary" />
                <h3 className="mt-5 text-2xl">{tr(s, locale, "name")}</h3>
                <p className="mt-1 flex-1 text-sm text-muted-foreground">{tr(s, locale, "description")}</p>
                {from !== null && (
                  <p className="mt-6 text-sm text-muted-foreground">
                    {t("common.from")} <span className="font-display text-3xl text-foreground">{rupiah(from)}</span>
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
          <h2 className="mt-2 text-4xl md:text-5xl">{t("home.faqTitle")}</h2>
          <div className="mt-8"><FaqList items={faqs.map((f) => ({ ...f, question: tr(f, locale, "question"), answer: tr(f, locale, "answer") }))} /></div>
          <Link href={L("/faq")} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">{t("home.allFaq")} <ArrowRight className="size-4" /></Link>
        </section>
      )}

      <Testimonials reviews={reviews} summary={rating} />

      <SiteFooter />
      <PromoPopup promos={popup} />
    </div>
  );
}
