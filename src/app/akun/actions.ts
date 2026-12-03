"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  clientLogin,
  clientLogout,
  hashClientPassword,
  normEmail,
  requireClient,
  startClientSession,
} from "@/lib/client-auth";
import { PASSWORD_MIN } from "@/lib/permissions";
import type { FormState } from "@/lib/form";
import bcrypt from "bcryptjs";

const safeNext = (n: unknown) => {
  const s = String(n ?? "");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/akun";
};

export async function clientLoginAction(_: FormState, f: FormData): Promise<FormState> {
  const ok = await clientLogin(String(f.get("email") ?? ""), String(f.get("password") ?? ""));
  if (!ok) return { error: "Email atau password salah" };
  const { locale } = await (await import("@/i18n/server")).getI18n();
  await db.client.updateMany({ where: { email: normEmail(String(f.get("email") ?? "")) }, data: { locale } });
  redirect(safeNext(f.get("next")));
}

export async function clientRegisterAction(_: FormState, f: FormData): Promise<FormState> {
  const name = String(f.get("name") ?? "").trim();
  const phone = String(f.get("phone") ?? "").trim();
  const email = normEmail(String(f.get("email") ?? ""));
  const password = String(f.get("password") ?? "");
  if (name.length < 2) return { error: "Isi nama" };
  if (!/^[0-9+ \-]{8,20}$/.test(phone)) return { error: "Nomor WhatsApp tidak valid" };
  if (!z.string().email().safeParse(email).success) return { error: "Email tidak valid" };
  if (password.length < PASSWORD_MIN) return { error: `Password minimal ${PASSWORD_MIN} karakter` };
  if (await db.client.findUnique({ where: { email } })) return { error: "Email sudah terdaftar. Silakan masuk." };
  const c = await db.client
    .create({ data: { name, phone, email, passwordHash: await hashClientPassword(password), locale: (await (await import("@/i18n/server")).getI18n()).locale } })
    .catch(() => null);
  if (!c) return { error: "Email sudah terdaftar. Silakan masuk." };
  await startClientSession(c.id);
  redirect(safeNext(f.get("next")));
}

export async function clientLogoutAction() {
  await clientLogout();
  redirect("/");
}

export async function setPortfolioConsent(bookingId: string, consent: boolean) {
  const me = await requireClient();
  await db.booking.updateMany({ where: { id: bookingId, clientId: me.id }, data: { portfolioConsent: consent } });
  revalidatePath("/akun");
  revalidatePath("/");
}

export async function changeClientPassword(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireClient();
  const next = String(f.get("next") ?? "");
  if (next.length < PASSWORD_MIN) return { error: `Password baru minimal ${PASSWORD_MIN} karakter` };
  const c = await db.client.findUniqueOrThrow({ where: { id: me.id } });
  if (!c.passwordHash || !(await bcrypt.compare(String(f.get("current") ?? ""), c.passwordHash))) {
    return { error: "Password lama salah" };
  }
  await db.client.update({ where: { id: me.id }, data: { passwordHash: await hashClientPassword(next) } });
  return { ok: "Password diganti" };
}

export async function saveClientProfile(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireClient();
  const name = String(f.get("name") ?? "").trim();
  const phone = String(f.get("phone") ?? "").trim();
  const birth = String(f.get("birthDate") ?? "").trim();
  if (name.length < 2) return { error: "Isi nama" };
  if (!/^[0-9+ \-]{8,20}$/.test(phone)) return { error: "Nomor WhatsApp tidak valid" };
  const current = await db.client.findUniqueOrThrow({ where: { id: me.id } });
  let birthDate: Date | undefined;
  if (birth && !current.birthDate) {
    // Tanggal lahir hanya bisa diisi sekali (mencegah ganti-ganti demi kupon ulang tahun).
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return { error: "Tanggal lahir tidak valid" };
    const d = new Date(`${birth}T00:00:00Z`);
    const age = (Date.now() - d.getTime()) / (365.25 * 86_400_000);
    if (Number.isNaN(d.getTime()) || age < 3 || age > 110) return { error: "Tanggal lahir tidak valid" };
    birthDate = d;
  }
  await db.client.update({ where: { id: me.id }, data: { name, phone, ...(birthDate ? { birthDate } : {}) } });
  if (birthDate) {
    const { ensureBirthdayCoupon } = await import("@/lib/coupons");
    await ensureBirthdayCoupon(me.id);
  }
  revalidatePath("/akun");
  return { ok: birthDate ? "Profil disimpan. Kupon ulang tahun akan muncul otomatis saat ulang tahunmu dekat 🎂" : "Profil disimpan" };
}
