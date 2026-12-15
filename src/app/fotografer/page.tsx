import Link from "next/link";
import { termsStatus } from "@/lib/partner";
import { UploadDue } from "@/components/staff/upload-due";
import { CalendarDays, CalendarRange, ChevronRight, MapPin, MessageCircle, UploadCloud } from "lucide-react";
import { balanceFollowUps } from "@/lib/balance";
import { rupiah } from "@/lib/pricing";
import type { Prisma } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SlaBadge } from "@/components/SlaBadge";
import { db } from "@/lib/db";
import { cityScope, requirePagePerm } from "@/lib/auth";
import { STATUS_LABEL } from "@/lib/status";
import { fmtDateTime } from "@/lib/util";
import { claimSession } from "./actions";
import { AssignmentRespond } from "@/components/staff/assignment-respond";

const include = { client: true, city: true, package: { include: { service: true } } } satisfies Prisma.BookingInclude;
type Row = Prisma.BookingGetPayload<{ include: typeof include }>;

function SessionRow({ b, extra }: { b: Row; extra?: React.ReactNode }) {
  return (
    <Link
      href={`/fotografer/sesi/${b.id}`}
      data-testid="my-session"
      className="flex items-center gap-4 rounded-2xl border bg-background p-4 transition-colors hover:border-primary/40"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{b.client.name}</p>
        <p className="text-sm text-muted-foreground">{b.package.service.name} · {b.package.name}</p>
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><CalendarDays className="size-3.5" /> {fmtDateTime(b.startAt, b.city.timezone)}</span>
          <span className="flex items-center gap-1"><MapPin className="size-3.5" /> {b.location}</span>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        {extra ?? <Badge variant="secondary">{b.status === "PENDING_DP" ? "Menunggu DP klien" : b.photographerStatus === "PENDING" ? "Perlu konfirmasi" : STATUS_LABEL[b.status]}</Badge>}
        <ChevronRight className="size-4 text-muted-foreground" />
      </div>
    </Link>
  );
}

