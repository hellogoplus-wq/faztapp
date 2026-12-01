// Event marketing di browser → Meta Pixel, GA4/Google Ads, TikTok Pixel (yang aktif saja).
// Event disimpan di antrean sampai pixel dimuat (setelah pengunjung setuju cookie).

export type TrackName = "PageView" | "ViewContent" | "InitiateCheckout" | "Lead" | "Contact";
type Params = { value?: number; currency?: string; content_name?: string; content_category?: string; [k: string]: unknown };
type Win = Window & {
  fbq?: (...a: unknown[]) => void;
  gtag?: (...a: unknown[]) => void;
  ttq?: { track: (...a: unknown[]) => void; page: () => void };
  __faztQueue?: [TrackName, Params, string | undefined][];
  __faztReady?: boolean;
  __faztAds?: { id: string; lead: string };
};

const GA: Record<TrackName, string> = { PageView: "page_view", ViewContent: "view_item", InitiateCheckout: "begin_checkout", Lead: "generate_lead", Contact: "contact" };
const TT: Record<TrackName, string> = { PageView: "Pageview", ViewContent: "ViewContent", InitiateCheckout: "InitiateCheckout", Lead: "SubmitForm", Contact: "Contact" };

export function fire(name: TrackName, params: Params = {}, eventId?: string) {
  const w = window as Win;
  if (name === "PageView") {
    w.fbq?.("track", "PageView");
    w.ttq?.page();
    return; // GA4 page_view otomatis dari gtag config
  }
  const p = { currency: "IDR", ...params };
  w.fbq?.("track", name, p, eventId ? { eventID: eventId } : undefined);
  w.gtag?.("event", GA[name], { ...p, ...(eventId ? { transaction_id: eventId } : {}) });
  if (name === "Lead" && w.__faztAds?.id && w.__faztAds.lead) w.gtag?.("event", "conversion", { send_to: `${w.__faztAds.id}/${w.__faztAds.lead}`, value: p.value, currency: "IDR", transaction_id: eventId });
  w.ttq?.track(TT[name], { ...p, ...(eventId ? { event_id: eventId } : {}) });
}

/** Catat event. Dengan eventId, event yang sama hanya dikirim sekali per sesi browser (mis. reload halaman). */
export function track(name: TrackName, params: Params = {}, eventId?: string) {
  if (typeof window === "undefined") return;
  if (eventId) {
    try {
      const k = `fazt-ev:${eventId}`;
      if (sessionStorage.getItem(k)) return;
      sessionStorage.setItem(k, "1");
    } catch {}
  }
  const w = window as Win;
  if (w.__faztReady) fire(name, params, eventId);
  else (w.__faztQueue ??= []).push([name, params, eventId]);
}

// ───────── Atribusi (sumber booking) ─────────

const ATTR_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "gclid", "ttclid", "ref"] as const;

/** Simpan sumber kunjungan dari URL (iklan, UTM, referral). Disimpan 30 hari, sentuhan terakhir yang menang. */
export function captureAttribution() {
  try {
    const q = new URLSearchParams(window.location.search);
    const hit: Record<string, string> = {};
    for (const k of ATTR_KEYS) {
      const v = q.get(k);
      if (v) hit[k] = v.slice(0, 200);
    }
    const ref = document.referrer && !document.referrer.startsWith(window.location.origin) ? document.referrer.slice(0, 300) : "";
    if (!Object.keys(hit).length && !ref) return;
    const data = { ...hit, ...(ref ? { referrer: ref } : {}), landing: window.location.pathname.slice(0, 200), at: new Date().toISOString() };
    localStorage.setItem("fazt-attr", JSON.stringify(data));
    if (!localStorage.getItem("fazt-attr-first")) localStorage.setItem("fazt-attr-first", JSON.stringify(data));
  } catch {}
}

const cookie = (n: string) => document.cookie.split("; ").find((c) => c.startsWith(`${n}=`))?.split("=")[1];

/** Data atribusi untuk dikirim bersama form booking. */
export function attributionPayload(): string {
  try {
    const last = JSON.parse(localStorage.getItem("fazt-attr") ?? "null");
    const first = JSON.parse(localStorage.getItem("fazt-attr-first") ?? "null");
    const age = last?.at ? Date.now() - new Date(last.at).getTime() : Infinity;
    const ga = cookie("_ga")?.split(".").slice(-2).join(".");
    return JSON.stringify({
      last: age < 30 * 86_400_000 ? last : null,
      first,
      fbp: cookie("_fbp") ?? null,
      fbc: cookie("_fbc") ?? (last?.fbclid ? `fb.1.${Date.now()}.${last.fbclid}` : null),
      gaClientId: ga ?? null,
      consent: localStorage.getItem("fazt-consent") ?? null,
    });
  } catch {
    return "";
  }
}
