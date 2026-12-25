import { db } from "@/lib/db";
import { galleryAccess } from "@/lib/gallery";
import { serveLockedPhoto, servePhoto } from "@/lib/photo-response";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ token: string; id: string; variant: string }> }) {
  const { token, id, variant } = await ctx.params;
  const access = await galleryAccess(token);
  if (!access) return new Response("Not found", { status: 404 });
  const photo = await db.photo.findFirst({ where: { id, galleryId: access.gallery.id } });
  if (!photo) return new Response("Not found", { status: 404 });
  const dl = new URL(req.url).searchParams.get("dl") === "1";
  if (access.locked) {
    if (dl) return Response.json({ error: "Lunasi tagihan untuk download foto." }, { status: 402 });
    return serveLockedPhoto(photo, variant);
  }
  // Sudah lunas: jangan pakai cache pratinjau lama di browser.
  return servePhoto(photo, variant, dl, "private, max-age=86400");
}
