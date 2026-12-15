// Aturan pelunasan (fungsi murni, mudah dites).

export const DAY_MS = 86_400_000;

/** Tenggat pelunasan: H-N sebelum sesi. */
export function balanceDueAt(startAt: Date, days: number) {
  return new Date(startAt.getTime() - days * DAY_MS);
}

/** Kapan tagihan otomatis dikirim: `notice` hari sebelum tenggat. */
export function balanceNoticeAt(startAt: Date, days: number, notice: number) {
  return new Date(startAt.getTime() - (days + notice) * DAY_MS);
}

/** Apakah tagihan otomatis harus dikirim sekarang: DP sudah masuk, masih ada sisa, sesi belum lewat, sudah masuk jendela (tenggat − notice hari), belum pernah dikirim. */
export function needsBalanceReminder(
  b: { status: string; total: number; paidAmount: number; startAt: Date; balanceReminderAt: Date | null },
  days: number,
  now = new Date(),
  notice = 0,
) {
  if (b.status !== "CONFIRMED" || b.balanceReminderAt) return false;
  if (b.total - b.paidAmount <= 0) return false;
  if (b.startAt.getTime() <= now.getTime()) return false;
  return now.getTime() >= balanceNoticeAt(b.startAt, days, notice).getTime();
}

/**
 * Pengingat di hari & jam tenggat: tagihan pertama sudah terkirim SEBELUM tenggat, tenggat sudah tiba, masih belum lunas,
 * sesi belum lewat, dan pengingat ini belum pernah dikirim. (Booking yang ditagih setelah tenggat tidak dikirimi lagi.)
 */
export function needsBalanceDueReminder(
  b: { status: string; total: number; paidAmount: number; startAt: Date; balanceReminderAt: Date | null; balanceDueReminderAt: Date | null },
  days: number,
  now = new Date(),
) {
  if (b.status !== "CONFIRMED" || !b.balanceReminderAt || b.balanceDueReminderAt) return false;
  if (b.total - b.paidAmount <= 0) return false;
  if (b.startAt.getTime() <= now.getTime()) return false;
  const due = balanceDueAt(b.startAt, days).getTime();
  return b.balanceReminderAt.getTime() < due && now.getTime() >= due;
}
