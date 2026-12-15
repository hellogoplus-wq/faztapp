"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { captureAttribution, fire, track } from "@/lib/track-client";

type Cfg = { metaPixelId: string; ga4Id: string; googleAdsId: string; googleAdsLeadLabel: string; tiktokPixelId: string; requireConsent: boolean };
type Win = Window & Record<string, unknown> & { __faztReady?: boolean; __faztQueue?: [string, object, string | undefined][]; __faztAds?: { id: string; lead: string } };

const PRIVATE = /^\/(admin|fotografer|checkin|g\/)/;

function addScript(src: string) {
  const s = document.createElement("script");
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

/** Muat pixel yang diaktifkan owner (hanya di halaman publik, setelah persetujuan cookie). */
function loadPixels(c: Cfg) {
  const w = window as unknown as Win;
  if (w.__faztReady) return;
  if (c.metaPixelId) {
    /* eslint-disable */
    const f: any = function (...a: unknown[]) { f.callMethod ? f.callMethod(...a) : f.queue.push(a); };
    f.push = f; f.loaded = true; f.version = "2.0"; f.queue = [];
    (w as any).fbq = f; (w as any)._fbq = f;
    addScript("https://connect.facebook.net/en_US/fbevents.js");
    f("init", c.metaPixelId);
  }
  if (c.ga4Id || c.googleAdsId) {
    (w as any).dataLayer = (w as any).dataLayer || [];
    (w as any).gtag = function () { (w as any).dataLayer.push(arguments); };
    addScript(`https://www.googletagmanager.com/gtag/js?id=${c.ga4Id || c.googleAdsId}`);
    (w as any).gtag("js", new Date());
    if (c.ga4Id) (w as any).gtag("config", c.ga4Id);
    if (c.googleAdsId) (w as any).gtag("config", c.googleAdsId);
    if (c.googleAdsId) w.__faztAds = { id: c.googleAdsId, lead: c.googleAdsLeadLabel };
  }
  if (c.tiktokPixelId) {
    const q: unknown[] = [];
    const ttq: any = { _q: q, track: (...a: unknown[]) => q.push(["track", ...a]), page: () => q.push(["page"]), load: () => {} };
    (w as any).ttq = ttq;
    addScript(`https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${c.tiktokPixelId}&lib=ttq`);
    /* eslint-enable */
  }
  w.__faztReady = true;
  for (const [n, p, id] of w.__faztQueue ?? []) fire(n as never, p as Record<string, unknown>, id);
  w.__faztQueue = [];
}

export function Tracking() {
  const path = usePathname();
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const { t, lp } = useI18n();
  const [ask, setAsk] = useState(false);

  useEffect(() => {
    captureAttribution();
    if (PRIVATE.test(window.location.pathname)) return;
    let cached: Cfg | null = null;
    try {
      cached = JSON.parse(sessionStorage.getItem("fazt-tracking") ?? "null");
    } catch {}
    const go = (c: Cfg) => {
      setCfg(c);
      if (!c.metaPixelId && !c.ga4Id && !c.googleAdsId && !c.tiktokPixelId) return;
      let consent: string | null = null;
      try {
        consent = localStorage.getItem("fazt-consent");
      } catch {}
      if (!c.requireConsent || consent === "granted") loadPixels(c);
      else if (!consent) setAsk(true);
    };
    if (cached) go(cached);
    else
      fetch("/api/public/tracking")
        .then((r) => r.json())
        .then((c: Cfg) => {
          try {
            sessionStorage.setItem("fazt-tracking", JSON.stringify(c));
          } catch {}
          go(c);
        })
        .catch(() => {});
    // Klik WhatsApp = event Contact.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.("a[href*='wa.me'], a[href*='api.whatsapp.com']");
      if (a) track("Contact", { content_name: "WhatsApp" });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  useEffect(() => {
    if (!PRIVATE.test(path)) track("PageView");
  }, [path]);

  if (!ask || !cfg || PRIVATE.test(path)) return null;
  const decide = (v: "granted" | "denied") => {
    try {
      localStorage.setItem("fazt-consent", v);
    } catch {}
    setAsk(false);
    if (v === "granted") loadPixels(cfg);
  };
  return (
    <div role="dialog" aria-label="Persetujuan cookie" data-testid="cookie-consent" className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-xl flex-col gap-3 rounded-2xl border bg-background p-4 text-sm shadow-2xl sm:flex-row sm:items-center">
      <p className="flex-1 text-muted-foreground">
        {t("cookie.text")}{" "}
        <a href={lp("/privasi#cookie")} className="underline hover:text-foreground">{t("cookie.more")}</a>
      </p>
      <div className="flex shrink-0 gap-2">
        <button type="button" onClick={() => decide("denied")} className="h-9 rounded-full border px-4 font-medium hover:bg-muted">{t("cookie.deny")}</button>
        <button type="button" onClick={() => decide("granted")} className="h-9 rounded-full bg-primary px-4 font-semibold text-primary-foreground">{t("cookie.accept")}</button>
      </div>
    </div>
  );
}
