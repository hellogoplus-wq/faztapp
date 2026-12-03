import type { Locale } from "./config";

// Nama kota & negara per bahasa (penting untuk SEO: orang Korea/Tiongkok mencari dengan aksara mereka).
// [English, 한국어, 简体中文]; Bahasa Indonesia memakai nama asli di database.
const CITY: Record<string, [string, string, string]> = {
  Bali: ["Bali", "발리", "巴厘岛"],
  Jakarta: ["Jakarta", "자카르타", "雅加达"],
  Bandung: ["Bandung", "반둥", "万隆"],
  Yogyakarta: ["Yogyakarta", "족자카르타", "日惹"],
  Lombok: ["Lombok", "롬복", "龙目岛"],
  Malang: ["Malang", "말랑", "玛琅"],
  Manado: ["Manado", "마나도", "万鸦老"],
  Medan: ["Medan", "메단", "棉兰"],
  Makassar: ["Makassar", "마카사르", "望加锡"],
  Surabaya: ["Surabaya", "수라바야", "泗水"],
  Labuan_Bajo: ["Labuan Bajo", "라부안바조", "纳闽巴霍"],
  Seoul: ["Seoul", "서울", "首尔"],
  Jeju: ["Jeju", "제주", "济州岛"],
  Kyoto: ["Kyoto", "교토", "京都"],
  Tokyo: ["Tokyo", "도쿄", "东京"],
  Osaka: ["Osaka", "오사카", "大阪"],
  Sydney: ["Sydney", "시드니", "悉尼"],
  Bangkok: ["Bangkok", "방콕", "曼谷"],
  Singapore: ["Singapore", "싱가포르", "新加坡"],
  Taiwan: ["Taiwan", "대만", "台湾"],
  "New York": ["New York", "뉴욕", "纽约"],
  Paris: ["Paris", "파리", "巴黎"],
  Cologne: ["Cologne", "쾰른", "科隆"],
  Vancouver: ["Vancouver", "밴쿠버", "温哥华"],
  Sapporo: ["Sapporo", "삿포로", "札幌"],
  Niseko: ["Niseko", "니세코", "二世古"],
  Tomamu: ["Tomamu", "토마무", "星野 TOMAMU"],
  Furano: ["Furano", "후라노", "富良野"],
  Biei: ["Biei", "비에이", "美瑛"],
};
const COUNTRY: Record<string, [string, string, string]> = {
  Indonesia: ["Indonesia", "인도네시아", "印度尼西亚"],
  Jepang: ["Japan", "일본", "日本"],
  "Korea Selatan": ["South Korea", "한국", "韩国"],
  Australia: ["Australia", "호주", "澳大利亚"],
  Thailand: ["Thailand", "태국", "泰国"],
  Singapura: ["Singapore", "싱가포르", "新加坡"],
  Taiwan: ["Taiwan", "대만", "台湾"],
  "Amerika Serikat": ["United States", "미국", "美国"],
  Prancis: ["France", "프랑스", "法国"],
  Jerman: ["Germany", "독일", "德国"],
  Kanada: ["Canada", "캐나다", "加拿大"],
};
const IDX: Record<Exclude<Locale, "id">, number> = { en: 0, ko: 1, zh: 2 };

export const cityName = (locale: Locale, name: string) => (locale === "id" ? name : (CITY[name] ?? CITY[name.replace(/ /g, "_")])?.[IDX[locale]] ?? name);
export const countryName = (locale: Locale, name: string) => (locale === "id" ? name : COUNTRY[name]?.[IDX[locale]] ?? name);

/** Nama paket dari database (Bahasa Indonesia) → istilah waktu sesuai bahasa: "1 jam" → "1 hour" / "1시간" / "1小时". */
export function packageName(locale: Locale, name: string) {
  if (locale === "id") return name;
  const u = { en: ["min", "hour", "hours"], ko: ["분", "시간", "시간"], zh: ["分钟", "小时", "小时"] }[locale];
  const sp = locale === "en" ? " " : "";
  return name
    .replace(/(\d+(?:[.,]\d+)?)\s*jam/gi, (_, n) => `${n}${sp}${Number(String(n).replace(",", ".")) === 1 ? u[1] : u[2]}`)
    .replace(/(\d+)\s*menit/gi, (_, n) => `${n}${sp}${u[0]}`)
    .replace(/\borang\b/gi, locale === "en" ? "people" : locale === "ko" ? "명" : "人");
}
