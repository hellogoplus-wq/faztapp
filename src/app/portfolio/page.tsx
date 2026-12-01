import Link from "next/link";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { db } from "@/lib/db";
import { portfolioPhotos } from "@/lib/portfolio";
import { cn } from "@/lib/utils";
import { SafeFigure } from "@/components/site/safe-img";

export const dynamic = "force-dynamic";
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ kota?: string }> }) {
  const { kota } = await searchParams;
  const city = kota ? await db.city.findFirst({ where: { slug: kota, active: true }, select: { name: true, slug: true } }) : null;
  return {
    title: city ? `Portfolio fotografer ${city.name}: wisuda, keluarga & couple` : "Portfolio foto wisuda, keluarga & couple",
    description: `Hasil foto klien Fazt Photo${city ? ` di ${city.name}` : ""}: wisuda, keluarga, couple, personal & event. Semua di-tone Fazt style, galeri siap 24 jam.`,
    alternates: { canonical: city ? `/portfolio?kota=${city.slug}` : "/portfolio" },
  };
}

export default async function PortfolioPage({ searchParams }: { searchParams: Promise<{ layanan?: string; kota?: string }> }) {
  const { layanan, kota } = await searchParams;
  const [services, cities, photos] = await Promise.all([
    db.service.findMany({ where: { active: true }, orderBy: { sort: "asc" } }),
    db.city.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { slug: true, name: true } }),
    portfolioPhotos(120, layanan, kota),
  ]);
  const city = cities.find((c) => c.slug === kota);
  const href = (p: { layanan?: string; kota?: string }) => {
    const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
    return `/portfolio${q ? `?${q}` : ""}`;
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
        <h1 className="mt-2 text-4xl md:text-5xl">{city ? `Momen klien Fazt ${city.name}.` : "Momen klien Fazt."}</h1>
        {cities.length > 1 && (
          <div className="mt-6 flex flex-wrap gap-2" data-testid="portfolio-cities">
            {chip(href({ layanan }), "Semua kota", !kota)}
            {cities.map((c) => chip(href({ layanan, kota: c.slug }), c.name, kota === c.slug))}
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {chip(href({ kota }), "Semua", !layanan)}
          {services.map((s) => chip(href({ layanan: s.slug, kota }), s.name, layanan === s.slug))}
        </div>
        {photos.length === 0 ? (
          <p className="py-20 text-center text-muted-foreground">Belum ada foto di kategori ini.</p>
        ) : (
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
