// Klasifikasi sumber booking (fungsi murni, dipakai laporan Marketing).

type Touch = Record<string, string> | null | undefined;
type Attr = { last?: Touch; first?: Touch } | null | undefined;

/** Sumber booking yang mudah dibaca: utm_source / iklan / referrer / ajak teman / langsung. */
export function sourceOf(a: Attr, referralCode?: string | null) {
  const t = a?.last ?? a?.first ?? null;
  if (t?.utm_source) return { source: t.utm_source.toLowerCase(), medium: t.utm_medium?.toLowerCase() ?? "-", campaign: t.utm_campaign ?? "-" };
  if (t?.fbclid) return { source: "facebook/instagram", medium: "paid", campaign: "-" };
  if (t?.gclid) return { source: "google", medium: "cpc", campaign: "-" };
  if (t?.ttclid) return { source: "tiktok", medium: "paid", campaign: "-" };
  if (referralCode || t?.ref) return { source: "ajak teman", medium: "referral", campaign: "-" };
  if (t?.referrer) {
    try {
      const host = new URL(t.referrer).hostname.replace(/^www\./, "");
      const medium = /google|bing|yahoo|duckduckgo/.test(host) ? "organic" : /chatgpt|openai|perplexity|claude|gemini|copilot/.test(host) ? "ai" : "referral";
      return { source: host, medium, campaign: "-" };
    } catch {}
  }
  return { source: "langsung", medium: "-", campaign: "-" };
}

