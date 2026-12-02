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

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const cities = await publicCities();
  const title = `Jasa Fotografer ${areaPhrase(cities).replace(/^di /, "di ")}: daftar kota & harga`;
  const description = `Daftar kota layanan Fazt Photo: ${cities.map((c) => c.name).join(", ")}. Pilih kotamu, lihat harga paket foto wisuda, keluarga & couple, lalu booking online.`;
  return { title, description, alternates: { canonical: "/kota" }, openGraph: { title, description, url: "/kota", type: "website", locale: "id_ID" } };
}

export default async function CitiesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q ?? "";
  const cities = await publicCities();
  // Kelompokkan per provinsi untuk daftar (kota tanpa provinsi → "Lainnya").
  const group = (list: typeof cities, by: (c: (typeof cities)[number]) => string) => {
    const g = new Map<string, typeof cities>();
    for (const c of list) g.set(by(c), [...(g.get(by(c)) ?? []), c]);
    return [...g.entries()].sort(([a], [b]) => (a === "Kota lainnya" ? 1 : b === "Kota lainnya" ? -1 : a.localeCompare(b)));
  };
  const sorted = group(cities.filter((c) => !c.overseas), (c) => c.province || "Kota lainnya");
  const abroad = group(cities.filter((c) => c.overseas), (c) => c.country);
  return (
    <div className="bg-background">
      <JsonLd
        data={[
          breadcrumbLd([{ name: "Fazt Photo", path: "/" }, { name: "Kota", path: "/kota" }]),
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "Kota layanan Fazt Photo",
            itemListElement: cities.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: `Fotografer ${c.name}`, url: abs(`/kota/${c.slug}`) })),
          },
        ]}
      />
      <SiteHeader />
      <section className="bg-paper">
        <div className="mx-auto max-w-6xl px-4 pt-12 pb-6">
          <p className="text-sm font-semibold tracking-widest text-primary uppercase">Kota layanan</p>
          <h1 className="mt-2 text-4xl md:text-5xl">Jasa fotografer {areaPhrase(cities)}</h1>
          <p className="mt-3 max-w-2xl text-muted-foreground">Klik titik di peta atau cari kotamu. Harga dan jadwal menyesuaikan kota.</p>
          <div className="mt-6">
            <IndonesiaMap cities={cities} />
          </div>
          <div className="mt-6">
            <CityPicker cities={cities} limit={60} tone="light" initialQuery={q} />
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl space-y-12 px-4 py-14" data-testid="city-directory">
        {[
          { title: "Kota di Indonesia", groups: sorted, id: "indonesia" },
          { title: "Luar negeri (overseas)", groups: abroad, id: "overseas" },
        ]
          .filter((sec) => sec.groups.length)
          .map((sec) => (
            <div key={sec.id} id={sec.id} className="scroll-mt-20">
              <h2 className="text-3xl">{sec.title}</h2>
              {sec.id === "overseas" && (
                <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Fotografer Fazt menemani liburanmu di luar negeri. Harga dalam USD, dibayar dalam Rupiah. Semua foto high-res di-tone Fazt style, dikirim dalam 7 hari kerja.</p>
              )}
              <div className="mt-6 gap-8 sm:columns-2 lg:columns-3">
                {sec.groups.map(([prov, list]) => (
                  <div key={prov} className="mb-8 break-inside-avoid">
                    <h3 className="font-sans text-sm font-bold tracking-wide text-muted-foreground uppercase">{prov}</h3>
                    <ul className="mt-2 divide-y rounded-2xl border">
                      {list.map((c) => (
                        <li key={c.slug}>
                          <Link href={`/kota/${c.slug}`} className="group flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50">
                            <span>
                              <span className="font-semibold">Fotografer {c.name}</span>
                              <span className="block text-xs text-muted-foreground">{c.fromLabel ? `mulai ${c.fromLabel}` : "segera hadir"}</span>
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
