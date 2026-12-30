"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { currentUser, homeFor, hashPassword, login, logout, requirePerm, requireUser, userCan } from "@/lib/auth";
import { localToUtc } from "@/lib/util";
import { ALL_PERMISSIONS, PASSWORD_MIN } from "@/lib/permissions";
import { checkIn, finishSession } from "@/lib/session";
import { storage } from "@/lib/storage";
import { audit } from "@/lib/util";
import { SLOT_REASON, checkSlot, lockSchedule } from "@/lib/availability";
import { grantReferralReward, voidReferral } from "@/lib/loyalty";
import { after } from "next/server";
import { notifyBooking } from "@/lib/notify";
import { maybePurchase } from "@/lib/tracking";
import { askPhotographer, assignedData, tellPhotographerCancelled } from "@/lib/assignment";

import type { FormState } from "@/lib/form";
import { Prisma } from "@prisma/client";
import { i18nFromForm } from "@/i18n/content";
import { rupiah } from "@/lib/pricing";
export type { FormState };

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => {
  const v = str(f, k).replace(/[^0-9\-]/g, "");
  return v === "" ? null : Number(v);
};
const fail = (e: unknown): FormState => ({ error: e instanceof Error ? e.message : "Terjadi kesalahan" });

// ───────── Login ─────────

export async function loginAction(_: FormState, f: FormData): Promise<FormState> {
  const ok = await login(str(f, "email"), String(f.get("password") ?? ""));
  if (!ok) return { error: "Email atau password salah" };
  const next = str(f, "next");
  if (next.startsWith("/") && !next.startsWith("//")) redirect(next);
  const me = await currentUser();
  redirect(me ? homeFor(me) : "/admin");
}

export async function logoutAction() {
  await logout();
  redirect("/admin/login");
}

// ───────── Booking ─────────

async function bookingOr404(id: string) {
  const b = await db.booking.findUnique({ where: { id } });
  if (!b) throw new Error("Booking tidak ditemukan");
  return b;
}

export async function addPayment(_: FormState, f: FormData): Promise<FormState> {
  try {
    const b = await bookingOr404(str(f, "bookingId"));
    const u = await requirePerm("payments.manage", b.cityId);
    const kind = z.enum(["DP", "PELUNASAN", "LAINNYA", "REFUND"]).parse(str(f, "kind"));
    const raw = num(f, "amount");
    if (!raw || raw <= 0) return { error: "Isi nominal" };
    const amount = kind === "REFUND" ? -raw : raw;
    const method = str(f, "method") || "transfer";
    if (kind === "REFUND" && raw > b.paidAmount) return { error: `Refund melebihi uang yang sudah masuk (Rp${b.paidAmount.toLocaleString("id-ID")})` };
    if (kind !== "REFUND" && b.paidAmount + raw > b.total) {
      const sisa = Math.max(0, b.total - b.paidAmount);
      return { error: sisa ? `Melebihi sisa tagihan. Sisa: Rp${sisa.toLocaleString("id-ID")}` : "Booking ini sudah lunas" };
    }

    await db.$transaction(async (tx) => {
      await tx.payment.create({
        data: { bookingId: b.id, kind, amount, method, note: str(f, "note") || null, recordedById: u.id },
      });
      const paid = b.paidAmount + amount;
      const confirm = b.status === "PENDING_DP" && paid >= b.depositAmount;
      await tx.booking.update({
        where: { id: b.id },
        data: { paidAmount: paid, ...(confirm ? { status: "CONFIRMED", confirmedAt: new Date() } : {}) },
      });
    });
    await audit(u.id, "payment.add", "Booking", b.id, { kind, amount, method });
    if (amount > 0) after(() => notifyBooking("paymentReceived", b.id, { amount }));
    after(() => maybePurchase(b.id));
    after(() => askPhotographer(b.id));
    await grantReferralReward(b.id).catch((e) => console.error("[referral]", (e as Error).message));
    revalidatePath(`/admin/bookings/${b.id}`);
    return { ok: "Pembayaran tercatat" };
  } catch (e) {
    return fail(e);
  }
}

export async function setBookingStatus(_: FormState, f: FormData): Promise<FormState> {
  try {
    const b = await bookingOr404(str(f, "bookingId"));
    const to = str(f, "to");
    const now = new Date();

    if (to === "CONFIRMED" && b.status === "PENDING_DP") {
      // Konfirmasi manual tanpa DP (mis. klien langganan).
      const u = await requirePerm("bookings.manage", b.cityId);
      await db.booking.update({ where: { id: b.id }, data: { status: "CONFIRMED", confirmedAt: now } });
      await audit(u.id, "booking.confirm_manual", "Booking", b.id);
      await grantReferralReward(b.id).catch((e) => console.error("[referral]", (e as Error).message));
    after(() => maybePurchase(b.id));
    after(() => askPhotographer(b.id));
    } else if (to === "SHOT" && b.status === "CONFIRMED") {
      // Jalur manual (tanpa scan QR), mis. HP klien mati.
      const u = await requirePerm("gallery.manage", b.cityId);
      await db.booking.update({
        where: { id: b.id },
        data: { status: "SHOT", shotAt: now, ...(b.checkedInAt ? { checkedOutAt: now, checkoutBy: "STAFF" } : {}) },
      });
      await audit(u.id, "booking.shot", "Booking", b.id);
    } else if (to === "PUBLISHED" && b.status === "SHOT") {
      const u = await requirePerm("gallery.publish", b.cityId);
      const count = await db.photo.count({ where: { gallery: { bookingId: b.id } } });
      if (count === 0) return { error: "Upload foto dulu sebelum terbit" };
      await db.booking.update({ where: { id: b.id }, data: { status: "PUBLISHED", publishedAt: now } });
      await audit(u.id, "gallery.publish", "Booking", b.id, { photos: count });
      after(() => notifyBooking("galleryReady", b.id));
    } else if (to === "COMPLETED" && b.status === "PUBLISHED") {
      const u = await requirePerm("bookings.manage", b.cityId);
      if (b.paidAmount < b.total) return { error: "Belum lunas. Catat pelunasan dulu." };
      await db.booking.update({ where: { id: b.id }, data: { status: "COMPLETED" } });
      await audit(u.id, "booking.complete", "Booking", b.id);
    } else if (to === "CANCELLED" && !["COMPLETED", "CANCELLED"].includes(b.status)) {
      const u = await requirePerm("bookings.manage", b.cityId);
      await db.$transaction([
        db.booking.update({ where: { id: b.id }, data: { status: "CANCELLED", cancelledAt: now, cancelledBy: "STAFF" } }),
        db.rescheduleRequest.updateMany({ where: { bookingId: b.id, status: "PENDING" }, data: { status: "REJECTED", decisionNote: "Booking dibatalkan", decidedAt: now, decidedById: u.id } }),
      ]);
      await audit(u.id, "booking.cancel", "Booking", b.id);
      await voidReferral(b.id);
      after(() => notifyBooking("cancelled", b.id));
      after(() => tellPhotographerCancelled(b.id));
    } else {
      return { error: "Perubahan status tidak valid" };
    }
    revalidatePath(`/admin/bookings/${b.id}`);
    revalidatePath("/admin");
    return { ok: "Status diperbarui" };
  } catch (e) {
    return fail(e);
  }
}

export async function deletePhoto(f: FormData) {
  const photo = await db.photo.findUnique({
    where: { id: str(f, "photoId") },
    include: { gallery: { include: { booking: true } } },
  });
  if (!photo) return;
  const u = await requirePerm("gallery.manage", photo.gallery.booking.cityId);
  await db.photo.delete({ where: { id: photo.id } });
  await Promise.all([photo.originalKey, photo.webKey, photo.thumbKey].map((k) => storage().remove(k).catch(() => {})));
  await audit(u.id, "photo.delete", "Photo", photo.id, { filename: photo.filename });
  revalidatePath(`/admin/bookings/${photo.gallery.bookingId}`);
}

// ───────── Katalog ─────────

export async function saveService(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("catalog.manage");
    const id = str(f, "id");
    const name = str(f, "name");
    if (!name) return { error: "Isi nama layanan" };
    const data = {
      name,
      description: str(f, "description") || null,
      active: f.get("active") === "on",
      sort: num(f, "sort") ?? 0,
      i18n: i18nFromForm(f, ["name", "description"]) ?? Prisma.DbNull,
    };
    if (id) {
      await db.service.update({ where: { id }, data });
    } else {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (await db.service.findUnique({ where: { slug } })) return { error: "Nama layanan sudah ada" };
      await db.service.create({ data: { ...data, slug } });
    }
    await audit(u.id, id ? "service.update" : "service.create", "Service", id || undefined, data);
    revalidatePath("/admin/katalog");
    return { ok: "Layanan disimpan" };
  } catch (e) {
    return fail(e);
  }
}

export async function savePackage(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("catalog.manage");
    const id = str(f, "id");
    const name = str(f, "name");
    const durationMin = num(f, "durationMin");
    if (!name || !durationMin || durationMin <= 0) return { error: "Isi nama dan durasi paket" };
    const data = {
      name,
      durationMin,
      maxPeople: num(f, "maxPeople"),
      selectionQuota: num(f, "selectionQuota"),
      description: str(f, "description") || null,
      active: f.get("active") === "on",
      sort: num(f, "sort") ?? 0,
    };
    if (id) await db.package.update({ where: { id }, data });
    else await db.package.create({ data: { ...data, serviceId: str(f, "serviceId") } });
    await audit(u.id, id ? "package.update" : "package.create", "Package", id || undefined, data);
    revalidatePath("/admin/katalog");
    return { ok: "Paket disimpan" };
  } catch (e) {
    return fail(e);
  }
}

export async function saveAddOn(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("catalog.manage");
    const id = str(f, "id");
    const name = str(f, "name");
    if (!name) return { error: "Isi nama add-on" };
    const extra = num(f, "extraMinutes");
    const data = {
      name,
      description: str(f, "description") || null,
      active: f.get("active") === "on",
      extraMinutes: extra && extra > 0 ? extra : null,
      maxQty: Math.min(50, Math.max(1, num(f, "maxQty") ?? 1)),
      unitLabel: str(f, "unitLabel").slice(0, 20) || null,
    };
    if (id) await db.addOn.update({ where: { id }, data });
    else await db.addOn.create({ data });
    await audit(u.id, id ? "addon.update" : "addon.create", "AddOn", id || undefined, data);
    revalidatePath("/admin/katalog");
    return { ok: "Add-on disimpan" };
  } catch (e) {
    return fail(e);
  }
}

// ───────── Harga & pajak per kota ─────────

