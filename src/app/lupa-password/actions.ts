"use server";

import { redirect } from "next/navigation";
import { requestReset, resetWithCode, type ResetKind } from "@/lib/otp";
import { startClientSession } from "@/lib/client-auth";
import { login } from "@/lib/auth";
import type { FormState } from "@/lib/form";

export async function sendOtp(kind: ResetKind, email: string): Promise<FormState> {
  const r = await requestReset(email, kind === "STAFF" ? "STAFF" : "CLIENT");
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
    redirect("/akun");
  }
  await login(email, password);
  redirect("/admin");
}
