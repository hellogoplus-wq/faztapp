"use server";

import { getI18n } from "@/i18n/server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { quote } from "@/lib/pricing";
import { MIN_NOTICE_MS, SLOT_REASON, checkSlot, daySlots, lockSchedule } from "@/lib/availability";
import { bookingCode, galleryToken, localToUtc } from "@/lib/util";
import { currentClient, hashClientPassword, normEmail, startClientSession } from "@/lib/client-auth";
import { PASSWORD_MIN } from "@/lib/permissions";
import { evaluateCoupon } from "@/lib/coupons";
import { evaluateCode } from "@/lib/loyalty";
import { after } from "next/server";
import { notifyBooking, notifyTeamNewBooking } from "@/lib/notify";
import { assignedData } from "@/lib/assignment";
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
});

/** Add-on terpilih dari form: field `addon_<id>` = jumlah (0 = tidak dipilih). */
function pickedAddOns(form: FormData): { id: string; qty: number }[] {
  const out: { id: string; qty: number }[] = [];
  for (const [k, v] of form.entries()) {
    const m = /^addon_(.+)$/.exec(k);
    const qty = Number(v);
    if (m && Number.isInteger(qty) && qty > 0) out.push({ id: m[1], qty: Math.min(qty, 50) });
  }
  // Kompatibel dengan form lama (checkbox addOnIds).
  for (const id of form.getAll("addOnIds").map(String)) if (!out.some((x) => x.id === id)) out.push({ id, qty: 1 });
  return out;
}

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

  const wanted = pickedAddOns(form);
  const addOns = wanted.length
    ? await db.addOn.findMany({
        where: { id: { in: wanted.map((w) => w.id) }, active: true },
        include: { prices: { where: { cityId: city.id, active: true } } },
      })
    : [];
  const validAddOns = addOns.filter((a) => a.prices.length > 0);
  for (const a of validAddOns) {
    const q = wanted.find((w) => w.id === a.id)!.qty;
    if (q > a.maxQty) return { error: `${a.name} maksimal ${a.maxQty}${a.unitLabel ? ` ${a.unitLabel}` : "x"}` };
  }

  const startAt = localToUtc(v.date, v.time, city.timezone);
  if (Number.isNaN(startAt.getTime())) return { error: "Tanggal/jam tidak valid" };
  if (startAt.getTime() < Date.now() + MIN_NOTICE_MS) return { error: "Booking minimal 2 jam dari sekarang" };
  const endAt = new Date(startAt.getTime() + pkg.durationMin * 60_000);

  const items = [
    { kind: "PACKAGE", refId: pkg.id, name: `${pkg.service.name} · ${pkg.name}`, unitPrice: pkg.prices[0].amount, qty: 1 },
    ...validAddOns.map((a) => {
      const qty = wanted.find((w) => w.id === a.id)!.qty;
      return { kind: "ADDON", refId: a.id, name: qty > 1 ? `${a.name} × ${qty}${a.unitLabel ? ` ${a.unitLabel}` : ""}` : a.name, unitPrice: a.prices[0].amount, qty };
    }),
  ];
  const gross = items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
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
    items.map((i) => i.unitPrice * i.qty),
    { enabled: city.taxEnabled, name: city.taxName, rateBp: city.taxRateBp, inclusive: city.pricesIncludeTax },
    city.depositPercent,
    discount,
  );

  const result = await db
    .$transaction(async (tx) => {
    // Kunci jadwal agar dua booking bersamaan tidak sama-sama lolos.
    await lockSchedule(tx);
    // Ketersediaan: jam operasional, hari libur, dan kapasitas fotografer (termasuk jeda antar sesi).
    const slot = await checkSlot(tx, city, startAt, endAt, { enforceHours: true });
    if (!slot.ok) return slot.reason;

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
        // Otomatis: fotografer bebas dengan beban paling sedikit; diminta konfirmasi saat DP masuk.
        ...assignedData(slot.photographerId),
        referralCode: referral?.code ?? null,
        attribution,
        total: q.total,
        depositAmount: q.depositAmount,
        items: { create: items.map((i) => ({ ...i, amount: i.unitPrice * i.qty })) },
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
  const { t, lp } = await getI18n();
  if (result === "EMAIL_TAKEN") return { error: t("booking.errEmail"), needLogin: true };
  if (typeof result === "string") return { error: result === "TAKEN" ? t("booking.errTaken") : SLOT_REASON[result] };
  if (!me) await startClientSession(result.clientId);
  const bookingId = result.id;
  // Simpan bahasa klien: email & notifikasi dikirim dalam bahasa yang sama.
  const { locale } = await getI18n();
  await db.booking.update({ where: { id: bookingId }, data: { locale } });
  await db.client.update({ where: { id: result.clientId }, data: { locale } }).catch(() => {});
  after(() => notifyBooking("bookingCreated", bookingId));
  after(() => notifyTeamNewBooking(bookingId));
  after(() => sendServerEvent("Lead", bookingId));
  // Penanda singkat "booking baru" → halaman booking mengirim event Lead (sekali) ke pixel.
  (await cookies()).set("fazt-new-booking", result.code, { maxAge: 60, path: "/", sameSite: "lax", httpOnly: false });
  redirect(lp(`/b/${result.code}`));
}

export type CouponPreview = { ok: true; code: string; discount: number; name: string } | { ok: false; reason: string };

/** Pratinjau kupon di form booking (nilai akhir tetap dihitung ulang saat booking dikirim). */
export async function previewCoupon(input: { citySlug: string; packageId: string; addOns: { id: string; qty: number }[]; code: string }): Promise<CouponPreview> {
  const city = await db.city.findUnique({ where: { slug: input.citySlug } });
  if (!city) return { ok: false, reason: "Kota tidak ditemukan" };
  const ids = input.addOns.map((a) => a.id);
  const prices = await db.price.findMany({
    where: { cityId: city.id, active: true, OR: [{ packageId: input.packageId }, { addOnId: { in: ids } }] },
  });
  const subtotal = prices.reduce((s, p) => s + p.amount * (p.addOnId ? Math.max(1, input.addOns.find((a) => a.id === p.addOnId)?.qty ?? 1) : 1), 0);
  const me = await currentClient();
  const r = await evaluateCode(input.code, { cityId: city.id, clientId: me?.id ?? null, subtotal });
  return r.ok ? { ok: true, code: r.kind === "coupon" ? r.coupon.code : r.code, discount: r.discount, name: r.label } : r;
}

export type SlotsResult = { slots: { time: string; available: boolean; reason?: string }[]; offDay: boolean; error?: string };

/** Pilihan jam untuk form booking (dan link dari AI agent). */
export async function getSlots(input: { citySlug: string; packageId: string; date: string }): Promise<SlotsResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { slots: [], offDay: false, error: "Tanggal tidak valid" };
  const city = await db.city.findUnique({ where: { slug: input.citySlug } });
  const pkg = await db.package.findUnique({ where: { id: input.packageId } });
  if (!city || !city.active || !pkg) return { slots: [], offDay: false, error: "Paket/kota tidak tersedia" };
  return daySlots(city, input.date, pkg.durationMin);
}
