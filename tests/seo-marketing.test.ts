import { describe, expect, it } from "vitest";
import { breadcrumbLd, cityBusinessLd, faqLd } from "../src/lib/seo";

process.env.APP_URL = "https://fazt.photo";

describe("SEO: data terstruktur", () => {
  const city = {
    slug: "manado",
    name: "Manado",
    whatsapp: "0812-3456-789",
    latitude: 1.4748,
    longitude: 124.8421,
    about: null,
    services: [{ name: "Family & Wisuda", description: "Maks. 6 orang", packages: [{ id: "p1", name: "1 jam", durationMin: 60, price: 830000 }, { id: "p2", name: "30 menit", durationMin: 30, price: 480000 }] }],
  };
  it("bisnis lokal per kota: geo, harga, katalog, link booking", () => {
    const ld = cityBusinessLd(city, "https://fazt.photo/og.png");
    expect(ld["@type"]).toBe("ProfessionalService");
    expect(ld.geo).toEqual({ "@type": "GeoCoordinates", latitude: 1.4748, longitude: 124.8421 });
    expect(ld.telephone).toBe("+628123456789");
    expect(ld.priceRange).toBe("Rp480.000 – Rp830.000");
    const offer = ld.hasOfferCatalog.itemListElement[0].itemListElement[0];
    expect(offer).toMatchObject({ "@type": "Offer", price: 830000, priceCurrency: "IDR", url: "https://fazt.photo/kota/manado/booking?paket=p1" });
  });
  it("FAQ & breadcrumb", () => {
    expect(faqLd([{ question: "Kapan foto jadi?", answer: "24 jam" }]).mainEntity[0].acceptedAnswer.text).toBe("24 jam");
    expect(breadcrumbLd([{ name: "Fazt", path: "/" }, { name: "Manado", path: "/kota/manado" }]).itemListElement[1].item).toBe("https://fazt.photo/kota/manado");
  });
});

import { sourceOf } from "../src/lib/attribution";
describe("Marketing: sumber booking", () => {
  it("UTM, klik iklan, referral, organik, AI, langsung", () => {
    expect(sourceOf({ last: { utm_source: "Instagram", utm_medium: "paid_social", utm_campaign: "wisuda-des" } })).toEqual({ source: "instagram", medium: "paid_social", campaign: "wisuda-des" });
    expect(sourceOf({ last: { fbclid: "x" } }).source).toBe("facebook/instagram");
    expect(sourceOf({ last: { gclid: "x" } }).source).toBe("google");
    expect(sourceOf(null, "AYU7K2").source).toBe("ajak teman");
    expect(sourceOf({ last: { referrer: "https://www.google.com/" } })).toMatchObject({ source: "google.com", medium: "organic" });
    expect(sourceOf({ last: { referrer: "https://chatgpt.com/" } })).toMatchObject({ source: "chatgpt.com", medium: "ai" });
    expect(sourceOf(null).source).toBe("langsung");
  });
});

import { areaPhrase, homeDescription } from "../src/lib/seo";
describe("SEO: cakupan kota", () => {
  it("1 kota = nama kota, banyak kota = jumlah kota", () => {
    expect(areaPhrase([{ name: "Manado" }])).toBe("di Manado");
    expect(areaPhrase(["A", "B", "C", "D", "E"].map((name) => ({ name })))).toBe("di 5 kota di Indonesia");
    expect(homeDescription([{ name: "Manado" }, { name: "Bitung" }], 360000)).toMatch(/^Jasa fotografer di 2 kota di Indonesia: .* mulai Rp360\.000/);
    expect(areaPhrase([{ name: "Manado" }, { name: "Seoul", currency: "USD" }, { name: "Tokyo", currency: "USD" }])).toBe("di Manado & 2 kota di luar negeri");
    expect(areaPhrase([{ name: "Seoul", currency: "USD" }])).toBe("di 1 kota di luar negeri");
  });
});
