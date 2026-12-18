import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { storage } from "@/lib/storage";
import { canDownloadAlbum, canViewAlbum } from "@/lib/album";

export const dynamic = "force-dynamic";

// Foto portfolio yang diupload manual oleh tim. Varian "full" = file asli album, hanya setelah password album benar.
export async function GET(_: Request, ctx: { params: Promise<{ id: string; variant: string }> }) {
  const { id, variant } = await ctx.params;
  const item = await db.portfolioItem.findFirst({ where: { id, active: true }, include: { album: { select: { id: true, slug: true, downloadHash: true, viewHash: true } } } });
  if (!item) return new Response("Not found", { status: 404 });
  const locked = !!item.album?.viewHash;
  if (locked && !(await canViewAlbum(item.album!))) return new Response("Butuh password album", { status: 401 });
  if (variant === "full") {
    if (!item.album || !item.origKey) return new Response("Not found", { status: 404 });
    if (!(await canDownloadAlbum(item.album))) return new Response("Butuh password album", { status: 401 });
  }
  const key = variant === "thumb" ? item.thumbKey : variant === "web" ? item.webKey : variant === "full" ? item.origKey : null;
  if (!key) return new Response("Not found", { status: 404 });
  try {
    const stream = await storage().get(key);
    const headers: Record<string, string> =
      variant === "full"
        ? {
            "Content-Type": key.endsWith(".png") ? "image/png" : key.endsWith(".webp") ? "image/webp" : "image/jpeg",
            "Cache-Control": "private, no-store",
            "Content-Disposition": `attachment; filename="${(item.filename ?? `${item.album!.slug}-${item.id}.jpg`).replace(/[^\w.\-]/g, "_")}"`,
          }
        : { "Content-Type": "image/jpeg", "Cache-Control": locked ? "private, no-store" : "public, max-age=3600" };
    return new Response(Readable.toWeb(stream) as ReadableStream, { headers });
  } catch {
    return new Response("File hilang", { status: 404 });
  }
}
