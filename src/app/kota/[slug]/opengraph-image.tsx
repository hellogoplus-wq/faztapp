import { ImageResponse } from "next/og";
import { db } from "@/lib/db";
import { cityCatalog } from "@/lib/catalog";
import { rupiah } from "@/lib/pricing";
import { ogCard, ogFonts } from "@/components/seo/og-card";

export const alt = "Fazt Photo: fotografer di kota ini";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const city = await db.city.findUnique({ where: { slug } });
  const prices = city ? (await cityCatalog(city.id)).flatMap((s) => s.packages.map((p) => p.price)) : [];
  // Foto hero kota sebagai latar preview link (bila ada).
  let bg: string | undefined;
  if (city?.heroKey) {
    try {
      const { storage } = await import("@/lib/storage");
      const sharp = (await import("sharp")).default;
      const chunks: Buffer[] = [];
      for await (const c of await storage().get(city.heroKey)) chunks.push(Buffer.from(c as Buffer));
      bg = `data:image/jpeg;base64,${(await sharp(Buffer.concat(chunks)).resize(1200, 630, { fit: "cover" }).jpeg({ quality: 78 }).toBuffer()).toString("base64")}`;
    } catch {}
  }
  return new ImageResponse(
    await ogCard({
      title: `Fotografer ${city?.name ?? "Fazt"}`,
      bg,
      subtitle: "Wisuda · keluarga · couple · personal · event",
      badge: prices.length ? `mulai ${rupiah(Math.min(...prices))}` : undefined,
    }),
    { ...size, fonts: await ogFonts() },
  );
}
