import { ImageResponse } from "next/og";
import { ogCard, ogFonts } from "@/components/seo/og-card";

export const alt = "Fazt Photo · Fotografer Manado, galeri siap 24 jam";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function TwitterImage() {
  return new ImageResponse(await ogCard({ title: "Foto wisuda, keluarga & couple", subtitle: "Harga jelas · DP mudah · foto di-tone Fazt style", badge: "Booking online" }), { ...size, fonts: await ogFonts() });
}
