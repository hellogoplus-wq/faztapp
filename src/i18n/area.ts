// Frasa cakupan area per bahasa: "di Manado & 18 kota di luar negeri" / "in Manado & 18 cities abroad".
type TFn = (key: never, vars?: Record<string, string | number>) => string;
export function areaLocalized(t: TFn, cities: { name: string; currency?: string; overseas?: boolean }[]) {
  const tt = t as unknown as (k: string, v?: Record<string, string | number>) => string;
  const abroad = cities.filter((c) => c.overseas ?? (!!c.currency && c.currency !== "IDR"));
  const home = cities.filter((c) => !abroad.includes(c));
  const local = home.length === 0 ? "" : home.length === 1 ? tt("cities.areaOne", { city: home[0].name }) : tt("cities.areaMany", { n: home.length });
  if (!abroad.length) return local;
  const out = tt("cities.areaAbroad", { n: abroad.length });
  return local ? `${local}${tt("cities.and")}${out}` : out;
}
