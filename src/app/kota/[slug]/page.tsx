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
import { getI18n, translator } from "@/i18n/server";
import { LOCALE_META, languageAlternates, type Locale } from "@/i18n/config";
import { cityName, countryName, packageName } from "@/i18n/places";
import { hasTr, tr as trc } from "@/i18n/content";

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

type Tr = ReturnType<typeof translator>;
type CityRow = { name: string; country: string; province: string | null; depositPercent: number; openTime: string; closeTime: string; currency: string; deliveryDays: number; serviceNote: string | null; seoIntro: string | null };

/** Nama & teks kota sesuai bahasa. Teks dari database (Bahasa Indonesia) hanya dipakai untuk versi Indonesia. */
function local(city: CityRow, locale: Locale) {
  const name = cityName(locale, city.name);
  const country = countryName(locale, city.country);
  return { name, country };
}

const deliveryText = (tr: Tr, days: number) => (days <= 1 ? tr.t("city.nextDay") : tr.t("city.inDays", { n: days }));

/** FAQ khusus kota: jawaban memakai data asli kota (harga, DP, jam, galeri) → konten unik per kota untuk SEO. */
function cityFaq(tr: Tr, city: CityRow, services: Awaited<ReturnType<typeof cityCatalog>>, from: string | null) {
  const { t, locale } = tr;
  const name = cityName(locale, city.name);
  const list = services.map((s) => s.name).join(", ");
  const fees = city.serviceNote ? (locale === "id" ? city.serviceNote : isForeign(city.currency) ? t("cityFaq.overseasFees") : null) : null;
  return [
    {
      question: t("cityFaq.q1", { city: name }),
      answer: from ? t("cityFaq.a1", { city: name, price: from, list }) + (isForeign(city.currency) ? t("cityFaq.a1fx") : "") : t("cityFaq.a1soon", { city: name }),
    },
    { question: t("cityFaq.q2", { city: name }), answer: city.deliveryDays <= 1 ? t("cityFaq.a2day") : t("cityFaq.a2days", { n: city.deliveryDays }) },
    { question: t("cityFaq.q3", { city: name }), answer: t("cityFaq.a3", { open: city.openTime, close: city.closeTime, dp: city.depositPercent }) },
    { question: t("cityFaq.q4", { city: name }), answer: t("cityFaq.a4", { city: name }) },
    ...(fees ? [{ question: t("cityFaq.qFees", { city: name }), answer: fees }] : []),
    { question: t("cityFaq.q5"), answer: t("cityFaq.a5") },
  ];
}

function cityKeywords(locale: Locale, name: string, overseas: boolean) {
  const n = name;
  const kw: Record<Locale, string[]> = {
    id: overseas
      ? [`fotografer ${n}`, `fotografer indonesia di ${n}`, `jasa foto ${n}`, `${n} photographer`, `prewedding ${n}`, `foto liburan ${n}`, `photoshoot ${n}`]
      : [`fotografer ${n}`, `jasa fotografer ${n}`, `jasa foto ${n}`, `foto wisuda ${n}`, `foto keluarga ${n}`, `fotografer prewedding ${n}`, `harga fotografer ${n}`],
    en: [`${n} photographer`, `photographer in ${n}`, `${n} photoshoot`, `${n} prewedding photographer`, `${n} couple photoshoot`, `${n} family photographer`, overseas ? `${n} vacation photographer` : `${n} graduation photographer`],
    ko: [`${n} 스냅`, `${n} 스냅 촬영`, `${n} 포토그래퍼`, `${n} 웨딩 스냅`, `${n} 커플 스냅`, `${n} 여행 사진`, `${n} 가족 사진`],
    zh: [`${n}旅拍`, `${n}摄影师`, `${n}跟拍`, `${n}婚纱照`, `${n}情侣写真`, `${n}全家福`, `${n}拍照`],
  };
  return kw[locale].map((k) => k.toLowerCase());
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const tr = await getI18n();
  const { t, locale, lp } = tr;
  const city = await db.city.findUnique({ where: { slug } });
  if (!city || !city.active) return { title: t("city.notFound"), robots: { index: false } };
  const [services, rating] = await Promise.all([cityCatalog(city.id), ratingSummary({ cityId: city.id })]);
  const from = minPrice(services);
  const fromText = fromLabel(city, services);
  const overseas = isForeign(city.currency);
  const { name, country } = local(city, locale);
  const title = (overseas ? t("city.metaTitleOverseas", { city: name, price: fromText ?? "" }) : t("city.metaTitleDomestic", { city: name, price: fromText ?? "" })).replace(/\s+(Mulai|from|부터|起)\s+–/, " –");
  const stars = rating.count ? t("city.stars", { avg: rating.avg?.toFixed(1) ?? "", n: rating.count }) : "";
  const list = services.map((s) => s.name.toLowerCase()).join(", ");
  const description = from
    ? overseas
      ? t("city.metaDescOverseas", { city: name, country, price: fromText ?? "", n: city.deliveryDays, stars })
      : t("city.metaDescDomestic", { city: name, list, price: fromText ?? "", dp: city.depositPercent, stars })
    : t("city.metaSoon", { city: name });
  const path = `/kota/${city.slug}`;
  const og = t("city.seoTitle", { area: name }) + " · Fazt Photo";
  return {
    title,
    description,
    keywords: cityKeywords(locale, name, overseas),
    alternates: { canonical: lp(path), languages: languageAlternates(path) },
    // Kota tanpa paket = halaman tipis → jangan diindeks dulu.
    robots: from ? undefined : { index: false, follow: true },
    openGraph: { title: og, description, url: lp(path), type: "website", locale: LOCALE_META[locale].og },
    twitter: { card: "summary_large_image", title: og, description },
  };
}

