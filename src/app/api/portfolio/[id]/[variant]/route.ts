import { db } from "@/lib/db";
import { servePhoto } from "@/lib/photo-response";

export const dynamic = "force-dynamic";

// Foto portfolio publik: hanya yang dipilih tim, galerinya sudah terbit, DAN klien mengizinkan.
export async function GET(_: Request, ctx: { params: Promise<{ id: string; variant: string }> }) {
  const { id, variant } = await ctx.params;
  if (variant === "full") return new Response("Not found", { status: 404 });
  const photo = await db.photo.findFirst({
    where: {
      id,
      portfolio: true,
      gallery: { booking: { portfolioConsent: true, status: { in: ["PUBLISHED", "COMPLETED"] } } },
    },
  });
  if (!photo) return new Response("Not found", { status: 404 });
  return servePhoto(photo, variant, false, "public, max-age=3600");
}
