import sharp from "sharp";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

// Upload foto profil tim (fotografer) yang sedang login.
export async function POST(req: Request) {
  const me = await currentUser();
  if (!me) return Response.json({ error: "Belum login" }, { status: 401 });
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "File tidak ada" }, { status: 400 });
  if (file.size > 15 * 1024 * 1024) return Response.json({ error: "Maksimal 15 MB" }, { status: 413 });
  let img: Buffer;
  try {
    img = await sharp(Buffer.from(await file.arrayBuffer())).rotate().resize(400, 400, { fit: "cover" }).jpeg({ quality: 82 }).toBuffer();
  } catch {
    return Response.json({ error: "File bukan gambar yang valid" }, { status: 400 });
  }
  const key = `avatars/staff-${me.id}-${Date.now()}.jpg`;
  await storage().put(key, img, "image/jpeg");
  const old = await db.user.findUnique({ where: { id: me.id }, select: { avatarKey: true } });
  await db.user.update({ where: { id: me.id }, data: { avatarKey: key } });
  if (old?.avatarKey) await storage().remove(old.avatarKey).catch(() => {});
  return Response.json({ ok: true });
}
