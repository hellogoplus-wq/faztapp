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

export function durationLabel(min: number) {
  if (min < 60) return `${min} menit`;
  const h = min / 60;
  return `${h.toLocaleString("id-ID")} jam`;
}
