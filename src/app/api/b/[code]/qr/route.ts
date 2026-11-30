import QRCode from "qrcode";
import { db } from "@/lib/db";
import { checkinOpen, QR_TTL_SECONDS } from "@/lib/checkin";
import { checkinUrl, newCheckinToken } from "@/lib/session";

export const dynamic = "force-dynamic";

// QR check-in untuk klien. Berganti tiap 60 detik; hanya aktif setelah DP terkonfirmasi.
export async function GET(_: Request, ctx: { params: Promise<{ code: string }> }) {
  const params = await ctx.params;
  const b = await db.booking.findUnique({ where: { code: params.code } });
  if (!b) return Response.json({ error: "Booking tidak ditemukan" }, { status: 404 });
  if (b.status !== "CONFIRMED" || b.checkedInAt) return Response.json({ error: "QR tidak aktif" }, { status: 409 });
  if (!checkinOpen(b.startAt, b.endAt, Date.now())) {
    return Response.json({ error: "QR aktif mulai 2 jam sebelum jadwal sesi" }, { status: 409 });
  }
  const url = checkinUrl(newCheckinToken(b.id));
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0200A9", light: "#FFFFFF" } });
  return Response.json(
    { svg, url, ttl: QR_TTL_SECONDS, expiresAt: new Date(Date.now() + QR_TTL_SECONDS * 1000).toISOString() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
