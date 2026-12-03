"use client";

import { createContext, useContext, useMemo } from "react";
import { DEFAULT_LOCALE, fill, lp, type Locale } from "./config";
import type { Messages } from "./messages";

const Ctx = createContext<{ locale: Locale; messages: Messages | null }>({ locale: DEFAULT_LOCALE, messages: null });

export function LocaleProvider({ locale, messages, children }: { locale: Locale; messages: Messages; children: React.ReactNode }) {
  return <Ctx.Provider value={{ locale, messages }}>{children}</Ctx.Provider>;
}

/** Terjemahan di komponen client: t("booking.submit"), lp("/kota"). */
export function useI18n() {
  const { locale, messages } = useContext(Ctx);
  return useMemo(() => {
    const t = (key: string, vars?: Record<string, string | number>) => {
      const val = key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], messages);
      return fill(typeof val === "string" ? val : key, vars);
    };
    return { locale, t, lp: (path: string) => lp(locale, path) };
  }, [locale, messages]);
}
