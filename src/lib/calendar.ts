// Utilitas kalender bulanan (zona waktu kota). Murni, mudah dites.

/** "YYYY-MM-DD" dari sebuah waktu di zona waktu tertentu. */
export function dateKey(d: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function currentMonth(tz: string, now = new Date()): string {
  return dateKey(now, tz).slice(0, 7);
}

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function validMonth(ym: string | undefined): ym is string {
  return !!ym && /^\d{4}-(0[1-9]|1[0-2])$/.test(ym);
}

/** Grid 6×7 dimulai Senin. */
export function monthGrid(ym: string): { key: string; day: number; inMonth: boolean }[] {
  const [y, m] = ym.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7; // Senin = 0
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1, 1 - offset + i));
    return { key: d.toISOString().slice(0, 10), day: d.getUTCDate(), inMonth: d.getUTCMonth() === m - 1 };
  });
}

/** Semua tanggal (YYYY-MM-DD, zona waktu kota) yang disentuh rentang [start, end). */
export function daysTouched(start: Date, end: Date, tz: string): string[] {
  const out: string[] = [];
  const last = dateKey(new Date(Math.max(start.getTime(), end.getTime() - 1)), tz);
  let k = dateKey(start, tz);
  for (let i = 0; i < 400 && k <= last; i++) {
    out.push(k);
    const [y, m, d] = k.split("-").map(Number);
    k = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  }
  return out;
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
}
