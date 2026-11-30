import { z } from "zod";
import { extendSession, liveState } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const params = await ctx.params;
  const parsed = z.object({ addOnId: z.string().min(1) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Pilih opsi tambah waktu" }, { status: 400 });
  try {
    await extendSession(params.code, parsed.data.addOnId);
    return Response.json(await liveState(params.code));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 409 });
  }
}
