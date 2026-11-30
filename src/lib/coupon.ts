// Aturan kupon & ulang tahun. Fungsi murni supaya mudah dites.

export type CouponRule = {
  type: "PERCENT" | "AMOUNT";
  value: number;
  maxDiscount: number | null;
  minSubtotal: number | null;
  validFrom: Date | null;
  validUntil: Date | null;
  usageLimit: number | null;
  perClientLimit: number;
  cityId: string | null;
  clientId: string | null;
  active: boolean;
};

export type CouponContext = {
  now: Date;
  cityId: string;
  clientId: string | null; // null = belum login (kupon pribadi tidak bisa dipakai)
  subtotal: number;
  usedTotal: number;
  usedByClient: number;
};

export type CouponCheck = { ok: true; discount: number } | { ok: false; reason: string };

export const normCode = (c: string) => c.trim().toUpperCase().replace(/\s+/g, "");

/** Besar potongan untuk subtotal tertentu (dibulatkan ke rupiah, tidak melebihi subtotal). */
export function couponDiscount(c: Pick<CouponRule, "type" | "value" | "maxDiscount">, subtotal: number): number {
  const raw = c.type === "PERCENT" ? Math.floor((subtotal * c.value) / 100) : c.value;
  const capped = c.maxDiscount ? Math.min(raw, c.maxDiscount) : raw;
  return Math.max(0, Math.min(capped, subtotal));
}

export function checkCoupon(c: CouponRule, ctx: CouponContext): CouponCheck {
  if (!c.active) return { ok: false, reason: "Kupon tidak aktif" };
  if (c.validFrom && ctx.now < c.validFrom) return { ok: false, reason: "Kupon belum berlaku" };
  if (c.validUntil && ctx.now > c.validUntil) return { ok: false, reason: "Kupon sudah kedaluwarsa" };
  if (c.cityId && c.cityId !== ctx.cityId) return { ok: false, reason: "Kupon tidak berlaku di kota ini" };
  if (c.clientId && c.clientId !== ctx.clientId) return { ok: false, reason: "Kupon ini khusus untuk akun lain" };
  if (c.minSubtotal && ctx.subtotal < c.minSubtotal) {
    return { ok: false, reason: `Minimal transaksi Rp${c.minSubtotal.toLocaleString("id-ID")}` };
  }
  if (c.usageLimit !== null && ctx.usedTotal >= c.usageLimit) return { ok: false, reason: "Kuota kupon sudah habis" };
  if (ctx.clientId && ctx.usedByClient >= c.perClientLimit) return { ok: false, reason: "Kupon sudah kamu pakai" };
  const discount = couponDiscount(c, ctx.subtotal);
  if (discount <= 0) return { ok: false, reason: "Kupon tidak memberi potongan untuk booking ini" };
  return { ok: true, discount };
}

export const BIRTHDAY_PERCENT = 10;
export const BIRTHDAY_BEFORE_DAYS = 7;
export const BIRTHDAY_AFTER_DAYS = 30;

/**
 * Jendela kupon ulang tahun di sekitar `now`: 7 hari sebelum s/d 30 hari setelah ulang tahun.
 * Mengembalikan null bila sekarang di luar jendela. 29 Feb dirayakan 28 Feb di tahun biasa.
 */
export function birthdayWindow(birthDate: Date, now: Date): { year: number; start: Date; end: Date } | null {
  const m = birthDate.getUTCMonth();
  const d = birthDate.getUTCDate();
  for (const year of [now.getUTCFullYear() - 1, now.getUTCFullYear(), now.getUTCFullYear() + 1]) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const day = m === 1 && d === 29 && !leap ? 28 : d;
    const bday = Date.UTC(year, m, day);
    const start = new Date(bday - BIRTHDAY_BEFORE_DAYS * 86_400_000);
    const end = new Date(bday + (BIRTHDAY_AFTER_DAYS + 1) * 86_400_000 - 1);
    if (now >= start && now <= end) return { year, start, end };
  }
  return null;
}
