import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { db } from "./db";
import { getSetting } from "./settings";
import { abs } from "./seo";
export { sourceOf } from "./attribution";

// Konversi dari server → Meta Conversions API & GA4 Measurement Protocol.
// Lebih akurat dari pixel (tidak terblokir ad-blocker/iOS), dan "Purchase" dikirim saat DP benar-benar masuk.
// Token rahasia di env: META_CAPI_TOKEN, GA4_API_SECRET. Hanya dikirim bila pengunjung setuju cookie.

type Attr = {
  last?: Record<string, string> | null;
  first?: Record<string, string> | null;
  fbp?: string | null;
  fbc?: string | null;
  gaClientId?: string | null;
  consent?: string | null;
  ip?: string;
  ua?: string;
};

const clip = (v: unknown, n = 300) => (typeof v === "string" ? v.slice(0, n) : null);

/** Baca & bersihkan data atribusi dari form booking (+ IP/user-agent untuk pencocokan iklan bila setuju). */
export async function readAttribution(raw: string): Promise<Attr | undefined> {
  if (!raw || raw.length > 5000) return undefined;
  try {
    const j = JSON.parse(raw) as Attr;
    const obj = (o: unknown) => (o && typeof o === "object" ? Object.fromEntries(Object.entries(o as Record<string, unknown>).slice(0, 15).map(([k, v]) => [k.slice(0, 30), clip(v)])) : null);
    const out: Attr = { last: obj(j.last) as Attr["last"], first: obj(j.first) as Attr["first"], fbp: clip(j.fbp, 120), fbc: clip(j.fbc, 200), gaClientId: clip(j.gaClientId, 60), consent: clip(j.consent, 10) };
    if (out.consent === "granted") {
      const h = await headers();
      out.ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 45) || undefined;
      out.ua = h.get("user-agent")?.slice(0, 300) ?? undefined;
    }
    return out;
  } catch {
    return undefined;
  }
}

const sha = (v: string) => createHash("sha256").update(v.trim().toLowerCase()).digest("hex");
const phoneE164 = (p: string) => {
  let d = p.replace(/[^0-9]/g, "");
  if (d.startsWith("0")) d = `62${d.slice(1)}`;
  return d;
};

async function log(bookingId: string, data: object) {
  await db.auditLog.create({ data: { action: "marketing.server_event", entity: "Booking", entityId: bookingId, data } }).catch(() => {});
}

/** Kirim event Lead (booking dibuat) atau Purchase (DP masuk) dari server. Tidak pernah melempar error. */
export async function sendServerEvent(kind: "Lead" | "Purchase", bookingId: string) {
  try {
    const [m, b] = await Promise.all([
      getSetting("marketing"),
      db.booking.findUnique({ where: { id: bookingId }, include: { client: true, city: true, package: { include: { service: true } } } }),
    ]);
    if (!b) return;
    const a = (b.attribution ?? {}) as Attr;
    if (m.requireConsent && a.consent !== "granted") return; // hormati pilihan cookie pengunjung
    const eventId = `${kind === "Lead" ? "lead" : "purchase"}-${b.code}`;
    const value = kind === "Lead" ? b.total : b.total;
    const results: Record<string, unknown> = { kind, eventId };

    if (m.metaPixelId && process.env.META_CAPI_TOKEN) {
      const userData: Record<string, unknown> = {
        ...(b.client.email ? { em: [sha(b.client.email)] } : {}),
        ph: [sha(phoneE164(b.client.phone))],
        fn: [sha(b.client.name.split(" ")[0])],
        ct: [sha(b.city.name.replace(/\s+/g, ""))],
        country: [sha("id")],
        external_id: [sha(b.clientId)],
        ...(a.fbp ? { fbp: a.fbp } : {}),
        ...(a.fbc ? { fbc: a.fbc } : {}),
        ...(a.ip ? { client_ip_address: a.ip } : {}),
        ...(a.ua ? { client_user_agent: a.ua } : {}),
      };
      const body = {
        data: [
          {
            event_name: kind,
            event_time: Math.floor(Date.now() / 1000),
            event_id: eventId,
            action_source: "website",
            event_source_url: abs(`/kota/${b.city.slug}/booking`),
            user_data: userData,
            custom_data: { currency: "IDR", value, content_name: `${b.package.service.name} · ${b.package.name}`, content_category: b.city.name, order_id: b.code },
          },
        ],
        ...(process.env.META_TEST_EVENT_CODE ? { test_event_code: process.env.META_TEST_EVENT_CODE } : {}),
      };
      const r = await fetch(`https://graph.facebook.com/v21.0/${m.metaPixelId}/events?access_token=${encodeURIComponent(process.env.META_CAPI_TOKEN)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }) as Response);
      results.meta = r.ok ? "ok" : `gagal ${r.status}: ${(await r.text()).slice(0, 200)}`;
    }

    if (m.ga4Id && process.env.GA4_API_SECRET) {
      const r = await fetch(`https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(m.ga4Id)}&api_secret=${encodeURIComponent(process.env.GA4_API_SECRET)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: a.gaClientId ?? randomUUID(),
          user_id: sha(b.clientId),
          events: [{ name: kind === "Lead" ? "generate_lead" : "purchase", params: { currency: "IDR", value, transaction_id: b.code, items: [{ item_name: `${b.package.service.name} · ${b.package.name}`, item_category: b.city.name, price: value, quantity: 1 }] } }],
        }),
        signal: AbortSignal.timeout(8000),
      }).catch(() => null);
      results.ga4 = r?.ok ? "ok" : `gagal ${r?.status ?? "jaringan"}`;
    }
    if (results.meta || results.ga4) await log(b.id, results);
  } catch (e) {
    console.error("[tracking]", (e as Error).message);
  }
}

/** Booking pertama kali terkonfirmasi (DP masuk) → kirim Purchase sekali. */
export async function maybePurchase(bookingId: string) {
  const claimed = await db.booking.updateMany({
    where: { id: bookingId, convertedAt: null, status: { in: ["CONFIRMED", "SHOT", "PUBLISHED", "COMPLETED"] } },
    data: { convertedAt: new Date() },
  });
  if (claimed.count) await sendServerEvent("Purchase", bookingId);
}
