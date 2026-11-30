import type { MetadataRoute } from "next";

// Manifest PWA: Fazt bisa dipasang di layar utama HP (klien, fotografer, dan tim).
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Fazt Photo",
    short_name: "Fazt",
    description: "Booking sesi foto, galeri 24 jam, dan portal tim Fazt Photo.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#0200A9",
    lang: "id",
    categories: ["photo", "lifestyle", "business"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Booking sesi", short_name: "Booking", url: "/#kota", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Akun & galeri saya", short_name: "Akun", url: "/akun", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Scan QR (fotografer)", short_name: "Scan QR", url: "/fotografer/scan", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
