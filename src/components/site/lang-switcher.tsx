"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Globe } from "lucide-react";
import { LOCALES, LOCALE_META, lp, stripLocale, type Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** Ganti bahasa: pindah ke URL versi bahasa lain (halaman yang sama), simpan pilihan di cookie. */
export function LangSwitcher({ dark = false }: { dark?: boolean }) {
  const { locale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const go = (l: Locale) => {
    document.cookie = `fazt-lang=${l}; path=/; max-age=31536000; samesite=lax`;
    const { path } = stripLocale(window.location.pathname);
    window.location.href = lp(l, path) + window.location.search + window.location.hash;
  };
  return (
    <div ref={box} className="relative" data-testid="lang-switcher">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={t("common.language")}
        aria-expanded={open}
        className={cn("inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold", dark ? "text-white hover:bg-white/10" : "hover:bg-muted")}
      >
        <Globe className="size-4" /> {LOCALE_META[locale].short}
      </button>
      {open && (
        <ul className="absolute top-12 right-0 z-50 w-48 rounded-2xl border bg-background p-1.5 text-foreground shadow-xl" role="listbox">
          {LOCALES.map((l) => (
            <li key={l}>
              <button
                type="button"
                role="option"
                aria-selected={l === locale}
                lang={LOCALE_META[l].html}
                onClick={() => go(l)}
                className={cn("flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-muted", l === locale && "font-semibold text-primary")}
              >
                {LOCALE_META[l].label} {l === locale && <Check className="size-4" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
