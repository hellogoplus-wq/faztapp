import "server-only";
import { translator } from "@/i18n/server";
import type { Locale } from "@/i18n/config";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { emailStatus, layout, sendEmail } from "./email";
import { PASSWORD_MIN } from "./permissions";

export type ResetKind = "CLIENT" | "STAFF";
const TTL_MIN = 10;
const MAX_ATTEMPTS = 5;
const MAX_PER_15MIN = 3;

const norm = (e: string) => e.toLowerCase().trim();
function hash(email: string, code: string) {
  const s = process.env.SESSION_SECRET ?? "";
  return createHmac("sha256", s).update(`${email}:${code}`).digest("hex");
}

/**
 * Kirim kode OTP 6 digit ke email. Jawaban selalu sama apakah email terdaftar atau tidak
 * (mencegah orang menebak email siapa saja yang punya akun).
 */
export async function requestReset(rawEmail: string, kind: ResetKind, locale: Locale = "id"): Promise<{ ok: true } | { error: string }> {
  const email = norm(rawEmail);
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "Email tidak valid" };
  if (!emailStatus().configured) return { error: "Pengiriman email belum diatur. Hubungi admin Fazt via WhatsApp untuk reset password." };
  const recent = await db.passwordReset.count({ where: { email, kind, createdAt: { gt: new Date(Date.now() - 15 * 60_000) } } });
  if (recent >= MAX_PER_15MIN) return { ok: true }; // diam-diam dibatasi
  const exists =
    kind === "CLIENT"
      ? await db.client.findFirst({ where: { email, passwordHash: { not: null } }, select: { id: true } })
      : await db.user.findFirst({ where: { email, active: true }, select: { id: true } });
  if (!exists) return { ok: true };
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.passwordReset.create({ data: { email, kind, codeHash: hash(email, code), expiresAt: new Date(Date.now() + TTL_MIN * 60_000) } });
  const { t } = translator(locale);
  const { html, text } = layout({
    title: t("mail.otpTitle"),
    lines: [
      t("mail.otpLine1"),
      `<span style="display:inline-block;font-family:monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#0200A9">${code}</span>`,
      t("mail.otpLine2", { n: TTL_MIN }),
      t("mail.otpLine3"),
    ],
    footer: t("mail.footer"),
  });
  await sendEmail({ to: email, subject: t("mail.otpSubject", { code }), html, text, kind: "otp" });
  return { ok: true };
}

/** Cek kode & ganti password. Mengembalikan id akun bila berhasil. */
export async function resetWithCode(rawEmail: string, kind: ResetKind, code: string, password: string): Promise<{ id: string } | { error: string }> {
  const email = norm(rawEmail);
  if (password.length < PASSWORD_MIN) return { error: `Password minimal ${PASSWORD_MIN} karakter` };
  if (!/^\d{6}$/.test(code.trim())) return { error: "Kode harus 6 angka" };
  const r = await db.passwordReset.findFirst({ where: { email, kind, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } });
  if (!r) return { error: "Kode sudah kedaluwarsa. Minta kode baru." };
  if (r.attempts >= MAX_ATTEMPTS) return { error: "Terlalu banyak percobaan. Minta kode baru." };
  const a = Buffer.from(r.codeHash, "hex");
  const b = Buffer.from(hash(email, code.trim()), "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    await db.passwordReset.update({ where: { id: r.id }, data: { attempts: { increment: 1 } } });
    return { error: `Kode salah (sisa ${MAX_ATTEMPTS - r.attempts - 1} percobaan)` };
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const id =
    kind === "CLIENT"
      ? (await db.client.update({ where: { email }, data: { passwordHash }, select: { id: true } })).id
      : (await db.user.update({ where: { email }, data: { passwordHash }, select: { id: true } })).id;
  await db.passwordReset.updateMany({ where: { email, kind, usedAt: null }, data: { usedAt: new Date() } });
  await db.auditLog.create({ data: { action: "password.reset_otp", entity: kind === "CLIENT" ? "Client" : "User", entityId: id } });
  return { id };
}
