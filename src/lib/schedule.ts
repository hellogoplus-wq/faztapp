// Cek bentrok jadwal dan SLA. Fungsi murni supaya mudah dites.

export type Slot = { startAt: Date; endAt: Date };

/** true jika slot baru bentrok dengan slot lain, memperhitungkan jeda perjalanan (menit). */
export function overlaps(a: Slot, b: Slot, bufferMinutes: number): boolean {
  const buf = bufferMinutes * 60_000;
  return a.startAt.getTime() < b.endAt.getTime() + buf && b.startAt.getTime() < a.endAt.getTime() + buf;
}

export function findConflict<T extends Slot>(slot: Slot, existing: T[], bufferMinutes: number): T | null {
  return existing.find((e) => overlaps(slot, e, bufferMinutes)) ?? null;
}

export const SLA_HOURS = 24;

export type SlaState =
  | { kind: "not_started" }
  | { kind: "running"; hoursLeft: number; level: "ok" | "warn" | "late" }
  | { kind: "done"; hours: number; onTime: boolean };

/** Batas jam galeri per kota: 1 hari = 24 jam; N hari kerja ≈ N×7/5 hari kalender (kota luar negeri). */
export const slaHoursFor = (deliveryDays?: number | null) => (!deliveryDays || deliveryDays <= 1 ? SLA_HOURS : Math.ceil((deliveryDays * 7) / 5) * 24);

export function slaState(shotAt: Date | null, publishedAt: Date | null, now: Date = new Date(), slaHours: number = SLA_HOURS): SlaState {
  if (!shotAt) return { kind: "not_started" };
  if (publishedAt) {
    const hours = (publishedAt.getTime() - shotAt.getTime()) / 3_600_000;
    return { kind: "done", hours, onTime: hours <= slaHours };
  }
  const hoursLeft = slaHours - (now.getTime() - shotAt.getTime()) / 3_600_000;
  const level = hoursLeft < 0 ? "late" : hoursLeft < 6 ? "warn" : "ok";
  return { kind: "running", hoursLeft, level };
}

/** Persentase galeri terbit ≤ 24 jam. null jika belum ada data. */
export function onTimeRate(rows: { shotAt: Date | null; publishedAt: Date | null }[]): number | null {
  const done = rows.filter((r) => r.shotAt && r.publishedAt);
  if (done.length === 0) return null;
  const ok = done.filter((r) => (r.publishedAt!.getTime() - r.shotAt!.getTime()) / 3_600_000 <= SLA_HOURS);
  return (ok.length / done.length) * 100;
}
