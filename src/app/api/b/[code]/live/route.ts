import { liveState } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: { code: string } }) {
  const s = await liveState(params.code);
  if (!s) return Response.json({ error: "Booking tidak ditemukan" }, { status: 404 });
  return Response.json(s, { headers: { "Cache-Control": "no-store" } });
}
