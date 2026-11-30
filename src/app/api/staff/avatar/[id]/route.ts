import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

// Foto profil anggota tim (hanya untuk tim yang login).
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!(await currentUser())) return new Response("Belum login", { status: 401 });
  const u = await db.user.findUnique({ where: { id }, select: { avatarKey: true } });
  if (!u?.avatarKey) return new Response("Not found", { status: 404 });
  try {
    const s = await storage().get(u.avatarKey);
    return new Response(Readable.toWeb(s as Readable) as ReadableStream, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=300" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
