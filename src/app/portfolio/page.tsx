import Link from "next/link";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { db } from "@/lib/db";
import { portfolioPhotos } from "@/lib/portfolio";
import { cn } from "@/lib/utils";
import { SafeFigure } from "@/components/site/safe-img";
import { getI18n } from "@/i18n/server";
import { LOCALE_META, languageAlternates } from "@/i18n/config";
import { cityName } from "@/i18n/places";
import { tr } from "@/i18n/content";
import { AlbumCards } from "@/components/site/album-cards";
import { publicAlbums } from "@/lib/album";

export const dynamic = "force-dynamic";
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ kota?: string }> }) {
  const { kota } = await searchParams;
  const { t, locale, lp } = await getI18n();
  const city = kota ? await db.city.findFirst({ where: { slug: kota, active: true }, select: { name: true, slug: true } }) : null;
  const name = city ? cityName(locale, city.name) : "";
  const path = city ? `/portfolio?kota=${city.slug}` : "/portfolio";
  return {
    title: city ? t("pages.pfMetaTitleCity", { city: name }) : t("pages.pfMetaTitle"),
    description: t("pages.pfMetaDesc", { where: city ? t("pages.pfWhere", { city: name }) : "" }),
    alternates: { canonical: lp(path), languages: languageAlternates(path) },
    openGraph: { locale: LOCALE_META[locale].og },
  };
}

export default async function PortfolioPage({ searchParams }: { searchParams: Promise<{ layanan?: string; kota?: string }> }) {
  const { layanan, kota } = await searchParams;
  const { t, locale, lp } = await getI18n();
  const [services, cities, photos, albums] = await Promise.all([
    db.service.findMany({ where: { active: true }, orderBy: { sort: "asc" } }),
    db.city.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { slug: true, name: true } }),
    portfolioPhotos(120, layanan, kota),
    publicAlbums({ serviceSlug: layanan, citySlug: kota }),
  ]);
  const city = cities.find((c) => c.slug === kota);
  const href = (p: { layanan?: string; kota?: string }) => {
    const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
    return lp(`/portfolio${q ? `?${q}` : ""}`);
  };
  const chip = (href: string, label: string, on: boolean) => (
    <Link
      key={href}
      href={href}
      className={cn("rounded-full border px-4 py-1.5 text-sm font-medium transition-colors", on ? "border-foreground bg-foreground text-background" : "hover:bg-muted")}
    >
      {label}
    </Link>
  );
  return (
    <div className="bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-12">
        <p className="text-sm font-semibold tracking-widest text-primary uppercase">Portfolio</p>
        <h1 className="mt-2 text-4xl md:text-5xl">{city ? t("pages.pfTitleCity", { city: cityName(locale, city.name) }) : t("pages.pfTitle")}</h1>
        {cities.length > 1 && (
          <div className="mt-6 flex flex-wrap gap-2" data-testid="portfolio-cities">
            {chip(href({ layanan }), t("pages.allCities"), !kota)}
            {cities.map((c) => chip(href({ layanan, kota: c.slug }), cityName(locale, c.name), kota === c.slug))}
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {chip(href({ kota }), t("pages.all"), !layanan)}
          {services.map((s) => chip(href({ layanan: s.slug, kota }), tr(s, locale, "name"), layanan === s.slug))}
        </div>
        {albums.length > 0 && (
          <section id="album" className="mt-8 scroll-mt-20">
            <h2 className="mb-4 font-sans text-xl font-bold tracking-tight md:text-2xl">{t("album.title")}</h2>
            <AlbumCards albums={albums} locale={locale} lp={lp} t={t} />
          </section>
        )}
        {photos.length === 0 && albums.length === 0 ? (
          <p className="py-20 text-center text-muted-foreground">{t("pages.noPhotos")}</p>
        ) : photos.length === 0 ? null : (
          <div className="mt-8 columns-2 gap-3 md:columns-3 lg:columns-4" data-testid="portfolio-grid">
            {photos.map((p) => (
              <SafeFigure key={p.key} figureClassName="group relative mb-3 break-inside-avoid overflow-hidden rounded-xl bg-muted" src={`${p.src}/web`} alt={p.label} width={p.width} height={p.height} loading="lazy" className="w-full transition-transform duration-500 group-hover:scale-[1.03]">
                  <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-3 text-xs font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                  {p.label}
                </figcaption>
                </SafeFigure>
            ))}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
