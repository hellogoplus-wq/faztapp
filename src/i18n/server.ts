import "server-only";
import { headers } from "next/headers";
import { DEFAULT_LOCALE, fill, isLocale, lp, type Locale } from "./config";
import { messages, type Messages } from "./messages";

export async function getLocale(): Promise<Locale> {
  const l = (await headers()).get("x-locale");
  return isLocale(l) ? l : DEFAULT_LOCALE;
}

type Leaves<T, P extends string = ""> = { [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`> }[keyof T & string];
export type MsgKey = Leaves<Messages>;

export function translator(locale: Locale) {
  const dict = messages[locale];
  const t = (key: MsgKey, vars?: Record<string, string | number>) => {
    const val = key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dict) ?? key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], messages.id);
    return fill(typeof val === "string" ? val : key, vars);
  };
  return { locale, t, lp: (path: string) => lp(locale, path), messages: dict };
}

export async function getI18n() {
  return translator(await getLocale());
}
