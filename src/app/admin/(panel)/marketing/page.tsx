import Link from "next/link";
import { CheckCircle2, ChevronLeft, ChevronRight, CircleAlert, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionForm } from "@/components/action-form";
import { AdminPage, Panel } from "@/components/admin/page";
import { Check, F } from "@/components/admin/form-bits";
import { db } from "@/lib/db";
import { cityScope, requirePagePerm, userCan } from "@/lib/auth";
import { monthRange } from "@/lib/earnings";
import { rupiah } from "@/lib/pricing";
import { getSetting } from "@/lib/settings";
import { siteUrl } from "@/lib/seo";
import { sourceOf } from "@/lib/tracking";
import { saveMarketing } from "../../actions";
import { LinkBuilder } from "./link-builder";

export const metadata = { title: "Marketing" };

const thisMonth = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Makassar" }).slice(0, 7);
const shift = (m: string, d: number) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 + d, 1)).toISOString().slice(0, 7);
};
const monthName = (m: string) => new Date(`${m}-15T00:00:00Z`).toLocaleDateString("id-ID", { month: "long", year: "numeric" });

function Status({ ok, label, hint }: { ok: boolean; label: string; hint: string }) {
  return (
    <li className="flex items-start gap-2">
      {ok ? <CheckCircle2 className="mt-0.5 size-4 text-emerald-600" /> : <CircleAlert className="mt-0.5 size-4 text-amber-600" />}
      <span>
        <b>{label}</b> <span className="text-muted-foreground">· {hint}</span>
      </span>
    </li>
  );
}

