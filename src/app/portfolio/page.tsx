import Link from "next/link";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { db } from "@/lib/db";
import { portfolioPhotos } from "@/lib/portfolio";
import { cn } from "@/lib/utils";
import { SafeFigure } from "@/components/site/safe-img";

export const dynamic = "force-dynamic";
export const metadata = { title: "Portfolio" };

export default async function PortfolioPage({ searchParams }: { searchParams: Promise<{ layanan?: string }> }) {
  const { layanan } = await searchParams;
  const [services, photos] = await Promise.all([
    db.service.findMany({ where: { active: true }, orderBy: { sort: "asc" } }),
    portfolioPhotos(120, layanan),
  ]);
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
        <h1 className="mt-2 text-4xl md:text-5xl">Momen klien Fazt.</h1>
        <p className="mt-2 text-muted-foreground">Semua foto di-tone Fazt style. Foto klien ditampilkan dengan izin mereka.</p>
        <div className="mt-8 flex flex-wrap gap-2">
          {chip("/portfolio", "Semua", !layanan)}
          {services.map((s) => chip(`/portfolio?layanan=${s.slug}`, s.name, layanan === s.slug))}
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
