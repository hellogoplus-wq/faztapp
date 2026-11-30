import "server-only";
import { randomBytes } from "node:crypto";
import type { Coupon, Prisma } from "@prisma/client";
import { db } from "./db";
import { evaluateCoupon } from "./coupons";
import { normCode } from "./coupon";
import { getSetting } from "./settings";

type Tx = Prisma.TransactionClient | typeof db;
const rand = (n: number) => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(randomBytes(n), (b) => chars[b % chars.length]).join("");
};

/** Kode "ajak teman" milik klien (dibuat saat pertama dibutuhkan), mis. RINA7K2. */
export async function ensureReferralCode(clientId: string): Promise<string> {
  const c = await db.client.findUniqueOrThrow({ where: { id: clientId }, select: { referralCode: true, name: true } });
  if (c.referralCode) return c.referralCode;
  const stem = c.name.normalize("NFKD").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 6) || "FAZT";
  for (let i = 0; i < 8; i++) {
    const code = `${stem}${rand(3)}`;
    const ok = await db.client.updateMany({ where: { id: clientId, referralCode: null }, data: { referralCode: code } }).catch(() => null);
    if (ok?.count) return code;
    const again = await db.client.findUnique({ where: { id: clientId }, select: { referralCode: true } });
    if (again?.referralCode) return again.referralCode;
  }
  throw new Error("Gagal membuat kode referral");
}

export type CodeResult =
  | { ok: true; kind: "coupon"; coupon: Coupon; discount: number; label: string }
  | { ok: true; kind: "referral"; referrerId: string; code: string; discount: number; label: string }
  | { ok: false; reason: string };

/** Kode di form booking: kupon biasa, atau kode "ajak teman" milik klien lain. */
export async function evaluateCode(raw: string, ctx: { cityId: string; clientId: string | null; subtotal: number }, tx: Tx = db): Promise<CodeResult> {
  const code = normCode(raw);
  if (!code) return { ok: false, reason: "Isi kode kupon" };
  const asCoupon = await tx.coupon.findUnique({ where: { code } });
  if (asCoupon) {
    const r = await evaluateCoupon(code, ctx, tx);
    return r.ok ? { ok: true, kind: "coupon", coupon: r.coupon, discount: r.discount, label: r.coupon.name } : r;
  }
  const owner = await tx.client.findUnique({ where: { referralCode: code }, select: { id: true, name: true } });
  if (!owner) return { ok: false, reason: "Kode kupon tidak ditemukan" };
  const loyalty = await getSetting("loyalty");
  if (!loyalty.referralEnabled) return { ok: false, reason: "Program ajak teman sedang tidak aktif" };
  if (ctx.clientId === owner.id) return { ok: false, reason: "Tidak bisa memakai kode ajak teman milik sendiri" };
  if (ctx.clientId && (await tx.booking.count({ where: { clientId: ctx.clientId, status: { not: "CANCELLED" } } })) > 0) {
    return { ok: false, reason: "Kode teman khusus untuk booking pertama" };
  }
  const discount = Math.round((ctx.subtotal * loyalty.referralFriendPercent) / 100);
  return { ok: true, kind: "referral", referrerId: owner.id, code, discount, label: `Kode teman dari ${owner.name.split(" ")[0]} (${loyalty.referralFriendPercent}%)` };
}

/** Kupon terima kasih setelah review pertama untuk sebuah booking (sekali per booking). */
export async function grantReviewCoupon(booking: { code: string; clientId: string }) {
  const l = await getSetting("loyalty");
  if (!l.reviewCouponEnabled || l.reviewCouponPercent <= 0) return null;
  const code = `TQ${booking.code.replace(/^FZ-/, "")}`;
  const exists = await db.coupon.findUnique({ where: { code } });
  if (exists) return exists;
  return db.coupon
    .create({
      data: {
        code,
        name: `Terima kasih sudah review (${l.reviewCouponPercent}%)`,
        type: "PERCENT",
        value: l.reviewCouponPercent,
        validFrom: new Date(),
        validUntil: new Date(Date.now() + l.reviewCouponDays * 86_400_000),
        usageLimit: 1,
        perClientLimit: 1,
        clientId: booking.clientId,
        kind: "REVIEW",
      },
    })
    .catch(() => db.coupon.findUnique({ where: { code } }));
}

/** Booking teman terkonfirmasi (DP masuk) → pemilik kode dapat kupon kredit. Aman dipanggil berulang. */
export async function grantReferralReward(bookingId: string) {
  const ref = await db.referral.findUnique({ where: { bookingId }, include: { booking: { select: { status: true } } } });
  if (!ref || ref.status !== "PENDING" || ["PENDING_DP", "CANCELLED"].includes(ref.booking.status)) return;
  const claimed = await db.referral.updateMany({ where: { id: ref.id, status: "PENDING" }, data: { status: "REWARDED", rewardedAt: new Date() } });
  if (!claimed.count) return;
  const l = await getSetting("loyalty");
  const coupon = await db.coupon.create({
    data: {
      code: `RF-${rand(6)}`,
      name: `Kredit ajak teman (Rp${l.referralRewardAmount.toLocaleString("id-ID")})`,
      type: "AMOUNT",
      value: l.referralRewardAmount,
      validFrom: new Date(),
      validUntil: new Date(Date.now() + l.referralRewardDays * 86_400_000),
      usageLimit: 1,
      perClientLimit: 1,
      clientId: ref.referrerId,
      kind: "REFERRAL",
    },
  });
  await db.referral.update({ where: { id: ref.id }, data: { rewardCouponId: coupon.id } });
  const { notifyReferralReward } = await import("./notify");
  await notifyReferralReward(ref.referrerId, coupon.code, l.referralRewardAmount);
}

/** Booking batal → referral yang belum memberi hadiah dibatalkan. */
export async function voidReferral(bookingId: string) {
  await db.referral.updateMany({ where: { bookingId, status: "PENDING" }, data: { status: "VOID" } });
}
