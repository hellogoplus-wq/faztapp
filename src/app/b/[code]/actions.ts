"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { db } from "@/lib/db";
import { currentClient } from "@/lib/client-auth";
import type { FormState } from "@/lib/form";
import { localToUtc } from "@/lib/util";
import { RESCHEDULE_LIMIT, clientCanChange } from "@/lib/slots";
import { SLOT_REASON, checkSlot } from "@/lib/availability";
import { storage } from "@/lib/storage";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Booking milik klien yang sedang login. */
async function myBooking(code: string) {
  const me = await currentClient();
  if (!me) throw new Error("Masuk ke akun kamu dulu");
  const b = await db.booking.findUnique({ where: { code }, include: { city: true } });
  if (!b || b.clientId !== me.id) throw new Error("Booking tidak ditemukan di akun kamu");
  return b;
}

const fail = (e: unknown): FormState => ({ error: e instanceof Error ? e.message : "Terjadi kesalahan" });

export async function cancelMyBooking(_: FormState, f: FormData): Promise<FormState> {
  try {
    const b = await myBooking(str(f, "code"));
    if (!clientCanChange(b)) return { error: "Booking ini sudah tidak bisa dibatalkan dari akun. Hubungi admin via WhatsApp." };
    if (f.get("agree") !== "on") return { error: "Centang persetujuan bahwa DP tidak dapat dikembalikan" };
    const reason = str(f, "reason");
    if (reason.length < 3) return { error: "Tulis alasan pembatalan" };
    await db.$transaction([
      db.booking.update({ where: { id: b.id }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelledBy: "CLIENT", cancelReason: reason.slice(0, 1000) } }),
      db.rescheduleRequest.updateMany({ where: { bookingId: b.id, status: "PENDING" }, data: { status: "REJECTED", decisionNote: "Booking dibatalkan klien", decidedAt: new Date() } }),
      db.auditLog.create({ data: { action: "booking.cancel_client", entity: "Booking", entityId: b.id, data: { reason, paid: b.paidAmount } } }),
    ]);
    const { voidReferral } = await import("@/lib/loyalty");
    await voidReferral(b.id);
    const { notifyBooking } = await import("@/lib/notify");
    const { after } = await import("next/server");
    after(() => notifyBooking("cancelled", b.id));
    const { tellPhotographerCancelled } = await import("@/lib/assignment");
    after(() => tellPhotographerCancelled(b.id));
    revalidatePath(`/b/${b.code}`);
    revalidatePath("/akun");
    return { ok: "Booking dibatalkan." };
  } catch (e) {
    return fail(e);
  }
}

export async function requestReschedule(_: FormState, f: FormData): Promise<FormState> {
  try {
    const b = await myBooking(str(f, "code"));
    if (!clientCanChange(b)) return { error: "Booking ini sudah tidak bisa di-reschedule dari akun." };
    if (b.rescheduleCount >= RESCHEDULE_LIMIT) return { error: `Jatah reschedule (${RESCHEDULE_LIMIT}x) sudah terpakai.` };
    if (await db.rescheduleRequest.findFirst({ where: { bookingId: b.id, status: "PENDING" } })) {
      return { error: "Masih ada permintaan reschedule yang menunggu konfirmasi tim." };
    }
    const date = str(f, "date");
    const time = str(f, "time");
    const reason = str(f, "reason");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { error: "Pilih tanggal dan jam baru" };
    if (reason.length < 5) return { error: "Tulis alasan reschedule (min. 5 karakter)" };
    const toStart = localToUtc(date, time, b.city.timezone);
    if (Number.isNaN(toStart.getTime())) return { error: "Tanggal/jam tidak valid" };
    if (toStart.getTime() < Date.now() + 2 * 3_600_000) return { error: "Jadwal baru minimal 2 jam dari sekarang" };
    if (toStart.getTime() === b.startAt.getTime()) return { error: "Jadwal baru sama dengan jadwal sekarang" };
    const toEnd = new Date(toStart.getTime() + (b.endAt.getTime() - b.startAt.getTime()));
    // Cek awal supaya klien langsung tahu jika jadwalnya penuh; dicek ulang saat tim konfirmasi.
    // Cek awal (kapasitas fotografer, libur, jam operasional); dicek ulang saat tim menyetujui.
    const slot = await checkSlot(db, b.city, toStart, toEnd, { excludeBookingId: b.id });
    if (!slot.ok) return { error: SLOT_REASON[slot.reason] };
    await db.rescheduleRequest.create({ data: { bookingId: b.id, fromStartAt: b.startAt, toStartAt: toStart, reason: reason.slice(0, 1000) } });
    revalidatePath(`/b/${b.code}`);
    return { ok: "Permintaan reschedule terkirim. Tim Fazt akan konfirmasi dulu." };
  } catch (e) {
    return fail(e);
  }
}

