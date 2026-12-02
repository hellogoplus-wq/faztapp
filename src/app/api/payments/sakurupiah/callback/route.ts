import { db } from "@/lib/db";
import { verifyCallback } from "@/lib/sakurupiah";
import { applyGatewayStatus } from "@/lib/online-pay";

export const dynamic = "force-dynamic";

const reply = (success: boolean, message: string, status = 200) => Response.json({ success, message }, { status });

// Callback Sakurupiah: POST JSON + header X-Callback-Signature (HMAC-SHA256 body mentah, kunci = API key).
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyCallback(raw, req.headers.get("x-callback-signature"))) return reply(false, "Invalid signature", 401);
  const event = req.headers.get("x-callback-event");
  if (event && event !== "payment_status") return reply(false, `Unrecognized callback event: ${event}`, 400);
  let data: { trx_id?: string; merchant_ref?: string; status?: string; status_kode?: number | string };
  try {
    data = JSON.parse(raw);
  } catch {
    return reply(false, "Invalid data send by payment gateway", 400);
  }
  const op = await db.onlinePayment.findFirst({
    where: { OR: [...(data.merchant_ref ? [{ merchantRef: data.merchant_ref }] : []), ...(data.trx_id ? [{ trxId: data.trx_id }] : [])] },
  });
  if (!op) return reply(false, "Transaksi tidak ditemukan", 404);
  if (data.trx_id && op.trxId && data.trx_id !== op.trxId) return reply(false, "trx_id tidak cocok", 400);
  const status = String(data.status ?? (data.status_kode == 1 ? "berhasil" : data.status_kode == 2 ? "expired" : "pending"));
  const result = await applyGatewayStatus(op, status);
  return reply(true, `Payment status ${result === "PAID" ? "berhasil" : result === "EXPIRED" ? "expired" : "pending"}`);
}
