"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, MapPin, Search } from "lucide-react";

/** Daftar kota di landing page; muncul kotak pencarian bila kotanya banyak. */
export function CityPicker({ cities }: { cities: { slug: string; name: string }[] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? cities.filter((c) => c.name.toLowerCase().includes(n)) : cities;
  }, [q, cities]);
  const searchable = cities.length >= 4;

  return (
    <div className="mt-8 space-y-5">
      {searchable && (
        <div className="relative max-w-md">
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
      <div className="flex flex-wrap gap-3" data-testid="city-list">
        {shown.map((c) => (
          <Link
            key={c.slug}
            href={`/kota/${c.slug}`}
            className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-base font-medium text-brand transition-colors hover:bg-white/90"
          >
            <MapPin className="size-4" /> {c.name} <ArrowRight className="size-4" />
          </Link>
        ))}
        {shown.length === 0 && <p className="text-white/80">Belum ada Fazt di &ldquo;{q}&rdquo;. Kami sedang berekspansi 🚀</p>}
      </div>
    </div>
  );
}
