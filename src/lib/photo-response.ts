import "server-only";
import { Readable } from "node:stream";
import type { Photo } from "@prisma/client";
import { storage } from "./storage";
import { watermark } from "./watermark";

/** Galeri belum lunas: thumb/web diberi watermark, full & download ditolak (402). */
export async function serveLockedPhoto(photo: Photo, variant: string) {
  const key = variant === "thumb" ? photo.thumbKey : variant === "web" ? photo.webKey : null;
  if (!key) return Response.json({ error: "Lunasi tagihan untuk download foto resolusi penuh." }, { status: 402 });
  try {
    const chunks: Buffer[] = [];
    for await (const c of await storage().get(key)) chunks.push(Buffer.from(c));
    const out = await watermark(Buffer.concat(chunks), variant === "thumb" ? 600 : 1600);
    return new Response(new Uint8Array(out), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Fazt-Preview": "1" },
    });
  } catch {
    return new Response("File hilang", { status: 404 });
  }
}

/** Kirim satu varian foto dari storage (thumb / web / full). */
export async function servePhoto(photo: Photo, variant: string, download: boolean, cache = "private, max-age=86400") {
  const key =
    variant === "thumb" ? photo.thumbKey : variant === "web" ? photo.webKey : variant === "full" ? photo.originalKey : null;
  if (!key) return new Response("Not found", { status: 404 });
  let stream: Readable;
  try {
    stream = await storage().get(key);
  } catch {
    return new Response("File hilang", { status: 404 });
  }
  const headers: Record<string, string> = { "Content-Type": "image/jpeg", "Cache-Control": cache };
  if (download) headers["Content-Disposition"] = `attachment; filename="${photo.filename.replace(/[^\w.\-]/g, "_")}"`;
  return new Response(Readable.toWeb(stream) as ReadableStream, { headers });
}
