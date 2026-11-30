"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, LocateFixed, MapPin, Search } from "lucide-react";
import { toast } from "sonner";
import { nearestCities } from "@/lib/geo";

type City = { slug: string; name: string; lat: number | null; lng: number | null };

const km = (n: number) => (n < 10 ? `${n.toFixed(1)} km` : `${Math.round(n).toLocaleString("id-ID")} km`);

/** Daftar kota di landing page: pencarian bila kotanya banyak, dan tombol "kota terdekat" via GPS. */
export function CityPicker({ cities }: { cities: City[] }) {
  const [q, setQ] = useState("");
  const [locating, setLocating] = useState(false);
  const [dist, setDist] = useState<Record<string, number> | null>(null);
  const withGps = cities.filter((c) => c.lat != null && c.lng != null).length;
  const searchable = cities.length >= 4;

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    const list = n ? cities.filter((c) => c.name.toLowerCase().includes(n)) : cities;
    if (!dist) return list;
    return [...list].sort((a, b) => (dist[a.slug] ?? Infinity) - (dist[b.slug] ?? Infinity));
  }, [q, cities, dist]);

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

  return (
    <div className="mt-8 space-y-5">
      {(searchable || withGps >= 2) && (
        <div className="flex max-w-2xl flex-col gap-3 sm:flex-row">
          {searchable && (
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-brand/60" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={`Cari kota (${cities.length} kota)…`}
                aria-label="Cari kota"
                className="h-12 w-full rounded-full bg-white pr-4 pl-12 text-base text-foreground outline-none placeholder:text-muted-foreground focus:ring-4 focus:ring-white/30"
              />
            </div>
          )}
          {withGps >= 2 && (
            <button
              type="button"
              onClick={locate}
              disabled={locating}
              className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full border-2 border-white/70 px-5 text-base font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-70"
            >
              {locating ? <Loader2 className="size-5 animate-spin" /> : <LocateFixed className="size-5" />} Kota terdekat
            </button>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-3" data-testid="city-list">
        {shown.map((c) => (
          <Link
            key={c.slug}
            href={`/kota/${c.slug}`}
            className={`inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-base font-medium text-brand transition-colors hover:bg-white/90 ${nearest?.slug === c.slug ? "ring-4 ring-amber-300" : ""}`}
          >
            <MapPin className="size-4" /> {c.name}
            {dist?.[c.slug] != null && <span className="text-sm font-normal text-brand/60">{km(dist[c.slug])}</span>}
            <ArrowRight className="size-4" />
          </Link>
        ))}
        {shown.length === 0 && <p className="text-white/80">Belum ada Fazt di &ldquo;{q}&rdquo;. Kami sedang berekspansi 🚀</p>}
      </div>
    </div>
  );
}
