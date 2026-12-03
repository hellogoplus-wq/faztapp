import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { CityPicker } from "@/components/site/city-picker";
import { IndonesiaMap } from "@/components/site/indonesia-map";
import { JsonLd } from "@/components/seo/json-ld";
import { publicCities } from "@/lib/cities";
import { abs, areaPhrase, breadcrumbLd } from "@/lib/seo";
import { getI18n } from "@/i18n/server";
import { LOCALE_META, languageAlternates, lp } from "@/i18n/config";
import { areaLocalized } from "@/i18n/area";
import { cityName, countryName } from "@/i18n/places";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  const cities = await publicCities();
  const area = locale === "id" ? areaPhrase(cities) : areaLocalized(t, cities);
  const title = t("cities.metaTitle", { area });
  const description = t("cities.metaDesc", { list: cities.map((c) => cityName(locale, c.name)).join(", ") });
  return {
    title,
    description,
    alternates: { canonical: lp(locale, "/kota"), languages: languageAlternates("/kota") },
    openGraph: { title, description, url: lp(locale, "/kota"), type: "website", locale: LOCALE_META[locale].og },
  };
}

export default async function CitiesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q ?? "";
  const { locale, t, lp: L } = await getI18n();
  const cities = (await publicCities()).map((c) => ({ ...c, name: cityName(locale, c.name), country: countryName(locale, c.country), province: c.overseas ? countryName(locale, c.country) : c.province }));
  // Kelompokkan per provinsi untuk daftar (kota tanpa provinsi → "Lainnya").
  const group = (list: typeof cities, by: (c: (typeof cities)[number]) => string) => {
    const g = new Map<string, typeof cities>();
    for (const c of list) g.set(by(c), [...(g.get(by(c)) ?? []), c]);
    const other = t("cities.other");
    return [...g.entries()].sort(([a], [b]) => (a === other ? 1 : b === other ? -1 : a.localeCompare(b)));
  };
  const sorted = group(cities.filter((c) => !c.overseas), (c) => c.province || t("cities.other"));
  const abroad = group(cities.filter((c) => c.overseas), (c) => c.country);
  return (
    <div className="bg-background">
      <JsonLd
        data={[
          breadcrumbLd([{ name: "Fazt Photo", path: L("/") }, { name: t("nav.cities"), path: L("/kota") }]),
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: `Fazt Photo · ${t("cities.eyebrow")}`,
            itemListElement: cities.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: t("cities.photographerIn", { city: c.name }), url: abs(L(`/kota/${c.slug}`)) })),
          },
        ]}
      />
      <SiteHeader />
      <section className="bg-paper">
        <div className="mx-auto max-w-6xl px-4 pt-12 pb-6">
          <p className="text-sm font-semibold tracking-widest text-primary uppercase">{t("cities.eyebrow")}</p>
          <h1 className="mt-2 text-4xl md:text-5xl">{t("cities.title", { area: locale === "id" ? areaPhrase(cities) : areaLocalized(t, cities) })}</h1>
          <p className="mt-3 max-w-2xl text-muted-foreground">{t("cities.lead")}</p>
          <div className="mt-6">
            <IndonesiaMap cities={cities} fromWord={t("common.from")} linkPrefix={L("/kota")} />
          </div>
          <div className="mt-6">
            <CityPicker cities={cities} limit={60} tone="light" initialQuery={q} />
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl space-y-12 px-4 py-14" data-testid="city-directory">
        {[
          { title: t("cities.indonesia"), groups: sorted, id: "indonesia" },
          { title: t("cities.overseas"), groups: abroad, id: "overseas" },
        ]
          .filter((sec) => sec.groups.length)
          .map((sec) => (
            <div key={sec.id} id={sec.id} className="scroll-mt-20">
              <h2 className="text-3xl">{sec.title}</h2>
              {sec.id === "overseas" && (
                <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{t("cities.overseasLead")}</p>
              )}
              <div className="mt-6 gap-8 sm:columns-2 lg:columns-3">
                {sec.groups.map(([prov, list]) => (
                  <div key={prov} className="mb-8 break-inside-avoid">
                    <h3 className="font-sans text-sm font-bold tracking-wide text-muted-foreground uppercase">{prov}</h3>
                    <ul className="mt-2 divide-y rounded-2xl border">
                      {list.map((c) => (
                        <li key={c.slug}>
                          <Link href={L(`/kota/${c.slug}`)} className="group flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50">
                            <span>
                              <span className="font-semibold">{t("cities.photographerIn", { city: c.name })}</span>
                              <span className="block text-xs text-muted-foreground">{c.fromLabel ? t("city.fromChip", { price: c.fromLabel }) : t("common.soon")}</span>
                            </span>
                            <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ))}
      </section>
      <SiteFooter />
    </div>
  );
}
