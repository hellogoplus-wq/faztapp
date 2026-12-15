// Aturan pelunasan (fungsi murni, mudah dites).

export const DAY_MS = 86_400_000;

/** Tenggat pelunasan: H-N sebelum sesi. */
export function balanceDueAt(startAt: Date, days: number) {
  return new Date(startAt.getTime() - days * DAY_MS);
}

/** Apakah tagihan otomatis harus dikirim sekarang: DP sudah masuk, masih ada sisa, sesi belum lewat, sudah masuk jendela H-N, belum pernah dikirim. */
export function needsBalanceReminder(
  b: { status: string; total: number; paidAmount: number; startAt: Date; balanceReminderAt: Date | null },
  days: number,
  now = new Date(),
) {
  if (b.status !== "CONFIRMED" || b.balanceReminderAt) return false;
  if (b.total - b.paidAmount <= 0) return false;
  if (b.startAt.getTime() <= now.getTime()) return false;
  return now.getTime() >= balanceDueAt(b.startAt, days).getTime();
}
