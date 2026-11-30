// Komisi fotografer per sesi (fungsi murni, mudah dites).

export type Rule = { type: "PERCENT" | "FLAT"; value: number };

/** Nilai sesi tanpa pajak (sudah dipotong diskon, termasuk tambah waktu). */
export function sessionBase(b: { total: number; taxAmount: number }) {
  return Math.max(0, b.total - b.taxAmount);
}

export function commissionFor(base: number, rule: Rule): number {
  return rule.type === "FLAT" ? Math.max(0, Math.round(rule.value)) : Math.round((base * Math.min(100, Math.max(0, rule.value))) / 100);
}

export function ruleLabel(rule: Rule): string {
  return rule.type === "FLAT" ? `Rp${rule.value.toLocaleString("id-ID")}/sesi` : `${rule.value}%`;
}

export function ruleOf(user: { commissionType: string | null; commissionValue: number | null }, fallback: Rule): Rule {
  return user.commissionType && user.commissionValue != null
    ? { type: user.commissionType === "FLAT" ? "FLAT" : "PERCENT", value: user.commissionValue }
    : fallback;
}

/** Status sesi yang menghasilkan komisi: galeri sudah dikirim ke klien. */
export const EARNING_STATUSES = ["PUBLISHED", "COMPLETED"] as const;