export default async function PhotographerHome() {
  const me = await requirePagePerm("gallery.manage");
  const scope = cityScope(me, "gallery.manage");
  const dayStart = new Date(Date.now() - 12 * 3_600_000);
  const [toConfirm, mine, toUpload, open, rating] = await Promise.all([
    db.booking.findMany({
      where: { photographerId: me.id, photographerStatus: "PENDING", status: "CONFIRMED", startAt: { gte: dayStart } },
      orderBy: { startAt: "asc" },
      include,
    }),
    db.booking.findMany({
      where: { photographerId: me.id, status: { in: ["PENDING_DP", "CONFIRMED"] }, endAt: { gte: dayStart }, NOT: { status: "CONFIRMED", photographerStatus: "PENDING" } },
      orderBy: { startAt: "asc" },
      include,
    }),
    db.booking.findMany({ where: { photographerId: me.id, status: "SHOT" }, orderBy: { shotAt: "asc" }, include }),
    db.booking.findMany({
      where: { ...scope, photographerId: null, status: "CONFIRMED", startAt: { gte: new Date() } },
      orderBy: { startAt: "asc" },
      take: 10,
      include,
    }),
    db.review.aggregate({ where: { photographerId: me.id }, _avg: { rating: true }, _count: { _all: true } }),
  ]);

  const [terms, follow] = await Promise.all([termsStatus(me.id), balanceFollowUps(me.id)]);
  return (
    <div className="space-y-10">
      {terms.needed && (
        <Link href="/fotografer/syarat" className="block rounded-2xl border-2 border-amber-400 bg-amber-400/10 p-4" data-testid="terms-banner">
          <p className="font-semibold">Setujui Syarat & Ketentuan Mitra {terms.acceptedAt ? "versi terbaru" : ""}</p>
          <p className="text-sm text-muted-foreground">Wajib sebelum kamu bisa menerima sesi. Baca & setujui di sini →</p>
        </Link>
      )}
      <div>
        <p className="text-sm text-muted-foreground">Halo, {me.name.split(" ")[0]}</p>
        <div className="flex items-end justify-between gap-3">
          <h1 className="text-4xl">Jadwal kamu</h1>
          <Link href="/fotografer/kalender" className="inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1.5 text-sm font-medium hover:bg-muted">
            <CalendarRange className="size-4" /> Kalender & blok jam
          </Link>
        </div>
        {rating._count._all > 0 && (
          <p className="mt-1 text-sm text-muted-foreground" data-testid="my-rating">
            Rating dari klien: <span className="font-semibold text-amber-600">★ {rating._avg.rating?.toFixed(1)}</span> ({rating._count._all} review)
          </p>
        )}
      </div>

      {toConfirm.length > 0 && (
        <section className="space-y-3" data-testid="to-confirm">
          <h2 className="flex items-center gap-2 text-2xl">
            <span className="grid size-7 place-items-center rounded-full bg-amber-400 text-sm font-bold text-black">{toConfirm.length}</span> Perlu konfirmasi
          </h2>
          <p className="text-sm text-muted-foreground">DP klien sudah masuk. Terima atau tolak; jika ditolak, sesi otomatis dialihkan ke fotografer lain.</p>
          {toConfirm.map((b) => (
            <div key={b.id} className="space-y-3 rounded-2xl border-2 border-amber-400/60 bg-amber-400/5 p-4">
              <Link href={`/fotografer/sesi/${b.id}`} className="block">
                <p className="font-semibold">{b.client.name}</p>
                <p className="text-sm text-muted-foreground">{b.package.service.name} · {b.package.name}</p>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1"><CalendarDays className="size-3.5" /> {fmtDateTime(b.startAt, b.city.timezone)}</span>
                  <span className="flex items-center gap-1"><MapPin className="size-3.5" /> {b.location}</span>
                </div>
              </Link>
              <AssignmentRespond bookingId={b.id} compact />
            </div>
          ))}
        </section>
      )}

      {follow.rows.length > 0 && (
        <section className="space-y-3" data-testid="balance-followups">
          <h2 className="flex items-center gap-2 text-2xl">
            <span className="grid size-7 place-items-center rounded-full bg-rose-500 text-sm font-bold text-white">{follow.rows.length}</span> Follow-up pelunasan
          </h2>
          <p className="text-sm text-muted-foreground">Sesi H-{follow.days} yang belum lunas. Tagihan & link bayar sudah dikirim ke email klien. Sapa klien lewat WhatsApp (pesan sudah disiapkan).</p>
          {follow.rows.map(({ b, due, wa }) => (
            <div key={b.id} className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-rose-500/40 bg-rose-500/5 p-4" data-testid="balance-followup">
              <Link href={`/fotografer/sesi/${b.id}`} className="min-w-0 flex-1">
                <p className="font-semibold">{b.client.name} · sisa {rupiah(due)}</p>
                <p className="text-sm text-muted-foreground">{fmtDateTime(b.startAt, b.city.timezone)} · {b.package.service.name}</p>
              </Link>
              <Button asChild size="sm" className="rounded-full bg-[#25D366] text-white hover:bg-[#1ebe5b]">
                <a href={wa} target="_blank" rel="noreferrer" data-testid="balance-followup-wa"><MessageCircle /> Follow-up</a>
              </Button>
            </div>
          ))}
        </section>
      )}

      {toUpload.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-2xl"><UploadCloud className="size-5" /> Perlu upload</h2>
          {toUpload.map((b) => (
            <SessionRow
              key={b.id}
              b={b}
              extra={
                <>
                  <UploadDue shotAt={b.shotAt} deliveredAt={b.filesDeliveredAt} hours={terms.rules.uploadHours} tz={b.city.timezone} />
                  <SlaBadge shotAt={b.shotAt} publishedAt={b.publishedAt} days={b.city.deliveryDays} />
                </>
              }
            />
          ))}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-2xl">Sesi mendatang</h2>
        {mine.length ? (
          mine.map((b) => <SessionRow key={b.id} b={b} />)
        ) : (
          <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">Belum ada sesi yang ditugaskan ke kamu.</p>
        )}
      </section>

      {open.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-2xl">Belum ada fotografer</h2>
            <p className="text-sm text-muted-foreground">Sesi terkonfirmasi di kota kamu. Ambil jika kamu bisa.</p>
          </div>
          {open.map((b) => (
            <div key={b.id} className="flex items-center gap-3 rounded-2xl border bg-background p-4">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold">{b.package.service.name} · {b.package.name}</p>
                <p className="text-muted-foreground">{fmtDateTime(b.startAt, b.city.timezone)} · {b.location}</p>
              </div>
              <form action={claimSession.bind(null, b.id)}>
                <Button size="lg" variant="outline" className="rounded-full">Ambil</Button>
              </form>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
