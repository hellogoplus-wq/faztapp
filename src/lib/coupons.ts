import "server-only";
import { randomBytes } from "node:crypto";
import type { Coupon } from "@prisma/client";
import { db } from "./db";
import { BIRTHDAY_PERCENT, birthdayWindow, checkCoupon, normCode } from "./coupon";

export type CouponResult = { ok: true; coupon: Coupon; discount: number } | { ok: false; reason: string };

/** Cek kupon untuk booking tertentu. clientId null = pengunjung belum login. */
export async function evaluateCoupon(
  rawCode: string,
  ctx: { cityId: string; clientId: string | null; subtotal: number },
  tx: Pick<typeof db, "coupon" | "couponRedemption"> = db,
): Promise<CouponResult> {
  const code = normCode(rawCode);
  if (!code) return { ok: false, reason: "Isi kode kupon" };
  const coupon = await tx.coupon.findUnique({ where: { code } });
  if (!coupon) return { ok: false, reason: "Kode kupon tidak ditemukan" };
  const [usedTotal, usedByClient] = await Promise.all([
    tx.couponRedemption.count({ where: { couponId: coupon.id } }),
    ctx.clientId ? tx.couponRedemption.count({ where: { couponId: coupon.id, clientId: ctx.clientId } }) : 0,
  ]);
  if (coupon.clientId && !ctx.clientId) return { ok: false, reason: "Masuk dulu untuk memakai kupon pribadi" };
  const r = checkCoupon(coupon, { now: new Date(), ...ctx, usedTotal, usedByClient });
  return r.ok ? { ok: true, coupon, discount: r.discount } : r;
}

/** Buat kupon ulang tahun 10% sekali setahun bila sekarang di jendela ulang tahun klien. */
export async function ensureBirthdayCoupon(clientId: string): Promise<void> {
  const c = await db.client.findUnique({ where: { id: clientId }, select: { birthDate: true } });
  if (!c?.birthDate) return;
  const w = birthdayWindow(c.birthDate, new Date());
  if (!w) return;
  const name = `Ulang tahun ${w.year}`;
  const exists = await db.coupon.findFirst({ where: { clientId, kind: "BIRTHDAY", name } });
  if (exists) return;
  await db.coupon
    .create({
      data: {
        code: `HBD${w.year % 100}-${randomBytes(3).toString("hex").toUpperCase()}`,
        name,
        type: "PERCENT",
        value: BIRTHDAY_PERCENT,
        validFrom: w.start,
        validUntil: w.end,
        usageLimit: 1,
        perClientLimit: 1,
        clientId,
        kind: "BIRTHDAY",
      },
    })
    .catch(() => {}); // dua request bersamaan: cukup satu yang berhasil
}

/** Kupon yang bisa dipakai klien sekarang (pribadi + umum yang sedang aktif), beserta status pemakaian. */
export async function clientCoupons(clientId: string) {
  const now = new Date();
  const coupons = await db.coupon.findMany({
    where: {
      active: true,
      clientId,
      OR: [{ validUntil: null }, { validUntil: { gte: now } }],
    },
    orderBy: { createdAt: "desc" },
    include: { redemptions: { where: { clientId }, select: { id: true } } },
  });
  return coupons.map((c) => ({ ...c, used: c.redemptions.length >= c.perClientLimit }));
}
