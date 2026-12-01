import { ImageResponse } from "next/og";
import { ogCard, ogFonts } from "@/components/seo/og-card";
import { db } from "@/lib/db";
import { areaPhrase } from "@/lib/seo";

export const alt = "Fazt Photo – Foto Sekarang, Besok Jadi!";
export const dynamic = "force-dynamic";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function TwitterImage() {
  const cities = await db.city.findMany({ where: { active: true }, select: { name: true } }).catch(() => []);
  return new ImageResponse(
    await ogCard({ title: "Foto Sekarang, Besok Jadi!", subtitle: `Jasa fotografer ${areaPhrase(cities)} · wisuda, keluarga, couple`, badge: "Booking online" }),
    { ...size, fonts: await ogFonts() },
  );
}
