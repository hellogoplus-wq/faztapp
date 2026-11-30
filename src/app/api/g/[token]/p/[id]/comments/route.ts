import { z } from "zod";
import { db } from "@/lib/db";
import { galleryAccess } from "@/lib/gallery";

export const dynamic = "force-dynamic";

const body = z.object({ body: z.string().trim().min(1).max(1000) });

export async function POST(req: Request, ctx: { params: Promise<{ token: string; id: string }> }) {
  const params = await ctx.params;
  const access = await galleryAccess(params.token);
  if (!access) return Response.json({ error: "Galeri tidak ditemukan" }, { status: 404 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Komentar kosong atau terlalu panjang" }, { status: 400 });

  const photo = await db.photo.findFirst({ where: { id: params.id, galleryId: access.gallery.id } });
  if (!photo) return Response.json({ error: "Foto tidak ditemukan" }, { status: 404 });

  const staff = access.isStaff && access.user;
  const comment = await db.comment.create({
    data: {
      photoId: photo.id,
      author: staff ? "STAFF" : "CLIENT",
      authorName: staff ? `${access.user!.name} (Fazt)` : access.booking.client.name,
      body: parsed.data.body,
    },
  });
  return Response.json(comment, { status: 201 });
}
