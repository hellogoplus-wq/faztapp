import Link from "next/link";
import { ArrowUpRight, CalendarClock, Camera, Clock, MessageCircle, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminPage, Panel } from "@/components/admin/page";
import { StatusBadge } from "@/components/admin/status-badge";
import { SlaBadge } from "@/components/SlaBadge";
import { db } from "@/lib/db";
import { cityScope, requirePagePerm } from "@/lib/auth";
import { onTimeRate } from "@/lib/schedule";
import { rupiah } from "@/lib/pricing";
import { fmtDateTime } from "@/lib/util";
import { balanceFollowUps } from "@/lib/balance";
import { storage } from "@/lib/storage";
import { userCan } from "@/lib/auth";
import { AlertTriangle, Star } from "lucide-react";
import { Suspense } from "react";
import { SystemHealth } from "@/components/admin/system-health";

/** Cek apakah file foto terbaru masih ada di storage (deteksi storage tidak persisten). */
async function storageCheck() {
  const recent = await db.photo.findMany({ orderBy: { createdAt: "desc" }, take: 8, select: { webKey: true } });
  if (!recent.length) return null;
  const ok = await Promise.all(recent.map((p) => storage().exists(p.webKey)));
  return { checked: recent.length, missing: ok.filter((x) => !x).length };
}

