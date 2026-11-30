import "server-only";
import { Readable } from "node:stream";
import type { Photo } from "@prisma/client";
import { storage } from "./storage";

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
