import { db } from "@/lib/db";
import { finishSession, liveState } from "@/lib/session";

export const dynamic = "force-dynamic";

// Klien memilih "Selesai" setelah waktu sesi habis.
export async function POST(_: Request, ctx: { params: Promise<{ code: string }> }) {
  const params = await ctx.params;
  const b = await db.booking.findUnique({ where: { code: params.code }, select: { id: true } });
  if (!b) return Response.json({ error: "Booking tidak ditemukan" }, { status: 404 });
  try {
    await finishSession(b.id, "CLIENT");
    return Response.json(await liveState(params.code));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 409 });
  }
}