export default async function Dashboard() {
  const user = await requirePagePerm("bookings.view");
  const scope = cityScope(user, "bookings.view");
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [monthBookings, published, payments, upcoming, running, pendingDp, proofsWaiting, rsWaiting] = await Promise.all([
    db.booking.count({ where: { ...scope, status: { not: "CANCELLED" }, startAt: { gte: monthStart } } }),
    db.booking.findMany({ where: { ...scope, publishedAt: { gte: monthStart } }, select: { shotAt: true, publishedAt: true } }),
    db.payment.aggregate({ where: { paidAt: { gte: monthStart }, booking: scope }, _sum: { amount: true } }),
    db.booking.findMany({
      where: { ...scope, status: { in: ["PENDING_DP", "CONFIRMED"] }, startAt: { gte: now } },
      orderBy: { startAt: "asc" },
      take: 8,
      include: { client: true, city: true, package: { include: { service: true } }, photographer: true },
    }),
    db.booking.findMany({ where: { ...scope, status: "SHOT" }, orderBy: { shotAt: "asc" }, include: { client: true, city: true, photographer: true } }),
    db.booking.count({ where: { ...scope, status: "PENDING_DP" } }),
    db.paymentProof.count({ where: { status: "PENDING", booking: scope } }),
    db.rescheduleRequest.count({ where: { status: "PENDING", booking: scope } }),
  ]);
  const follow = await balanceFollowUps(scope);
  const rate = onTimeRate(published);
  const reviewAgg = await db.review.aggregate({ where: scope.cityId ? { cityId: scope.cityId } : {}, _avg: { rating: true }, _count: { _all: true } });
  const store = userCan(user, "reports.view") ? await storageCheck() : null;
  const local = (process.env.STORAGE_DRIVER ?? "local") !== "s3";

  const kpis = [
    { icon: CalendarClock, label: "Sesi bulan ini", value: String(monthBookings), note: "Gerbang Fase 1: 50/bulan", tone: "from-[oklch(0.333_0.230_264.38)] to-[oklch(0.549_0.207_277.73)]" },
    { icon: Clock, label: "Galeri tepat 24 jam", value: rate === null ? "–" : `${Math.round(rate)}%`, note: `${published.length} galeri terbit · target 95%`, tone: "from-emerald-600 to-teal-500" },
    { icon: Wallet, label: "Uang masuk bulan ini", value: rupiah(payments._sum.amount ?? 0), note: `${pendingDp} booking menunggu DP`, tone: "from-amber-500 to-orange-500" },
    { icon: Star, label: "Rating klien", value: reviewAgg._avg.rating ? `${reviewAgg._avg.rating.toFixed(1)} ★` : "–", note: `${reviewAgg._count._all} review`, tone: "from-yellow-500 to-amber-400" },
    { icon: Camera, label: "Galeri dikerjakan", value: String(running.length), note: "SLA 24 jam berjalan", tone: "from-violet-600 to-fuchsia-500" },
  ];

  return (
    <AdminPage title="Dashboard" description="Ringkasan operasional bulan ini.">
      {userCan(user, "users.manage") && (
        <Suspense fallback={<div className="h-28 animate-pulse rounded-2xl border bg-muted/40" />}>
          <SystemHealth />
        </Suspense>
      )}
      {store && store.missing > 0 && (
        <div role="alert" className="flex gap-4 rounded-2xl border-2 border-destructive/40 bg-destructive/5 p-5" data-testid="storage-warning">
          <AlertTriangle className="mt-0.5 size-6 shrink-0 text-destructive" />
          <div className="space-y-1 text-sm">
            <p className="text-base font-semibold text-destructive">{store.missing} dari {store.checked} foto terbaru tidak ditemukan di storage</p>
            {local ? (
              <p>
                Foto disimpan di folder container (<code>STORAGE_DRIVER=local</code>). Tanpa <strong>Persistent Storage</strong> ke <code>/app/storage</code> di Coolify,
                semua foto <strong>hilang setiap redeploy</strong>. Tambahkan Persistent Storage (atau pindah ke S3), lalu upload ulang foto yang hilang.
              </p>
            ) : (
              <p>Periksa pengaturan S3 (bucket, endpoint, access key). File mungkin terhapus atau bucket berganti.</p>
            )}
          </div>
        </div>
      )}
      {(proofsWaiting > 0 || rsWaiting > 0) && (
        <div className="flex flex-wrap gap-3" data-testid="to-review">
          {proofsWaiting > 0 && (
            <Link href="/admin/bookings?cek=bukti" className="flex items-center gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-medium hover:bg-amber-500/15">
              <Wallet className="size-4 text-amber-600" /> {proofsWaiting} bukti bayar menunggu dicek <ArrowUpRight className="size-4" />
            </Link>
          )}
          {rsWaiting > 0 && (
            <Link href="/admin/bookings?cek=reschedule" className="flex items-center gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-medium hover:bg-amber-500/15">
              <CalendarClock className="size-4 text-amber-600" /> {rsWaiting} permintaan reschedule <ArrowUpRight className="size-4" />
            </Link>
          )}
        </div>
      )}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5" data-testid="kpis">
        {kpis.map((k) => (
          <div key={k.label} className="flex flex-col items-start gap-6 rounded-2xl border px-4 pt-4 pb-3.5 transition-colors hover:bg-secondary">
            <div className={`flex size-11 items-center justify-center rounded-lg bg-gradient-to-br ${k.tone}`}>
              <k.icon className="size-5 text-white" />
            </div>
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">{k.label}</p>
              <p className="font-display truncate text-[clamp(1.25rem,2.2vw,1.875rem)] leading-none">{k.value}</p>
              <p className="text-xs text-muted-foreground">{k.note}</p>
            </div>
          </div>
        ))}
      </section>

      {follow.rows.length > 0 && (
        <Panel
          title={`Follow-up pelunasan (${follow.rows.length})`}
          description={`Sesi H-${follow.days} yang belum lunas. Tagihan & link bayar sudah dikirim otomatis ke email klien; sapa klien lewat WhatsApp (pesan sudah berisi link bayar).`}
          className="border-rose-500/40"
          data-testid="balance-followups"
        >
          <ul className="divide-y">
            {follow.rows.map(({ b, due, late, wa }) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 py-3" data-testid="balance-followup">
                <Link href={`/admin/bookings/${b.id}`} className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {b.client.name} · sisa {rupiah(due)}
                    {late && <span className="ml-2 rounded-full bg-rose-500/15 px-2 py-0.5 text-xs font-semibold text-rose-700">lewat tenggat</span>}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {fmtDateTime(b.startAt, b.city.timezone)} · {b.city.name} · {b.package.service.name}
                    {b.photographer ? ` · ${b.photographer.name}` : ""}
                  </p>
                </Link>
                <Button asChild size="sm" className="rounded-full bg-[#25D366] text-white hover:bg-[#1ebe5b]">
                  <a href={wa} target="_blank" rel="noreferrer" data-testid="balance-followup-wa"><MessageCircle /> Follow-up</a>
                </Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Antrian galeri" description="Sesi selesai yang galerinya belum terbit.">
          {running.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Tidak ada galeri yang sedang dikerjakan.</p>
          ) : (
            <ul className="divide-y">
              {running.map((b) => (
                <li key={b.id}>
                  <Link href={`/admin/bookings/${b.id}`} className="group flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{b.client.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {b.shotAt && fmtDateTime(b.shotAt, b.city.timezone)}{b.photographer && ` · ${b.photographer.name}`}
                      </p>
                    </div>
                    <SlaBadge shotAt={b.shotAt} publishedAt={b.publishedAt} days={b.city.deliveryDays} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Sesi mendatang"
          actions={
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/bookings">Semua <ArrowUpRight /></Link>
            </Button>
          }
        >
          {upcoming.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Belum ada sesi terjadwal.</p>
          ) : (
            <ul className="divide-y">
              {upcoming.map((b) => (
                <li key={b.id}>
                  <Link href={`/admin/bookings/${b.id}`} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{b.client.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {fmtDateTime(b.startAt, b.city.timezone)} · {b.package.service.name}
                        {b.photographer ? ` · ${b.photographer.name}` : " · belum ada fotografer"}
                      </p>
                    </div>
                    <StatusBadge status={b.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </AdminPage>
  );
}