export default async function CityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tr = await getI18n();
  const { t, locale, lp: L } = tr;
  const city = await db.city.findUnique({ where: { slug } });
  if (!city || !city.active) notFound();
  const { name: cName, country: cCountry } = local(city, locale);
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
  const faqs = cityFaq(tr, city, services, fromText);
  const ratingLine = rating.count ? " " + t("city.introRating", { avg: rating.avg?.toFixed(1) ?? "", n: rating.count }) : "";
  const intro =
    locale === "id"
      ? city.seoIntro || autoCityIntro(city, services.map((s) => s.name), fromText, rating)
      : hasTr(city, locale, "seoIntro")
        ? trc(city, locale, "seoIntro")
        : (isForeign(city.currency)
          ? t("city.introOverseas", { city: cName, country: cCountry, price: fromText ?? "-", n: city.deliveryDays })
          : t("city.introDomestic", { area: city.province ? `${cName}, ${city.province}` : cName, city: cName, list: services.map((s) => s.name).join(", "), price: fromText ?? "-" })) + ratingLine;
  const serviceNote = city.serviceNote ? (hasTr(city, locale, "serviceNote") ? trc(city, locale, "serviceNote") : isForeign(city.currency) ? t("cityFaq.overseasFees") : null) : null;
  const heroSrc = city.heroKey ? `/api/kota/${city.slug}/hero?v=${city.updatedAt.getTime()}` : null;
  const others = all.filter((c) => c.slug !== city.slug);
  const taxNote =
    city.taxEnabled && city.taxRateBp > 0
      ? t(city.pricesIncludeTax ? "city.taxIncl" : "city.taxExcl", { tax: city.taxName, rate: percentFromBp(city.taxRateBp) })
      : null;
  const area = isForeign(city.currency) ? `${cName}, ${cCountry}` : city.province ? `${cName}, ${city.province}` : cName;

  return (
    <div className="bg-background">
      <JsonLd
        data={[
          cityBusinessLd({ ...city, services, rating }, heroSrc ? abs(heroSrc) : abs(`/kota/${city.slug}/opengraph-image`)),
          breadcrumbLd([{ name: "Fazt Photo", path: L("/") }, { name: t("nav.cities"), path: L("/kota") }, { name: t("cities.photographerIn", { city: cName }), path: L(`/kota/${city.slug}`) }]),
          faqLd(faqs),
        ]}
      />
      <TrackEvent event="ViewContent" params={{ content_name: `Kota ${city.name}`, content_category: "city" }} />
      <SiteHeader />

      {/* Hero kota: foto contoh di kota itu (bila ada) */}
      <section className={heroSrc ? "relative isolate overflow-hidden text-white" : "border-b bg-paper"} data-testid="city-hero">
        {heroSrc && (
          <>
            <img src={heroSrc} alt={(locale === "id" && city.heroAlt) || t("city.photoAlt", { city: cName })} fetchPriority="high" className="absolute inset-0 -z-20 size-full object-cover" />
            <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/45 to-black/25" />
          </>
        )}
        <div className={`mx-auto max-w-6xl px-4 ${heroSrc ? "pt-8 pb-14 md:pt-10 md:pb-24" : "py-10 md:py-14"}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="Breadcrumb" className={`text-sm ${heroSrc ? "text-white/75" : "text-muted-foreground"}`}>
              <Link href={L("/")} className="hover:underline">{t("city.breadcrumbHome")}</Link> / <Link href={L("/kota")} className="hover:underline">{t("nav.cities")}</Link> / <span>{cName}</span>
            </nav>
            <CitySwitcher current={{ slug: city.slug, name: cName }} cities={all.map((c) => ({ slug: c.slug, name: cityName(locale, c.name), province: c.overseas ? countryName(locale, c.country) : c.province }))} tone={heroSrc ? "dark" : "light"} />
          </div>
          <p className={`mt-8 text-sm font-semibold tracking-widest uppercase ${heroSrc ? "text-white/80" : "text-primary"}`}>{t("city.eyebrow", { city: cName })}</p>
          <h1 className={`mt-2 max-w-3xl text-4xl leading-[1.05] md:text-6xl ${heroSrc ? "md:mt-24" : ""}`}>{t("city.h1", { city: cName })}</h1>
          {city.about && hasTr(city, locale, "about") && <p className={`mt-3 max-w-xl text-lg whitespace-pre-line ${heroSrc ? "text-white/90" : ""}`}>{trc(city, locale, "about")}</p>}
          <ul className={`mt-5 flex flex-wrap gap-2 text-sm ${heroSrc ? "" : "text-foreground"}`}>
            {fromText && <li className={`rounded-full px-3 py-1 font-semibold ${heroSrc ? "bg-white text-brand" : "bg-primary text-primary-foreground"}`} data-testid="city-from">{t("city.fromChip", { price: fromText })}</li>}
            {rating.count > 0 && (
              <li className={`flex items-center gap-1 rounded-full px-3 py-1 ${heroSrc ? "bg-white/15 ring-1 ring-white/30" : "border bg-background"}`}>
                <Star className="size-3.5 fill-amber-400 text-amber-400" /> {t("city.reviewsChip", { avg: rating.avg?.toFixed(1) ?? "", n: rating.count })}
              </li>
            )}
            <li className={`flex items-center gap-1 rounded-full px-3 py-1 ${heroSrc ? "bg-white/15 ring-1 ring-white/30" : "border bg-background"}`}><Zap className="size-3.5" /> {deliveryText(tr, city.deliveryDays)}</li>
            <li className={`rounded-full px-3 py-1 ${heroSrc ? "bg-white/15 ring-1 ring-white/30" : "border bg-background"}`}>{t("city.deposit", { n: city.depositPercent })}</li>
          </ul>
          {from && (
            <a href="#paket" className={`mt-6 inline-flex h-12 items-center gap-2 rounded-full px-6 font-semibold transition-colors ${heroSrc ? "bg-white text-brand hover:bg-white/90" : "bg-primary text-primary-foreground hover:bg-primary/90"}`}>
              {t("city.seePackages")} <ArrowRight className="size-4" />
            </a>
          )}
        </div>
      </section>

      {/* Portfolio kecil: contoh hasil di kota ini */}
      {photos.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-10" data-testid="city-portfolio">
          <div className="flex items-end justify-between gap-3">
            <h2 className="font-sans text-lg font-bold tracking-normal">{t("city.resultsIn", { city: cName })}</h2>
            <Link href={L(`/portfolio?kota=${city.slug}`)} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
              {t("common.seeAll")} <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 md:grid-cols-6">
            {photos.map((p) => (
              <SafeFigure key={p.key} figureClassName="aspect-square overflow-hidden rounded-xl bg-muted" src={`${p.src}/thumb`} alt={`${p.label} – ${t("cities.photographerIn", { city: cName })}`} width={p.width} height={p.height} loading="lazy" className="size-full object-cover" />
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
            <p className="text-2xl font-semibold">{t("city.soonTitle", { city: cName })}</p>
            <p className="mt-2 text-muted-foreground">{t("city.soonText")}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {city.whatsapp && (
                <a href={waLink(city.whatsapp, `Halo Fazt ${city.name}, saya mau tanya jadwal foto.`)} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full bg-emerald-600 px-5 font-semibold text-white hover:bg-emerald-700">
                  <MessageCircle className="size-4" /> {t("city.askWa")}
                </a>
              )}
              <Link href={L("/kota")} className="inline-flex h-11 items-center rounded-full border px-5 font-semibold hover:bg-muted">{t("city.otherCity")}</Link>
            </div>
          </div>
        )}
        {services.map((s) => (
          <div key={s.id} className="grid gap-6 md:grid-cols-[280px_1fr]">
            <div>
              <h2 className="text-3xl">{trc(s, locale, "name")}</h2>
              <p className="mt-1 text-sm font-medium text-primary">{t("city.inCity", { city: cName })}</p>
              {hasTr(s, locale, "description") && <p className="mt-2 text-sm text-muted-foreground">{trc(s, locale, "description")}</p>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {s.packages.map((p) => (
                <div key={p.id} data-testid="package">
                  {/* Seluruh kartu bisa diklik (bukan hanya tombol), supaya pengunjung tidak bingung. */}
                  <Link
                    href={L(`/kota/${city.slug}/booking?paket=${p.id}`)}
                    aria-label={t("city.bookAria", { name: `${s.name} ${packageName(locale, p.name)}`, price: priceLabel({ amount: p.price, foreignAmount: p.foreign }, city.currency).main })}
                    className="group flex h-full flex-col justify-between gap-6 rounded-2xl border p-5 transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:bg-primary/[0.04] hover:shadow-md focus-visible:ring-3 focus-visible:ring-primary/40 focus-visible:outline-none active:translate-y-0"
                  >
                    <div>
                      <p className="font-semibold">{packageName(locale, p.name)}</p>
                      <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><Clock className="size-3.5" /> {durationLabel(p.durationMin, locale)}</span>
                        {p.maxPeople && <span className="flex items-center gap-1"><Users className="size-3.5" /> {t("city.maxPeople", { n: p.maxPeople })}</span>}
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
                        {t("common.booking")} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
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
            <h2 className="text-3xl">{t("city.extras")}</h2>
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
        {serviceNote && services.length > 0 && (
          <p className="rounded-2xl border border-amber-500/40 bg-amber-500/5 px-4 py-3 text-sm" data-testid="service-note">{serviceNote}</p>
        )}
        {services.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {t("city.oneLocation", { n: city.depositPercent })}{" "}
            {city.deliveryDays <= 1 ? t("city.ready24") : t("city.readyDays", { n: city.deliveryDays })}
            {isForeign(city.currency) ? ` ${t("city.usdNote")}` : ""}
            {taxNote ? ` ${taxNote}` : ""}
          </p>
        )}
      </section>

      <Testimonials reviews={reviews} summary={rating} title={t("reviews.titleCity", { city: cName })} />

      {/* Konten SEO: siapa kami di kota ini + FAQ khusus kota */}
      <section className="border-t bg-paper" data-testid="city-seo">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-[1fr_1.2fr]">
          <div>
            <h2 className="text-3xl">{t("city.seoTitle", { area })}</h2>
            <p className="mt-3 leading-relaxed whitespace-pre-line text-muted-foreground">{intro}</p>
          </div>
          <div>
            <h2 className="font-sans text-lg font-bold tracking-normal">{t("city.faqTitle", { city: cName })}</h2>
            <div className="mt-3">
              <FaqList items={faqs.map((f, i) => ({ id: `cf-${i}`, ...f }))} />
            </div>
          </div>
        </div>
      </section>

      {others.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-12" data-testid="other-cities">
          <h2 className="font-sans text-lg font-bold tracking-normal">{t("city.otherCities")}</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {others.slice(0, 24).map((c) => (
              <li key={c.slug}>
                <Link href={L(`/kota/${c.slug}`)} className="inline-flex rounded-full border px-4 py-1.5 text-sm hover:border-primary/50 hover:bg-primary/[0.04]">
                  {t("cities.photographerIn", { city: cityName(locale, c.name) })}
                </Link>
              </li>
            ))}
            {others.length > 24 && (
              <li>
                <Link href={L("/kota")} className="inline-flex rounded-full px-4 py-1.5 text-sm font-semibold text-primary hover:underline">{t("city.allCities")}</Link>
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
