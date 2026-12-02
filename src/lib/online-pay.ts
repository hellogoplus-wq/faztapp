import "server-only";
import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { db } from "./db";
import { getSetting } from "./settings";
import { channelFee, createInvoice, listChannels, sakurupiahConfigured, transactionStatus, type Channel } from "./sakurupiah";

// Alur pembayaran online: klien pilih channel → invoice Sakurupiah → callback / cek status → pembayaran tercatat otomatis.

export type PayOption = "dp" | "full";

/** Nominal yang ditagih: DP yang belum dibayar, atau seluruh sisa tagihan. */
export function amountDue(b: { total: number; paidAmount: number; depositAmount: number; status: string }, opt: PayOption) {
  const rest = Math.max(0, b.total - b.paidAmount);
  const dp = Math.max(0, b.depositAmount - b.paidAmount);
  if (opt === "dp" && b.status === "PENDING_DP" && dp > 0) return { kind: "DP" as const, amount: Math.min(dp, rest) };
  return { kind: (b.paidAmount < b.depositAmount ? "DP" : "PELUNASAN") as "DP" | "PELUNASAN", amount: rest };
}

/** Channel yang ditampilkan ke klien untuk nominal tertentu (aktif, sesuai min/maks, sesuai pilihan owner). */
export async function channelsFor(amount: number) {
  const cfg = await getSetting("payments");
  if (!cfg.onlineEnabled || !sakurupiahConfigured()) return [];
  const allow = cfg.methods.split(/[\s,]+/).map((m) => m.trim().toUpperCase()).filter(Boolean);
  const list = await listChannels();
  return list
    .filter((c) => c.active && amount >= c.min && amount <= c.max && (!allow.length || allow.includes(c.code.toUpperCase())))
    .map((c) => ({ ...c, customerFee: cfg.customerPaysFee ? channelFee(c, amount) : 0 }));
}

export const channelGroup = (c: Pick<Channel, "code" | "name">) =>
  /QRIS/i.test(c.code) ? "QRIS" : /VA$|Virtual/i.test(c.code + c.name) || ["SINARMAS", "DANAMON", "MUAMALAT", "OCBC"].includes(c.code) ? "Virtual Account" : /ALFA|INDOMARET/i.test(c.code) ? "Gerai retail" : "E-wallet";