const PROOF_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const PROOF_MAX = 8 * 1024 * 1024;

export async function uploadPaymentProof(_: FormState, f: FormData): Promise<FormState> {
  try {
    const b = await myBooking(str(f, "code"));
    if (b.status === "CANCELLED") return { error: "Booking sudah dibatalkan" };
    const amount = Number(str(f, "amount").replace(/[^0-9]/g, ""));
    const bankName = str(f, "bankName");
    const accountName = str(f, "accountName");
    const accountNumber = str(f, "accountNumber").replace(/[^0-9 \-]/g, "") || null;
    const file = f.get("file");
    if (!amount || amount <= 0) return { error: "Isi nominal yang ditransfer" };
    if (!bankName) return { error: "Isi bank / e-wallet pengirim" };
    if (!accountName) return { error: "Isi nama pemilik rekening pengirim" };
    if (!(file instanceof File) || file.size === 0) return { error: "Pilih foto/screenshot bukti transfer" };
    if (!PROOF_TYPES.includes(file.type)) return { error: "Format bukti harus JPG, PNG, WEBP, atau PDF" };
    if (file.size > PROOF_MAX) return { error: "File bukti maksimal 8 MB" };

    const pending = await db.paymentProof.findMany({ where: { bookingId: b.id, status: "PENDING" }, select: { amount: true } });
    if (pending.length >= 3) return { error: "Sudah ada 3 bukti yang menunggu dicek. Tunggu tim mengecek dulu ya." };
    const due = b.total - b.paidAmount - pending.reduce((s, p) => s + p.amount, 0);
    if (due <= 0) return { error: "Tidak ada sisa tagihan untuk booking ini" };
    if (amount > due) return { error: `Nominal melebihi sisa tagihan (Rp${due.toLocaleString("id-ID")})` };

    const input = Buffer.from(await file.arrayBuffer());
    let body: Buffer = input;
    let ext = "pdf";
    let type = "application/pdf";
    if (file.type !== "application/pdf") {
      try {
        body = await sharp(input).rotate().resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
      } catch {
        return { error: "File gambar tidak valid" };
      }
      ext = "jpg";
      type = "image/jpeg";
    } else if (!input.subarray(0, 5).toString().startsWith("%PDF")) {
      return { error: "File PDF tidak valid" };
    }
    const key = `proof/${b.id}/${randomUUID()}.${ext}`;
    await storage().put(key, body, type);
    await db.paymentProof.create({
      data: { bookingId: b.id, amount, bankName: bankName.slice(0, 80), accountName: accountName.slice(0, 120), accountNumber, imageKey: key, note: str(f, "note").slice(0, 500) || null },
    });
    revalidatePath(`/b/${b.code}`);
    return { ok: "Bukti bayar terkirim. Tim Fazt akan mengecek dan mengonfirmasi." };
  } catch (e) {
    return fail(e);
  }
}

// ───────── Review setelah sesi ─────────

