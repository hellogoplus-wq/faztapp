import { db } from "@/lib/db";
import { servePhoto } from "@/lib/photo-response";
import { isPublicClientPhoto } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

// Foto klien untuk portfolio publik: hanya bila klien mengizinkan & galeri terbit (lihat lib/portfolio).
export async function GET(_: Request, ctx: { params: Promise<{ id: string; variant: string }> }) {
  const { id, variant } = await ctx.params;
  if (variant === "full" || !(await isPublicClientPhoto(id))) return new Response("Not found", { status: 404 });
  const photo = await db.photo.findUniqueOrThrow({ where: { id } });
  return servePhoto(photo, variant, false, "public, max-age=600");
}
