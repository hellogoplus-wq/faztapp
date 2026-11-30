import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

// Foto portfolio yang diupload manual oleh tim.
export async function GET(_: Request, ctx: { params: Promise<{ id: string; variant: string }> }) {
  const { id, variant } = await ctx.params;
  const item = await db.portfolioItem.findFirst({ where: { id, active: true } });
  const key = item ? (variant === "thumb" ? item.thumbKey : variant === "web" ? item.webKey : null) : null;
  if (!key) return new Response("Not found", { status: 404 });
  try {
    const stream = await storage().get(key);
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=3600" },
    });
  } catch {
    return new Response("File hilang", { status: 404 });
  }
}
