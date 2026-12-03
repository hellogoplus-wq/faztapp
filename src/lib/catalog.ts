import { db } from "./db";

/** Layanan + paket yang punya harga aktif di kota ini. Paket tanpa harga tidak tampil. */
export async function cityCatalog(cityId: string) {
  const services = await db.service.findMany({
    where: { active: true },
    orderBy: { sort: "asc" },
    include: {
      packages: {
        where: { active: true, prices: { some: { cityId, active: true } } },
        orderBy: { sort: "asc" },
        include: { prices: { where: { cityId, active: true } } },
      },
    },
  });
  return services
    .filter((s) => s.packages.length > 0)
    .map((s) => ({
      ...s,
      packages: s.packages.map((p) => ({ ...p, price: p.prices[0].amount, foreign: p.prices[0].foreignAmount })),
    }));
}

export async function cityAddOns(cityId: string) {
  const addOns = await db.addOn.findMany({
    where: { active: true, prices: { some: { cityId, active: true } } },
    orderBy: { sort: "asc" },
    include: { prices: { where: { cityId, active: true } } },
  });
  return addOns.map((a) => ({ ...a, price: a.prices[0].amount, foreign: a.prices[0].foreignAmount }));
}

export function durationLabel(min: number, locale: "id" | "en" | "ko" | "zh" = "id") {
  const h = min / 60;
  const u = { id: ["menit", "jam"], en: ["min", h === 1 ? "hour" : "hours"], ko: ["분", "시간"], zh: ["分钟", "小时"] }[locale];
  const sep = locale === "ko" || locale === "zh" ? "" : " ";
  if (min < 60) return `${min}${sep}${u[0]}`;
  return `${h.toLocaleString(locale === "id" ? "id-ID" : "en-US")}${sep}${u[1]}`;
}
