import { z } from "zod";
import { db } from "@/lib/db";
import { galleryAccess } from "@/lib/gallery";

export const dynamic = "force-dynamic";

const body = z.object({ loved: z.boolean().optional(), selected: z.boolean().optional() });

// Love / pilih foto.
export async function PATCH(req: Request, ctx: { params: Promise<{ token: string; id: string }> }) {
  const params = await ctx.params;
  const access = await galleryAccess(params.token);
  if (!access) return Response.json({ error: "Galeri tidak ditemukan" }, { status: 404 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Data tidak valid" }, { status: 400 });

  const photo = await db.photo.findFirst({ where: { id: params.id, galleryId: access.gallery.id } });
  if (!photo) return Response.json({ error: "Foto tidak ditemukan" }, { status: 404 });

  if (parsed.data.selected === true && !photo.selected) {
    const quota = access.booking.package.selectionQuota;
    if (quota) {
      const count = await db.photo.count({ where: { galleryId: access.gallery.id, selected: true } });
      if (count >= quota) {
        return Response.json({ error: `Kuota pilihan paket ini ${quota} foto` }, { status: 409 });
      }
    }
  }
  const updated = await db.photo.update({
    where: { id: photo.id },
    data: parsed.data,
    select: { id: true, loved: true, selected: true },
  });
  return Response.json(updated);
}
