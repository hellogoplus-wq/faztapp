import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Clock, Users } from "lucide-react";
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
import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { TrackEvent } from "@/components/marketing/track-event";
import { abs, breadcrumbLd, cityBusinessLd } from "@/lib/seo";
import { publicReviews, ratingSummary } from "@/lib/reviews";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const city = await db.city.findUnique({ where: { slug } });
  if (!city || !city.active) return { title: "Kota tidak ditemukan", robots: { index: false } };
  const services = await cityCatalog(city.id);
  const prices = services.flatMap((s) => s.packages.map((p) => p.price));
  const from = prices.length ? `mulai ${rupiah(Math.min(...prices))}` : "";
  const title = `Fotografer ${city.name}: foto wisuda, keluarga & couple ${from}`.trim();
  const description = `Jasa foto di ${city.name} oleh Fazt Photo${from ? `, ${from}` : ""}. ${services.map((s) => s.name).join(", ")}. DP ${city.depositPercent}%, galeri di-tone Fazt style & siap download dalam 24 jam. Booking online.`;
  return {
    title,
    description,
    keywords: [`fotografer ${city.name.toLowerCase()}`, `jasa foto ${city.name.toLowerCase()}`, `foto wisuda ${city.name.toLowerCase()}`, `foto keluarga ${city.name.toLowerCase()}`, `prewedding ${city.name.toLowerCase()}`],
    alternates: { canonical: `/kota/${city.slug}` },
    openGraph: { title: `Fazt Photo ${city.name} · ${from || "booking online"}`, description, url: `/kota/${city.slug}`, type: "website", locale: "id_ID" },
    twitter: { card: "summary_large_image", title: `Fazt Photo ${city.name}`, description },
  };
}

export default async function CityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const city = await db.city.findUnique({ where: { slug } });
  if (!city || !city.active) notFound();
  const [services, addOns, promos, photos] = await Promise.all([
    cityCatalog(city.id),
    cityAddOns(city.id),
    activePromos({ cityId: city.id }).then(toView),
    portfolioPhotos(8, undefined, city.slug),
  ]);
  const [reviews, rating] = await Promise.all([publicReviews({ citySlug: city.slug, take: 6 }), ratingSummary({ cityId: city.id })]);
  const taxNote =
    city.taxEnabled && city.taxRateBp > 0
      ? `Harga ${city.pricesIncludeTax ? "sudah" : "belum"} termasuk ${city.taxName} ${percentFromBp(city.taxRateBp)}.`
      : null;

  return (
    <div className="bg-background">
      <JsonLd
        data={[
          cityBusinessLd({ ...city, services }, abs(`/kota/${city.slug}/opengraph-image`)),
          breadcrumbLd([{ name: "Fazt Photo", path: "/" }, { name: city.name, path: `/kota/${city.slug}` }]),
        ]}
      />
      <TrackEvent event="ViewContent" params={{ content_name: `Kota ${city.name}`, content_category: "city" }} />
      <SiteHeader />
      <section className="border-b bg-paper">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <p className="text-sm font-semibold tracking-widest text-primary uppercase">Jasa fotografer {city.name} · Pricelist</p>
          <h1 className="mt-2 text-5xl md:text-6xl">Fazt {city.name}</h1>
          {city.about && <p className="mt-3 max-w-xl text-lg whitespace-pre-line">{city.about}</p>}
          <p className="mt-3 max-w-xl text-muted-foreground">
            Satu lokasi per sesi. DP {city.depositPercent}% untuk mengunci jadwal. Galeri siap dalam 24 jam setelah sesi.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl space-y-10 px-4 py-12">
        {promos.length > 0 && (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {promos.slice(0, 3).map((p) => <PromoCard key={p.id} promo={p} />)}
          </div>
        )}
        {services.length === 0 && <p className="text-muted-foreground">Belum ada paket di kota ini.</p>}
        {services.map((s) => (
          <div key={s.id} className="grid gap-6 md:grid-cols-[280px_1fr]">
            <div>
              <h2 className="text-3xl">{s.name}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{s.description}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {s.packages.map((p) => (
                <div key={p.id} data-testid="package">
                  {/* Seluruh kartu bisa diklik (bukan hanya tombol), supaya pengunjung tidak bingung. */}
                  <Link
                    href={`/kota/${city.slug}/booking?paket=${p.id}`}
                    aria-label={`Booking ${s.name} ${p.name}, ${rupiah(p.price)}`}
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
                      <p className="font-display text-2xl">{rupiah(p.price)}</p>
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
        {taxNote && <p className="text-sm text-muted-foreground">{taxNote}</p>}
      </section>

      {photos.length > 0 && (
        <section className="border-t bg-paper" data-testid="city-portfolio">
          <div className="mx-auto max-w-6xl px-4 py-14">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm font-semibold tracking-widest text-primary uppercase">Portfolio</p>
                <h2 className="mt-2 text-4xl">Momen di {city.name}</h2>
              </div>
              <Link href={`/portfolio?kota=${city.slug}`} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
                Lihat semua <ArrowRight className="size-4" />
              </Link>
            </div>
            <div className="mt-8 columns-2 gap-3 md:columns-4">
              {photos.map((p) => (
                <SafeFigure key={p.key} figureClassName="mb-3 break-inside-avoid overflow-hidden rounded-xl bg-muted" src={`${p.src}/web`} alt={p.label} width={p.width} height={p.height} loading="lazy" className="w-full" />
              ))}
            </div>
          </div>
        </section>
      )}
      <Testimonials reviews={reviews} summary={rating} title={`Kata klien Fazt ${city.name}`} />
      <SiteFooter />
      <PromoPopup promos={promos} />
    </div>
  );
}
