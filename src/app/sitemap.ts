import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { abs } from "@/lib/seo";
import { LOCALES, languageAlternates, lp } from "@/i18n/config";

/** Halaman yang sudah diterjemahkan: satu entri per bahasa + tautan hreflang antarbahasa. */
const multi = (path: string, base: { lastModified: Date; changeFrequency: "weekly" | "daily" | "monthly" | "yearly"; priority: number; images?: string[] }) => {
  const languages = Object.fromEntries(Object.entries(languageAlternates(path)).filter(([k]) => k !== "x-default").map(([k, v]) => [k, abs(v)]));
  return LOCALES.map((l) => ({ url: abs(lp(l, path)), ...base, priority: l === "id" ? base.priority : Math.max(0.1, base.priority - 0.1), alternates: { languages } }));
};

export const dynamic = "force-dynamic";
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [cities, lastPrice, lastFaq, lastPromo, albums] = await Promise.all([
    // Hanya kota yang sudah punya paket (kota "segera hadir" di-noindex).
    db.city.findMany({ where: { active: true, prices: { some: { active: true } } }, select: { slug: true, updatedAt: true, heroKey: true } }),
    db.price.findFirst({ orderBy: { updatedAt: "desc" }, select: { updatedAt: true } }),
    db.faq.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    db.promo.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    db.portfolioAlbum.findMany({ where: { active: true, internal: false, items: { some: { active: true } } }, select: { slug: true, updatedAt: true } }),
  ]);
  const now = new Date();
  return [
    ...multi("/", { lastModified: lastPrice?.updatedAt ?? now, changeFrequency: "weekly", priority: 1 }),
    ...cities.flatMap((c) => [
      ...multi(`/kota/${c.slug}`, {
        lastModified: c.updatedAt,
        changeFrequency: "weekly",
        priority: 0.9,
        ...(c.heroKey ? { images: [abs(`/api/kota/${c.slug}/hero?v=${c.updatedAt.getTime()}`)] } : {}),
      }),
      ...multi(`/portfolio?kota=${c.slug}`, { lastModified: now, changeFrequency: "weekly", priority: 0.6 }),
    ]),
    ...multi("/kota", { lastModified: now, changeFrequency: "weekly", priority: 0.8 }),
    ...multi("/portfolio", { lastModified: now, changeFrequency: "weekly", priority: 0.7 }),
    ...albums.flatMap((a) => multi(`/portfolio/album/${a.slug}`, { lastModified: a.updatedAt, changeFrequency: "monthly", priority: 0.6 })),
    ...multi("/promo", { lastModified: lastPromo?.createdAt ?? now, changeFrequency: "daily", priority: 0.6 }),
    ...multi("/syarat", { lastModified: now, changeFrequency: "yearly", priority: 0.2 }),
    ...multi("/privasi", { lastModified: now, changeFrequency: "yearly", priority: 0.2 }),
    { url: abs("/syarat-fotografer"), lastModified: now, changeFrequency: "yearly", priority: 0.2 },
    { url: abs("/jadi-fotografer"), lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    ...multi("/faq", { lastModified: lastFaq?.createdAt ?? now, changeFrequency: "monthly", priority: 0.5 }),
    { url: abs("/llms.txt"), lastModified: now, changeFrequency: "weekly", priority: 0.3 },
  ];
}
