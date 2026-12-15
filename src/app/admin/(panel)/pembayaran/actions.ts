"use server";

import { revalidatePath } from "next/cache";
import { requirePerm } from "@/lib/auth";
import { audit } from "@/lib/util";
import type { FormState } from "@/lib/form";

export async function savePaymentSettings(_: FormState, f: FormData): Promise<FormState> {
  try {
    const u = await requirePerm("payments.manage");
    const { saveSetting } = await import("@/lib/settings");
    const hours = Number(f.get("expiredHours"));
    if (!Number.isInteger(hours) || hours < 1 || hours > 72) return { error: "Batas waktu bayar 1–72 jam" };
    const balanceDays = Number(f.get("balanceDays") ?? 7);
    if (!Number.isInteger(balanceDays) || balanceDays < 0 || balanceDays > 60) return { error: "Tenggat pelunasan 0–60 hari sebelum sesi" };
    const balanceNoticeDays = Number(f.get("balanceNoticeDays") ?? 3);
    if (!Number.isInteger(balanceNoticeDays) || balanceNoticeDays < 0 || balanceNoticeDays > 30) return { error: "Tagihan dikirim 0–30 hari sebelum tenggat" };
    const methods = String(f.get("methods") ?? "")
      .split(/[\s,]+/)
      .map((m) => m.trim().toUpperCase())
      .filter(Boolean)
      .join(",");
    const value = { onlineEnabled: f.get("onlineEnabled") === "on", customerPaysFee: f.get("customerPaysFee") === "on", expiredHours: hours, methods, balanceDays, balanceNoticeDays };
    await saveSetting("payments", value);
    await audit(u.id, "settings.payments", "AppSetting", "payments", value);
    revalidatePath("/admin/pembayaran");
    return { ok: "Pengaturan pembayaran online disimpan" };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Terjadi kesalahan" };
  }
}