export async function savePricing(_: FormState, f: FormData): Promise<FormState> {
  try {
    const cityId = str(f, "cityId");
    const u = await requirePerm("pricing.manage", cityId);
    const rate = str(f, "taxRate").replace(",", ".");
    const taxRateBp = rate === "" ? 0 : Math.round(Number(rate) * 100);
    if (!Number.isFinite(taxRateBp) || taxRateBp < 0 || taxRateBp > 10000) return { error: "Tarif pajak tidak valid" };

    const changes: Record<string, number | null> = {};
    // Kota luar negeri: harga diisi dalam mata uang kota (USD), Rupiah dihitung dari kurs.
    const cityRow = await db.city.findUniqueOrThrow({ where: { id: cityId }, select: { currency: true } });
    const { isForeign, foreignToIdr } = await import("@/lib/money");
    const foreign = isForeign(cityRow.currency);
    const fxRate = foreign ? ((await (await import("@/lib/settings")).getSetting("fx")) as Record<string, number>)[cityRow.currency] : 1;
    if (foreign && !(fxRate > 0)) return { error: `Kurs ${cityRow.currency} belum diatur` };
    await db.$transaction(async (tx) => {
      await tx.city.update({
        where: { id: cityId },
        data: {
          taxEnabled: f.get("taxEnabled") === "on",
          taxName: str(f, "taxName") || "PPN",
          taxRateBp,
          pricesIncludeTax: str(f, "pricesIncludeTax") === "1",
        },
      });
      for (const [k, v] of f.entries()) {
        const m = /^(pkg|add)_(.+)$/.exec(k);
        if (!m) continue;
        const amount = String(v).replace(/[^0-9]/g, "");
        const ref = m[1] === "pkg" ? { packageId: m[2] } : { addOnId: m[2] };
        const where =
          m[1] === "pkg"
            ? { cityId_packageId: { cityId, packageId: m[2] } }
            : { cityId_addOnId: { cityId, addOnId: m[2] } };
        const existing = await tx.price.findUnique({ where });
        if (amount === "") {
          if (existing) {
            await tx.price.delete({ where: { id: existing.id } });
            changes[k] = null;
          }
        } else {
          const value = Number(amount);
          const data = foreign ? { amount: foreignToIdr(value, fxRate), foreignAmount: value } : { amount: value, foreignAmount: null };
          if (!existing) {
            await tx.price.create({ data: { cityId, ...ref, ...data } });
            changes[k] = value;
          } else if (existing.amount !== data.amount || existing.foreignAmount !== data.foreignAmount) {
            await tx.price.update({ where: { id: existing.id }, data });
            changes[k] = value;
          }
        }
      }
    });
    await audit(u.id, "pricing.update", "City", cityId, { taxRateBp, changes });
    revalidatePath("/admin/harga");
    return { ok: "Harga & pajak disimpan. Booking lama tetap memakai harga lama." };
  } catch (e) {
    return fail(e);
  }
}

/** Simpan kurs & hitung ulang Rupiah semua harga kota bermata uang tersebut. Booking lama tidak berubah. */
export async function saveFxRate(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("pricing.manage");
    const currency = (str(f, "currency") || "USD").toUpperCase();
    const rate = Number(str(f, "rate").replace(/[^0-9]/g, ""));
    if (!(rate >= 1000 && rate <= 100000)) return { error: "Kurs tidak wajar (isi Rupiah per 1 " + currency + ")" };
    const { getSetting, saveSetting } = await import("@/lib/settings");
    const { foreignToIdr } = await import("@/lib/money");
    const fx = { ...(await getSetting("fx")), [currency]: rate };
    await saveSetting("fx", fx as Awaited<ReturnType<typeof getSetting<"fx">>>);
    const rows = await db.price.findMany({ where: { foreignAmount: { not: null }, city: { currency } } });
    await db.$transaction(rows.map((p) => db.price.update({ where: { id: p.id }, data: { amount: foreignToIdr(p.foreignAmount!, rate) } })));
    await audit(u.id, "pricing.fx", "AppSetting", "fx", { currency, rate, prices: rows.length });
    revalidatePath("/admin/harga");
    return { ok: `Kurs ${currency} Rp${rate.toLocaleString("id-ID")} disimpan, ${rows.length} harga dihitung ulang.` };
  } catch (e) {
    return fail(e);
  }
}

// ───────── Kota ─────────

const validTimeZone = (tz: string) => {
  try {
    return !!tz && !!new Intl.DateTimeFormat("en", { timeZone: tz });
  } catch {
    return false;
  }
};

export async function saveCity(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("cities.manage");
    const id = str(f, "id");
    const name = str(f, "name");
    if (!name) return { error: "Isi nama kota" };
    const dp = num(f, "depositPercent") ?? 50;
    const openTime = str(f, "openTime") || "07:00";
    const closeTime = str(f, "closeTime") || "18:00";
    if (!/^\d{2}:\d{2}$/.test(openTime) || !/^\d{2}:\d{2}$/.test(closeTime) || openTime >= closeTime) return { error: "Jam operasional tidak valid (buka harus sebelum tutup)" };
    const step = num(f, "slotStepMin") ?? 30;
    if (![15, 30, 45, 60, 90, 120].includes(step)) return { error: "Interval slot harus 15, 30, 45, 60, 90, atau 120 menit" };
    const hours = { openTime, closeTime, slotStepMin: step };
    if (dp < 0 || dp > 100) return { error: "DP harus 0–100%" };
    const lat = str(f, "latitude").replace(",", ".");
    const lng = str(f, "longitude").replace(",", ".");
    const latitude = lat === "" ? null : Number(lat);
    const longitude = lng === "" ? null : Number(lng);
    if ((latitude === null) !== (longitude === null)) return { error: "Isi latitude dan longitude, atau kosongkan keduanya" };
    if (latitude !== null && !(Math.abs(latitude) <= 90 && Math.abs(longitude!) <= 180)) return { error: "Koordinat tidak valid" };
    const data = {
      name,
      latitude,
      longitude,
      about: str(f, "about") || null,
      province: str(f, "province") || null,
      country: str(f, "country") || "Indonesia",
      currency: str(f, "currency") === "USD" ? "USD" : "IDR",
      deliveryDays: Math.min(30, Math.max(1, num(f, "deliveryDays") ?? 1)),
      serviceNote: str(f, "serviceNote") || null,
      seoIntro: str(f, "seoIntro") || null,
      heroAlt: str(f, "heroAlt") || null,
      timezone: validTimeZone(str(f, "timezone")) ? str(f, "timezone") : "Asia/Makassar",
      whatsapp: str(f, "whatsapp") || null,
      paymentInstructions: str(f, "paymentInstructions") || null,
      depositPercent: dp,
      bufferMinutes: Math.min(600, Math.max(0, num(f, "bufferMinutes") ?? 60)),
      i18n: i18nFromForm(f, ["about", "seoIntro", "serviceNote"]) ?? Prisma.DbNull,
      ...hours,
      active: f.get("active") === "on",
    };
    // Foto hero halaman kota (opsional): dikecilkan ke WebP lebar 2000 px.
    const heroFile = f.get("hero");
    let heroKey: string | null | undefined;
    if (heroFile instanceof File && heroFile.size > 0) {
      if (heroFile.size > 9 * 1024 * 1024) return { error: "Foto hero maksimal 9 MB" };
      const sharp = (await import("sharp")).default;
      let img: Buffer;
      try {
        img = await sharp(Buffer.from(await heroFile.arrayBuffer())).rotate().resize({ width: 2000, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
      } catch {
        return { error: "File hero bukan gambar yang valid" };
      }
      heroKey = `cities/hero-${(str(f, "slug") || name).toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}.webp`;
      await storage().put(heroKey, img, "image/webp");
    } else if (f.get("removeHero") === "on") heroKey = null;
    let saved;
    if (id) {
      const old = heroKey !== undefined ? await db.city.findUnique({ where: { id }, select: { heroKey: true } }) : null;
      saved = await db.city.update({ where: { id }, data: { ...data, ...(heroKey !== undefined ? { heroKey } : {}) } });
      if (old?.heroKey && old.heroKey !== heroKey) await storage().remove(old.heroKey).catch(() => {});
    } else {
      const slug = (str(f, "slug") || name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (await db.city.findUnique({ where: { slug } })) return { error: "Slug kota sudah dipakai" };
      saved = await db.city.create({ data: { ...data, slug, heroKey: heroKey ?? null } });
    }
    revalidatePath(`/kota/${saved.slug}`);
    revalidatePath("/kota");
    await audit(u.id, id ? "city.update" : "city.create", "City", id || undefined, data);
    revalidatePath("/admin/kota");
    return { ok: "Kota disimpan" };
  } catch (e) {
    return fail(e);
  }
}

// ───────── Tim & role ─────────

export async function createUser(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("users.manage");
    const email = str(f, "email").toLowerCase();
    const name = str(f, "name");
    const password = String(f.get("password") ?? "");
    if (!z.string().email().safeParse(email).success) return { error: "Email tidak valid" };
    if (!name) return { error: "Isi nama" };
    if (password.length < PASSWORD_MIN) return { error: `Password minimal ${PASSWORD_MIN} karakter` };
    if (await db.user.findUnique({ where: { email } })) return { error: "Email sudah terdaftar" };
    const roleId = str(f, "roleId");
    const user = await db.user.create({
      data: {
        email,
        name,
        phone: str(f, "phone") || null,
        passwordHash: await hashPassword(password),
        roles: roleId ? { create: { roleId, cityId: str(f, "cityId") || null } } : undefined,
      },
    });
    await audit(u.id, "user.create", "User", user.id, { email, roleId });
    revalidatePath("/admin/tim");
    return { ok: `User ${email} dibuat` };
  } catch (e) {
    return fail(e);
  }
}

export async function addUserRole(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("users.manage");
    const userId = str(f, "userId");
    const roleId = str(f, "roleId");
    const cityId = str(f, "cityId") || null;
    const dup = await db.userRole.findFirst({ where: { userId, roleId, cityId } });
    if (!dup) await db.userRole.create({ data: { userId, roleId, cityId } });
    await audit(u.id, "user.role_add", "User", userId, { roleId, cityId });
    revalidatePath("/admin/tim");
    return { ok: "Role ditambahkan" };
  } catch (e) {
    return fail(e);
  }
}

export async function removeUserRole(f: FormData) {
  const u = await requirePerm("users.manage");
  const ur = await db.userRole.findUnique({ where: { id: str(f, "id") }, include: { role: true } });
  if (!ur) return;
  if (ur.role.key === "owner") {
    const owners = await db.userRole.count({ where: { role: { key: "owner" }, cityId: null } });
    if (owners <= 1 && ur.cityId === null) return; // jangan hapus Owner terakhir
  }
  await db.userRole.delete({ where: { id: ur.id } });
  await audit(u.id, "user.role_remove", "User", ur.userId, { roleId: ur.roleId, cityId: ur.cityId });
  revalidatePath("/admin/tim");
}

export async function toggleUser(f: FormData) {
  const u = await requirePerm("users.manage");
  const id = str(f, "id");
  if (id === u.id) return; // tidak bisa menonaktifkan diri sendiri
  const target = await db.user.findUnique({ where: { id } });
  if (!target) return;
  await db.user.update({ where: { id }, data: { active: !target.active } });
  await audit(u.id, target.active ? "user.deactivate" : "user.activate", "User", id);
  revalidatePath("/admin/tim");
}

export async function saveRole(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("users.manage");
    const id = str(f, "id");
    const name = str(f, "name");
    if (!name) return { error: "Isi nama role" };
    const permissions = f.getAll("permissions").map(String).filter((p) => (ALL_PERMISSIONS as string[]).includes(p));
    if (id) {
      const role = await db.role.findUnique({ where: { id } });
      if (role?.key === "owner") return { error: "Izin Owner tidak bisa diubah" };
      await db.role.update({ where: { id }, data: { name, permissions } });
    } else {
      const key = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (await db.role.findUnique({ where: { key } })) return { error: "Role dengan nama itu sudah ada" };
      await db.role.create({ data: { key, name, permissions } });
    }
    await audit(u.id, id ? "role.update" : "role.create", "Role", id || undefined, { name, permissions });
    revalidatePath("/admin/tim");
    return { ok: "Role disimpan" };
  } catch (e) {
    return fail(e);
  }
}

