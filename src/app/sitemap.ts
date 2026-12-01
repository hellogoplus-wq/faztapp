import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { abs } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [cities, lastPrice, lastFaq, lastPromo] = await Promise.all([
    // Hanya kota yang sudah punya paket (kota "segera hadir" di-noindex).
    db.city.findMany({ where: { active: true, prices: { some: { active: true } } }, select: { slug: true, updatedAt: true, heroKey: true } }),
    db.price.findFirst({ orderBy: { updatedAt: "desc" }, select: { updatedAt: true } }),
    db.faq.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    db.promo.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);
  const now = new Date();
  return [
    { url: abs("/"), lastModified: lastPrice?.updatedAt ?? now, changeFrequency: "weekly", priority: 1 },
    ...cities.flatMap((c) => [
      {
        url: abs(`/kota/${c.slug}`),
        lastModified: c.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.9,
        ...(c.heroKey ? { images: [abs(`/api/kota/${c.slug}/hero?v=${c.updatedAt.getTime()}`)] } : {}),
      },
      { url: abs(`/portfolio?kota=${c.slug}`), lastModified: now, changeFrequency: "weekly" as const, priority: 0.6 },
    ]),
    { url: abs("/kota"), lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: abs("/portfolio"), lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: abs("/promo"), lastModified: lastPromo?.createdAt ?? now, changeFrequency: "daily", priority: 0.6 },
    { url: abs("/syarat"), lastModified: now, changeFrequency: "yearly", priority: 0.2 },
    { url: abs("/privasi"), lastModified: now, changeFrequency: "yearly", priority: 0.2 },
    { url: abs("/syarat-fotografer"), lastModified: now, changeFrequency: "yearly", priority: 0.2 },
    { url: abs("/jadi-fotografer"), lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: abs("/faq"), lastModified: lastFaq?.createdAt ?? now, changeFrequency: "monthly", priority: 0.5 },
    { url: abs("/llms.txt"), lastModified: now, changeFrequency: "weekly", priority: 0.3 },
  ];
}