export default async function MarketingPage({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const sp = await searchParams;
  const user = await requirePagePerm("reports.view");
  const canEdit = userCan(user, "content.manage");
  const month = sp.bulan && /^\d{4}-\d{2}$/.test(sp.bulan) ? sp.bulan : thisMonth();
  const { start, end } = monthRange(month);
  const [m, cities, bookings] = await Promise.all([
    getSetting("marketing"),
    db.city.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { slug: true, name: true } }),
    db.booking.findMany({
      where: { ...cityScope(user, "reports.view"), createdAt: { gte: start, lt: end } },
      select: { attribution: true, referralCode: true, status: true, total: true, paidAmount: true },
    }),
  ]);

  // Rekap per sumber/kampanye.
  type Row = { source: string; medium: string; campaign: string; bookings: number; paid: number; revenue: number; cancelled: number };
  const rows = new Map<string, Row>();
  for (const b of bookings) {
    const s = sourceOf(b.attribution as never, b.referralCode);
    const key = `${s.source}|${s.medium}|${s.campaign}`;
    const r = rows.get(key) ?? { ...s, bookings: 0, paid: 0, revenue: 0, cancelled: 0 };
    r.bookings++;
    if (b.status === "CANCELLED") r.cancelled++;
    else if (b.status !== "PENDING_DP") {
      r.paid++;
      r.revenue += b.total;
    }
    rows.set(key, r);
  }
  const list = [...rows.values()].sort((a, b) => b.revenue - a.revenue || b.bookings - a.bookings);
  const base = siteUrl();

  return (
    <AdminPage title="Marketing" description="Siap boost: pixel iklan, konversi dari server, link kampanye, dan laporan sumber booking. SEO & data untuk AI agent otomatis.">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Status">
          <ul className="space-y-2 text-sm" data-testid="marketing-status">
            <Status ok={!!m.metaPixelId} label="Meta Pixel (Instagram/Facebook Ads)" hint={m.metaPixelId || "belum diisi"} />
            <Status ok={!!process.env.META_CAPI_TOKEN} label="Meta Conversions API (server)" hint={process.env.META_CAPI_TOKEN ? "token terpasang" : "isi env META_CAPI_TOKEN di Coolify"} />
            <Status ok={!!m.ga4Id} label="Google Analytics 4" hint={m.ga4Id || "belum diisi"} />
            <Status ok={!!process.env.GA4_API_SECRET} label="GA4 dari server (Measurement Protocol)" hint={process.env.GA4_API_SECRET ? "secret terpasang" : "isi env GA4_API_SECRET"} />
            <Status ok={!!m.googleAdsId} label="Google Ads" hint={m.googleAdsId || "belum diisi"} />
            <Status ok={!!m.tiktokPixelId} label="TikTok Pixel" hint={m.tiktokPixelId || "belum diisi"} />
            <Status ok={!!process.env.GOOGLE_SITE_VERIFICATION} label="Google Search Console" hint={process.env.GOOGLE_SITE_VERIFICATION ? "terverifikasi via meta tag" : "isi env GOOGLE_SITE_VERIFICATION"} />
          </ul>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            {[
              ["/sitemap.xml", "sitemap.xml"],
              ["/robots.txt", "robots.txt"],
              ["/llms.txt", "llms.txt (AI)"],
              ["/api/public/catalog", "Katalog JSON"],
            ].map(([href, label]) => (
              <Button key={href} asChild variant="outline" size="sm"><a href={href} target="_blank" rel="noreferrer"><ExternalLink /> {label}</a></Button>
            ))}
          </div>
        </Panel>

        {canEdit && (
          <Panel title="Pixel & analytics" description="ID ini publik (tampil di browser). Token rahasia diisi di environment Coolify, bukan di sini.">
            <ActionForm action={saveMarketing} submitLabel="Simpan" submitSize="default" submitVariant="outline">
              <div className="grid gap-3 sm:grid-cols-2">
                <F label="Meta Pixel ID" name="metaPixelId" defaultValue={m.metaPixelId} placeholder="123456789012345" inputMode="numeric" />
                <F label="TikTok Pixel ID" name="tiktokPixelId" defaultValue={m.tiktokPixelId} placeholder="C123ABC..." />
                <F label="GA4 Measurement ID" name="ga4Id" defaultValue={m.ga4Id} placeholder="G-XXXXXXX" />
                <F label="Google Ads ID" name="googleAdsId" defaultValue={m.googleAdsId} placeholder="AW-123456789" />
                <F label="Label konversi Lead Google Ads" name="googleAdsLeadLabel" defaultValue={m.googleAdsLeadLabel} className="sm:col-span-2" />
              </div>
              <Check label="Minta persetujuan cookie sebelum pixel aktif (disarankan, UU PDP)" name="requireConsent" defaultChecked={m.requireConsent} />
            </ActionForm>
          </Panel>
        )}
      </div>

      <Panel title="Event yang dikirim ke iklan" description="Optimasi iklan ke event Purchase (booking yang sudah bayar DP), bukan sekadar klik.">
        <Table>
          <TableHeader><TableRow><TableHead>Event</TableHead><TableHead>Kapan</TableHead><TableHead>Dikirim dari</TableHead></TableRow></TableHeader>
          <TableBody>
            {[
              ["PageView", "Setiap halaman publik dibuka", "Browser"],
              ["ViewContent", "Membuka halaman kota (pricelist)", "Browser"],
              ["InitiateCheckout", "Membuka form booking", "Browser"],
              ["Contact", "Klik tombol WhatsApp", "Browser"],
              ["Lead", "Booking berhasil dibuat (nilai = total booking)", "Browser + server (dedup)"],
              ["Purchase", "DP dikonfirmasi tim (nilai = total booking)", "Server (Meta Conversions API & GA4 → impor ke Google Ads)"],
            ].map(([e, w, f]) => (
              <TableRow key={e}><TableCell className="font-mono text-xs">{e}</TableCell><TableCell>{w}</TableCell><TableCell className="text-muted-foreground">{f}</TableCell></TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>

      <Panel title="Link kampanye (UTM)" description="Pakai link ini di iklan, bio, broadcast, dan QR brosur. Setiap booking tercatat sumbernya.">
        <LinkBuilder base={base} cities={cities} />
      </Panel>

      <Panel
        title="Sumber booking"
        description={`Booking dibuat di ${monthName(month)} · ${bookings.length} booking`}
        actions={
          <div className="flex items-center gap-1">
            <Button asChild variant="ghost" size="icon"><Link href={`/admin/marketing?bulan=${shift(month, -1)}`} aria-label="Bulan sebelumnya"><ChevronLeft /></Link></Button>
            <span className="min-w-32 text-center text-sm font-semibold">{monthName(month)}</span>
            <Button asChild variant="ghost" size="icon"><Link href={`/admin/marketing?bulan=${shift(month, 1)}`} aria-label="Bulan berikutnya"><ChevronRight /></Link></Button>
          </div>
        }
        data-testid="source-report"
      >
        {list.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada booking di bulan ini.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sumber</TableHead><TableHead>Medium</TableHead><TableHead>Kampanye</TableHead>
                <TableHead className="text-right">Booking</TableHead><TableHead className="text-right">Bayar DP</TableHead><TableHead className="text-right">Konversi</TableHead><TableHead className="text-right">Nilai booking terbayar</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((r) => (
                <TableRow key={`${r.source}${r.medium}${r.campaign}`}>
                  <TableCell className="font-medium">{r.source}</TableCell>
                  <TableCell>{r.medium}</TableCell>
                  <TableCell>{r.campaign}</TableCell>
                  <TableCell className="text-right">{r.bookings}{r.cancelled ? <span className="text-xs text-muted-foreground"> ({r.cancelled} batal)</span> : null}</TableCell>
                  <TableCell className="text-right">{r.paid}</TableCell>
                  <TableCell className="text-right">{Math.round((r.paid / r.bookings) * 100)}%</TableCell>
                  <TableCell className="text-right tabular-nums">{rupiah(r.revenue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <p className="mt-3 text-xs text-muted-foreground">Bandingkan &ldquo;Nilai booking terbayar&rdquo; dengan biaya iklan per kampanye untuk menghitung ROAS. Sumber &ldquo;ai&rdquo; = pengunjung dari ChatGPT/Perplexity/Claude.</p>
      </Panel>
    </AdminPage>
  );
}
