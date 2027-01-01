"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, requirePerm } from "@/lib/auth";
import { audit, localToUtc } from "@/lib/util";
import type { FormState } from "@/lib/form";
import { notifyApplicant } from "@/lib/notify";

// Rekrutmen fotografer: khusus Owner (izin records.delete).
const PERM = "records.delete" as const;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const fail = (e: unknown): FormState => ({ error: e instanceof Error ? e.message : "Terjadi kesalahan" });
const done = (msg: string): FormState => {
  revalidatePath("/admin/pelamar");
  return { ok: msg };
};

async function load(f: FormData) {
  const a = await db.photographerApplication.findUnique({ where: { id: str(f, "id") }, include: { city: true } });
  if (!a) throw new Error("Pendaftar tidak ditemukan");
  return a;
}

/** Tandai sudah dihubungi (mis. setelah chat WhatsApp) + catatan. */
export async function saveApplicationNote(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm(PERM);
    const a = await load(f);
    const contacted = f.get("contacted") === "on";
    await db.photographerApplication.update({
      where: { id: a.id },
      data: { notes: str(f, "notes") || null, ...(contacted && a.status === "NEW" ? { status: "CONTACTED" } : {}) },
    });
    await audit(u.id, "applicant.note", "PhotographerApplication", a.id);
    return done("Catatan disimpan");
  } catch (e) {
    return fail(e);
  }
}

/** Jadwalkan interview (Zoom/Meet) dan kirim undangan email ke pendaftar. */
export async function scheduleInterview(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm(PERM);
    const a = await load(f);
    const date = str(f, "date");
    const time = str(f, "time");
    const meetingUrl = str(f, "meetingUrl");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { error: "Isi tanggal & jam interview" };
    if (meetingUrl && !/^https?:\/\/\S+$/i.test(meetingUrl)) return { error: "Link meeting harus diawali https://" };
    const interviewAt = localToUtc(date, time, a.city?.timezone ?? "Asia/Makassar");
    await db.photographerApplication.update({ where: { id: a.id }, data: { interviewAt, meetingUrl: meetingUrl || null, status: "INTERVIEW" } });
    await audit(u.id, "applicant.interview", "PhotographerApplication", a.id, { interviewAt, meetingUrl });
    if (f.get("sendEmail") === "on") after(() => notifyApplicant(a.id, "interview"));
    return done(f.get("sendEmail") === "on" ? "Interview dijadwalkan & undangan dikirim ke email pendaftar" : "Interview dijadwalkan");
  } catch (e) {
    return fail(e);
  }
}

/** Terima: buat akun portal fotografer di kota terpilih, lalu kirim email sambutan. */
export async function approveApplication(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm(PERM);
    const a = await load(f);
    if (a.status === "APPROVED") return { error: "Pendaftar ini sudah diterima" };
    const cityId = str(f, "cityId") || null;
    const role = await db.role.findUnique({ where: { key: "photographer" } });
    if (!role) return { error: "Role Fotografer tidak ditemukan" };
    const existing = await db.user.findUnique({ where: { email: a.email } });
    const user = await db.$transaction(async (tx) => {
      const user =
        existing ??
        (await tx.user.create({
          // Password acak: fotografer membuat password sendiri lewat "Lupa password" (OTP ke email).
          data: { email: a.email, name: a.name, phone: a.phone, instagram: a.instagram, gear: a.gear, passwordHash: await hashPassword(randomBytes(24).toString("base64url")) },
        }));
      if (!(await tx.userRole.findFirst({ where: { userId: user.id, roleId: role.id, cityId } }))) {
        await tx.userRole.create({ data: { userId: user.id, roleId: role.id, cityId } });
      }
      await tx.user.update({
        where: { id: user.id },
        data: {
          takesSessions: true,
          active: true,
          // Kosong di pendaftaran = biarkan rate yang sudah ada di akun.
          shootRate30: a.shootRate30 ?? undefined,
          shootRate60: a.shootRate60 ?? undefined,
          shootRate120: a.shootRate120 ?? undefined,
        },
      });
      await tx.photographerApplication.update({ where: { id: a.id }, data: { status: "APPROVED", userId: user.id } });
      return user;
    });
    await audit(u.id, "applicant.approve", "PhotographerApplication", a.id, { userId: user.id, cityId });
    after(() => notifyApplicant(a.id, "approved"));
    revalidatePath("/admin/fotografer");
    revalidatePath("/admin/tim");
    return done(`${a.name} diterima. Akun fotografer ${existing ? "diperbarui" : "dibuat"} & email sambutan dikirim.`);
  } catch (e) {
    return fail(e);
  }
}

export async function rejectApplication(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm(PERM);
    const a = await load(f);
    await db.photographerApplication.update({ where: { id: a.id }, data: { status: "REJECTED" } });
    await audit(u.id, "applicant.reject", "PhotographerApplication", a.id);
    if (f.get("sendEmail") === "on") after(() => notifyApplicant(a.id, "rejected"));
    return done(`Pendaftaran ${a.name} ditolak`);
  } catch (e) {
    return fail(e);
  }
}

export async function deleteApplication(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm(PERM);
    const a = await load(f);
    await db.photographerApplication.delete({ where: { id: a.id } });
    await audit(u.id, "applicant.delete", "PhotographerApplication", a.id, { name: a.name, email: a.email });
    return done("Data pendaftar dihapus");
  } catch (e) {
    return fail(e);
  }
}
