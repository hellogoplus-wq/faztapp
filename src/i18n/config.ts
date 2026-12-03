// Konfigurasi bahasa situs publik. Bahasa Indonesia di root (/), bahasa lain memakai awalan URL (/en, /ko, /zh).
export const LOCALES = ["id", "en", "ko", "zh"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "id";

export const LOCALE_META: Record<Locale, { label: string; short: string; html: string; og: string; intl: string; hreflang: string }> = {
  id: { label: "Bahasa Indonesia", short: "ID", html: "id-ID", og: "id_ID", intl: "id-ID", hreflang: "id-ID" },
  en: { label: "English", short: "EN", html: "en", og: "en_US", intl: "en-US", hreflang: "en" },
  ko: { label: "한국어", short: "KO", html: "ko-KR", og: "ko_KR", intl: "ko-KR", hreflang: "ko-KR" },
  zh: { label: "简体中文", short: "中文", html: "zh-CN", og: "zh_CN", intl: "zh-CN", hreflang: "zh-CN" },
};

export const isLocale = (x: unknown): x is Locale => typeof x === "string" && (LOCALES as readonly string[]).includes(x);

/** Tambahkan awalan bahasa ke path internal: lp("en", "/kota") → "/en/kota". */
export function lp(locale: Locale, path: string): string {
  if (locale === DEFAULT_LOCALE || !path.startsWith("/") || path.startsWith("//")) return path;
  if (/^\/(api|admin|fotografer|g|checkin)(\/|$)/.test(path)) return path; // bukan halaman publik berbahasa
  if (path === "/") return `/${locale}`;
  if (path.startsWith("/#") || path.startsWith("/?")) return `/${locale}${path.slice(1)}`;
  return `/${locale}${path}`;
}

/** Hilangkan awalan bahasa: "/en/kota" → "/kota". */
export function stripLocale(pathname: string): { locale: Locale; path: string } {
  const m = /^\/(en|ko|zh)(\/.*)?$/.exec(pathname);
  return m ? { locale: m[1] as Locale, path: m[2] || "/" } : { locale: DEFAULT_LOCALE, path: pathname };
}

/** hreflang untuk metadata: semua versi bahasa + x-default (Indonesia). */
export function languageAlternates(path: string) {
  return {
    ...Object.fromEntries(LOCALES.map((l) => [LOCALE_META[l].hreflang, lp(l, path)])),
    "x-default": path,
  } as Record<string, string>;
}

/** Interpolasi {nama} dalam teks terjemahan. */
export function fill(text: string, vars?: Record<string, string | number>) {
  return vars ? text.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`).toString()) : text;
}
