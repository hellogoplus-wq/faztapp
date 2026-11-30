import sharp from "sharp";
import { db } from "@/lib/db";
import { currentUser, userCan } from "@/lib/auth";
import { tonePhoto } from "@/lib/lut";
import { lutOf } from "@/lib/presets";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Coba preset di foto sendiri (tidak disimpan). Dikecilkan ke 1600 px supaya cepat.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u || !userCan(u, "gallery.manage")) return Response.json({ error: "Tidak punya akses" }, { status: 403 });
  const p = await db.colorPreset.findUnique({ where: { id: (await ctx.params).id } });
  if (!p) return Response.json({ error: "Preset tidak ditemukan" }, { status: 404 });
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File) || file.size > 60 * 1024 * 1024) return Response.json({ error: "Pilih foto (maks. 60 MB)" }, { status: 400 });
  try {
    const small = await sharp(Buffer.from(await file.arrayBuffer())).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 92 }).toBuffer();
    const strength = Number(new URL(req.url).searchParams.get("strength") ?? p.strength);
    const after = await tonePhoto(small, { lut: await lutOf(p), strength: Number.isFinite(strength) ? strength : p.strength, autoExposure: p.autoExposure }, 88);
    return new Response(new Uint8Array(after), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "File bukan gambar yang valid" }, { status: 400 });
  }
}
