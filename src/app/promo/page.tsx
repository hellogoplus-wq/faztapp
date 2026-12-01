import Link from "next/link";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { PromoCard } from "@/components/site/promo-card";
import { db } from "@/lib/db";
import { activePromos, toView } from "@/lib/promo";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Promo & launch deal",
  description: "Promo terbaru Fazt Photo: diskon sesi foto wisuda, keluarga, couple, dan kode kupon yang sedang berlaku.",
  alternates: { canonical: "/promo" },
};

export default async function PromoPage({ searchParams }: { searchParams: Promise<{ kota?: string }> }) {
  const { kota } = await searchParams;
  const cities = await db.city.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  const city = cities.find((c) => c.slug === kota);
  const promos = await toView(await activePromos({ cityId: city?.id ?? null }));
  const chip = (href: string, label: string, on: boolean) => (
    <Link key={href} href={href} className={cn("rounded-full border px-4 py-1.5 text-sm font-medium", on ? "border-foreground bg-foreground text-background" : "hover:bg-muted")}>
      {label}
    </Link>
  );
  return (
    <div className="bg-paper">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-12">
        <p className="text-sm font-semibold tracking-widest text-primary uppercase">Promo</p>
        <h1 className="mt-2 text-4xl md:text-5xl">Deal yang sedang berjalan</h1>
        {cities.length > 1 && (
          <div className="mt-6 flex flex-wrap gap-2">
            {chip("/promo", "Semua kota", !city)}
            {cities.map((c) => chip(`/promo?kota=${c.slug}`, c.name, city?.id === c.id))}
          </div>
        )}
        {promos.length === 0 ? (
          <p className="py-20 text-center text-muted-foreground">Belum ada promo saat ini. Cek lagi nanti ya ✨</p>
        ) : (
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {promos.map((p) => <PromoCard key={p.id} promo={p} />)}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
