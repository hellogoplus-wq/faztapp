import Link from "next/link";
import { ArrowRight, CalendarCheck, Camera, Download, QrCode, Sparkles, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { HeroFolder } from "@/components/site/hero-folder";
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
  const firstCity = cities[0];
  const startFrom = (s: (typeof services)[number]) => {
    const all = s.packages.flatMap((p) => p.prices.map((x) => x.amount));
    return all.length ? Math.min(...all) : null;
  };
  const photoLabel = (p: (typeof photos)[number]) =>
    `${p.gallery.booking.package.service.name} · ${p.gallery.booking.city.name}`;

  return (
    <div className="bg-background">
      <SiteHeader tone="dark" />

      {/* Hero */}
      <section className="relative overflow-hidden bg-brand text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{ backgroundImage: "radial-gradient(currentColor 1px, transparent 1.3px)", backgroundSize: "22px 22px" }}
        />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pt-14 pb-20 md:grid-cols-[1.4fr_1fr] md:pt-20">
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
                  <Link href={`/kota/${firstCity.slug}`}>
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
            <HeroFolder photos={photos.map((p) => ({ id: p.id, label: photoLabel(p) }))} />
          </div>
        </div>
      </section>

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
              <p className="max-w-sm text-sm text-muted-foreground">Ditampilkan dengan izin klien. Semua di-tone Fazt style.</p>
            </div>
            <div className="mt-10 columns-2 gap-3 md:columns-3">
              {photos.map((p) => (
                <figure key={p.id} className="group relative mb-3 break-inside-avoid overflow-hidden rounded-xl bg-muted">
                  <img
                    src={`/api/portfolio/${p.id}/web`}
                    alt={photoLabel(p)}
                    width={p.width}
                    height={p.height}
                    loading="lazy"
                    className="w-full transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-3 text-xs font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                    {photoLabel(p)}
                  </figcaption>
                </figure>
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

      {/* Kota */}
      <section className="mx-auto max-w-6xl px-4 pb-20">
        <div className="rounded-3xl bg-brand p-8 text-white md:p-12">
          <h2 className="text-4xl md:text-5xl">Booking di kota kamu</h2>
          <p className="mt-2 text-white/75">Harga dan jadwal menyesuaikan kota.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {cities.map((c) => (
              <Button key={c.id} asChild size="lg" className="h-12 rounded-full bg-white px-6 text-base text-brand hover:bg-white/90">
                <Link href={`/kota/${c.slug}`}>
                  {c.name} <ArrowRight />
                </Link>
              </Button>
            ))}
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
