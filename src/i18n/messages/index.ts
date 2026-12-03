import type { Locale } from "../config";
import { CATALOG } from "./catalog";

type Tuple = readonly [string, string, string, string];
type Pick<T> = { [K in keyof T]: T[K] extends Tuple ? string : Pick<T[K]> };
export type Messages = Pick<typeof CATALOG>;

const IDX: Record<Locale, number> = { id: 0, en: 1, ko: 2, zh: 3 };
function pick(node: unknown, i: number): unknown {
  if (Array.isArray(node)) return node[i] || node[0];
  return Object.fromEntries(Object.entries(node as Record<string, unknown>).map(([k, v]) => [k, pick(v, i)]));
}

export const messages = Object.fromEntries((Object.keys(IDX) as Locale[]).map((l) => [l, pick(CATALOG, IDX[l]) as Messages])) as Record<Locale, Messages>;
