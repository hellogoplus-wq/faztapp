import { liveState } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(_: Request, ctx: { params: Promise<{ code: string }> }) {
  const params = await ctx.params;
  const s = await liveState(params.code);
  if (!s) return Response.json({ error: "Booking tidak ditemukan" }, { status: 404 });
  return Response.json(s, { headers: { "Cache-Control": "no-store" } });
}
