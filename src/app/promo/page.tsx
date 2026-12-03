import Link from "next/link";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { PromoCard } from "@/components/site/promo-card";
import { db } from "@/lib/db";
import { activePromos, toView } from "@/lib/promo";
import { cn } from "@/lib/utils";
import { getI18n } from "@/i18n/server";
import { LOCALE_META, languageAlternates } from "@/i18n/config";
import { cityName } from "@/i18n/places";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t, locale, lp } = await getI18n();
  return {
    title: t("pages.promoMetaTitle"),
    description: t("pages.promoMetaDesc"),
    alternates: { canonical: lp("/promo"), languages: languageAlternates("/promo") },
    openGraph: { locale: LOCALE_META[locale].og },
  };
}

export default async function PromoPage({ searchParams }: { searchParams: Promise<{ kota?: string }> }) {
  const { kota } = await searchParams;
  const { t, locale, lp } = await getI18n();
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
        <p className="text-sm font-semibold tracking-widest text-primary uppercase">{t("nav.promo")}</p>
        <h1 className="mt-2 text-4xl md:text-5xl">{t("pages.promoTitle")}</h1>
        {cities.length > 1 && (
          <div className="mt-6 flex flex-wrap gap-2">
            {chip(lp("/promo"), t("pages.allCities"), !city)}
            {cities.map((c) => chip(lp(`/promo?kota=${c.slug}`), cityName(locale, c.name), city?.id === c.id))}
          </div>
        )}
        {promos.length === 0 ? (
          <p className="py-20 text-center text-muted-foreground">{t("pages.noPromo")}</p>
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
