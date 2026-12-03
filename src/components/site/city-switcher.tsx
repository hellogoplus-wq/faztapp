"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Map as MapIcon, MapPin, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/client";

/** Ganti kota dari halaman kota: tombol kota aktif → panel cari + daftar kota + link peta. */
export function CitySwitcher({ current, cities, tone = "light" }: { current: { slug: string; name: string }; cities: { slug: string; name: string; province?: string | null }[]; tone?: "light" | "dark" }) {
  const { t, lp } = useI18n();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return cities.filter((c) => !n || c.name.toLowerCase().includes(n) || c.province?.toLowerCase().includes(n));
  }, [q, cities]);
  if (cities.length < 2) return null;
  return (
    <div ref={box} className="relative inline-block" data-testid="city-switcher">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cn(
          "inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold backdrop-blur transition-colors",
          tone === "dark" ? "bg-white/15 text-white ring-1 ring-white/30 hover:bg-white/25" : "border bg-background hover:bg-muted",
        )}
      >
        <MapPin className="size-4" /> {current.name} <span className="font-normal opacity-70">· {t("picker.switch")}</span> <ChevronDown className="size-4" />
      </button>
      {open && (
        <div className="absolute top-12 left-0 z-40 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border bg-background p-3 text-foreground shadow-2xl">
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("picker.search", { n: cities.length })} aria-label={t("picker.searchOther")} className="h-10 w-full rounded-xl border bg-background pr-3 pl-9 text-sm outline-none focus:ring-3 focus:ring-primary/20" />
          </div>
          <ul className="mt-2 max-h-72 overflow-y-auto">
            {list.map((c) => (
              <li key={c.slug}>
                <Link
                  href={lp(`/kota/${c.slug}`)}
                  onClick={() => setOpen(false)}
                  className={cn("flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-muted", c.slug === current.slug && "bg-primary/10 font-semibold text-primary")}
                >
                  <span>{c.name}</span>
                  {c.province && <span className="text-xs text-muted-foreground">{c.province}</span>}
                </Link>
              </li>
            ))}
            {list.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">{t("picker.noMatch", { q })}</li>}
          </ul>
          <Link href={lp("/kota")} onClick={() => setOpen(false)} className="mt-2 flex items-center gap-2 rounded-lg border-t px-3 pt-3 text-sm font-semibold text-primary hover:underline">
            <MapIcon className="size-4" /> {t("picker.seeMap")}
          </Link>
        </div>
      )}
    </div>
  );
}
