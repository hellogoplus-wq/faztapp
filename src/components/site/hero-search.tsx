"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, MapPin, Camera, Search, Star } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";

export type HeroCity = { slug: string; name: string; overseas: boolean };
export type HeroService = { id: string; name: string; pkgs: { id: string; cityIds: string[] }[] };

/** Kartu cari di bawah hero landing: kota → layanan → tanggal → langsung ke form booking. */
export function HeroSearch({
  cities,
  cityIds,
  services,
  rating,
}: {
  cities: HeroCity[];
  cityIds: Record<string, string>;
  services: HeroService[];
  rating: { avg: number; count: number } | null;
}) {
  const { t, lp } = useI18n();
  const router = useRouter();
  const hasOverseas = cities.some((c) => c.overseas);
  const [tab, setTab] = useState<"id" | "os">("id");
  const list = useMemo(() => cities.filter((c) => (tab === "os" ? c.overseas : !c.overseas)), [cities, tab]);
  const [city, setCity] = useState("");
  const [service, setService] = useState("");
  const [date, setDate] = useState("");
  const today = new Date().toISOString().slice(0, 10);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const slug = city || list[0]?.slug;
    if (!slug) return;
    const cid = cityIds[slug];
    const svc = services.find((s) => s.id === service);
    const pkg = svc?.pkgs.find((p) => p.cityIds.includes(cid));
    const q = new URLSearchParams();
    if (pkg) q.set("paket", pkg.id);
    if (date) q.set("tanggal", date);
    const qs = q.toString() ? `?${q}` : "";
    router.push(lp(pkg ? `/kota/${slug}/booking${qs}` : `/kota/${slug}${qs}`));
  }

  const field = "flex min-w-0 flex-1 flex-col gap-1 px-4 py-3 md:py-2";
  const label = "flex items-center gap-1.5 text-xs font-semibold text-muted-foreground";
  const input = "w-full min-w-0 bg-transparent text-sm font-semibold text-foreground outline-none";

  return (
    <div data-testid="hero-search" className="rounded-[24px] bg-white p-3 text-foreground shadow-2xl shadow-black/15 ring-1 ring-black/5 md:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-3">
        <div className="flex gap-1 rounded-full bg-muted p-1 text-sm font-semibold">
          <button type="button" onClick={() => { setTab("id"); setCity(""); }} className={cn("rounded-full px-4 py-1.5", tab === "id" ? "bg-white shadow-sm" : "text-muted-foreground")}>
            {t("home.tabIndonesia")}
          </button>
          {hasOverseas && (
            <button type="button" onClick={() => { setTab("os"); setCity(""); }} className={cn("rounded-full px-4 py-1.5", tab === "os" ? "bg-white shadow-sm" : "text-muted-foreground")}>
              {t("home.tabOverseas")}
            </button>
          )}
        </div>
        {rating && rating.count > 0 && (
          <div className="flex items-center gap-2 text-sm">
            <Star className="size-4 fill-amber-400 text-amber-400" />
            <span className="font-semibold">{t("city.reviewsChip", { avg: rating.avg.toFixed(1), n: rating.count })}</span>
          </div>
        )}
      </div>
      <form onSubmit={submit} className="flex flex-col divide-y rounded-2xl border md:flex-row md:items-center md:divide-x md:divide-y-0 md:p-1.5">
        <label className={field}>
          <span className={label}><MapPin className="size-3.5" /> {t("home.fCity")}</span>
          <select name="kota" value={city} onChange={(e) => setCity(e.target.value)} className={input}>
            <option value="">{t("home.fCityPh")}</option>
            {list.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
        </label>
        <label className={field}>
          <span className={label}><Camera className="size-3.5" /> {t("home.fService")}</span>
          <select name="layanan" value={service} onChange={(e) => setService(e.target.value)} className={input}>
            <option value="">{t("home.fServiceAny")}</option>
            {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className={field}>
          <span className={label}><CalendarDays className="size-3.5" /> {t("home.fDate")}</span>
          <input type="date" name="tanggal" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={input} />
        </label>
        <div className="p-2 md:p-0 md:pl-1.5">
          <button type="submit" className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-foreground px-6 text-sm font-semibold text-background hover:bg-foreground/90 md:w-auto md:rounded-full">
            <Search className="size-4" /> {t("home.search")}
          </button>
        </div>
      </form>
    </div>
  );
}
