import { rupiah } from "./pricing";

// Rate shoot only (tanpa edit) yang diajukan fotografer sendiri. Hanya info untuk Owner:
// bayaran sesi tetap dihitung dari Rate fotografer per paket / komisi (lib/commission.ts).
export const SHOOT_RATES = [
  { key: "shootRate30", label: "30 menit", placeholder: "mis. 150.000" },
  { key: "shootRate60", label: "60 menit", placeholder: "mis. 250.000" },
  { key: "shootRate120", label: "120 menit", placeholder: "mis. 450.000" },
] as const;

export type ShootRates = Record<(typeof SHOOT_RATES)[number]["key"], number | null>;

const MIN = 10_000;
const MAX = 100_000_000;

/** Baca isian form ("250.000", "Rp 250000", kosong). Melempar Error dengan pesan untuk pengguna. */
export function parseShootRates(f: FormData): ShootRates {
  const out: ShootRates = { shootRate30: null, shootRate60: null, shootRate120: null };
  for (const { key, label } of SHOOT_RATES) {
    const raw = String(f.get(key) ?? "").trim();
    if (!raw) continue;
    const text = raw.replace(/^rp\.?\s*/i, "");
    if (!/^(\d+|\d{1,3}([.,]\d{3})+)$/.test(text)) throw new Error(`Rate ${label}: tulis angka Rupiah, mis. 250.000`);
    const n = Number(text.replace(/[.,]/g, ""));
    if (n < MIN || n > MAX) throw new Error(`Rate ${label} harus antara ${rupiah(MIN)} dan ${rupiah(MAX)}`);
    out[key] = n;
  }
  return out;
}

/** "30 menit Rp150.000 · 60 menit Rp250.000", atau null bila belum ada yang diisi. */
export function shootRatesText(r: ShootRates): string | null {
  const parts = SHOOT_RATES.flatMap(({ key, label }) => (r[key] === null ? [] : [`${label} ${rupiah(r[key])}`]));
  return parts.length ? parts.join(" · ") : null;
}
