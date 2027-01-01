"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser, userCan } from "@/lib/auth";
import { audit } from "@/lib/util";
import { parseShootRates } from "@/lib/shoot-rate";

/** Fotografer mengambil sesi yang belum punya fotografer (siapa cepat, tapi hanya di kotanya). */
export async function claimSession(bookingId: string) {
  const me = await requireUser();
  const b = await db.booking.findUnique({ where: { id: bookingId } });
  if (!b || !userCan(me, "gallery.manage", b.cityId)) return;
  const { termsStatus } = await import("@/lib/partner");
  if ((await termsStatus(me.id)).needed) return; // wajib setuju S&K mitra dulu
  const busy = await db.timeBlock.findFirst({ where: { userId: me.id, startAt: { lt: b.endAt }, endAt: { gt: b.startAt } } });
  if (busy) return; // jam itu ditandai tidak tersedia
  const res = await db.booking.updateMany({
    where: { id: b.id, photographerId: null, status: { in: ["PENDING_DP", "CONFIRMED"] } },
    data: { photographerId: me.id, photographerStatus: "ACCEPTED", photographerRespondedAt: new Date() }, // ambil sendiri = langsung diterima
  });
  if (res.count) await audit(me.id, "booking.claim", "Booking", b.id);
  revalidatePath("/fotografer");
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Fotografer mengisi profil sendiri: data pribadi, alat, gaya & karakter, rekening untuk pencairan. */
export async function saveMyProfile(_: import("@/lib/form").FormState, f: FormData): Promise<import("@/lib/form").FormState> {
  try {
    const me = await requireUser();
    const name = str(f, "name");
    if (name.length < 2) return { error: "Isi nama" };
    const phone = str(f, "phone");
    if (phone && !/^[0-9+ \-]{8,20}$/.test(phone)) return { error: "Nomor WhatsApp tidak valid" };
    const bd = str(f, "birthDate");
    if (bd && !/^\d{4}-\d{2}-\d{2}$/.test(bd)) return { error: "Tanggal lahir tidak valid" };
    const ig = str(f, "instagram").replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/.*$/, "");
    const rates = parseShootRates(f);
    const clip = (k: string, n: number) => str(f, k).slice(0, n) || null;
    await db.user.update({
      where: { id: me.id },
      data: {
        name: name.slice(0, 120),
        phone: phone || null,
        instagram: ig ? ig.slice(0, 60) : null,
        birthDate: bd ? new Date(`${bd}T00:00:00Z`) : null,
        address: clip("address", 500),
        bio: clip("bio", 2000),
        gear: clip("gear", 2000),
        style: clip("style", 2000),
        ...rates,
        bankName: clip("bankName", 60),
        bankAccount: clip("bankAccount", 40),
        bankHolder: clip("bankHolder", 120),
      },
    });
    await audit(me.id, "profile.update", "User", me.id);
    revalidatePath("/fotografer/profil");
    return { ok: "Profil disimpan" };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Terjadi kesalahan" };
  }
}

/** Fotografer mengajukan pencairan semua komisi yang belum dibayar. */
export async function requestPayout(_: import("@/lib/form").FormState): Promise<import("@/lib/form").FormState> {
  try {
    const me = await requireUser();
    const u = await db.user.findUniqueOrThrow({ where: { id: me.id } });
    if (!u.bankName || !u.bankAccount || !u.bankHolder) return { error: "Lengkapi rekening pencairan di menu Profil dulu" };
    const { createPayout } = await import("@/lib/earnings");
    const p = await createPayout(me.id);
    await audit(me.id, "payout.request", "Payout", p.id, { amount: p.amount });
    revalidatePath("/fotografer/pendapatan");
    return { ok: `Pengajuan Rp${p.amount.toLocaleString("id-ID")} terkirim. Tim finance akan transfer ke rekening kamu.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Terjadi kesalahan" };
  }
}

/** Fotografer mengatur sendiri: menerima sesi atau tidak, dan kota/area yang dilayani. */
export async function saveMyArea(_: import("@/lib/form").FormState, f: FormData): Promise<import("@/lib/form").FormState> {
  try {
    const me = await requireUser();
    const cityIds = f.getAll("serviceCityIds").map(String);
    const allowed = cityIds.filter((id) => userCan(me, "gallery.manage", id));
    await db.user.update({ where: { id: me.id }, data: { takesSessions: f.get("takesSessions") === "on", serviceCityIds: allowed } });
    await audit(me.id, "profile.area", "User", me.id, { cityIds: allowed });
    revalidatePath("/fotografer/profil");
    return { ok: f.get("takesSessions") === "on" ? "Area disimpan. Jadwal kosong kamu dihitung untuk booking klien." : "Kamu tidak menerima sesi baru." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Terjadi kesalahan" };
  }
}

/** Fotografer menerima / menolak sesi yang ditugaskan. */
export async function respondSession(_: import("@/lib/form").FormState, f: FormData): Promise<import("@/lib/form").FormState> {
  try {
    const me = await requireUser();
    const { respondAssignment } = await import("@/lib/assignment");
    const id = str(f, "bookingId");
    const r = await respondAssignment(id, me.id, str(f, "decision") === "accept", str(f, "reason"));
    revalidatePath("/fotografer");
    revalidatePath(`/fotografer/sesi/${id}`);
    revalidatePath("/fotografer/booking");
    return r.ok ? { ok: r.message } : { error: r.error };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Terjadi kesalahan" };
  }
}

/** Mitra menyetujui S&K Mitra Fotografer versi terbaru (dicatat versi, waktu, IP). */
export async function acceptPartnerTerms(_: import("@/lib/form").FormState, f: FormData): Promise<import("@/lib/form").FormState> {
  try {
    const me = await requireUser();
    if (f.get("agree") !== "on") return { error: "Centang pernyataan setuju dulu" };
    const { getSetting } = await import("@/lib/settings");
    const { headers } = await import("next/headers");
    const h = await headers();
    const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim() || null;
    const rules = await getSetting("partner");
    await db.user.update({ where: { id: me.id }, data: { termsVersion: rules.termsVersion, termsAcceptedAt: new Date(), termsAcceptedIp: ip } });
    await audit(me.id, "partner.terms_accept", "User", me.id, { version: rules.termsVersion, ip });
    revalidatePath("/fotografer");
    revalidatePath("/fotografer/syarat");
    return { ok: "Terima kasih! Kamu sudah bisa menerima sesi." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Terjadi kesalahan" };
  }
}
