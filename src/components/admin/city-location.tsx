"use client";

import { useState } from "react";
import { ExternalLink, Loader2, LocateFixed, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseLatLng } from "@/lib/geo";

const fmt = (n: number) => String(Math.round(n * 1e6) / 1e6);

/** Titik lokasi kota: GPS perangkat, cari dari nama kota (OpenStreetMap), atau tempel link Google Maps. */
export function CityLocationField({ lat, lng, nameField = "name" }: { lat?: number | null; lng?: number | null; nameField?: string }) {
  const [la, setLa] = useState(lat != null ? fmt(lat) : "");
  const [ln, setLn] = useState(lng != null ? fmt(lng) : "");
  const [busy, setBusy] = useState<"gps" | "search" | null>(null);

  const set = (a: number, b: number) => {
    setLa(fmt(a));
    setLn(fmt(b));
  };

  function gps() {
    if (!("geolocation" in navigator)) return toast.error("Browser tidak mendukung GPS");
    setBusy("gps");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setBusy(null);
        set(p.coords.latitude, p.coords.longitude);
        toast.success("Lokasi diambil dari GPS. Jangan lupa simpan.");
      },
      () => {
        setBusy(null);
        toast.error("Izin lokasi ditolak atau GPS tidak aktif");
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  async function search(form: HTMLFormElement | null) {
    const name = (form?.elements.namedItem(nameField) as HTMLInputElement | null)?.value.trim();
    if (!name) return toast.error("Isi nama kota dulu");
    setBusy("search");
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=id&q=${encodeURIComponent(name)}`, {
        headers: { Accept: "application/json" },
      });
      const [hit] = (await r.json()) as { lat: string; lon: string; display_name: string }[];
      if (!hit) return toast.error(`"${name}" tidak ditemukan di peta`);
      set(Number(hit.lat), Number(hit.lon));
      toast.success(`Ditemukan: ${hit.display_name}`);
    } catch {
      toast.error("Pencarian peta gagal. Pakai GPS atau tempel link Google Maps.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label>Lokasi kota (GPS)</Label>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={gps} disabled={!!busy}>
            {busy === "gps" ? <Loader2 className="animate-spin" /> : <LocateFixed />} Pakai lokasi saya
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={(e) => search(e.currentTarget.form)} disabled={!!busy}>
            {busy === "search" ? <Loader2 className="animate-spin" /> : <Search />} Cari dari nama kota
          </Button>
          {la && ln && (
            <Button asChild size="sm" variant="ghost">
              <a href={`https://www.google.com/maps?q=${la},${ln}`} target="_blank" rel="noreferrer"><ExternalLink /> Peta</a>
            </Button>
          )}
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_2fr]">
        <Input name="latitude" value={la} onChange={(e) => setLa(e.target.value)} placeholder="Latitude, mis. 1.4748" inputMode="decimal" aria-label="Latitude" />
        <Input name="longitude" value={ln} onChange={(e) => setLn(e.target.value)} placeholder="Longitude, mis. 124.8421" inputMode="decimal" aria-label="Longitude" />
        <Input
          placeholder="…atau tempel link Google Maps / “lat, lng”"
          aria-label="Tempel link Google Maps"
          onChange={(e) => {
            const p = parseLatLng(e.target.value);
            if (p) {
              set(p.lat, p.lng);
              e.target.value = "";
              toast.success("Koordinat terbaca dari link");
            }
          }}
        />
      </div>
      <p className="text-xs text-muted-foreground">Dipakai tombol “Kota terdekat” di halaman klien. Kosongkan jika belum ada.</p>
    </div>
  );
}