/** Buat (atau pakai ulang) invoice untuk booking. */
export async function startOnlinePayment(bookingId: string, method: string, opt: PayOption) {
  const b = await db.booking.findUnique({ where: { id: bookingId }, include: { client: true, items: true, city: true } });
  if (!b) throw new Error("Booking tidak ditemukan");
  if (b.status === "CANCELLED") throw new Error("Booking sudah dibatalkan");
  const { kind, amount } = amountDue(b, opt);
  if (amount <= 0) throw new Error("Tidak ada tagihan yang perlu dibayar");
  const ch = (await channelsFor(amount)).find((c) => c.code === method);
  if (!ch) throw new Error("Metode pembayaran tidak tersedia untuk nominal ini");
  // Pakai ulang invoice yang masih berlaku (metode & nominal sama).
  const reuse = await db.onlinePayment.findFirst({
    where: { bookingId: b.id, method, amount, status: "PENDING", OR: [{ expiresAt: null }, { expiresAt: { gt: new Date(Date.now() + 5 * 60_000) } }] },
    orderBy: { createdAt: "desc" },
  });
  if (reuse) return reuse;
  const cfg = await getSetting("payments");
  const app = process.env.APP_URL ?? "";
  const merchantRef = `${b.code}-${kind === "DP" ? "DP" : "PL"}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const inv = await createInvoice({
    method,
    merchantRef,
    amount,
    name: b.client.name,
    email: b.client.email,
    phone: b.client.phone,
    items: [{ name: `${kind === "DP" ? "DP" : "Pembayaran"} booking ${b.code} · Fazt ${b.city.name}`, qty: 1, price: amount }],
    callbackUrl: `${app}/api/payments/sakurupiah/callback`,
    returnUrl: `${app}/b/${b.code}?bayar=1`,
    expiredHours: cfg.expiredHours,
    customerPaysFee: cfg.customerPaysFee,
  });
  return db.onlinePayment.create({
    data: {
      bookingId: b.id,
      method: inv.method,
      methodName: inv.methodName || ch.name,
      kind,
      amount,
      fee: cfg.customerPaysFee ? Math.max(0, inv.total - amount) || ch.customerFee : 0,
      merchantRef,
      trxId: inv.trxId,
      checkoutUrl: inv.checkoutUrl,
      payNo: inv.payNo,
      qr: inv.qr,
      expiresAt: inv.expiresAt,
    },
  });
}

/** Terapkan status dari Sakurupiah (callback / cek status). Aman dipanggil berkali-kali. */
export async function applyGatewayStatus(op: { id: string }, status: string) {
  const s = status.toLowerCase();
  if (s === "expired") {
    await db.onlinePayment.updateMany({ where: { id: op.id, status: "PENDING" }, data: { status: "EXPIRED", checkedAt: new Date() } });
    return "EXPIRED";
  }
  if (s !== "berhasil") {
    await db.onlinePayment.update({ where: { id: op.id }, data: { checkedAt: new Date() } });
    return "PENDING";
  }
  const paid = await db.$transaction(async (tx) => {
    // Klaim dulu: hanya satu proses (callback atau cek status) yang mencatat pembayaran.
    const claimed = await tx.onlinePayment.updateMany({ where: { id: op.id, status: { in: ["PENDING", "EXPIRED"] } }, data: { status: "PAID", paidAt: new Date(), checkedAt: new Date() } });
    if (!claimed.count) return null;
    const o = await tx.onlinePayment.findUniqueOrThrow({ where: { id: op.id } });
    const b = await tx.booking.findUniqueOrThrow({ where: { id: o.bookingId } });
    const payment = await tx.payment.create({
      data: { bookingId: b.id, kind: o.kind, amount: o.amount, method: `online · ${o.methodName ?? o.method}`, note: `Sakurupiah ${o.trxId ?? ""} (${o.merchantRef})`.trim() },
    });
    await tx.onlinePayment.update({ where: { id: o.id }, data: { paymentId: payment.id } });
    const total = b.paidAmount + o.amount;
    const confirm = b.status === "PENDING_DP" && total >= b.depositAmount;
    await tx.booking.update({ where: { id: b.id }, data: { paidAmount: total, ...(confirm ? { status: "CONFIRMED", confirmedAt: new Date() } : {}) } });
    await tx.auditLog.create({ data: { action: "payment.online", entity: "Booking", entityId: b.id, data: { amount: o.amount, method: o.method, trxId: o.trxId } } });
    return { bookingId: b.id, amount: o.amount };
  });
  if (paid) {
    // Efek lanjutan sama seperti pembayaran yang dicatat admin.
    const { notifyBooking } = await import("./notify");
    const { maybePurchase } = await import("./tracking");
    const { askPhotographer } = await import("./assignment");
    const { grantReferralReward } = await import("./loyalty");
    after(() => notifyBooking("paymentReceived", paid.bookingId, { amount: paid.amount }));
    after(() => maybePurchase(paid.bookingId));
    after(() => askPhotographer(paid.bookingId));
    after(() => grantReferralReward(paid.bookingId).catch((e) => console.error("[referral]", (e as Error).message)));
  }
  return "PAID";
}

/** Cek status invoice yang masih menunggu (cadangan bila callback tidak sampai). Dibatasi 1x/45 detik per invoice. */
export async function reconcileBooking(bookingId: string) {
  if (!sakurupiahConfigured()) return;
  const pending = await db.onlinePayment.findMany({
    where: { bookingId, status: "PENDING", trxId: { not: null }, OR: [{ checkedAt: null }, { checkedAt: { lt: new Date(Date.now() - 45_000) } }] },
    take: 3,
  });
  for (const op of pending) {
    try {
      await applyGatewayStatus(op, await transactionStatus(op.trxId!));
    } catch (e) {
      console.error("[sakurupiah] cek status", (e as Error).message);
      await db.onlinePayment.update({ where: { id: op.id }, data: { checkedAt: new Date() } }).catch(() => {});
    }
  }
}
