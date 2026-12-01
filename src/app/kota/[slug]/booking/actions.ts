"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { quote } from "@/lib/pricing";
import { findConflict } from "@/lib/schedule";
import { bookingCode, galleryToken, localToUtc } from "@/lib/util";
import { currentClient, hashClientPassword, normEmail, startClientSession } from "@/lib/client-auth";
import { PASSWORD_MIN } from "@/lib/permissions";
import { evaluateCoupon } from "@/lib/coupons";
import { evaluateCode } from "@/lib/loyalty";
import { after } from "next/server";
import { notifyBooking } from "@/lib/notify";
import { readAttribution, sendServerEvent } from "@/lib/tracking";

/** Dilempar di dalam transaksi supaya semua perubahan (termasuk akun baru) dibatalkan. */
class BookingAbort extends Error {}

export type BookingFormState = { error?: string; needLogin?: boolean };

const schema = z.object({
  citySlug: z.string().min(1),
  packageId: z.string().min(1, "Pilih paket"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Jam tidak valid"),
  location: z.string().trim().min(3, "Isi lokasi sesi").max(300),
  people: z.coerce.number().int().min(1).max(500).optional(),
  name: z.string().trim().min(2, "Isi nama").max(120),
  phone: z.string().trim().regex(/^[0-9+ \-]{8,20}$/, "Nomor WhatsApp tidak valid"),
  notes: z.string().trim().max(2000).optional(),
  addOnIds: z.array(z.string()).default([]),
});

export async function createBooking(_prev: BookingFormState, form: FormData): Promise<BookingFormState> {
  const parsed = schema.safeParse({
    citySlug: form.get("citySlug"),
    packageId: form.get("packageId"),
    date: form.get("date"),
    time: form.get("time"),
    location: form.get("location"),
    people: form.get("people") || undefined,
    name: form.get("name"),
    phone: form.get("phone"),
    notes: form.get("notes") || undefined,
    addOnIds: form.getAll("addOnIds").map(String),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;

  // Akun klien: pakai yang sedang login, atau buat baru dari email + password.
  const me = await currentClient();
  let newAccount: { email: string; passwordHash: string } | null = null;
  if (!me) {
    const email = normEmail(String(form.get("email") ?? ""));
    const password = String(form.get("password") ?? "");
    if (!z.string().email().safeParse(email).success) return { error: "Email tidak valid" };
    if (password.length < PASSWORD_MIN) return { error: `Password minimal ${PASSWORD_MIN} karakter` };
    if (await db.client.findUnique({ where: { email } })) {
      return { error: "Email sudah terdaftar. Masuk dulu dengan akun itu, lalu booking lagi.", needLogin: true };
    }
    newAccount = { email, passwordHash: await hashClientPassword(password) };
  }

  const city = await db.city.findUnique({ where: { slug: v.citySlug } });
  if (!city || !city.active) return { error: "Kota tidak tersedia" };
  const attribution = await readAttribution(String(form.get("attribution") ?? ""));

  const pkg = await db.package.findFirst({
    where: { id: v.packageId, active: true, service: { active: true } },
    include: { service: true, prices: { where: { cityId: city.id, active: true } } },
  });
  if (!pkg || pkg.prices.length === 0) return { error: "Paket tidak tersedia di kota ini" };
  if (pkg.maxPeople && v.people && v.people > pkg.maxPeople) {
    return { error: `Paket ini maksimal ${pkg.maxPeople} orang` };
  }

  const addOns = v.addOnIds.length
    ? await db.addOn.findMany({
        where: { id: { in: v.addOnIds }, active: true },
        include: { prices: { where: { cityId: city.id, active: true } } },
      })
    : [];
  const validAddOns = addOns.filter((a) => a.prices.length > 0);

  const startAt = localToUtc(v.date, v.time, city.timezone);
  if (Number.isNaN(startAt.getTime())) return { error: "Tanggal/jam tidak valid" };
  if (startAt.getTime() < Date.now() + 2 * 3_600_000) return { error: "Booking minimal 2 jam dari sekarang" };
  const endAt = new Date(startAt.getTime() + pkg.durationMin * 60_000);

  const items = [
    { kind: "PACKAGE", refId: pkg.id, name: `${pkg.service.name} · ${pkg.name}`, unitPrice: pkg.prices[0].amount },
    ...validAddOns.map((a) => ({ kind: "ADDON", refId: a.id, name: a.name, unitPrice: a.prices[0].amount })),
  ];
  const gross = items.reduce((s, i) => s + i.unitPrice, 0);
  const couponCode = String(form.get("coupon") ?? "").trim();
  let discount = 0;
  let referral: { referrerId: string; code: string } | null = null;
  if (couponCode) {
    const c = await evaluateCode(couponCode, { cityId: city.id, clientId: me?.id ?? null, subtotal: gross });
    if (!c.ok) return { error: `Kupon: ${c.reason}` };
    discount = c.discount;
    if (c.kind === "referral") referral = { referrerId: c.referrerId, code: c.code };
  }
  const q = quote(
    items.map((i) => i.unitPrice),
    { enabled: city.taxEnabled, name: city.taxName, rateBp: city.taxRateBp, inclusive: city.pricesIncludeTax },
    city.depositPercent,
    discount,
  );

  const result = await db
    .$transaction(async (tx) => {
    // Kunci per kota agar dua booking bersamaan tidak lolos cek bentrok.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${city.id}))`;
    const windowMs = (city.bufferMinutes + 24 * 60) * 60_000;
    const nearby = await tx.booking.findMany({
      where: {
        cityId: city.id,
        status: { not: "CANCELLED" },
        startAt: { gte: new Date(startAt.getTime() - windowMs), lte: new Date(endAt.getTime() + windowMs) },
      },
      select: { id: true, startAt: true, endAt: true },
    });
    // Hari libur dicek lebih dulu: pesannya lebih jelas daripada "jadwal penuh".
    const offDay = await tx.timeBlock.findFirst({
      where: { cityId: city.id, userId: null, startAt: { lt: endAt }, endAt: { gt: startAt } },
    });
    if (offDay) return "OFF_DAY" as const;
    if (findConflict({ startAt, endAt }, nearby, city.bufferMinutes)) return null;

    const client = me
      ? await tx.client.update({ where: { id: me.id }, data: { name: v.name, phone: v.phone } })
      : await tx.client.create({ data: { name: v.name, phone: v.phone, ...newAccount! } });

    // Cek ulang kupon di dalam transaksi (kuota bisa habis oleh booking lain bersamaan).
    let couponId: string | null = null;
    if (referral) {
      // Kode teman: hanya untuk booking pertama & bukan kode milik sendiri (dicek ulang di transaksi).
      if (client.id === referral.referrerId) throw new BookingAbort("Tidak bisa memakai kode ajak teman milik sendiri");
      if ((await tx.booking.count({ where: { clientId: client.id, status: { not: "CANCELLED" } } })) > 0) throw new BookingAbort("Kode teman khusus untuk booking pertama");
    } else if (couponCode) {
      const pre = await tx.coupon.findUnique({ where: { code: couponCode.toUpperCase().replace(/\s+/g, "") } });
      if (pre) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${pre.id}))`;
      const c = await evaluateCoupon(couponCode, { cityId: city.id, clientId: client.id, subtotal: gross }, tx);
      if (!c.ok || c.discount !== q.discountAmount) throw new BookingAbort(c.ok ? "Nilai kupon berubah, coba lagi" : c.reason);
      couponId = c.coupon.id;
    }
    const booking = await tx.booking.create({
      data: {
        code: bookingCode(),
        cityId: city.id,
        clientId: client.id,
        packageId: pkg.id,
        startAt,
        endAt,
        location: v.location,
        people: v.people,
        notes: v.notes,
        portfolioConsent: form.get("portfolioConsent") === "on",
        subtotal: q.subtotal,
        taxName: q.taxName,
        taxRateBp: q.taxRateBp,
        taxInclusive: q.taxInclusive,
        taxAmount: q.taxAmount,
        discountAmount: q.discountAmount,
        couponId,
        referralCode: referral?.code ?? null,
        attribution,
        total: q.total,
        depositAmount: q.depositAmount,
        items: { create: items.map((i) => ({ ...i, qty: 1, amount: i.unitPrice })) },
        gallery: { create: { token: galleryToken() } },
      },
    });
    if (referral) {
      await tx.referral.create({ data: { referrerId: referral.referrerId, referredId: client.id, bookingId: booking.id, discount: q.discountAmount } });
    }
    if (couponId) {
      await tx.couponRedemption.create({
        data: { couponId, bookingId: booking.id, clientId: client.id, amount: q.discountAmount },
      });
    }
    return booking;
  })
    .catch((e: { code?: string }) => {
      if (e instanceof BookingAbort) return { abort: e.message };
      if (e?.code === "P2002") return "EMAIL_TAKEN" as const; // email didaftarkan bersamaan
      throw e;
    });

  if (result && typeof result === "object" && "abort" in result) return { error: `Kupon: ${result.abort}` };
  if (result === "OFF_DAY") return { error: "Tanggal/jam itu Fazt sedang libur. Pilih waktu lain ya." };
  if (result === "EMAIL_TAKEN") return { error: "Email sudah terdaftar. Masuk dulu dengan akun itu.", needLogin: true };
  if (!result) return { error: "Jadwal itu sudah terisi. Coba jam lain atau hubungi kami via WhatsApp." };
  if (!me) await startClientSession(result.clientId);
  const bookingId = result.id;
  after(() => notifyBooking("bookingCreated", bookingId));
  after(() => sendServerEvent("Lead", bookingId));
  // Penanda singkat "booking baru" → halaman booking mengirim event Lead (sekali) ke pixel.
  (await cookies()).set("fazt-new-booking", result.code, { maxAge: 60, path: "/", sameSite: "lax", httpOnly: false });
  redirect(`/b/${result.code}`);
}

export type CouponPreview = { ok: true; code: string; discount: number; name: string } | { ok: false; reason: string };

/** Pratinjau kupon di form booking (nilai akhir tetap dihitung ulang saat booking dikirim). */
export async function previewCoupon(input: { citySlug: string; packageId: string; addOnIds: string[]; code: string }): Promise<CouponPreview> {
  const city = await db.city.findUnique({ where: { slug: input.citySlug } });
  if (!city) return { ok: false, reason: "Kota tidak ditemukan" };
  const prices = await db.price.findMany({
    where: { cityId: city.id, active: true, OR: [{ packageId: input.packageId }, { addOnId: { in: input.addOnIds } }] },
  });
  const subtotal = prices.reduce((s, p) => s + p.amount, 0);
  const me = await currentClient();
  const r = await evaluateCode(input.code, { cityId: city.id, clientId: me?.id ?? null, subtotal });
  return r.ok ? { ok: true, code: r.kind === "coupon" ? r.coupon.code : r.code, discount: r.discount, name: r.label } : r;
}
