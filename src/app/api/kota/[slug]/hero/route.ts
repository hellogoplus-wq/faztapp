import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

// Foto hero publik halaman kota. URL memakai ?v=<waktu update> sehingga aman di-cache lama.
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const c = await db.city.findUnique({ where: { slug }, select: { heroKey: true, active: true } });
  if (!c?.heroKey || !c.active) return new Response("Not found", { status: 404 });
  try {
    const s = await storage().get(c.heroKey);
    return new Response(Readable.toWeb(s as Readable) as ReadableStream, {
      headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
