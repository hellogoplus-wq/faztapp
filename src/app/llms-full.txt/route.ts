import { llmsText } from "@/lib/agent-catalog";

export const dynamic = "force-dynamic";

// Versi lengkap: seluruh pricelist per kota, add-on, promo aktif, FAQ.
export async function GET() {
  return new Response(await llmsText(true), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
