import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { galleryAccess } from "@/lib/gallery";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: { token: string; id: string; variant: string } },
) {
  const access = await galleryAccess(params.token);
  if (!access) return new Response("Not found", { status: 404 });
  const photo = await db.photo.findFirst({ where: { id: params.id, galleryId: access.gallery.id } });
  if (!photo) return new Response("Not found", { status: 404 });

  const key =
    params.variant === "thumb" ? photo.thumbKey : params.variant === "web" ? photo.webKey : params.variant === "full" ? photo.originalKey : null;
  if (!key) return new Response("Not found", { status: 404 });

  let stream: Readable;
  try {
    stream = await storage().get(key);
  } catch {
    return new Response("File hilang", { status: 404 });
  }
  const headers: Record<string, string> = {
    "Content-Type": "image/jpeg",
    "Cache-Control": "private, max-age=86400",
  };
  if (new URL(req.url).searchParams.get("dl") === "1") {
    headers["Content-Disposition"] = `attachment; filename="${photo.filename.replace(/[^\w.\-]/g, "_")}"`;
  }
  return new Response(Readable.toWeb(stream) as ReadableStream, { headers });
}
