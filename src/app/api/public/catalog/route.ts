import { publicCatalog } from "@/lib/agent-catalog";

export const dynamic = "force-dynamic";

// Data publik machine-readable (AI agent, integrasi partner, feed iklan). Tanpa data pribadi.
export async function GET() {
  return Response.json(await publicCatalog(), {
    headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=600" },
  });
}
