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

// ───────── Rate per paket per cabang ─────────

export type PackageRate = { cityId: string; packageId: string; userId: string | null; type: string; value: number; addonPercent: number };
export type ResolvedRule = Rule & { addonPercent: number; source: "fotografer-paket" | "cabang-paket" | "fotografer" | "default" };

/**
 * Pilih aturan komisi untuk satu sesi. Prioritas:
 * 1. rate khusus fotografer untuk paket itu di kota itu
 * 2. rate cabang untuk paket itu (semua fotografer di kota itu)
 * 3. komisi umum fotografer (persen/flat untuk semua paket)
 * 4. default di Keuangan
 */
export function resolveRule(
  s: { cityId: string; packageId: string; userId: string },
  rates: PackageRate[],
  user: { commissionType: string | null; commissionValue: number | null },
  fallback: Rule,
): ResolvedRule {
  const mk = (r: PackageRate, source: ResolvedRule["source"]): ResolvedRule => ({
    type: r.type === "FLAT" ? "FLAT" : "PERCENT",
    value: r.value,
    addonPercent: r.addonPercent,
    source,
  });
  const own = rates.find((r) => r.cityId === s.cityId && r.packageId === s.packageId && r.userId === s.userId);
  if (own) return mk(own, "fotografer-paket");
  const branch = rates.find((r) => r.cityId === s.cityId && r.packageId === s.packageId && r.userId === null);
  if (branch) return mk(branch, "cabang-paket");
  const general = ruleOf(user, fallback);
  return { ...general, addonPercent: 0, source: user.commissionType && user.commissionValue != null ? "fotografer" : "default" };
}

/**
 * Komisi satu sesi. PERCENT: persen dari nilai sesi tanpa pajak (paket + add-on).
 * FLAT: nominal tetap untuk paket + addonPercent% dari add-on (tambah waktu, biaya tambahan).
 */
export function sessionCommission(b: { total: number; taxAmount: number; addonAmount: number }, rule: ResolvedRule) {
  const base = sessionBase(b);
  if (rule.type === "PERCENT") return commissionFor(base, rule);
  const addon = Math.max(0, Math.min(base, b.addonAmount));
  return Math.max(0, Math.round(rule.value)) + Math.round((addon * Math.min(100, Math.max(0, rule.addonPercent))) / 100);
}

export function resolvedLabel(rule: ResolvedRule): string {
  const main = ruleLabel(rule);
  return rule.type === "FLAT" && rule.addonPercent > 0 ? `${main} + ${rule.addonPercent}% add-on` : main;
}

export const RULE_SOURCE_LABEL: Record<ResolvedRule["source"], string> = {
  "fotografer-paket": "rate khusus fotografer",
  "cabang-paket": "rate cabang",
  fotografer: "komisi umum fotografer",
  default: "default",
};
