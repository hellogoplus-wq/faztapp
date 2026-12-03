import type { Locale } from "./config";

/** Konten dari database dengan terjemahan opsional di kolom i18n: { en: { field }, ko: {...}, zh: {...} }. */
export function tr<T extends { i18n?: unknown }>(row: T, locale: Locale, field: keyof T & string): string {
  const base = (row[field] as unknown as string | null | undefined) ?? "";
  if (locale === "id") return base;
  const v = (row.i18n as Record<string, Record<string, string>> | null | undefined)?.[locale]?.[field];
  return typeof v === "string" && v.trim() ? v : base;
}

/** Apakah ada terjemahan untuk bahasa ini (untuk memutuskan tampilkan teks Indonesia atau sembunyikan). */
export function hasTr(row: { i18n?: unknown }, locale: Locale, field: string) {
  if (locale === "id") return true;
  const v = (row.i18n as Record<string, Record<string, string>> | null | undefined)?.[locale]?.[field];
  return typeof v === "string" && !!v.trim();
}

/** Baca isian form admin "i18n_<lang>_<field>" menjadi objek i18n. */
export function i18nFromForm(f: FormData, fields: string[]) {
  const out: Record<string, Record<string, string>> = {};
  for (const l of ["en", "ko", "zh"]) {
    for (const k of fields) {
      const v = String(f.get(`i18n_${l}_${k}`) ?? "").trim();
      if (v) (out[l] ??= {})[k] = v;
    }
  }
  return Object.keys(out).length ? out : null;
}
