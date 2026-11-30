import { currentUser, userCan } from "@/lib/auth";
import { haldIdentity } from "@/lib/lut";

export const dynamic = "force-dynamic";

// Gambar HALD identitas untuk dibuka di Lightroom lalu diberi preset Fazt.
export async function GET() {
  const u = await currentUser();
  if (!u || !userCan(u, "gallery.publish")) return new Response("Tidak punya akses", { status: 403 });
  return new Response(new Uint8Array(await haldIdentity(8)), {
    headers: { "Content-Type": "image/png", "Content-Disposition": 'attachment; filename="fazt-hald-512.png"', "Cache-Control": "private, max-age=3600" },
  });
}
