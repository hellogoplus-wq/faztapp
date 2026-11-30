import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarDays, MapPin, MessageCircle, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { ClientSession } from "@/components/session/ClientSession";
import { db } from "@/lib/db";
import { percentFromBp, rupiah } from "@/lib/pricing";
import { liveState } from "@/lib/session";
import { STATUS_LABEL } from "@/lib/status";
import { fmtDateTime, waLink } from "@/lib/util";

export const dynamic = "force-dynamic";
export const metadata = { title: "Booking kamu", robots: { index: false } };

export default async function BookingStatus({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await db.booking.findUnique({
    where: { code },
    include: { city: true, client: true, items: true, gallery: true, coupon: true, package: { include: { service: true } } },
  });
  if (!b) notFound();
  const live = b.status === "CONFIRMED" || b.checkedOutAt ? await liveState(b.code) : null;
  const due = b.total - b.paidAmount;
  const depositDue = Math.max(0, b.depositAmount - b.paidAmount);
  const waText = `Halo Fazt ${b.city.name}, saya ${b.client.name}. Booking ${b.code}. Berikut bukti transfer DP ${rupiah(depositDue)}.`;
  const published = b.status === "PUBLISHED" || b.status === "COMPLETED";

  return (
    <div className="bg-paper">
      <SiteHeader />
      <main className="mx-auto max-w-2xl space-y-5 px-4 py-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">{b.package.service.name} · {b.package.name}</p>
            <h1 className="text-4xl">{b.code}</h1>
          </div>
          <Badge className="rounded-full px-3 py-1" variant={b.status === "PENDING_DP" ? "outline" : "default"}>
            {STATUS_LABEL[b.status]}
          </Badge>
        </div>

        {b.status === "PENDING_DP" && (
          <div className="flex gap-4 rounded-3xl border border-primary/30 bg-primary/5 p-5">
            <Wallet className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="font-semibold">Langkah berikutnya: bayar DP {rupiah(depositDue)}</p>
              {b.city.paymentInstructions && (
                <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground">{b.city.paymentInstructions}</p>
              )}
            </div>
          </div>
        )}

        {live && (b.status === "CONFIRMED" || b.status === "SHOT") && <ClientSession initial={live} />}

        {published && b.gallery && (
          <Button asChild size="lg" className="h-12 w-full rounded-full text-base">
            <Link href={`/g/${b.gallery.token}`}>
              Buka galeri foto <ArrowRight />
            </Link>
          </Button>
        )}

        <div className="rounded-3xl border bg-background p-6">
          <div className="space-y-1.5 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <CalendarDays className="size-4 text-muted-foreground" /> {fmtDateTime(b.startAt, b.city.timezone)} · Fazt {b.city.name}
            </p>
            <p className="flex items-center gap-2 text-muted-foreground">
              <MapPin className="size-4" /> {b.location}
            </p>
          </div>
          <dl className="mt-5 divide-y text-sm" data-testid="invoice">
            {b.items.map((i) => (
              <div key={i.id} className="flex justify-between gap-4 py-2.5">
                <dt>{i.name}</dt>
                <dd className="tabular-nums">{rupiah(i.amount)}</dd>
              </div>
            ))}
            {b.discountAmount > 0 && (
              <div className="flex justify-between gap-4 py-2.5 text-emerald-700 dark:text-emerald-400">
                <dt>Diskon{b.coupon ? ` (${b.coupon.code})` : ""}</dt>
                <dd className="tabular-nums">−{rupiah(b.discountAmount)}</dd>
              </div>
            )}
            {b.taxName && !b.taxInclusive && (
              <div className="flex justify-between gap-4 py-2.5">
                <dt>{b.taxName} {percentFromBp(b.taxRateBp)}</dt>
                <dd className="tabular-nums">{rupiah(b.taxAmount)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-4 py-2.5 font-semibold">
              <dt>
                Total
                {b.taxName && b.taxInclusive && (
                  <span className="block text-xs font-normal text-muted-foreground">termasuk {b.taxName} {rupiah(b.taxAmount)}</span>
                )}
              </dt>
              <dd className="tabular-nums">{rupiah(b.total)}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5 text-muted-foreground">
              <dt>Sudah dibayar</dt>
              <dd className="tabular-nums">{rupiah(b.paidAmount)}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt>Sisa</dt>
              <dd className="tabular-nums">{rupiah(due)}</dd>
            </div>
          </dl>
        </div>

        <div className="flex flex-wrap gap-3">
          {b.city.whatsapp && (
            <Button asChild variant="outline" size="lg" className="rounded-full">
              <a href={waLink(b.city.whatsapp, waText)} target="_blank" rel="noreferrer">
                <MessageCircle /> Chat admin via WhatsApp
              </a>
            </Button>
          )}
          <Button asChild variant="ghost" size="lg" className="rounded-full">
            <Link href="/akun">Ke akun saya</Link>
          </Button>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
