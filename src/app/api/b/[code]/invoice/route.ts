import { invoicePdf } from "@/lib/invoice-pdf";

export const dynamic = "force-dynamic";

// Invoice PDF. Akses sama dengan halaman booking (kode booking = link rahasia invoice).
export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const pdf = await invoicePdf(code);
  if (!pdf) return new Response("Not found", { status: 404 });
  const inline = new URL(req.url).searchParams.has("lihat");
  return new Response(new Uint8Array(pdf.buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${pdf.filename}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