// ───────── Sesi (check-in QR) ─────────

export async function checkInAction(_: FormState, f: FormData): Promise<FormState> {
  let bookingId: string;
  try {
    const b = await checkIn(str(f, "token"), await requireUser());
    bookingId = b.id;
  } catch (e) {
    return fail(e);
  }
  redirect(`/fotografer/sesi/${bookingId}`);
}

export async function finishSessionAction(bookingId: string) {
  await finishSession(bookingId, "STAFF", await requireUser());
  revalidatePath(`/fotografer/sesi/${bookingId}`);
  revalidatePath(`/admin/bookings/${bookingId}`);
}

export async function photographerLateAction(bookingId: string) {
  const { photographerLate } = await import("@/lib/session");
  await photographerLate(bookingId, await requireUser());
  revalidatePath(`/fotografer/sesi/${bookingId}`);
  revalidatePath(`/admin/bookings/${bookingId}`);
}

// ───────── Fotografer & portfolio ─────────

export async function assignPhotographer(_: FormState, f: FormData): Promise<FormState> {
  try {
    const b = await bookingOr404(str(f, "bookingId"));
    const u = await requirePerm("bookings.manage", b.cityId);
    const photographerId = str(f, "photographerId") || null;
    if (photographerId) {
      const p = await db.user.findFirst({
        where: { id: photographerId, active: true, roles: { some: { role: { permissions: { has: "gallery.manage" } } } } },
      });
      if (!p) return { error: "Fotografer tidak valid" };
      const busy = await db.timeBlock.findFirst({ where: { userId: photographerId, startAt: { lt: b.endAt }, endAt: { gt: b.startAt } } });
      if (busy) return { error: `${p.name} menandai jam itu tidak tersedia (${busy.reason ?? "blok jadwal"}).` };
    }
    if (photographerId === b.photographerId) return { ok: "Fotografer tidak berubah" };
    await db.booking.update({ where: { id: b.id }, data: assignedData(photographerId) });
    await audit(u.id, "booking.assign", "Booking", b.id, { photographerId });
    const prev = b.photographerId;
    if (prev && b.photographerAskedAt) after(() => tellPhotographerCancelled(b.id, prev)); // fotografer lama: sesi dicabut
    if (photographerId) after(() => askPhotographer(b.id, { force: true }));
    revalidatePath(`/admin/bookings/${b.id}`);
    return { ok: photographerId ? "Fotografer ditugaskan" : "Penugasan dilepas" };
  } catch (e) {
    return fail(e);
  }
}

export async function togglePortfolioPhoto(photoId: string) {
  const photo = await db.photo.findUnique({ where: { id: photoId }, include: { gallery: { include: { booking: true } } } });
  if (!photo) return;
  const u = await requirePerm("gallery.publish", photo.gallery.booking.cityId);
  await db.photo.update({ where: { id: photo.id }, data: { portfolio: !photo.portfolio } });
  await audit(u.id, photo.portfolio ? "portfolio.remove" : "portfolio.add", "Photo", photo.id);
  revalidatePath(`/admin/bookings/${photo.gallery.bookingId}`);
  revalidatePath("/");
}

// ───────── Akun saya ─────────

export async function changePassword(_: FormState, f: FormData): Promise<FormState> {
  try {
    const bcrypt = (await import("bcryptjs")).default;
    const me = await requireUser();
    const current = String(f.get("current") ?? "");
    const next = String(f.get("next") ?? "");
    if (next.length < PASSWORD_MIN) return { error: `Password baru minimal ${PASSWORD_MIN} karakter` };
    if (next !== String(f.get("confirm") ?? "")) return { error: "Konfirmasi password tidak sama" };
    const user = await db.user.findUniqueOrThrow({ where: { id: me.id } });
    if (!(await bcrypt.compare(current, user.passwordHash))) return { error: "Password lama salah" };
    await db.user.update({ where: { id: me.id }, data: { passwordHash: await hashPassword(next) } });
    await audit(me.id, "user.password_change", "User", me.id);
    return { ok: "Password diganti" };
  } catch (e) {
    return fail(e);
  }
}

// ───────── Kupon ─────────

export async function saveCoupon(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("coupons.manage");
    const { normCode } = await import("@/lib/coupon");
    const id = str(f, "id");
    const code = normCode(str(f, "code"));
    const name = str(f, "name");
    const type = str(f, "type") === "AMOUNT" ? "AMOUNT" : "PERCENT";
    const value = num(f, "value");
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return { error: "Kode 3–30 karakter: huruf, angka, - atau _" };
    if (!name) return { error: "Isi nama kupon" };
    if (!value || value <= 0 || (type === "PERCENT" && value > 100)) return { error: type === "PERCENT" ? "Persen 1–100" : "Isi nominal potongan" };
    const date = (k: string, end = false) => {
      const v = str(f, k);
      return v ? new Date(`${v}T${end ? "23:59:59" : "00:00:00"}+08:00`) : null;
    };
    const data = {
      code,
      name,
      type: type as "PERCENT" | "AMOUNT",
      value,
      maxDiscount: num(f, "maxDiscount"),
      minSubtotal: num(f, "minSubtotal"),
      validFrom: date("validFrom"),
      validUntil: date("validUntil", true),
      usageLimit: num(f, "usageLimit"),
      perClientLimit: num(f, "perClientLimit") ?? 1,
      cityId: str(f, "cityId") || null,
      active: f.get("active") === "on",
    };
    const dup = await db.coupon.findUnique({ where: { code } });
    if (dup && dup.id !== id) return { error: "Kode kupon sudah dipakai" };
    if (id) await db.coupon.update({ where: { id }, data });
    else await db.coupon.create({ data });
    await audit(u.id, id ? "coupon.update" : "coupon.create", "Coupon", id || undefined, data);
    revalidatePath("/admin/kupon");
    return { ok: `Kupon ${code} disimpan` };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteCoupon(id: string) {
  const u = await requirePerm("coupons.manage");
  const c = await db.coupon.findUnique({ where: { id }, include: { _count: { select: { redemptions: true } } } });
  if (!c) return;
  // Kupon yang sudah dipakai dinonaktifkan saja, supaya riwayat booking tetap utuh.
  if (c._count.redemptions > 0) await db.coupon.update({ where: { id }, data: { active: false } });
  else await db.coupon.delete({ where: { id } });
  await audit(u.id, c._count.redemptions ? "coupon.deactivate" : "coupon.delete", "Coupon", id, { code: c.code });
  revalidatePath("/admin/kupon");
}

/** Hapus pembayaran yang salah input (khusus izin payments.delete, bawaan hanya Owner). */
/** Hapus biaya tambahan (EXTRA) yang salah input: total dihitung ulang, invoice online yang nominalnya tak cocok dibatalkan. */
export async function deleteExtraItem(itemId: string) {
  const item = await db.bookingItem.findUnique({ where: { id: itemId }, include: { booking: true } });
  if (!item || item.kind !== "EXTRA") return;
  const b = item.booking;
  const u = await requirePerm("payments.manage", b.cityId);
  const { quote } = await import("@/lib/pricing");
  const rest = await db.bookingItem.findMany({ where: { bookingId: b.id, NOT: { id: item.id } } });
  const q = quote(
    rest.map((i) => i.amount),
    { enabled: !!b.taxName, name: b.taxName ?? "", rateBp: b.taxRateBp, inclusive: b.taxInclusive },
    0,
    b.discountAmount,
  );
  await db.$transaction([
    db.bookingItem.delete({ where: { id: item.id } }),
    db.booking.update({ where: { id: b.id }, data: { subtotal: q.subtotal, taxAmount: q.taxAmount, total: q.total } }),
  ]);
  const due = q.total - b.paidAmount;
  await db.onlinePayment.updateMany({ where: { bookingId: b.id, status: "PENDING", amount: { not: Math.max(0, due) } }, data: { status: "EXPIRED" } });
  await audit(u.id, "booking.extra.delete", "Booking", b.id, { name: item.name, amount: item.amount, totalBefore: b.total, totalAfter: q.total });
  revalidatePath(`/admin/bookings/${b.id}`);
  revalidatePath(`/b/${b.code}`);
}

export async function deletePayment(paymentId: string) {
  const p = await db.payment.findUnique({ where: { id: paymentId }, include: { booking: true } });
  if (!p) return;
  const u = await requirePerm("payments.delete", p.booking.cityId);
  await db.$transaction(async (tx) => {
    await tx.payment.delete({ where: { id: p.id } });
    const sum = await tx.payment.aggregate({ where: { bookingId: p.bookingId }, _sum: { amount: true } });
    const paid = sum._sum.amount ?? 0;
    const b = p.booking;
    // DP batal tercatat dan sesi belum dimulai → kembali ke Menunggu DP.
    const revert = b.status === "CONFIRMED" && !b.checkedInAt && paid < b.depositAmount;
    await tx.booking.update({
      where: { id: b.id },
      data: { paidAmount: paid, ...(revert ? { status: "PENDING_DP", confirmedAt: null } : {}) },
    });
  });
  await audit(u.id, "payment.delete", "Booking", p.bookingId, { kind: p.kind, amount: p.amount, method: p.method, paidAt: p.paidAt });
  revalidatePath(`/admin/bookings/${p.bookingId}`);
}

export async function deleteCity(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("cities.manage");
    const id = str(f, "id");
    const city = await db.city.findUnique({ where: { id }, include: { _count: { select: { bookings: true } } } });
    if (!city) return { error: "Kota tidak ditemukan" };
    if (city._count.bookings > 0) {
      return { error: `${city.name} sudah punya ${city._count.bookings} booking, jadi tidak bisa dihapus (riwayat & laporan akan hilang). Nonaktifkan saja.` };
    }
    await db.$transaction([
      db.userRole.deleteMany({ where: { cityId: id } }),
      db.city.delete({ where: { id } }), // harga, hari libur, kupon kota ikut terhapus
    ]);
    await audit(u.id, "city.delete", "City", id, { name: city.name, slug: city.slug });
    revalidatePath("/admin/kota");
    revalidatePath("/");
    return { ok: `Kota ${city.name} dihapus` };
  } catch (e) {
    return fail(e);
  }
}

// ───────── Portfolio manual ─────────

export async function deletePortfolioItem(id: string) {
  const u = await requirePerm("portfolio.manage");
  const item = await db.portfolioItem.findUnique({ where: { id } });
  if (!item) return;
  await db.portfolioItem.delete({ where: { id } });
  await removePortfolioFiles([item]);
  if (item.albumId) {
    await db.portfolioAlbum.updateMany({ where: { id: item.albumId, coverId: id }, data: { coverId: null } });
    revalidatePath(`/admin/portfolio/album/${item.albumId}`);
  }
  await audit(u.id, "portfolio.delete", "PortfolioItem", id);
  revalidatePath("/admin/portfolio");
  revalidatePath("/");
}

async function removePortfolioFiles(items: { webKey: string; thumbKey: string; origKey: string | null }[]) {
  const keys = items.flatMap((i) => [i.webKey, i.thumbKey, i.origKey]).filter((k): k is string => !!k);
  await Promise.all(keys.map((k) => storage().remove(k).catch(() => {})));
}

// ───────── Tagihan pelunasan (link bayar online baru) ─────────

/**
 * Kirim tagihan sisa pembayaran ke klien: (opsional) tambah biaya tambahan ke booking, batalkan invoice online
 * lama yang nominalnya sudah tidak cocok, lalu email link bayar. Link = halaman booking (tanpa login) bagian bayar.
 */
