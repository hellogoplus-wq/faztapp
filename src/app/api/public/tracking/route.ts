import { getSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";

// ID pixel/analytics (bukan rahasia; memang tampil di browser). Token server-side ada di env, tidak di sini.
export async function GET() {
  const m = await getSetting("marketing");
  return Response.json(m, { headers: { "Cache-Control": "public, max-age=300" } });
}
