// Perhitungan slot booking (fungsi murni, mudah dites).
//
// Kapasitas sebuah slot = jumlah fotografer yang melayani kota itu dan BEBAS di jam tersebut:
//   - tidak memblok jam itu (jadwal pribadi / tidak tersedia),
//   - tidak punya sesi lain yang bentrok, termasuk jeda antar sesi (pindah lokasi + istirahat).
// Booking yang belum punya fotografer ikut memakan kapasitas.
// Kota tanpa fotografer terdaftar → mode lama: 1 sesi sekaligus untuk seluruh kota.

export type Iv = { start: number; end: number }; // epoch ms
export type Photog = { id: string; blocks: Iv[]; sessions: Iv[]; load: number };

const hit = (a: Iv, b: Iv, buf = 0) => a.start < b.end + buf && b.start < a.end + buf;

/** Fotografer yang bisa mengambil slot ini. */
export function freePhotographers(slot: Iv, people: Photog[], bufferMs: number): Photog[] {
  return people.filter((p) => !p.blocks.some((b) => hit(slot, b)) && !p.sessions.some((s) => hit(slot, s, bufferMs)));
}

export type SlotCheck = { ok: true; photographerId: string | null; free: number; freeIds: string[] } | { ok: false; reason: "OFF_DAY" | "TAKEN" | "CLOSED" | "PAST" };

/**
 * Cek satu slot. `unassigned` = sesi di kota ini yang belum punya fotografer.
 * Pilih fotografer paling adil: beban (jumlah sesi bulan ini) paling sedikit.
 */
export function checkSlotPure(input: {
  slot: Iv;
  people: Photog[];
  unassigned: Iv[];
  cityBlocks: Iv[];
  bufferMs: number;
  open?: Iv | null; // jam operasional hari itu (null = tidak dibatasi)
  earliest?: number; // waktu mulai paling cepat (mis. sekarang + 2 jam)
}): SlotCheck {
  const { slot, people, unassigned, cityBlocks, bufferMs } = input;
  if (input.earliest != null && slot.start < input.earliest) return { ok: false, reason: "PAST" };
  if (input.open && (slot.start < input.open.start || slot.end > input.open.end)) return { ok: false, reason: "CLOSED" };
  if (cityBlocks.some((b) => hit(slot, b))) return { ok: false, reason: "OFF_DAY" };
  const competing = unassigned.filter((u) => hit(slot, u, bufferMs)).length;
  if (!people.length) {
    // Mode lama (belum ada fotografer terdaftar): satu sesi sekaligus untuk seluruh kota.
    return competing ? { ok: false, reason: "TAKEN" } : { ok: true, photographerId: null, free: 1, freeIds: [] };
  }
  const free = freePhotographers(slot, people, bufferMs);
  const capacity = free.length - competing;
  if (capacity <= 0) return { ok: false, reason: "TAKEN" };
  const pick = [...free].sort((a, b) => a.load - b.load || a.id.localeCompare(b.id))[0];
  return { ok: true, photographerId: pick.id, free: capacity, freeIds: free.map((p) => p.id) };
}

/** "07:30" → menit sejak tengah malam. */
export const hm = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
export const fmtHm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** Daftar jam mulai dalam sehari: dari jam buka, tiap `step` menit, sampai sesi masih selesai ≤ jam tutup. */
export function slotTimes(openTime: string, closeTime: string, stepMin: number, durationMin: number): string[] {
  const out: string[] = [];
  const step = Math.max(5, stepMin);
  for (let t = hm(openTime); t + durationMin <= hm(closeTime); t += step) out.push(fmtHm(t));
  return out;
}
