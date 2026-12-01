import type { MetadataRoute } from "next";
import { abs } from "@/lib/seo";

export const dynamic = "force-dynamic";

// Halaman publik boleh dirayapi mesin pencari & AI agent. Area pribadi (akun, booking, galeri, panel) ditutup.
const PRIVATE = ["/admin", "/akun", "/b/", "/g/", "/checkin/", "/fotografer", "/api/", "/masuk", "/daftar", "/lupa-password", "/offline"];
const AI_BOTS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Claude-SearchBot", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "Bingbot", "meta-externalagent", "CCBot"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ["/", "/api/public/"], disallow: PRIVATE },
      { userAgent: AI_BOTS, allow: ["/", "/llms.txt", "/llms-full.txt", "/api/public/"], disallow: PRIVATE },
    ],
    sitemap: abs("/sitemap.xml"),
    host: abs("/"),
  };
}
