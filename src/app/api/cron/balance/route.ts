import { createHmac, timingSafeEqual } from "node:crypto";
import { runBalanceReminders } from "@/lib/balance";

export const dynamic = "force-dynamic";

/** Kunci cron: CRON_SECRET bila diisi, jika tidak diturunkan dari SESSION_SECRET (dipakai penjadwal internal). */
function cronKey() {
  if (process.env.CRON_SECRET) return process.env.CRON_SECRET;
  const s = process.env.SESSION_SECRET;
  return s ? createHmac("sha256", s).update("fazt-cron").digest("hex") : null;
}

// Tagihan pelunasan otomatis H-N. Dipanggil tiap 30 menit oleh penjadwal internal (instrumentation) atau cron luar.
export async function POST(req: Request) {
  const key = cronKey();
  const got = req.headers.get("x-cron-key") ?? "";
  if (!key || got.length !== key.length || !timingSafeEqual(Buffer.from(got), Buffer.from(key))) return new Response("Forbidden", { status: 403 });
  const r = await runBalanceReminders();
  return Response.json(r);
}
