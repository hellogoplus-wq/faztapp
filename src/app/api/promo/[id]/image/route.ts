import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const p = await db.promo.findUnique({ where: { id }, select: { imageKey: true } });
  if (!p?.imageKey) return new Response("Not found", { status: 404 });
  try {
    const s = await storage().get(p.imageKey);
    return new Response(Readable.toWeb(s) as ReadableStream, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=3600" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
