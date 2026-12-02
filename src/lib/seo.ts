// SEO & data terstruktur (schema.org JSON-LD). Dibaca Google, Bing, dan AI agent (ChatGPT, Claude, Perplexity).
export const SITE_NAME = "Fazt Photo";
export const TAGLINE = "Fazt jadinya, abadi kenangannya";
export const SLOGAN = "Foto Sekarang, Besok Jadi!";
export const HOME_TITLE = `${"Fazt Photo"} – ${SLOGAN}`;

/** "di Manado" (1 kota) atau "di 5 kota di Indonesia" (banyak kota). */
export function areaPhrase(cities: { name: string; currency?: string; overseas?: boolean }[]) {
  const abroad = cities.filter((c) => c.overseas ?? (!!c.currency && c.currency !== "IDR"));
  const home = cities.filter((c) => !abroad.includes(c));
  const local = home.length === 0 ? "" : home.length === 1 ? `di ${home[0].name}` : `di ${home.length} kota di Indonesia`;
  if (!abroad.length) return local || "di Indonesia";
  const out = `${abroad.length} kota di luar negeri`;
  return local ? `${local} & ${out}` : `di ${out}`;
}

export function homeDescription(cities: { name: string }[], fromPrice?: number | null) {
  return `Jasa fotografer ${areaPhrase(cities)}: foto wisuda, keluarga, couple, prewedding santai, personal & event.${fromPrice ? ` Harga jelas mulai Rp${fromPrice.toLocaleString("id-ID")}.` : ""} Semua foto di-tone Fazt style, galeri siap download besok (24 jam).`;
}

export const DEFAULT_DESCRIPTION =
  "Jasa fotografer: foto wisuda, keluarga, couple, prewedding santai, personal & event. Harga jelas, semua foto di-tone Fazt style dan galeri siap download dalam 24 jam.";
export const INSTAGRAM = "https://www.instagram.com/fazt.photo";

export function siteUrl(): string {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}
export const abs = (path: string) => `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;

const ORG_ID = () => abs("/#organization");

export function organizationLd(cities: { name: string; slug: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORG_ID(),
    name: SITE_NAME,
    alternateName: "Fazt",
    url: abs("/"),
    logo: abs("/icons/icon-512.png"),
    slogan: SLOGAN,
    description: homeDescription(cities),
    sameAs: [INSTAGRAM],
    areaServed: cities.map((c) => ({ "@type": "City", name: c.name })),
    subOrganization: cities.map((c) => ({ "@id": abs(`/kota/${c.slug}#business`) })),
  };
}

export function websiteLd() {
  return { "@context": "https://schema.org", "@type": "WebSite", "@id": abs("/#website"), name: SITE_NAME, url: abs("/"), inLanguage: "id-ID", publisher: { "@id": ORG_ID() } };
}

type CityLd = {
  slug: string;
  name: string;
  whatsapp: string | null;
  latitude: number | null;
  longitude: number | null;
  about: string | null;
  province?: string | null;
  rating?: { avg: number | null; count: number };
  services: { name: string; description: string | null; packages: { id: string; name: string; durationMin: number; price: number }[] }[];
};

/** Bisnis lokal per kota + katalog layanan & harga (OfferCatalog). */
export function cityBusinessLd(c: CityLd, image: string) {
  const prices = c.services.flatMap((s) => s.packages.map((p) => p.price));
  const phone = c.whatsapp ? `+${c.whatsapp.replace(/[^0-9]/g, "").replace(/^0/, "62")}` : undefined;
  return {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    "@id": abs(`/kota/${c.slug}#business`),
    name: `${SITE_NAME} ${c.name}`,
    description: c.about || `Jasa fotografer di ${c.name}. ${DEFAULT_DESCRIPTION}`,
    url: abs(`/kota/${c.slug}`),
    image,
    logo: abs("/icons/icon-512.png"),
    parentOrganization: { "@id": ORG_ID() },
    ...(phone ? { telephone: phone } : {}),
    priceRange: prices.length ? `Rp${Math.min(...prices).toLocaleString("id-ID")} – Rp${Math.max(...prices).toLocaleString("id-ID")}` : undefined,
    currenciesAccepted: "IDR",
    paymentAccepted: "Transfer bank, QRIS, tunai",
    address: { "@type": "PostalAddress", addressLocality: c.name, ...(c.province ? { addressRegion: c.province } : {}), addressCountry: "ID" },
    ...(c.rating?.count && c.rating.avg ? { aggregateRating: { "@type": "AggregateRating", ratingValue: Number(c.rating.avg.toFixed(1)), reviewCount: c.rating.count, bestRating: 5, worstRating: 1 } } : {}),
    ...(c.latitude != null && c.longitude != null ? { geo: { "@type": "GeoCoordinates", latitude: c.latitude, longitude: c.longitude } } : {}),
    areaServed: { "@type": "City", name: c.name, ...(c.province ? { containedInPlace: { "@type": "AdministrativeArea", name: c.province } } : {}) },
    knowsAbout: ["Fotografi wisuda", "Foto keluarga", "Foto couple", "Prewedding", "Foto personal branding", "Dokumentasi acara"],
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: `Pricelist ${SITE_NAME} ${c.name}`,
      itemListElement: c.services.map((s) => ({
        "@type": "OfferCatalog",
        name: s.name,
        itemListElement: s.packages.map((p) => ({
          "@type": "Offer",
          name: `${s.name} · ${p.name}`,
          price: p.price,
          priceCurrency: "IDR",
          availability: "https://schema.org/InStock",
          url: abs(`/kota/${c.slug}/booking?paket=${p.id}`),
          itemOffered: { "@type": "Service", name: `${s.name} ${p.name}`, description: s.description ?? undefined, serviceType: "Photography", areaServed: c.name },
        })),
      })),
    },
    potentialAction: { "@type": "ReserveAction", target: abs(`/kota/${c.slug}/booking`), name: "Booking sesi foto" },
  };
}

export function faqLd(items: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
  };
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: abs(it.path) })),
  };
}
