import { llmsText } from "@/lib/agent-catalog";

export const revalidate = 3600;
export const dynamic = "force-dynamic";

// Ringkasan situs untuk AI agent (standar llmstxt.org).
export async function GET() {
  return new Response(await llmsText(false), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
