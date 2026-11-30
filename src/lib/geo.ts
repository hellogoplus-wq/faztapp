// Jarak antar koordinat (km) dan pencarian kota terdekat. Fungsi murni, dipakai di browser & server.

export type LatLng = { lat: number; lng: number };

export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Urutkan kota (yang punya koordinat) dari yang terdekat. */
export function nearestCities<T extends { lat: number | null; lng: number | null }>(from: LatLng, cities: T[]): (T & { km: number })[] {
  return cities
    .filter((c): c is T & { lat: number; lng: number } => c.lat != null && c.lng != null)
    .map((c) => ({ ...c, km: distanceKm(from, { lat: c.lat, lng: c.lng }) }))
    .sort((a, b) => a.km - b.km);
}

/** Baca koordinat dari teks: "1.4748, 124.8421" atau link Google Maps (…@1.4748,124.8421,15z / ?q=1.47,124.84). */
export function parseLatLng(text: string): LatLng | null {
  const t = text.trim();
  const m = /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/.exec(t) ?? /[?&](?:q|ll|query)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/.exec(t) ?? /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(t);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return null;
  return { lat, lng };
}
