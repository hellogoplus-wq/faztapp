import { ImageResponse } from "next/og";
import { ogCard, ogFonts } from "@/components/seo/og-card";

export const alt = "Jadi Fotografer Fazt: dapatkan extra income dari foto";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    await ogCard({
      title: "Dapatkan extra income dari foto",
      subtitle: "Gabung jadi fotografer Fazt · jadwal atur sendiri",
      badge: "Lowongan fotografer",
      footer: "Klien dari Fazt · tarik pendapatan kapan saja · 100% bisa ditracking",
    }),
    { ...size, fonts: await ogFonts() },
  );
}
