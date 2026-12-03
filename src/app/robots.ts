import type { MetadataRoute } from "next";
import { abs } from "@/lib/seo";

export const dynamic = "force-dynamic";

// Halaman publik boleh dirayapi mesin pencari & AI agent. Area pribadi (akun, booking, galeri, panel) ditutup.
const PERSONAL = ["/akun", "/b/", "/g/", "/masuk", "/daftar", "/lupa-password", "/offline", "/kota/*/booking"];
// Halaman pribadi & form booking (noindex) ditutup juga untuk versi /en, /ko, /zh.
const PRIVATE = ["/admin", "/g/", "/checkin/", "/fotografer", "/api/", ...PERSONAL, ...["en", "ko", "zh"].flatMap((l) => PERSONAL.map((p) => `/${l}${p}`))];
// Gambar publik (hero kota, portfolio, promo) boleh dirayapi supaya tampil di Google Images.
const PUBLIC_API = ["/api/public/", "/api/kota/", "/api/portfolio/", "/api/promo/"];
const AI_BOTS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Claude-SearchBot", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "Bingbot", "meta-externalagent", "CCBot"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ["/", ...PUBLIC_API], disallow: PRIVATE },
      { userAgent: AI_BOTS, allow: ["/", "/llms.txt", "/llms-full.txt", ...PUBLIC_API], disallow: PRIVATE },
    ],
    sitemap: abs("/sitemap.xml"),
    host: abs("/"),
  };
}
