import { Readable } from "node:stream";
import sharp from "sharp";
import { db } from "@/lib/db";
import { currentClient } from "@/lib/client-auth";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

// Avatar klien yang sedang login.
export async function GET() {
  const me = await currentClient();
  const c = me ? await db.client.findUnique({ where: { id: me.id }, select: { avatarKey: true } }) : null;
  if (!c?.avatarKey) return new Response("Not found", { status: 404 });
  try {
    const s = await storage().get(c.avatarKey);
    return new Response(Readable.toWeb(s) as ReadableStream, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=300" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

export async function POST(req: Request) {
  const me = await currentClient();
  if (!me) return Response.json({ error: "Masuk dulu" }, { status: 401 });
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "File tidak ada" }, { status: 400 });
  if (file.size > 15 * 1024 * 1024) return Response.json({ error: "Maksimal 15 MB" }, { status: 413 });
  let img: Buffer;
  try {
    img = await sharp(Buffer.from(await file.arrayBuffer())).rotate().resize(320, 320, { fit: "cover" }).jpeg({ quality: 82 }).toBuffer();
  } catch {
    return Response.json({ error: "File bukan gambar yang valid" }, { status: 400 });
  }
  const key = `avatars/${me.id}-${Date.now()}.jpg`;
  await storage().put(key, img, "image/jpeg");
  const old = await db.client.findUnique({ where: { id: me.id }, select: { avatarKey: true } });
  await db.client.update({ where: { id: me.id }, data: { avatarKey: key } });
  if (old?.avatarKey) await storage().remove(old.avatarKey).catch(() => {});
  return Response.json({ ok: true });
}