export async function submitReview(input: { code: string; rating: number; message: string; isPublic: boolean }): Promise<FormState> {
  try {
    const { canReview, validateReview } = await import("@/lib/review-pure");
    const b = await myBooking(input.code);
    if (!canReview(b)) return { error: "Review bisa dikirim setelah sesi foto selesai." };
    const message = String(input.message ?? "").trim();
    const rating = Number(input.rating);
    const invalid = validateReview(rating, message);
    if (invalid) return { error: invalid };
    const isPublic = !!input.isPublic;
    const old = await db.review.findUnique({ where: { bookingId: b.id } });
    if (old) {
      const changed = old.message !== message || old.rating !== rating;
      await db.review.update({
        where: { id: old.id },
        // Isi berubah → perlu dipilih ulang oleh tim sebelum tampil lagi di website.
        data: { message, rating, isPublic, published: changed ? false : old.published && isPublic },
      });
    } else {
      await db.review.create({
        data: { bookingId: b.id, clientId: b.clientId, cityId: b.cityId, photographerId: b.photographerId, rating, message, isPublic },
      });
      const { grantReviewCoupon } = await import("@/lib/loyalty");
      await grantReviewCoupon(b);
    }
    await db.auditLog.create({ data: { action: old ? "review.update" : "review.create", entity: "Booking", entityId: b.id, data: { rating } } });
    revalidatePath(`/b/${b.code}`);
    revalidatePath("/admin/review");
    return { ok: "Review terkirim. Terima kasih!" };
  } catch (e) {
    return fail(e);
  }
}

/** Pilihan jam untuk reschedule (jadwal booking ini sendiri tidak dihitung sebagai bentrok). */
export async function getRescheduleSlots(code: string, date: string): Promise<{ slots: { time: string; available: boolean; reason?: string }[]; offDay: boolean; error?: string }> {
  try {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { slots: [], offDay: false, error: "Tanggal tidak valid" };
    const b = await myBooking(code);
    const { daySlots } = await import("@/lib/availability");
    return daySlots(b.city, date, Math.round((b.endAt.getTime() - b.startAt.getTime()) / 60_000), b.id);
  } catch (e) {
    return { slots: [], offDay: false, error: e instanceof Error ? e.message : "Gagal memuat jadwal" };
  }
}

// ───────── Pembayaran online (Sakurupiah) ─────────

/** Buat invoice pembayaran online. Cukup dengan link booking (tanpa login), seperti link invoice biasa. */
export async function startOnlinePay(code: string, method: string, opt: "dp" | "full"): Promise<FormState> {
  try {
    const b = await db.booking.findUnique({ where: { code } });
    if (!b) return { error: "Booking tidak ditemukan" };
    const { startOnlinePayment } = await import("@/lib/online-pay");
    await startOnlinePayment(b.id, method, opt === "full" ? "full" : "dp");
    revalidatePath(`/b/${code}`);
    return { ok: "Invoice dibuat. Selesaikan pembayaran sebelum batas waktu." };
  } catch (e) {
    return fail(e);
  }
}

/** Klien menekan "Saya sudah bayar": cek status langsung ke Sakurupiah. */
export async function checkOnlinePay(code: string): Promise<FormState> {
  try {
    const b = await db.booking.findUnique({ where: { code } });
    if (!b) return { error: "Booking tidak ditemukan" };
    await db.onlinePayment.updateMany({ where: { bookingId: b.id, status: "PENDING" }, data: { checkedAt: null } });
    const { reconcileBooking } = await import("@/lib/online-pay");
    await reconcileBooking(b.id);
    const last = await db.onlinePayment.findFirst({ where: { bookingId: b.id }, orderBy: { updatedAt: "desc" } });
    revalidatePath(`/b/${code}`);
    if (last?.status === "PAID") return { ok: "Pembayaran diterima! Terima kasih 🙌" };
    if (last?.status === "EXPIRED") return { error: "Invoice sudah kedaluwarsa. Silakan buat pembayaran baru." };
    return { error: "Pembayaran belum terdeteksi. Jika sudah bayar, tunggu 1–2 menit lalu cek lagi." };
  } catch (e) {
    return fail(e);
  }
}

/** Batalkan invoice yang menunggu di sisi Fazt (mis. ingin ganti metode). Invoice di Sakurupiah kedaluwarsa sendiri. */
export async function cancelOnlinePay(code: string): Promise<FormState> {
  try {
    const b = await db.booking.findUnique({ where: { code } });
    if (!b) return { error: "Booking tidak ditemukan" };
    await db.onlinePayment.updateMany({ where: { bookingId: b.id, status: "PENDING" }, data: { status: "FAILED" } });
    revalidatePath(`/b/${code}`);
    return { ok: "Silakan pilih metode pembayaran lain." };
  } catch (e) {
    return fail(e);
  }
}
