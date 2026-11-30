import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await currentUser())) return new Response("Belum login", { status: 401 });
  const p = await db.colorPreset.findUnique({ where: { id: (await ctx.params).id } });
  if (!p?.previewKey) return new Response("Tidak ada", { status: 404 });
  try {
    const s = await storage().get(p.previewKey);
    return new Response(Readable.toWeb(s as Readable) as ReadableStream, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=60" } });
  } catch {
    return new Response("File hilang", { status: 404 });
  }
}
