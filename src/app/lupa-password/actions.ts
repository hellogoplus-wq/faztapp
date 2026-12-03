"use server";

import { redirect } from "next/navigation";
import { getLocale } from "@/i18n/server";
import { requestReset, resetWithCode, type ResetKind } from "@/lib/otp";
import { startClientSession } from "@/lib/client-auth";
import { homeFor, login } from "@/lib/auth";
import { db } from "@/lib/db";
import type { FormState } from "@/lib/form";

export async function sendOtp(kind: ResetKind, email: string): Promise<FormState> {
  const r = await requestReset(email, kind === "STAFF" ? "STAFF" : "CLIENT", kind === "STAFF" ? "id" : await getLocale());
  return "error" in r ? { error: r.error } : { ok: "Jika email terdaftar, kode 6 angka sudah dikirim. Cek inbox & folder spam." };
}

export async function resetPassword(kind: ResetKind, _: FormState, f: FormData): Promise<FormState> {
  const k: ResetKind = kind === "STAFF" ? "STAFF" : "CLIENT";
  const email = String(f.get("email") ?? "");
  const password = String(f.get("password") ?? "");
  const r = await resetWithCode(email, k, String(f.get("code") ?? ""), password);
  if ("error" in r) return { error: r.error };
  if (k === "CLIENT") {
    await startClientSession(r.id);
    redirect((await (await import("@/i18n/server")).getI18n()).lp("/akun"));
  }
  await login(email, password);
  // Arahkan ke beranda sesuai role (fotografer → portal fotografer).
  const u = await db.user.findUnique({ where: { id: r.id }, include: { roles: { include: { role: true } } } });
  redirect(
    u
      ? homeFor({ id: u.id, name: u.name, email: u.email, grants: u.roles.map((x) => ({ permissions: x.role.permissions, cityId: x.cityId })), roleNames: u.roles.map((x) => x.role.name) })
      : "/admin",
  );
}
