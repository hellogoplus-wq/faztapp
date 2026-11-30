// Aturan reschedule/cancel (tanpa akses database, mudah dites).

export const SLOT_MESSAGE = {
  OFF_DAY: "Tanggal/jam itu Fazt sedang libur. Pilih waktu lain ya.",
  TAKEN: "Jadwal itu sudah terisi. Coba jam lain.",
} as const;

/** Jatah reschedule per booking. */
export const RESCHEDULE_LIMIT = 1;

/** Booking yang masih bisa diubah klien (reschedule / cancel). */
export function clientCanChange(b: { status: string; checkedInAt: Date | null; startAt: Date }, now = new Date()) {
  return (b.status === "PENDING_DP" || b.status === "CONFIRMED") && !b.checkedInAt && b.startAt > now;
}