export async function requestBalance(_: FormState, f: FormData): Promise<FormState> {
  try {
    const b = await bookingOr404(str(f, "bookingId"));
    const u = await requirePerm("payments.manage", b.cityId);
    if (b.status === "CANCELLED") return { error: "Booking sudah dibatalkan" };
    const extraName = str(f, "extraName").slice(0, 80);
    const extraAmount = num(f, "extraAmount") ?? 0;
    if (extraAmount < 0) return { error: "Biaya tambahan tidak boleh negatif" };
    if (extraAmount > 0 && !extraName) return { error: "Isi keterangan biaya tambahan (mis. Transport ke Bunaken)" };
    if (extraAmount > 0) {
      // Cegah dobel karena klik dua kali / kirim ulang: biaya yang sama persis dalam 10 menit terakhir.
      const dup = await db.bookingItem.findFirst({ where: { bookingId: b.id, kind: "EXTRA", name: extraName, amount: extraAmount } });
      const recent = dup && (await db.auditLog.findFirst({ where: { action: "payment.request", entityId: b.id, createdAt: { gte: new Date(Date.now() - 10 * 60_000) } } }));
      if (recent) return { error: `Biaya "${extraName}" ${rupiah(extraAmount)} baru saja ditambahkan. Kosongkan biaya tambahan untuk kirim ulang tagihan, atau hapus biaya yang dobel di panel Pembayaran.` };
      const { quote } = await import("@/lib/pricing");
      const items = await db.bookingItem.findMany({ where: { bookingId: b.id } });
      const q = quote(
        [...items.map((i) => i.amount), extraAmount],
        { enabled: !!b.taxName, name: b.taxName ?? "", rateBp: b.taxRateBp, inclusive: b.taxInclusive },
        0,
        b.discountAmount,
      );
      await db.$transaction([
        db.bookingItem.create({ data: { bookingId: b.id, kind: "EXTRA", refId: u.id, name: extraName, qty: 1, unitPrice: extraAmount, amount: extraAmount } }),
        db.booking.update({ where: { id: b.id }, data: { subtotal: q.subtotal, taxAmount: q.taxAmount, total: q.total } }),
      ]);
    }
    const fresh = await db.booking.findUniqueOrThrow({ where: { id: b.id }, select: { total: true, paidAmount: true, code: true } });
    const due = fresh.total - fresh.paidAmount;
    if (due <= 0) return { error: "Booking ini sudah lunas, tidak ada yang perlu ditagih" };
    // Invoice online lama dengan nominal lain → tandai kedaluwarsa supaya klien memilih ulang dengan nominal baru.
    // (Kalau ternyata tetap dibayar, callback tetap mencatatnya.)
    await db.onlinePayment.updateMany({ where: { bookingId: b.id, status: "PENDING", amount: { not: due } }, data: { status: "EXPIRED" } });
    const sendMail = f.get("sendEmail") === "on";
    const note = extraAmount > 0 ? `${extraName} ${rupiah(extraAmount)}` : undefined;
    // Belum DP: kirim invoice terbaru (instruksi DP + total baru). Sudah DP: tagihan pelunasan.
    const pendingDp = b.status === "PENDING_DP";
    if (sendMail) after(() => notifyBooking(pendingDp ? "bookingCreated" : "balanceRequest", b.id, { note, updated: pendingDp && extraAmount > 0 }));
    await audit(u.id, "payment.request", "Booking", b.id, { due, extraName: extraName || null, extraAmount, email: sendMail, pendingDp });
    revalidatePath(`/admin/bookings/${b.id}`);
    revalidatePath(`/b/${fresh.code}`);
    return {
      ok: pendingDp
        ? `Invoice baru siap: total ${rupiah(fresh.total)}${sendMail ? " & email terkirim ke klien" : ""}.`
        : `Tagihan ${rupiah(due)} siap${sendMail ? " & email terkirim ke klien" : ""}. Kirim juga lewat WhatsApp di bawah.`,
    };
  } catch (e) {
    return fail(e);
  }
}

/** Ubah nominal diskon booking (mis. nego harga). Total dihitung ulang; invoice online lama yang tidak cocok dibatalkan. */
export async function setDiscount(_: FormState, f: FormData): Promise<FormState> {
  try {
    const b = await bookingOr404(str(f, "bookingId"));
    const u = await requirePerm("payments.manage", b.cityId);
    if (["CANCELLED", "COMPLETED"].includes(b.status)) return { error: "Booking ini sudah tidak bisa diubah" };
    const raw = str(f, "discount").replace(/[^\d]/g, "");
    if (raw === "") return { error: "Isi nominal diskon (0 untuk menghapus diskon)" };
    const discount = Number(raw);
    const reason = str(f, "reason").slice(0, 200);
    if (discount === b.discountAmount) return { error: "Nominal diskon tidak berubah" };
    const { quote } = await import("@/lib/pricing");
    const items = await db.bookingItem.findMany({ where: { bookingId: b.id } });
    const q = quote(
      items.map((i) => i.amount),
      { enabled: !!b.taxName, name: b.taxName ?? "", rateBp: b.taxRateBp, inclusive: b.taxInclusive },
      0,
      discount,
    );
    if (discount > q.subtotal) return { error: `Diskon melebihi subtotal ${rupiah(q.subtotal)}` };
    if (q.total < b.paidAmount) return { error: `Total setelah diskon (${rupiah(q.total)}) lebih kecil dari yang sudah dibayar (${rupiah(b.paidAmount)}). Catat refund dulu bila perlu.` };
    await db.booking.update({
      where: { id: b.id },
      data: { discountAmount: q.discountAmount, subtotal: q.subtotal, taxAmount: q.taxAmount, total: q.total, depositAmount: Math.min(b.depositAmount, q.total) },
    });
    const due = q.total - b.paidAmount;
    await db.onlinePayment.updateMany({ where: { bookingId: b.id, status: "PENDING", amount: { not: Math.max(0, due) } }, data: { status: "EXPIRED" } });
    const sendMail = f.get("sendEmail") === "on" && due > 0;
    const note = `Diskon ${rupiah(q.discountAmount)}${reason ? ` (${reason})` : ""}`;
    if (sendMail) after(() => notifyBooking(b.status === "PENDING_DP" ? "bookingCreated" : "balanceRequest", b.id, { note, updated: true }));
    await audit(u.id, "booking.discount", "Booking", b.id, { from: b.discountAmount, to: q.discountAmount, reason: reason || null, totalBefore: b.total, totalAfter: q.total, email: sendMail });
    revalidatePath(`/admin/bookings/${b.id}`);
    revalidatePath(`/b/${b.code}`);
    return { ok: `Diskon ${rupiah(q.discountAmount)} disimpan. Total baru ${rupiah(q.total)}${sendMail ? " & invoice terbaru dikirim ke klien" : ""}.` };
  } catch (e) {
    return fail(e);
  }
}

/** Admin memindah jadwal langsung (tanpa permintaan klien, tidak memakai jatah reschedule klien). */
export async function adminReschedule(_: FormState, f: FormData): Promise<FormState> {
  try {
    const b = await db.booking.findUnique({ where: { id: str(f, "bookingId") }, include: { city: true } });
    if (!b) return { error: "Booking tidak ditemukan" };
    const u = await requirePerm("bookings.manage", b.cityId);
    if (!["PENDING_DP", "CONFIRMED"].includes(b.status) || b.checkedInAt) return { error: "Booking ini sudah tidak bisa dipindah jadwalnya" };
    const date = str(f, "date");
    const time = str(f, "time");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { error: "Isi tanggal & jam baru" };
    const startAt = localToUtc(date, time, b.city.timezone);
    if (startAt.getTime() < Date.now()) return { error: "Jadwal baru sudah lewat" };
    if (startAt.getTime() === b.startAt.getTime()) return { error: "Jadwal baru sama dengan jadwal sekarang" };
    const endAt = new Date(startAt.getTime() + (b.endAt.getTime() - b.startAt.getTime()));
    const note = str(f, "note").slice(0, 500);
    const result = await db.$transaction(async (tx) => {
      await lockSchedule(tx);
      const slot = await checkSlot(tx, b.city, startAt, endAt, { excludeBookingId: b.id, enforceHours: false });
      if (!slot.ok) return { problem: slot.reason };
      const keepPhotographer = !b.photographerId || slot.freeIds.includes(b.photographerId) || slot.freeIds.length === 0;
      const photographerId = keepPhotographer ? b.photographerId : slot.photographerId;
      const unpaid = b.paidAmount < b.total;
      await tx.booking.update({
        where: { id: b.id },
        data: {
          startAt,
          endAt,
          ...assignedData(photographerId),
          // Tenggat pelunasan ikut jadwal baru → pengingat otomatis dijadwalkan ulang.
          ...(unpaid ? { balanceReminderAt: null, balanceDueReminderAt: null } : {}),
        },
      });
      // Permintaan klien yang masih menunggu otomatis selesai karena jadwal sudah diatur tim.
      await tx.rescheduleRequest.updateMany({
        where: { bookingId: b.id, status: "PENDING" },
        data: { status: "REJECTED", decisionNote: "Jadwal sudah diatur langsung oleh tim Fazt", decidedById: u.id, decidedAt: new Date() },
      });
      await tx.rescheduleRequest.create({
        data: {
          bookingId: b.id,
          fromStartAt: b.startAt,
          toStartAt: startAt,
          reason: `Diubah oleh tim Fazt${note ? `: ${note}` : ""}`,
          status: "APPROVED",
          decisionNote: note || null,
          decidedById: u.id,
          decidedAt: new Date(),
        },
      });
      return { keepPhotographer };
    });
    if ("problem" in result && result.problem) return { error: SLOT_REASON[result.problem] };
    await audit(u.id, "reschedule.admin", "Booking", b.id, { from: b.startAt, to: startAt, note: note || null });
    if (f.get("sendEmail") === "on") after(() => notifyBooking("rescheduleApproved", b.id));
    after(() => askPhotographer(b.id, { force: true }));
    revalidatePath(`/admin/bookings/${b.id}`);
    revalidatePath(`/b/${b.code}`);
    revalidatePath("/admin");
    return {
      ok: result.keepPhotographer
        ? "Jadwal dipindah"
        : "Jadwal dipindah. Fotografer sebelumnya bentrok di jam baru, jadi otomatis diganti fotografer lain yang bebas.",
    };
  } catch (e) {
    return fail(e);
  }
}

// ───────── Album portfolio (wedding, prewed, dst.) ─────────

