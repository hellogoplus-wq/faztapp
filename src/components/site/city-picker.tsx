"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, LocateFixed, MapPin, Map as MapIcon, Search } from "lucide-react";
import { toast } from "sonner";
import { nearestCities } from "@/lib/geo";
import { cn } from "@/lib/utils";

type City = { slug: string; name: string; lat: number | null; lng: number | null; province?: string | null };

const km = (n: number) => (n < 10 ? `${n.toFixed(1)} km` : `${Math.round(n).toLocaleString("id-ID")} km`);

/**
 * Pemilih kota: cari, "kota terdekat" (GPS), maksimal `limit` kota tampil + tombol "+N kota lainnya" ke /kota.
 * tone "dark" untuk latar biru brand, "light" untuk latar terang.
 */
export function CityPicker({ cities, limit = 8, tone = "dark", current, initialQuery = "" }: { cities: City[]; limit?: number; tone?: "dark" | "light"; current?: string; initialQuery?: string }) {
  const [q, setQ] = useState(initialQuery);
  const [locating, setLocating] = useState(false);
  const [dist, setDist] = useState<Record<string, number> | null>(null);
  const withGps = cities.filter((c) => c.lat != null && c.lng != null).length;
  const searchable = cities.length >= 4;
  const dark = tone === "dark";

  const matches = useMemo(() => {
    const n = q.trim().toLowerCase();
    const list = n ? cities.filter((c) => c.name.toLowerCase().includes(n) || c.province?.toLowerCase().includes(n)) : cities;
    if (!dist) return list;
    return [...list].sort((a, b) => (dist[a.slug] ?? Infinity) - (dist[b.slug] ?? Infinity));
  }, [q, cities, dist]);
  const shown = matches.slice(0, limit);
  const hidden = matches.length - shown.length;

  function locate() {
    if (!("geolocation" in navigator)) return toast.error("Browser kamu tidak mendukung lokasi (GPS).");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const near = nearestCities({ lat: pos.coords.latitude, lng: pos.coords.longitude }, cities);
        if (!near.length) return toast.error("Lokasi kota belum diatur.");
        setDist(Object.fromEntries(near.map((c) => [c.slug, c.km])));
        setQ("");
        toast.success(`Kota terdekat: Fazt ${near[0].name} (${km(near[0].km)})`);
      },
      (err) => {
        setLocating(false);
        toast.error(err.code === err.PERMISSION_DENIED ? "Izin lokasi ditolak. Aktifkan lokasi untuk mencari kota terdekat." : "Lokasi tidak bisa dibaca. Coba lagi.");
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 },
    );
  }

  const nearest = dist ? shown.find((c) => dist[c.slug] != null) : null;
  const chip = dark ? "bg-white text-brand hover:bg-white/90" : "border bg-background text-foreground hover:border-primary/50 hover:bg-primary/[0.04]";

  return (
    <div className="space-y-4">
      {(searchable || withGps >= 2) && (
        <div className="flex max-w-2xl flex-col gap-3 sm:flex-row">
          {searchable && (
            <div className="relative flex-1">
              <Search className={cn("absolute top-1/2 left-4 size-5 -translate-y-1/2", dark ? "text-brand/60" : "text-muted-foreground")} />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={`Cari kota (${cities.length} kota)…`}
                aria-label="Cari kota"
                className={cn(
                  "h-12 w-full rounded-full pr-4 pl-12 text-base text-foreground outline-none placeholder:text-muted-foreground",
                  dark ? "bg-white focus:ring-4 focus:ring-white/30" : "border bg-background focus:ring-4 focus:ring-primary/15",
                )}
              />
            </div>
          )}
          {withGps >= 2 && (
            <button
              type="button"
              onClick={locate}
              disabled={locating}
              className={cn(
                "inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full border-2 px-5 text-base font-semibold transition-colors disabled:opacity-70",
                dark ? "border-white/70 text-white hover:bg-white/10" : "border-primary/40 text-primary hover:bg-primary/5",
              )}
            >
              {locating ? <Loader2 className="size-5 animate-spin" /> : <LocateFixed className="size-5" />} Kota terdekat
            </button>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2.5" data-testid="city-list">
        {shown.map((c) => (
          <Link
            key={c.slug}
            href={`/kota/${c.slug}`}
            aria-current={current === c.slug ? "page" : undefined}
            className={cn(
              "inline-flex h-11 items-center gap-2 rounded-full px-5 text-base font-medium transition-colors",
              chip,
              nearest?.slug === c.slug && "ring-4 ring-amber-300",
              current === c.slug && (dark ? "ring-4 ring-white/50" : "border-primary bg-primary/10"),
            )}
          >
            <MapPin className="size-4" /> {c.name}
            {dist?.[c.slug] != null && <span className="text-sm font-normal opacity-60">{km(dist[c.slug])}</span>}
            <ArrowRight className="size-4" />
          </Link>
        ))}
        {hidden > 0 && (
          <Link
            href={q ? `/kota?q=${encodeURIComponent(q)}` : "/kota"}
            data-testid="more-cities"
            className={cn(
              "inline-flex h-11 items-center gap-2 rounded-full border-2 border-dashed px-5 text-base font-semibold transition-colors",
              dark ? "border-white/60 text-white hover:bg-white/10" : "border-primary/40 text-primary hover:bg-primary/5",
            )}
          >
            <MapIcon className="size-4" /> +{hidden} kota lainnya
          </Link>
        )}
        {matches.length === 0 && <p className={dark ? "text-white/80" : "text-muted-foreground"}>Belum ada Fazt di &ldquo;{q}&rdquo;. Kami sedang berekspansi 🚀</p>}
      </div>
    </div>
  );
}
