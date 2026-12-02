import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// Payment gateway Sakurupiah (QRIS, Virtual Account, e-wallet, retail).
// Dokumentasi: https://sakurupiah.id/developers/api-dokumentasi
// Environment: SAKURUPIAH_API_ID, SAKURUPIAH_API_KEY, opsional SAKURUPIAH_MODE=sandbox|production.

export type Channel = {
  code: string;
  name: string;
  min: number;
  max: number;
  fee: number; // persen atau nominal (lihat feeType)
  feeType: "Percent" | "Nominal";
  extraFee: number;
  type: "DIRECT" | "REDIRECT";
  logo: string | null;
  active: boolean;
  expiredHours: number | null;
  guide: string | null;
};

export type Invoice = {
  trxId: string;
  method: string;
  methodName: string;
  total: number;
  fee: number;
  status: string;
  expiresAt: Date | null;
  payNo: string | null;
  qr: string | null;
  checkoutUrl: string | null;
};

export const sakurupiahConfigured = () => !!(process.env.SAKURUPIAH_API_ID && process.env.SAKURUPIAH_API_KEY);
const apiId = () => process.env.SAKURUPIAH_API_ID?.trim() ?? "";
const apiKey = () => process.env.SAKURUPIAH_API_KEY?.trim() ?? "";

export function sakurupiahMode(): "sandbox" | "production" {
  const m = process.env.SAKURUPIAH_MODE?.toLowerCase();
  if (m === "sandbox" || m === "production") return m;
  return apiId().toUpperCase().startsWith("SANBOX") ? "sandbox" : "production";
}

function baseUrl() {
  if (process.env.SAKURUPIAH_BASE_URL) return process.env.SAKURUPIAH_BASE_URL.replace(/\/+$/, ""); // untuk uji (server tiruan)
  return sakurupiahMode() === "sandbox" ? "https://sakurupiah.id/api-sanbox" : "https://sakurupiah.id/api";
}

/** Signature invoice baru: HMAC-SHA256(api_id + method + merchant_ref + amount, api_key). */
export function invoiceSignature(method: string, merchantRef: string, amount: number, id = apiId(), key = apiKey()) {
  return createHmac("sha256", key).update(`${id}${method}${merchantRef}${amount}`).digest("hex");
}

