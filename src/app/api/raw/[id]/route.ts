import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { currentUser, userCan } from "@/lib/auth";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

// Download file mentah: hanya tim yang bisa mengelola galeri / melihat booking di kota itu.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await currentUser();
  if (!user) return new Response("Belum login", { status: 401 });
  const raw = await db.rawFile.findUnique({ where: { id }, include: { booking: { select: { cityId: true } } } });
  if (!raw) return new Response("Tidak ditemukan", { status: 404 });
  if (!userCan(user, "gallery.manage", raw.booking.cityId) && !userCan(user, "bookings.view", raw.booking.cityId)) {
    return new Response("Tidak punya akses", { status: 403 });
  }
  try {
    const stream = await storage().get(raw.key);
    return new Response(Readable.toWeb(stream as Readable) as ReadableStream, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(raw.bytes),
        "Content-Disposition": `attachment; filename="${raw.filename.replace(/"/g, "")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response("File hilang dari storage", { status: 404 });
  }
}