export async function saveAlbum(_: FormState, f: FormData): Promise<FormState> {
  let createdId: string | null = null;
  try {
    const u = await requirePerm("portfolio.manage");
    const id = str(f, "id");
    const title = str(f, "title");
    if (!title) return { error: "Isi judul album" };
    const { albumSlug } = await import("@/lib/album");
    let slug = albumSlug(str(f, "slug") || title);
    const taken = await db.portfolioAlbum.findFirst({ where: { slug, ...(id ? { NOT: { id } } : {}) }, select: { id: true } });
    if (taken) {
      if (str(f, "slug")) return { error: `Link /portfolio/album/${slug} sudah dipakai album lain` };
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    }
    const ed = str(f, "eventDate");
    if (ed && !/^\d{4}-\d{2}-\d{2}$/.test(ed)) return { error: "Tanggal acara tidak valid" };
    const pw = str(f, "downloadPassword");
    if (pw && pw.length < 4) return { error: "Password download minimal 4 karakter" };
    const internal = f.get("internal") === "on";
    const vpw = str(f, "viewPassword");
    if (vpw && vpw.length < 4) return { error: "Password lihat album minimal 4 karakter" };
    const had = id ? await db.portfolioAlbum.findUnique({ where: { id }, select: { viewHash: true } }) : null;
    if (internal && !vpw && !had?.viewHash) return { error: "Album internal wajib punya password lihat album" };
    const data = {
      title,
      slug,
      subtitle: str(f, "subtitle") || null,
      story: str(f, "story") || null,
      serviceId: str(f, "serviceId") || null,
      cityId: str(f, "cityId") || null,
      eventDate: ed ? new Date(`${ed}T00:00:00Z`) : null,
      featured: !internal && f.get("featured") === "on",
      internal,
      ...(internal ? (vpw ? { viewHash: await hashPassword(vpw) } : {}) : { viewHash: null }),
      active: f.get("active") === "on",
      sort: num(f, "sort") ?? 0,
      i18n: i18nFromForm(f, ["title", "subtitle", "story"]) ?? Prisma.DbNull,
      ...(pw ? { downloadHash: await hashPassword(pw) } : f.get("removePassword") === "on" ? { downloadHash: null } : {}),
    };
    const album = id ? await db.portfolioAlbum.update({ where: { id }, data }) : await db.portfolioAlbum.create({ data });
    // Layanan/kota album juga dipakai untuk filter foto-fotonya.
    await db.portfolioItem.updateMany({ where: { albumId: album.id }, data: { serviceId: album.serviceId, cityId: album.cityId } });
    await audit(u.id, id ? "album.update" : "album.create", "PortfolioAlbum", album.id, { passwordChanged: !!pw, internal, viewPasswordChanged: !!vpw });
    revalidatePath("/admin/portfolio");
    revalidatePath(`/admin/portfolio/album/${album.id}`);
    revalidatePath("/");
    if (!id) createdId = album.id;
    else return { ok: vpw ? "Album & password lihat tersimpan" : pw ? "Album & password download tersimpan" : "Album tersimpan" };
  } catch (e) {
    return fail(e);
  }
  redirect(`/admin/portfolio/album/${createdId}`);
}

export async function setAlbumCover(albumId: string, itemId: string) {
  const u = await requirePerm("portfolio.manage");
  await db.portfolioAlbum.update({ where: { id: albumId }, data: { coverId: itemId } });
  await audit(u.id, "album.cover", "PortfolioAlbum", albumId, { itemId });
  revalidatePath(`/admin/portfolio/album/${albumId}`);
  revalidatePath("/");
}

export async function deleteAlbum(albumId: string) {
  const u = await requirePerm("portfolio.manage");
  const items = await db.portfolioItem.findMany({ where: { albumId }, select: { webKey: true, thumbKey: true, origKey: true } });
  await db.portfolioAlbum.delete({ where: { id: albumId } }); // foto ikut terhapus (cascade)
  await removePortfolioFiles(items);
  await audit(u.id, "album.delete", "PortfolioAlbum", albumId, { photos: items.length });
  revalidatePath("/admin/portfolio");
  revalidatePath("/");
  redirect("/admin/portfolio");
}

// ───────── Kalender: libur kota & jam tidak tersedia ─────────

function blockRange(f: FormData, tz: string): { startAt: Date; endAt: Date } | string {
  const date = str(f, "date");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Isi tanggal";
  if (str(f, "allDay") === "1") {
    const until = str(f, "untilDate") || date;
    if (until < date) return "Tanggal akhir sebelum tanggal mulai";
    const [y, m, d] = until.split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    return { startAt: localToUtc(date, "00:00", tz), endAt: localToUtc(next, "00:00", tz) };
  }
  const start = str(f, "start");
  const end = str(f, "end");
  if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return "Isi jam mulai dan selesai";
  if (end <= start) return "Jam selesai harus setelah jam mulai";
  return { startAt: localToUtc(date, start, tz), endAt: localToUtc(date, end, tz) };
}

/** Owner/admin: hari atau jam libur untuk satu kota. Booking baru di rentang ini ditolak. */
export async function addCityBlock(_: FormState, f: FormData): Promise<FormState> {
  try {
    const cityId = str(f, "cityId");
    const u = await requirePerm("schedule.manage", cityId);
    const city = await db.city.findUniqueOrThrow({ where: { id: cityId } });
    const r = blockRange(f, city.timezone);
    if (typeof r === "string") return { error: r };
    await db.timeBlock.create({ data: { cityId, ...r, reason: str(f, "reason") || "Libur", createdById: u.id } });
    const clash = await db.booking.count({
      where: { cityId, status: { notIn: ["CANCELLED"] }, startAt: { lt: r.endAt }, endAt: { gt: r.startAt } },
    });
    await audit(u.id, "schedule.offday_add", "City", cityId, r);
    revalidatePath("/admin/kalender");
    return { ok: clash ? `Libur disimpan. Perhatian: sudah ada ${clash} booking di rentang ini, hubungi kliennya.` : "Libur disimpan. Booking baru di rentang ini otomatis ditolak." };
  } catch (e) {
    return fail(e);
  }
}

/** Fotografer: blok jam/hari tidak tersedia miliknya sendiri. */
export async function addMyBlock(_: FormState, f: FormData): Promise<FormState> {
  try {
    const me = await requirePerm("gallery.manage");
    const tz = str(f, "tz") || "Asia/Makassar";
    const r = blockRange(f, tz);
    if (typeof r === "string") return { error: r };
    await db.timeBlock.create({ data: { userId: me.id, ...r, reason: str(f, "reason") || "Tidak tersedia", createdById: me.id } });
    const clash = await db.booking.count({
      where: { photographerId: me.id, status: { in: ["PENDING_DP", "CONFIRMED"] }, startAt: { lt: r.endAt }, endAt: { gt: r.startAt } },
    });
    revalidatePath("/fotografer/kalender");
    return { ok: clash ? `Disimpan. Perhatian: kamu masih ditugaskan di ${clash} sesi pada rentang ini, kabari admin.` : "Disimpan. Kamu tidak akan ditugaskan di jam ini." };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteTimeBlock(id: string) {
  const me = await requireUser();
  const b = await db.timeBlock.findUnique({ where: { id } });
  if (!b) return;
  const allowed = b.userId === me.id || (b.cityId ? userCan(me, "schedule.manage", b.cityId) : userCan(me, "bookings.manage"));
  if (!allowed) throw new Error("Tidak punya izin");
  await db.timeBlock.delete({ where: { id } });
  await audit(me.id, "schedule.block_delete", "TimeBlock", id);
  revalidatePath("/admin/kalender");
  revalidatePath("/fotografer/kalender");
}

// ───────── Hapus data (khusus izin records.delete, bawaan hanya Owner) ─────────

async function removePhotoFiles(galleryId: string) {
  const photos = await db.photo.findMany({ where: { galleryId }, select: { originalKey: true, webKey: true, thumbKey: true } });
  await Promise.all(photos.flatMap((p) => [p.originalKey, p.webKey, p.thumbKey]).map((k) => storage().remove(k).catch(() => {})));
  return photos.length;
}

/** Hapus semua foto galeri. Link galeri lama ikut mati (token diganti). */
export async function deleteGallery(bookingId: string) {
  const b = await db.booking.findUnique({ where: { id: bookingId }, include: { gallery: true } });
  if (!b?.gallery) return;
  const u = await requirePerm("records.delete", b.cityId);
  const n = await removePhotoFiles(b.gallery.id);
  const { galleryToken } = await import("@/lib/util");
  await db.$transaction([
    db.photo.deleteMany({ where: { galleryId: b.gallery.id } }),
    db.gallery.update({ where: { id: b.gallery.id }, data: { token: galleryToken() } }),
    // Galeri yang sudah terbit kembali ke tahap "sudah dipotret" agar bisa diupload ulang.
    ...(b.status === "PUBLISHED" ? [db.booking.update({ where: { id: b.id }, data: { status: "SHOT", publishedAt: null } })] : []),
  ]);
  await audit(u.id, "gallery.delete", "Booking", b.id, { photos: n });
  revalidatePath(`/admin/bookings/${b.id}`);
}

/** Hapus booking beserta pembayaran, galeri, dan fotonya. */
export async function deleteBooking(bookingId: string) {
  const b = await db.booking.findUnique({ where: { id: bookingId }, include: { gallery: true, client: true, payments: true } });
  if (!b) return;
  const u = await requirePerm("records.delete", b.cityId);
  if (b.gallery) await removePhotoFiles(b.gallery.id);
  await db.booking.delete({ where: { id: b.id } });
  await audit(u.id, "booking.delete", "Booking", b.id, {
    code: b.code,
    client: b.client.name,
    startAt: b.startAt,
    total: b.total,
    paid: b.paidAmount,
    payments: b.payments.map((p) => ({ kind: p.kind, amount: p.amount, method: p.method })),
  });
  revalidatePath("/admin/bookings");
  redirect("/admin/bookings");
}

/** Hapus akun tim. Riwayat (pembayaran, check-in, audit) tetap ada tanpa nama pengguna. */
export async function deleteUser(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("records.delete");
    const id = str(f, "id");
    if (id === u.id) return { error: "Tidak bisa menghapus akun sendiri" };
    const target = await db.user.findUnique({ where: { id }, include: { roles: { include: { role: true } } } });
    if (!target) return { error: "User tidak ditemukan" };
    if (target.roles.some((r) => r.role.key === "owner" && r.cityId === null)) {
      const owners = await db.userRole.count({ where: { role: { key: "owner" }, cityId: null, user: { active: true } } });
      if (owners <= 1) return { error: "Tidak bisa menghapus Owner terakhir" };
    }
    await db.$transaction([
      db.booking.updateMany({ where: { photographerId: id }, data: { photographerId: null } }),
      db.booking.updateMany({ where: { checkedInById: id }, data: { checkedInById: null } }),
      db.payment.updateMany({ where: { recordedById: id }, data: { recordedById: null } }),
      db.timeBlock.updateMany({ where: { createdById: id }, data: { createdById: null } }),
      db.auditLog.updateMany({ where: { userId: id }, data: { userId: null } }),
      db.user.delete({ where: { id } }),
    ]);
    await audit(u.id, "user.delete", "User", id, { email: target.email, name: target.name });
    revalidatePath("/admin/tim");
    return { ok: `${target.name} dihapus` };
  } catch (e) {
    return fail(e);
  }
}

/**
 * Hapus akun klien (khusus Owner). Data pribadi & login dihapus.
 * Booking yang sudah ada pembayarannya tetap disimpan (catatan keuangan) dengan nama "Klien dihapus";
 * booking tanpa pembayaran ikut dihapus beserta galerinya.
 */
export async function deleteClient(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("records.delete");
    const id = str(f, "id");
    const c = await db.client.findUnique({ where: { id }, include: { bookings: { include: { gallery: true, _count: { select: { payments: true } } } } } });
    if (!c) return { error: "Klien tidak ditemukan" };
    const keep = c.bookings.filter((b) => b.paidAmount > 0 || b._count.payments > 0);
    const drop = c.bookings.filter((b) => !keep.includes(b));
    for (const b of drop) if (b.gallery) await removePhotoFiles(b.gallery.id);
    if (c.avatarKey) await storage().remove(c.avatarKey).catch(() => {});
    await db.$transaction([
      db.booking.deleteMany({ where: { id: { in: drop.map((b) => b.id) } } }),
      ...(c.email ? [db.passwordReset.deleteMany({ where: { email: c.email } })] : []),
      ...(keep.length
        ? [
            db.coupon.deleteMany({ where: { clientId: c.id, redemptions: { none: {} } } }),
            db.client.update({
              where: { id: c.id },
              data: { name: "Klien dihapus", phone: "-", email: null, passwordHash: null, birthDate: null, avatarKey: null, referralCode: null, lastLoginAt: null },
            }),
          ]
        : [db.client.delete({ where: { id: c.id } })]),
    ]);
    await audit(u.id, "client.delete", "Client", c.id, { name: c.name, email: c.email, bookingsDeleted: drop.length, bookingsKept: keep.length });
    revalidatePath("/admin/klien");
    return {
      ok: keep.length
        ? `Akun ${c.name} dihapus. ${keep.length} booking berbayar tetap disimpan tanpa data pribadi.`
        : `Akun ${c.name} beserta ${drop.length} booking-nya dihapus.`,
    };
  } catch (e) {
    return fail(e);
  }
}