/** Validasi callback: X-Callback-Signature = HMAC-SHA256(body JSON mentah, api_key). */
export function verifyCallback(rawBody: string, signature: string | null, key = apiKey()) {
  if (!signature || !key) return false;
  const expected = createHmac("sha256", key).update(rawBody).digest("hex");
  const a = Buffer.from(expected), b = Buffer.from(signature.trim().toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}

export class SakurupiahError extends Error {}

async function call<T = unknown>(path: string, fields: Record<string, string | number | (string | number)[]>): Promise<T> {
  if (!sakurupiahConfigured()) throw new SakurupiahError("Pembayaran online belum diatur (SAKURUPIAH_API_ID / SAKURUPIAH_API_KEY).");
  const body = new URLSearchParams();
  body.set("api_id", apiId());
  for (const [k, v] of Object.entries(fields)) {
    if (Array.isArray(v)) v.forEach((x) => body.append(`${k}[]`, String(x)));
    else body.set(k, String(v));
  }
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}/${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey()}`, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body,
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
  } catch (e) {
    throw new SakurupiahError(`Tidak bisa terhubung ke Sakurupiah: ${(e as Error).message}`);
  }
  const text = await res.text();
  let json: { status?: string | number; message?: string; data?: unknown } & Record<string, unknown>;
  try {
    json = JSON.parse(text);
  } catch {
    throw new SakurupiahError(`Respon Sakurupiah tidak valid (HTTP ${res.status}): ${text.slice(0, 160)}`);
  }
  if (String(json.status) !== "200") throw new SakurupiahError(`Sakurupiah: ${json.message ?? `status ${json.status}`}`);
  return json as T;
}

const n = (v: unknown) => (v == null || v === "" ? 0 : Number(String(v).replace(/[^0-9.]/g, "")) || 0);

let channelCache: { at: number; list: Channel[] } | null = null;
/** Daftar channel pembayaran (cache 10 menit). */
export async function listChannels(force = false): Promise<Channel[]> {
  if (!force && channelCache && Date.now() - channelCache.at < 10 * 60_000) return channelCache.list;
  type Raw = { kode: string; nama: string; minimal: string; maksimal: string; biaya: string; percent: string; tipe: string; logo?: string; status: string; addition?: { tambahan_biaya?: string; default_expired?: string }; guide?: { payment_guide?: string } };
  const r = await call<{ data: Raw[] }>("list-payment.php", { method: "list" });
  const list = (r.data ?? []).map((c) => ({
    code: c.kode,
    name: c.nama,
    min: n(c.minimal),
    max: n(c.maksimal),
    fee: n(c.biaya),
    feeType: (c.percent === "Percent" ? "Percent" : "Nominal") as Channel["feeType"],
    extraFee: n(c.addition?.tambahan_biaya),
    type: (c.tipe === "REDIRECT" ? "REDIRECT" : "DIRECT") as Channel["type"],
    logo: c.logo ?? null,
    active: c.status?.toLowerCase() === "aktif",
    expiredHours: c.addition?.default_expired ? n(c.addition.default_expired) : null,
    guide: c.guide?.payment_guide?.trim() || null,
  }));
  channelCache = { at: Date.now(), list };
  return list;
}

/** Perkiraan biaya channel (untuk ditampilkan ke klien bila biaya ditanggung klien). */
export function channelFee(c: Pick<Channel, "fee" | "feeType" | "extraFee">, amount: number) {
  return Math.ceil(c.feeType === "Percent" ? (amount * c.fee) / 100 + c.extraFee : c.fee + c.extraFee);
}

export async function createInvoice(p: {
  method: string;
  merchantRef: string;
  amount: number;
  name: string;
  email?: string | null;
  phone: string;
  items: { name: string; qty: number; price: number; note?: string }[];
  callbackUrl: string;
  returnUrl: string;
  expiredHours?: number;
  customerPaysFee?: boolean;
}): Promise<Invoice> {
  type Raw = { via: string; payment_kode: string; trx_id: string; total: number; fee: number; expired?: string; payment_status: string; qr?: string; payment_no?: string | number; checkout_url?: string };
  const r = await call<{ data: Raw[] | Raw }>("create.php", {
    method: p.method,
    name: p.name.slice(0, 60),
    ...(p.email ? { email: p.email } : {}),
    phone: p.phone.replace(/[^0-9]/g, ""),
    amount: p.amount,
    merchant_fee: p.customerPaysFee ? 2 : 1,
    merchant_ref: p.merchantRef,
    ...(p.expiredHours ? { expired: p.expiredHours } : {}),
    produk: p.items.map((i) => i.name.slice(0, 80)),
    qty: p.items.map((i) => i.qty),
    harga: p.items.map((i) => i.price),
    size: p.items.map(() => "-"),
    note: p.items.map((i) => (i.note ?? "-").slice(0, 80)),
    callback_url: p.callbackUrl,
    return_url: p.returnUrl,
    signature: invoiceSignature(p.method, p.merchantRef, p.amount),
  });
  const d = Array.isArray(r.data) ? r.data[0] : r.data;
  if (!d?.trx_id) throw new SakurupiahError("Sakurupiah tidak mengembalikan nomor transaksi.");
  // Log bentuk data (tanpa data rahasia) untuk diagnosa format QR / nomor bayar per channel.
  console.info("[sakurupiah] invoice", d.payment_kode, {
    qr: d.qr ? `${String(d.qr).slice(0, 24)}… (${String(d.qr).length} karakter)` : null,
    payment_no: d.payment_no ? `${String(d.payment_no).slice(0, 4)}…` : null,
    checkout: !!d.checkout_url,
  });
  return {
    trxId: d.trx_id,
    method: d.payment_kode ?? p.method,
    methodName: d.via ?? p.method,
    total: n(d.total),
    fee: n(d.fee),
    status: d.payment_status ?? "pending",
    // Waktu kedaluwarsa dari Sakurupiah memakai zona Asia/Jakarta (WIB, UTC+7).
    expiresAt: d.expired ? new Date(`${d.expired.replace(" ", "T")}+07:00`) : null,
    payNo: d.payment_no != null && d.payment_no !== "" ? String(d.payment_no) : null,
    qr: d.qr && d.qr !== "string QRIS" ? d.qr : null,
    checkoutUrl: d.checkout_url ?? null,
  };
}

/** Status transaksi: pending | berhasil | expired. */
export async function transactionStatus(trxId: string): Promise<string> {
  const r = await call<{ data: { status: string }[] | { status: string } }>("status-transaction.php", { method: "status", trx_id: trxId });
  const d = Array.isArray(r.data) ? r.data[0] : r.data;
  return (d?.status ?? "pending").toLowerCase();
}

export async function merchantBalance() {
  const r = await call<{ data: { nama_merchant: string; balance: string; saldo_tersedia: string } }>("check_balance.php", { method: "balance" });
  return { merchant: r.data.nama_merchant, settling: n(r.data.balance), available: n(r.data.saldo_tersedia) };
}
