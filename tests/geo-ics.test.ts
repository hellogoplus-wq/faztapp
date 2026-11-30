import { describe, expect, it } from "vitest";
import { distanceKm, nearestCities, parseLatLng } from "../src/lib/geo";
import { buildIcs, googleCalendarUrl } from "../src/lib/ics";
import { clientCanChange } from "../src/lib/slots-pure";

describe("geo", () => {
  it("jarak Manado–Bitung sekitar 30 km", () => {
    const d = distanceKm({ lat: 1.4748, lng: 124.8421 }, { lat: 1.4404, lng: 125.1217 });
    expect(d).toBeGreaterThan(25);
    expect(d).toBeLessThan(40);
  });
  it("kota terdekat diurutkan & kota tanpa GPS diabaikan", () => {
    const r = nearestCities({ lat: 1.45, lng: 125.1 }, [
      { slug: "manado", lat: 1.4748, lng: 124.8421 },
      { slug: "bitung", lat: 1.4404, lng: 125.1217 },
      { slug: "baru", lat: null, lng: null },
    ]);
    expect(r.map((c) => c.slug)).toEqual(["bitung", "manado"]);
  });
  it("membaca link Google Maps dan teks lat,lng", () => {
    expect(parseLatLng("https://www.google.com/maps/place/Manado/@1.4748,124.8421,13z")).toEqual({ lat: 1.4748, lng: 124.8421 });
    expect(parseLatLng("https://maps.google.com/?q=-6.2,106.8")).toEqual({ lat: -6.2, lng: 106.8 });
    expect(parseLatLng("1.47, 124.84")).toEqual({ lat: 1.47, lng: 124.84 });
    expect(parseLatLng("Manado")).toBeNull();
    expect(parseLatLng("100, 200")).toBeNull();
  });
});

describe("kalender", () => {
  const ev = {
    uid: "b1@fazt.photo",
    title: "Sesi foto Fazt Manado · Family, Wisuda",
    start: new Date("2026-12-20T01:00:00Z"),
    end: new Date("2026-12-20T02:00:00Z"),
    location: "Pantai Malalayang; dekat tugu",
    url: "https://app.fazt.photo/b/FZ-ABC",
  };
  it("ICS punya pengingat 1 jam sebelum & waktu UTC", () => {
    const ics = buildIcs(ev);
    expect(ics).toContain("DTSTART:20261220T010000Z");
    expect(ics).toContain("DTEND:20261220T020000Z");
    expect(ics).toContain("BEGIN:VALARM");
    expect(ics).toContain("TRIGGER:-PT60M");
    expect(ics).toContain("SUMMARY:Sesi foto Fazt Manado · Family\\, Wisuda");
    expect(ics).toContain("LOCATION:Pantai Malalayang\\; dekat tugu");
    expect(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
  });
  it("link Google Calendar", () => {
    const u = new URL(googleCalendarUrl(ev));
    expect(u.searchParams.get("dates")).toBe("20261220T010000Z/20261220T020000Z");
    expect(u.searchParams.get("action")).toBe("TEMPLATE");
  });
});

describe("reschedule/cancel oleh klien", () => {
  const now = new Date("2026-12-01T00:00:00Z");
  const later = new Date("2026-12-10T00:00:00Z");
  it("boleh sebelum sesi, belum check-in", () => {
    expect(clientCanChange({ status: "CONFIRMED", checkedInAt: null, startAt: later }, now)).toBe(true);
    expect(clientCanChange({ status: "PENDING_DP", checkedInAt: null, startAt: later }, now)).toBe(true);
  });
  it("tidak boleh setelah check-in, lewat jadwal, atau status lain", () => {
    expect(clientCanChange({ status: "CONFIRMED", checkedInAt: now, startAt: later }, now)).toBe(false);
    expect(clientCanChange({ status: "CONFIRMED", checkedInAt: null, startAt: new Date("2026-11-30T00:00:00Z") }, now)).toBe(false);
    expect(clientCanChange({ status: "SHOT", checkedInAt: null, startAt: later }, now)).toBe(false);
    expect(clientCanChange({ status: "CANCELLED", checkedInAt: null, startAt: later }, now)).toBe(false);
  });
});