/** Aturan mitra fotografer (batas upload, pembatalan, pencairan) + terbitkan versi S&K baru. Khusus Owner. */
export async function savePartnerRules(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("records.delete");
    const { getSetting, saveSetting } = await import("@/lib/settings");
    const cur = await getSetting("partner");
    const n = (k: string, min: number, max: number) => {
      const v = num(f, k);
      if (v === null || v < min || v > max) throw new Error(`Nilai ${k} harus ${min}–${max}`);
      return v;
    };
    const next = { ...cur, uploadHours: n("uploadHours", 1, 48), cancelNoticeHours: n("cancelNoticeHours", 1, 168), payoutDays: n("payoutDays", 1, 14) };
    const bump = f.get("bump") === "on";
    if (bump) {
      const [major, minor] = cur.termsVersion.split(".").map(Number);
      next.termsVersion = `${major || 1}.${(minor || 0) + 1}`;
      next.termsDate = new Date().toISOString().slice(0, 10);
    }
    await saveSetting("partner", next);
    await audit(u.id, "settings.partner", "AppSetting", "partner", next);
    revalidatePath("/admin/fotografer");
    return { ok: bump ? `Aturan disimpan. S&K versi ${next.termsVersion} terbit; semua mitra diminta setuju ulang.` : "Aturan mitra disimpan" };
  } catch (e) {
    return fail(e);
  }
}

// ───────── FAQ ─────────

export async function saveFaq(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("content.manage");
    const id = str(f, "id");
    const question = str(f, "question");
    const answer = str(f, "answer");
    if (question.length < 3 || answer.length < 2) return { error: "Isi pertanyaan dan jawaban" };
    const data = { question, answer, sort: num(f, "sort") ?? 0, active: f.get("active") === "on", i18n: i18nFromForm(f, ["question", "answer"]) ?? Prisma.DbNull };
    if (id) await db.faq.update({ where: { id }, data });
    else await db.faq.create({ data });
    await audit(u.id, id ? "faq.update" : "faq.create", "Faq", id || undefined);
    revalidatePath("/admin/faq");
    revalidatePath("/faq");
    revalidatePath("/");
    return { ok: "FAQ disimpan" };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteFaq(id: string) {
  const u = await requirePerm("content.manage");
  await db.faq.delete({ where: { id } }).catch(() => {});
  await audit(u.id, "faq.delete", "Faq", id);
  revalidatePath("/admin/faq");
  revalidatePath("/faq");
  revalidatePath("/");
}

// ───────── Promo / launch deal ─────────

export async function savePromo(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("content.manage");
    const id = str(f, "id");
    const title = str(f, "title");
    if (!title) return { error: "Isi judul promo" };
    const tz = "Asia/Makassar";
    const sd = str(f, "startDate");
    const ed = str(f, "endDate");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sd) || !/^\d{4}-\d{2}-\d{2}$/.test(ed)) return { error: "Isi tanggal mulai dan selesai" };
    if (ed < sd) return { error: "Tanggal selesai sebelum tanggal mulai" };
    const startAt = localToUtc(sd, str(f, "startTime") || "00:00", tz);
    const endAt = localToUtc(ed, str(f, "endTime") || "23:59", tz);
    const ctaUrl = str(f, "ctaUrl");
    if (ctaUrl && !/^(\/|https:\/\/)/.test(ctaUrl)) return { error: "Link tombol harus diawali / atau https://" };
    const couponCode = str(f, "couponCode").toUpperCase();
    if (couponCode && !(await db.coupon.findUnique({ where: { code: couponCode } }))) return { error: `Kupon ${couponCode} tidak ditemukan` };
    const data = {
      title,
      body: str(f, "body") || null,
      badge: str(f, "badge") || null,
      ctaLabel: str(f, "ctaLabel") || null,
      ctaUrl: ctaUrl || null,
      couponCode: couponCode || null,
      startAt,
      endAt,
      cityIds: f.getAll("cityIds").map(String).filter(Boolean),
      showPopup: f.get("showPopup") === "on",
      active: f.get("active") === "on",
      sort: num(f, "sort") ?? 0,
      i18n: i18nFromForm(f, ["title", "body", "badge", "ctaLabel"]) ?? Prisma.DbNull,
    };
    const promo = id ? await db.promo.update({ where: { id }, data }) : await db.promo.create({ data });

    const image = f.get("image");
    if (image instanceof File && image.size > 0) {
      if (image.size > 8 * 1024 * 1024) return { error: "Gambar maksimal 8 MB (promo tetap tersimpan tanpa gambar baru)" };
      const sharp = (await import("sharp")).default;
      const buf = await sharp(Buffer.from(await image.arrayBuffer())).rotate().resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 84 }).toBuffer();
      const key = `promo/${promo.id}-${Date.now()}.jpg`;
      await storage().put(key, buf, "image/jpeg");
      if (promo.imageKey) await storage().remove(promo.imageKey).catch(() => {});
      await db.promo.update({ where: { id: promo.id }, data: { imageKey: key } });
    } else if (f.get("removeImage") === "on" && promo.imageKey) {
      await storage().remove(promo.imageKey).catch(() => {});
      await db.promo.update({ where: { id: promo.id }, data: { imageKey: null } });
    }
    await audit(u.id, id ? "promo.update" : "promo.create", "Promo", promo.id, { title, startAt, endAt, cityIds: data.cityIds });
    revalidatePath("/admin/promo");
    revalidatePath("/promo");
    revalidatePath("/");
    return { ok: `Promo "${title}" disimpan` };
  } catch (e) {
    return fail(e);
  }
}

export async function deletePromo(id: string) {
  const u = await requirePerm("content.manage");
  const p = await db.promo.findUnique({ where: { id } });
  if (!p) return;
  await db.promo.delete({ where: { id } });
  if (p.imageKey) await storage().remove(p.imageKey).catch(() => {});
  await audit(u.id, "promo.delete", "Promo", id, { title: p.title });
  revalidatePath("/admin/promo");
  revalidatePath("/promo");
  revalidatePath("/");
}

// ───────── Bukti bayar dari klien ─────────

export async function reviewProof(_: FormState, f: FormData): Promise<FormState> {
  try {
    const proof = await db.paymentProof.findUnique({ where: { id: str(f, "proofId") }, include: { booking: true } });
    if (!proof) return { error: "Bukti bayar tidak ditemukan" };
    const b = proof.booking;
    const u = await requirePerm("payments.manage", b.cityId);
    if (proof.status !== "PENDING") return { error: "Bukti ini sudah dicek" };

    if (str(f, "decision") === "reject") {
      const note = str(f, "note");
      if (!note) return { error: "Tulis alasan penolakan (tampil ke klien)" };
      await db.paymentProof.update({ where: { id: proof.id }, data: { status: "REJECTED", reviewNote: note, reviewedById: u.id, reviewedAt: new Date() } });
      await audit(u.id, "proof.reject", "Booking", b.id, { proofId: proof.id, note });
      after(() => notifyBooking("proofRejected", b.id, { note }));
      revalidatePath(`/admin/bookings/${b.id}`);
      return { ok: "Bukti bayar ditolak" };
    }

    const amount = num(f, "amount") ?? proof.amount;
    if (amount <= 0) return { error: "Nominal tidak valid" };
    if (b.paidAmount + amount > b.total) return { error: `Melebihi sisa tagihan (Rp${Math.max(0, b.total - b.paidAmount).toLocaleString("id-ID")})` };
    const kind = b.paidAmount < b.depositAmount ? "DP" : "PELUNASAN";
    await db.$transaction(async (tx) => {
      // Klaim bukti dulu supaya dua orang yang klik bersamaan tidak mencatat dua kali.
      const claimed = await tx.paymentProof.updateMany({ where: { id: proof.id, status: "PENDING" }, data: { status: "APPROVED", reviewedById: u.id, reviewedAt: new Date() } });
      if (!claimed.count) throw new Error("Bukti ini sudah dicek");
      const fresh = await tx.booking.findUniqueOrThrow({ where: { id: b.id } });
      const payment = await tx.payment.create({
        data: {
          bookingId: b.id,
          kind,
          amount,
          method: "transfer",
          note: `${proof.bankName} a.n. ${proof.accountName}${proof.accountNumber ? ` (${proof.accountNumber})` : ""} · bukti klien`,
          recordedById: u.id,
        },
      });
      await tx.paymentProof.update({ where: { id: proof.id }, data: { paymentId: payment.id, amount } });
      const paid = fresh.paidAmount + amount;
      const confirm = fresh.status === "PENDING_DP" && paid >= fresh.depositAmount;
      await tx.booking.update({ where: { id: b.id }, data: { paidAmount: paid, ...(confirm ? { status: "CONFIRMED", confirmedAt: new Date() } : {}) } });
    });
    await audit(u.id, "proof.approve", "Booking", b.id, { proofId: proof.id, amount, kind });
    // Email ke klien dikirim lebih dulu; langkah lain berjalan terpisah agar error di sana tidak menghentikannya.
    after(() => notifyBooking("paymentReceived", b.id, { amount }));
    after(() => grantReferralReward(b.id).catch((e) => console.error("[referral]", (e as Error).message)));
    after(() => maybePurchase(b.id));
    after(() => askPhotographer(b.id));
    revalidatePath(`/admin/bookings/${b.id}`);
    revalidatePath(`/b/${b.code}`);
    revalidatePath("/admin");
    return { ok: `Pembayaran ${kind} Rp${amount.toLocaleString("id-ID")} dikonfirmasi` };
  } catch (e) {
    return fail(e);
  }
}

// ───────── Reschedule dari klien ─────────

