"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { currentUser, homeFor, hashPassword, login, logout, requirePerm, requireUser } from "@/lib/auth";
import { ALL_PERMISSIONS, PASSWORD_MIN } from "@/lib/permissions";
import { checkIn, finishSession } from "@/lib/session";
import { storage } from "@/lib/storage";
import { audit } from "@/lib/util";

import type { FormState } from "@/lib/form";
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
    } else if (to === "COMPLETED" && b.status === "PUBLISHED") {
      const u = await requirePerm("bookings.manage", b.cityId);
      if (b.paidAmount < b.total) return { error: "Belum lunas. Catat pelunasan dulu." };
      await db.booking.update({ where: { id: b.id }, data: { status: "COMPLETED" } });
      await audit(u.id, "booking.complete", "Booking", b.id);
    } else if (to === "CANCELLED" && !["COMPLETED", "CANCELLED"].includes(b.status)) {
      const u = await requirePerm("bookings.manage", b.cityId);
      await db.booking.update({ where: { id: b.id }, data: { status: "CANCELLED", cancelledAt: now } });
      await audit(u.id, "booking.cancel", "Booking", b.id);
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
        } else if (!existing) {
          await tx.price.create({ data: { cityId, ...ref, amount: Number(amount) } });
          changes[k] = Number(amount);
        } else if (existing.amount !== Number(amount)) {
          await tx.price.update({ where: { id: existing.id }, data: { amount: Number(amount) } });
          changes[k] = Number(amount);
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

// ───────── Kota ─────────

export async function saveCity(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("cities.manage");
    const id = str(f, "id");
    const name = str(f, "name");
    if (!name) return { error: "Isi nama kota" };
    const dp = num(f, "depositPercent") ?? 50;
    if (dp < 0 || dp > 100) return { error: "DP harus 0–100%" };
    const data = {
      name,
      timezone: str(f, "timezone") || "Asia/Makassar",
      whatsapp: str(f, "whatsapp") || null,
      paymentInstructions: str(f, "paymentInstructions") || null,
      depositPercent: dp,
      bufferMinutes: num(f, "bufferMinutes") ?? 60,
      active: f.get("active") === "on",
    };
    if (id) {
      await db.city.update({ where: { id }, data });
    } else {
      const slug = (str(f, "slug") || name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (await db.city.findUnique({ where: { slug } })) return { error: "Slug kota sudah dipakai" };
      await db.city.create({ data: { ...data, slug } });
    }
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
    }
    await db.booking.update({ where: { id: b.id }, data: { photographerId } });
    await audit(u.id, "booking.assign", "Booking", b.id, { photographerId });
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