export async function decideReschedule(_: FormState, f: FormData): Promise<FormState> {
  try {
    const req = await db.rescheduleRequest.findUnique({ where: { id: str(f, "requestId") }, include: { booking: { include: { city: true } } } });
    if (!req) return { error: "Permintaan tidak ditemukan" };
    const b = req.booking;
    const u = await requirePerm("bookings.manage", b.cityId);
    if (req.status !== "PENDING") return { error: "Permintaan ini sudah diputuskan" };
    const note = str(f, "note") || null;

    if (str(f, "decision") === "reject") {
      if (!note) return { error: "Tulis alasan penolakan (tampil ke klien)" };
      await db.rescheduleRequest.update({ where: { id: req.id }, data: { status: "REJECTED", decisionNote: note, decidedById: u.id, decidedAt: new Date() } });
      await audit(u.id, "reschedule.reject", "Booking", b.id, { note });
      after(() => notifyBooking("rescheduleRejected", b.id, { note }));
      revalidatePath(`/admin/bookings/${b.id}`);
      return { ok: "Reschedule ditolak" };
    }

    if (!["PENDING_DP", "CONFIRMED"].includes(b.status) || b.checkedInAt) return { error: "Booking ini sudah tidak bisa dipindah jadwalnya" };
    const startAt = req.toStartAt;
    const endAt = new Date(startAt.getTime() + (b.endAt.getTime() - b.startAt.getTime()));
    const result = await db.$transaction(async (tx) => {
      await lockSchedule(tx);
      const slot = await checkSlot(tx, b.city, startAt, endAt, { excludeBookingId: b.id, enforceHours: false });
      if (!slot.ok) return { problem: slot.reason };
      // Fotografer lama tetap bila bebas di jam baru; kalau tidak, diganti fotografer lain yang bebas.
      const keepPhotographer = !b.photographerId || slot.freeIds.includes(b.photographerId) || slot.freeIds.length === 0;
      const photographerId = keepPhotographer ? b.photographerId : slot.photographerId;
      await tx.booking.update({
        where: { id: b.id },
        // Jam berubah → fotografer diminta konfirmasi ulang.
        data: { startAt, endAt, rescheduleCount: { increment: 1 }, ...assignedData(photographerId) },
      });
      await tx.rescheduleRequest.update({ where: { id: req.id }, data: { status: "APPROVED", decisionNote: note, decidedById: u.id, decidedAt: new Date() } });
      return { keepPhotographer };
    });
    if ("problem" in result && result.problem) return { error: SLOT_REASON[result.problem] };
    await audit(u.id, "reschedule.approve", "Booking", b.id, { from: b.startAt, to: startAt });
    after(() => notifyBooking("rescheduleApproved", b.id));
    after(() => askPhotographer(b.id, { force: true }));
    revalidatePath(`/admin/bookings/${b.id}`);
    revalidatePath("/admin");
    return {
      ok: result.keepPhotographer
        ? "Jadwal dipindah"
        : "Jadwal dipindah. Fotografer sebelumnya bentrok di jam baru, jadi otomatis diganti fotografer lain yang bebas.",
    };
  } catch (e) {
    return fail(e);
  }
}

// ───────── File mentah (fotografer → editor) ─────────

export async function saveRawLink(_: FormState, f: FormData): Promise<FormState> {
  try {
    const b = await bookingOr404(str(f, "bookingId"));
    const u = await requirePerm("gallery.manage", b.cityId);
    const link = str(f, "rawLink");
    if (link && !/^https?:\/\/\S+$/i.test(link)) return { error: "Link harus diawali https://" };
    const rawNote = str(f, "rawNote").slice(0, 2000) || null;
    await db.booking.update({ where: { id: b.id }, data: { rawLink: link || null, rawNote } });
    if (link) await (await import("@/lib/partner")).markFilesDelivered(b.id);
    await audit(u.id, "raw.link", "Booking", b.id, { link });
    revalidatePath(`/admin/bookings/${b.id}`);
    revalidatePath(`/fotografer/sesi/${b.id}`);
    return { ok: "Link file mentah disimpan" };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteRawFile(id: string) {
  const raw = await db.rawFile.findUnique({ where: { id }, include: { booking: true } });
  if (!raw) return;
  const u = await requirePerm("gallery.manage", raw.booking.cityId);
  await db.rawFile.delete({ where: { id } });
  await storage().remove(raw.key).catch(() => {});
  await audit(u.id, "raw.delete", "Booking", raw.bookingId, { filename: raw.filename });
  revalidatePath(`/admin/bookings/${raw.bookingId}`);
  revalidatePath(`/fotografer/sesi/${raw.bookingId}`);
}

// ───────── Review klien ─────────

export async function toggleReviewPublished(id: string) {
  const r = await db.review.findUnique({ where: { id } });
  if (!r) return;
  const u = await requirePerm("content.manage", r.cityId);
  if (!r.isPublic && !r.published) return; // klien tidak mengizinkan tampil publik
  await db.review.update({ where: { id }, data: { published: !r.published } });
  await audit(u.id, r.published ? "review.hide" : "review.publish", "Review", id);
  revalidatePath("/admin/review");
  revalidatePath("/");
}

export async function replyReview(_: FormState, f: FormData): Promise<FormState> {
  try {
    const r = await db.review.findUnique({ where: { id: str(f, "id") } });
    if (!r) return { error: "Review tidak ditemukan" };
    const u = await requirePerm("content.manage", r.cityId);
    const reply = str(f, "reply").slice(0, 1000);
    await db.review.update({ where: { id: r.id }, data: { reply: reply || null, repliedAt: reply ? new Date() : null } });
    await audit(u.id, "review.reply", "Review", r.id);
    revalidatePath("/admin/review");
    return { ok: reply ? "Balasan disimpan" : "Balasan dihapus" };
  } catch (e) {
    return fail(e);
  }
}

// ───────── Loyalti & keuangan ─────────

export async function saveLoyalty(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("coupons.manage");
    const { saveSetting, DEFAULTS } = await import("@/lib/settings");
    const n = (k: string, min: number, max: number) => {
      const v = num(f, k);
      if (v === null || v < min || v > max) throw new Error(`Nilai "${k}" harus ${min}–${max}`);
      return v;
    };
    const value: typeof DEFAULTS.loyalty = {
      reviewCouponEnabled: f.get("reviewCouponEnabled") === "on",
      reviewCouponPercent: n("reviewCouponPercent", 1, 100),
      reviewCouponDays: n("reviewCouponDays", 1, 3650),
      referralEnabled: f.get("referralEnabled") === "on",
      referralFriendPercent: n("referralFriendPercent", 1, 100),
      referralRewardAmount: n("referralRewardAmount", 1000, 10_000_000),
      referralRewardDays: n("referralRewardDays", 1, 3650),
    };
    await saveSetting("loyalty", value);
    await audit(u.id, "settings.loyalty", "AppSetting", "loyalty", value);
    revalidatePath("/admin/kupon");
    return { ok: "Program loyalti disimpan" };
  } catch (e) {
    return fail(e);
  }
}

function parseRule(f: FormData): { type: "PERCENT" | "FLAT"; value: number } | null {
  const type = str(f, "commissionType");
  if (!type) return null;
  const value = num(f, "commissionValue");
  if (type !== "PERCENT" && type !== "FLAT") throw new Error("Jenis komisi tidak valid");
  if (value === null || value < 0 || (type === "PERCENT" && value > 100)) throw new Error(type === "PERCENT" ? "Komisi persen harus 0–100" : "Isi nominal komisi per sesi");
  return { type, value };
}

export async function saveFinanceDefaults(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("payments.manage");
    const rule = parseRule(f);
    if (!rule) return { error: "Pilih jenis komisi" };
    const { saveSetting } = await import("@/lib/settings");
    await saveSetting("finance", { commissionType: rule.type, commissionValue: rule.value });
    await audit(u.id, "settings.finance", "AppSetting", "finance", rule);
    revalidatePath("/admin/keuangan");
    return { ok: "Komisi default disimpan. Sesi yang sudah dicairkan tidak berubah." };
  } catch (e) {
    return fail(e);
  }
}

/** Simpan rate fotografer per paket untuk satu cabang (userId kosong) atau satu fotografer di cabang itu. */
export async function savePackageRates(_: FormState, f: FormData): Promise<FormState> {
  try {
    const cityId = str(f, "cityId");
    const u = await requirePerm("payments.manage", cityId);
    const userId = str(f, "userId") || null;
    const pkgs = f.getAll("pkg").map(String).filter(Boolean);
    let saved = 0;
    let cleared = 0;
    for (const packageId of pkgs) {
      const type = str(f, `t_${packageId}`);
      const where = { cityId, packageId, userId };
      const existing = await db.photographerRate.findFirst({ where });
      if (!type) {
        if (existing) {
          await db.photographerRate.delete({ where: { id: existing.id } });
          cleared++;
        }
        continue;
      }
      if (type !== "PERCENT" && type !== "FLAT") return { error: "Jenis rate tidak valid" };
      const value = num(f, `v_${packageId}`);
      const addonPercent = num(f, `a_${packageId}`) ?? 0;
      if (value === null || value < 0 || (type === "PERCENT" && value > 100)) return { error: type === "PERCENT" ? "Rate persen harus 0–100" : "Isi nominal rate per sesi" };
      if (addonPercent < 0 || addonPercent > 100) return { error: "Persen add-on harus 0–100" };
      const data = { type, value, addonPercent: type === "FLAT" ? addonPercent : 0 };
      if (existing) await db.photographerRate.update({ where: { id: existing.id }, data });
      else await db.photographerRate.create({ data: { ...where, ...data } });
      saved++;
    }
    await audit(u.id, "rate.save", "City", cityId, { userId, saved, cleared });
    revalidatePath("/admin/keuangan/rate");
    revalidatePath("/admin/keuangan");
    return { ok: `Rate ${userId ? "fotografer" : "cabang"} disimpan (${saved} paket${cleared ? `, ${cleared} dikosongkan` : ""}). Sesi yang sudah dicairkan tidak berubah.` };
  } catch (e) {
    return fail(e);
  }
}

export async function saveUserCommission(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("payments.manage");
    const userId = str(f, "userId");
    const rule = parseRule(f);
    await db.user.update({ where: { id: userId }, data: { commissionType: rule?.type ?? null, commissionValue: rule?.value ?? null } });
    await audit(u.id, "user.commission", "User", userId, rule);
    revalidatePath("/admin/keuangan");
    return { ok: rule ? "Komisi fotografer disimpan" : "Komisi kembali ke default" };
  } catch (e) {
    return fail(e);
  }
}

export async function decidePayout(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("payments.manage");
    const p = await db.payout.findUnique({ where: { id: str(f, "payoutId") } });
    if (!p || p.status !== "REQUESTED") return { error: "Pengajuan tidak ditemukan atau sudah diproses" };
    if (str(f, "decision") === "reject") {
      const note = str(f, "note");
      if (!note) return { error: "Tulis alasan penolakan" };
      // Item dihapus supaya sesi bisa diajukan lagi.
      await db.$transaction([
        db.payoutItem.deleteMany({ where: { payoutId: p.id } }),
        db.payout.update({ where: { id: p.id }, data: { status: "REJECTED", note, decidedAt: new Date(), decidedById: u.id } }),
      ]);
      await audit(u.id, "payout.reject", "Payout", p.id, { note });
    } else {
      const reference = str(f, "reference");
      if (!reference) return { error: "Isi no. referensi / bukti transfer" };
      const done = await db.payout.updateMany({ where: { id: p.id, status: "REQUESTED" }, data: { status: "PAID", reference, decidedAt: new Date(), decidedById: u.id } });
      if (!done.count) return { error: "Pengajuan sudah diproses" };
      await audit(u.id, "payout.paid", "Payout", p.id, { amount: p.amount, reference });
    }
    revalidatePath("/admin/keuangan");
    return { ok: str(f, "decision") === "reject" ? "Pengajuan ditolak" : `Pencairan Rp${p.amount.toLocaleString("id-ID")} ditandai sudah ditransfer` };
  } catch (e) {
    return fail(e);
  }
}

export async function payNow(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("payments.manage");
    const reference = str(f, "reference");
    if (!reference) return { error: "Isi no. referensi transfer" };
    const { createPayout } = await import("@/lib/earnings");
    const p = await createPayout(str(f, "userId"), { paidBy: u.id, reference });
    await audit(u.id, "payout.pay_now", "Payout", p.id, { amount: p.amount, reference });
    revalidatePath("/admin/keuangan");
    return { ok: `Komisi Rp${p.amount.toLocaleString("id-ID")} dicatat sudah dibayar` };
  } catch (e) {
    return fail(e);
  }
}

// ───────── Email ─────────

export async function saveEmailSettings(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("users.manage");
    const { saveSetting, DEFAULTS } = await import("@/lib/settings");
    const value = Object.fromEntries(Object.keys(DEFAULTS.email).map((k) => [k, f.get(k) === "on"])) as typeof DEFAULTS.email;
    await saveSetting("email", value);
    await audit(u.id, "settings.email", "AppSetting", "email", value);
    revalidatePath("/admin/email");
    return { ok: "Pengaturan notifikasi email disimpan" };
  } catch (e) {
    return fail(e);
  }
}

export async function saveTeamEmailSettings(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("users.manage");
    const { saveSetting } = await import("@/lib/settings");
    const list = str(f, "recipients")
      .split(/[\s,;]+/)
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    const bad = list.find((e) => !z.string().email().safeParse(e).success);
    if (bad) return { error: `Email tidak valid: ${bad}` };
    const value = { recipients: list.join(", "), newBooking: f.get("newBooking") === "on", newApplication: f.get("newApplication") === "on" };
    await saveSetting("team", value);
    await audit(u.id, "settings.team_email", "AppSetting", "team", value);
    revalidatePath("/admin/email");
    return { ok: "Notifikasi ke tim disimpan" };
  } catch (e) {
    return fail(e);
  }
}

export async function sendTestEmail(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("users.manage");
    const to = str(f, "to") || u.email;
    if (!z.string().email().safeParse(to).success) return { error: "Email tujuan tidak valid" };
    const { layout, sendEmail, emailStatus } = await import("@/lib/email");
    if (!emailStatus().configured) return { error: "SMTP belum diatur di environment Coolify" };
    const { html, text } = layout({ title: "Email tes dari Fazt", lines: ["Kalau kamu membaca ini, pengiriman email Fazt sudah berjalan 🎉"] });
    const ok = await sendEmail({ to, subject: "Tes email Fazt Photo", html, text, kind: "test" });
    revalidatePath("/admin/email");
    return ok ? { ok: `Email tes terkirim ke ${to}` } : { error: "Gagal kirim. Lihat detail error di log di bawah." };
  } catch (e) {
    return fail(e);
  }
}

export async function diagnoseSmtp(_: FormState, f: FormData): Promise<FormState> {
  try {
    await requirePerm("users.manage");
    const typed = String(f.get("pass") ?? "");
    const { probeSmtp, emailStatus } = await import("@/lib/email");
    if (emailStatus().mode !== "smtp") return { error: "SMTP belum diatur di environment Coolify" };
    const { envMatches, results, advertised } = await probeSmtp(typed || undefined);
    const okOnes = results.filter((r) => r.ok);
    const lines = results.map((r) => `${r.ok ? "✅" : "❌"} port ${r.port} · ${r.method}${r.ok ? "" : ` (${r.error?.replace(/^Invalid login: /, "").slice(0, 60)})`}`);
    if (advertised.length) lines.unshift(`Server menerima metode: ${[...new Set(advertised.join(" ").split(/\s+/))].join(", ")}`);
    const head =
      envMatches === false
        ? "Password yang kamu ketik BEDA dengan SMTP_PASS di Coolify. "
        : envMatches === true
          ? "Password yang kamu ketik sama dengan SMTP_PASS di Coolify. "
          : "";
    if (okOnes.length) {
      const best = okOnes[0];
      const tip =
        envMatches === false
          ? "Login berhasil dengan password yang diketik: perbarui SMTP_PASS di Coolify (centang Is Literal), lalu redeploy."
          : `Login berhasil. Pakai SMTP_PORT=${best.port}${best.method === "LOGIN" ? " dan SMTP_AUTH_METHOD=LOGIN" : ""} di Coolify, lalu redeploy.`;
      const m = best.method === "PLAIN" ? "" : ` dan SMTP_AUTH_METHOD=${best.method}`;
      return { ok: `${head}${tip.replace(" dan SMTP_AUTH_METHOD=LOGIN", m)}\n${lines.join("\n")}` };
    }
    if (results.some((r) => /Unauthori[sz]ed IP/i.test(r.error ?? ""))) {
      return {
        error: `Login diterima, tapi IP server ini belum diizinkan. Di Brevo: menu profil → Security → Authorised IPs → izinkan IP server (atau klik link "authorise" di email peringatan dari Brevo), atau matikan pemblokiran IP. Lalu tes lagi.\n${lines.join("\n")}`,
      };
    }
    return {
      error: `${head}Semua kombinasi ditolak server. Password benar tapi tetap 535 biasanya berarti akses SMTP/aplikasi lain belum aktif di akun email (cek panel Titan), atau paket email tidak mendukung SMTP.\n${lines.join("\n")}`,
    };
  } catch (e) {
    return fail(e);
  }
}

// ───────── Preset warna (auto-tone) ─────────

export async function savePreset(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("gallery.publish");
    const { lutFromCube, lutFromHald, serializeLut } = await import("@/lib/lut");
    const { renderPreview } = await import("@/lib/presets");
    const id = str(f, "id");
    const name = str(f, "name");
    if (!name) return { error: "Isi nama preset" };
    const strength = num(f, "strength") ?? 100;
    if (strength < 0 || strength > 100) return { error: "Kekuatan harus 0–100%" };
    const isDefault = f.get("isDefault") === "on";
    const data = {
      name: name.slice(0, 80),
      strength,
      autoExposure: f.get("autoExposure") === "on",
      serviceId: str(f, "serviceId") || null,
      isDefault,
      active: id ? f.get("active") === "on" : true,
    };
    const file = f.get("file");
    let lutPart: { lutKey: string; size: number; method: string; warnings: string | null } | null = null;
    if (file instanceof File && file.size > 0) {
      if (file.size > 9 * 1024 * 1024) return { error: "File maksimal 9 MB" };
      const buf = Buffer.from(await file.arrayBuffer());
      const isCube = file.name.toLowerCase().endsWith(".cube");
      const lut = isCube ? lutFromCube(buf.toString("utf8")) : await lutFromHald(buf);
      const key = `presets/${crypto.randomUUID()}.lut`;
      await storage().put(key, serializeLut(lut), "application/octet-stream");
      const { lutWarnings } = await import("@/lib/lut-fit");
      const warn = await lutWarnings(lut, { jpeg: !isCube && (file.type === "image/jpeg" || /\.jpe?g$/i.test(file.name)) });
      lutPart = { lutKey: key, size: lut.size, method: isCube ? "CUBE" : "HALD", warnings: warn.length ? warn.join("\n") : null };
    } else if (!id) {
      return { error: "Upload file HALD hasil export Lightroom (atau .cube)" };
    }
    const saved = await db.$transaction(async (tx) => {
      if (isDefault) await tx.colorPreset.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
      return id
        ? tx.colorPreset.update({ where: { id }, data: { ...data, ...(lutPart ?? {}) } })
        : tx.colorPreset.create({ data: { ...data, ...lutPart! } });
    });
    // Pratinjau sebelum | sesudah.
    const prev = await renderPreview(saved);
    const previewKey = `presets/${saved.id}-preview-${Date.now()}.jpg`;
    await storage().put(previewKey, prev, "image/jpeg");
    if (saved.previewKey) await storage().remove(saved.previewKey).catch(() => {});
    await db.colorPreset.update({ where: { id: saved.id }, data: { previewKey } });
    await audit(u.id, id ? "preset.update" : "preset.create", "ColorPreset", saved.id, data);
    revalidatePath("/admin/preset");
    if (lutPart?.warnings) return { error: `Preset disimpan, tapi ada masalah: ${lutPart.warnings.split("\n")[0]}` };
    return { ok: id ? "Preset disimpan" : `Preset "${name}" dibuat. Foto yang diupload bisa langsung di-auto-tone.` };
  } catch (e) {
    return fail(e);
  }
}

export async function deletePreset(id: string) {
  const u = await requirePerm("gallery.publish");
  const p = await db.colorPreset.findUnique({ where: { id }, include: { pairs: true } });
  if (!p) return;
  await db.colorPreset.delete({ where: { id } });
  const keys = [p.lutKey, p.previewKey, ...p.pairs.flatMap((x) => [x.beforeKey, x.afterKey])].filter(Boolean) as string[];
  await Promise.all(keys.map((k) => storage().remove(k).catch(() => {})));
  await audit(u.id, "preset.delete", "ColorPreset", id, { name: p.name });
  revalidatePath("/admin/preset");
}

export async function deletePresetPair(pairId: string): Promise<FormState> {
  try {
    const u = await requirePerm("gallery.publish");
    const { removePair } = await import("@/lib/presets");
    const r = await removePair(pairId);
    await audit(u.id, "preset.pair_delete", "ColorPresetPair", pairId);
    revalidatePath("/admin/preset");
    return { ok: r ? `Pasangan dihapus, preset dilatih ulang (selisih ${r.fitScore.toFixed(1)})` : "Pasangan sudah tidak ada" };
  } catch (e) {
    return fail(e);
  }
}

// ───────── Marketing ─────────

export async function saveMarketing(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("content.manage");
    const { saveSetting } = await import("@/lib/settings");
    const id = (k: string, re: RegExp, label: string) => {
      const v = str(f, k).replace(/\s+/g, "");
      if (v && !re.test(v)) throw new Error(`${label} tidak valid`);
      return v;
    };
    const value = {
      metaPixelId: id("metaPixelId", /^\d{6,20}$/, "Meta Pixel ID (angka)"),
      ga4Id: id("ga4Id", /^G-[A-Z0-9]{4,15}$/i, "GA4 Measurement ID (G-XXXX)").toUpperCase(),
      googleAdsId: id("googleAdsId", /^AW-\d{6,15}$/i, "Google Ads ID (AW-XXXX)").toUpperCase(),
      googleAdsLeadLabel: id("googleAdsLeadLabel", /^[\w-]{4,40}$/, "Label konversi Lead"),
      googleAdsPurchaseLabel: "",
      tiktokPixelId: id("tiktokPixelId", /^[A-Z0-9]{10,30}$/i, "TikTok Pixel ID").toUpperCase(),
      requireConsent: f.get("requireConsent") === "on",
    };
    await saveSetting("marketing", value);
    await audit(u.id, "settings.marketing", "AppSetting", "marketing", value);
    revalidatePath("/admin/marketing");
    return { ok: "Pengaturan marketing disimpan. Pixel aktif di halaman publik (setelah pengunjung setuju cookie)." };
  } catch (e) {
    return fail(e);
  }
}

// ───────── Area & jadwal fotografer ─────────

export async function saveUserArea(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("users.manage");
    const userId = str(f, "userId");
    const cityIds = f.getAll("serviceCityIds").map(String);
    await db.user.update({ where: { id: userId }, data: { takesSessions: f.get("takesSessions") === "on", serviceCityIds: cityIds } });
    await audit(u.id, "user.area", "User", userId, { takesSessions: f.get("takesSessions") === "on", cityIds });
    revalidatePath("/admin/tim");
    return { ok: "Area & jadwal fotografer disimpan" };
  } catch (e) {
    return fail(e);
  }
}
