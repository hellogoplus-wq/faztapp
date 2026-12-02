import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarClock, CalendarDays, Clock, FileCheck2, LogIn, MapPin, MessageCircle, Wallet } from "lucide-react";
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
import { currentClient } from "@/lib/client-auth";
import { RESCHEDULE_LIMIT, clientCanChange } from "@/lib/slots";
import { bookingEvent } from "@/lib/booking-event";
import { googleCalendarUrl } from "@/lib/ics";
import { AddToCalendar } from "@/components/site/add-to-calendar";
import { CancelButton, ProofForm, RescheduleButton } from "./client-panels";
import { ReviewPostcard } from "@/components/review/review-postcard";
import { TrackEvent } from "@/components/marketing/track-event";
import { cookies } from "next/headers";
import { canReview } from "@/lib/review-pure";
import { submitReview } from "./actions";
import { FileDown } from "lucide-react";
import { AutoRefresh } from "@/components/site/auto-refresh";
import { OnlinePay } from "@/components/pay/online-pay";
import { amountDue, channelGroup, channelsFor, reconcileBooking } from "@/lib/online-pay";
import QRCode from "qrcode";

const PROOF_LABEL = { PENDING: "Sedang dicek", APPROVED: "Diterima", REJECTED: "Ditolak" } as const;
const PROOF_CLASS = { PENDING: "bg-amber-500/15 text-amber-700", APPROVED: "bg-emerald-500/15 text-emerald-700", REJECTED: "bg-destructive/10 text-destructive" } as const;

export const dynamic = "force-dynamic";

/**
 * Kolom "qr" dari Sakurupiah bisa berupa link gambar QR, gambar base64, atau string QRIS (EMVCo, diawali 000201).
 * Hanya string QRIS yang boleh di-encode ulang jadi QR; selain itu tampilkan apa adanya.
 * Bentuk lain (tidak dikenal) → tidak ditampilkan; klien diarahkan ke halaman pembayaran Sakurupiah.
 */
async function qrImage(raw: string | null) {
  const q = raw?.trim();
  if (!q) return null;
  if (/^https?:\/\//i.test(q) || q.startsWith("data:image/")) return q;
  if (/^0002\d{2}/.test(q) && q.length > 60) return QRCode.toDataURL(q, { margin: 2, width: 480, errorCorrectionLevel: "M" });
  return null;
}
export const metadata = { title: "Booking kamu", robots: { index: false } };

export default async function BookingStatus({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const b = await db.booking.findUnique({
    where: { code },
    include: {
      city: true,
      client: true,
      items: true,
      gallery: true,
      coupon: true,
      package: { include: { service: true } },
      proofs: { orderBy: { createdAt: "desc" } },
      reschedules: { orderBy: { createdAt: "desc" } },
      review: true,
    },
  });
  if (!b) notFound();
  const me = await currentClient();
  const mine = me?.id === b.clientId;
  const justBooked = (await cookies()).get("fazt-new-booking")?.value === b.code;
  const tz = b.city.timezone;
  const changeable = clientCanChange(b);
  const pendingRs = b.reschedules.find((r) => r.status === "PENDING");
  const lastRs = b.reschedules[0];
  const pendingProof = b.proofs.filter((p) => p.status === "PENDING").reduce((s, p) => s + p.amount, 0);
  const minDate = new Date().toLocaleDateString("en-CA", { timeZone: tz });
  const rewardCoupon = mine && b.review ? await db.coupon.findUnique({ where: { code: `TQ${b.code.replace(/^FZ-/, "")}` } }) : null;
  const live = b.status === "CONFIRMED" || b.checkedOutAt ? await liveState(b.code) : null;
  const due = b.total - b.paidAmount;
  const depositDue = Math.max(0, b.depositAmount - b.paidAmount);
  // ── Pembayaran online ──
  // Cadangan bila callback belum sampai: cek status invoice yang menunggu (maks. ±4 detik).
  if (await db.onlinePayment.count({ where: { bookingId: b.id, status: "PENDING" } })) {
    await Promise.race([reconcileBooking(b.id), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
  }
  const fresh = await db.booking.findUniqueOrThrow({ where: { id: b.id }, select: { paidAmount: true, status: true } });
  if (fresh.paidAmount !== b.paidAmount) Object.assign(b, fresh); // pembayaran baru masuk saat cek status
  const onlineDue = b.status === "CANCELLED" ? 0 : b.total - b.paidAmount;
  const pendingOnline = await db.onlinePayment.findFirst({
    where: { bookingId: b.id, status: "PENDING", OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    orderBy: { createdAt: "desc" },
  });
  let payOptions: { key: "dp" | "full"; label: string; amount: number }[] = [];
  let payChannels: Record<"dp" | "full", { code: string; name: string; group: string; logo: string | null; fee: number; type: "DIRECT" | "REDIRECT" }[]> = { dp: [], full: [] };
  if (onlineDue > 0 && !pendingOnline) {
    const dp = amountDue(b, "dp"), full = amountDue(b, "full");
    payOptions = dp.amount < full.amount ? [{ key: "dp", label: "Bayar DP", amount: dp.amount }, { key: "full", label: "Bayar lunas", amount: full.amount }] : [{ key: "full", label: full.kind === "DP" ? "Bayar DP" : "Pelunasan", amount: full.amount }];
    try {
      for (const o of payOptions) {
        payChannels[o.key] = (await channelsFor(o.amount)).map((c) => ({ code: c.code, name: c.name, group: channelGroup(c), logo: c.logo, fee: c.customerFee, type: c.type }));
      }
    } catch (e) {
      console.error("[sakurupiah] channel", (e as Error).message);
      payChannels = { dp: [], full: [] };
    }
  }
  const showOnline = onlineDue > 0 && (!!pendingOnline || payOptions.some((o) => payChannels[o.key].length > 0));
  const pendingQr = pendingOnline ? await qrImage(pendingOnline.qr) : null;
  const pendingView = pendingOnline
    ? {
        methodName: pendingOnline.methodName ?? pendingOnline.method,
        method: pendingOnline.method,
        amount: pendingOnline.amount,
        fee: pendingOnline.fee,
        // E-wallet (GoPay dll.) mengirim link aplikasi di kolom nomor bayar → jadikan tombol, bukan teks.
        payNo: pendingOnline.payNo && !/^[a-z][a-z0-9+.-]*:\/\//i.test(pendingOnline.payNo) ? pendingOnline.payNo : null,
        payLink: pendingOnline.payNo && /^(https?|gojek|shopeeid|dana):\/\//i.test(pendingOnline.payNo) ? pendingOnline.payNo : null,
        qrDataUrl: pendingQr,
        checkoutUrl: pendingOnline.checkoutUrl,
        expires: pendingOnline.expiresAt ? fmtDateTime(pendingOnline.expiresAt, tz) : null,
        redirect: !pendingQr && (!pendingOnline.payNo || /^[a-z][a-z0-9+.-]*:\/\//i.test(pendingOnline.payNo)), // tanpa QR / nomor bayar → tombol utama ke halaman pembayaran
      }
    : null;
  const waText = `Halo Fazt ${b.city.name}, saya ${b.client.name}. Booking ${b.code}. Berikut bukti transfer DP ${rupiah(depositDue)}.`;
  const published = b.status === "PUBLISHED" || b.status === "COMPLETED";

  return (
    <div className="bg-paper">
      <SiteHeader />
      {/* Menunggu tim mengecek bukti bayar / reschedule → halaman ikut berubah tanpa reload manual. */}
      {(pendingProof > 0 || !!pendingRs || !!pendingOnline) && <AutoRefresh seconds={pendingOnline ? 10 : 15} />}
      {justBooked && <TrackEvent event="Lead" eventId={`lead-${b.code}`} params={{ value: b.total, content_name: `${b.package.service.name} · ${b.package.name}`, content_category: b.city.name }} />}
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

        {b.status === "CANCELLED" && (
          <div className="rounded-3xl border border-destructive/30 bg-destructive/5 p-5 text-sm">
            <p className="font-semibold text-destructive">Booking dibatalkan{b.cancelledAt ? ` · ${fmtDateTime(b.cancelledAt, tz)}` : ""}</p>
            {b.cancelReason && <p className="mt-1 text-muted-foreground">Alasan: {b.cancelReason}</p>}
            <p className="mt-1 text-muted-foreground">DP yang sudah dibayar tidak dapat dikembalikan.</p>
          </div>
        )}

        {b.status === "PENDING_DP" && (
          <div className="flex gap-4 rounded-3xl border border-primary/30 bg-primary/5 p-5">
            <Wallet className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="font-semibold">
                {pendingProof > 0 ? "Bukti bayar sedang dicek tim Fazt" : `Langkah berikutnya: bayar DP ${rupiah(depositDue)}`}
              </p>
              {b.city.paymentInstructions && (
                <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground">{b.city.paymentInstructions}</p>
              )}
              <p className="mt-1 text-sm text-muted-foreground">
                {showOnline
                  ? "Bayar online di bawah (QRIS, Virtual Account, e-wallet): jadwal langsung terkunci otomatis. Bisa juga transfer manual lalu upload bukti."
                  : "Setelah transfer, upload bukti bayar di bawah. Jadwal terkunci setelah tim mengonfirmasi."}
              </p>
            </div>
          </div>
        )}

        {pendingRs && (
          <div className="flex gap-4 rounded-3xl border border-amber-500/40 bg-amber-500/5 p-5 text-sm" data-testid="reschedule-pending">
            <CalendarClock className="mt-0.5 size-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Reschedule menunggu konfirmasi tim</p>
              <p className="mt-1 text-muted-foreground">
                Dari {fmtDateTime(pendingRs.fromStartAt, tz)} → <strong className="text-foreground">{fmtDateTime(pendingRs.toStartAt, tz)}</strong>. Jadwal lama tetap berlaku sampai dikonfirmasi.
              </p>
            </div>
          </div>
        )}
        {!pendingRs && lastRs?.status === "REJECTED" && b.status !== "CANCELLED" && (
          <p className="rounded-2xl bg-muted px-4 py-3 text-sm">
            Permintaan reschedule ke {fmtDateTime(lastRs.toStartAt, tz)} <strong>tidak disetujui</strong>{lastRs.decisionNote ? `: ${lastRs.decisionNote}` : "."}
          </p>
        )}

        {live && (b.status === "CONFIRMED" || b.status === "SHOT") && <ClientSession initial={live} />}

        {published && b.gallery && (
          <Button asChild size="lg" className="h-12 w-full rounded-full text-base">
            <Link href={`/g/${b.gallery.token}`}>
              Buka galeri foto <ArrowRight />
            </Link>
          </Button>
        )}

        {canReview(b) && (
          <section id="review" className="scroll-mt-24 space-y-3" data-testid="review-section">
            <div>
              <h2 className="text-2xl">{b.review ? "Review kamu" : "Gimana sesi foto kamu?"}</h2>
              <p className="text-sm text-muted-foreground">Kirim kartu pos ke tim Fazt {b.city.name}. Masukanmu bikin kami makin baik.</p>
            </div>
            {mine ? (
              <ReviewPostcard
                code={b.code}
                clientName={b.client.name}
                recipient={{ city: b.city.name, lat: b.city.latitude ?? -2.5, lng: b.city.longitude ?? 118 }}
                initial={
                  b.review
                    ? { rating: b.review.rating, message: b.review.message, isPublic: b.review.isPublic, sentAt: b.review.updatedAt.toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: tz }) }
                    : null
                }
                submit={submitReview}
                reward={
                  rewardCoupon
                    ? { code: rewardCoupon.code, label: rewardCoupon.name, until: rewardCoupon.validUntil?.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: tz }) ?? "-" }
                    : null
                }
              />
            ) : (
              <div className="rounded-3xl border bg-background p-6"><LoginHint code={b.code} text="Masuk ke akun kamu untuk mengirim review." /></div>
            )}
          </section>
        )}

        <div className="rounded-3xl border bg-background p-6">
          <div className="space-y-1.5 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <CalendarDays className="size-4 text-muted-foreground" /> {fmtDateTime(b.startAt, tz)} · Fazt {b.city.name}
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
                <dt>Diskon{b.coupon ? ` (${b.coupon.code})` : b.referralCode ? ` (kode teman ${b.referralCode})` : ""}</dt>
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
          <a href={`/api/b/${b.code}/invoice`} download className="mt-4 inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold hover:bg-muted" data-testid="invoice-download">
            <FileDown className="size-4" /> Download invoice (PDF)
          </a>
        </div>

        {b.proofs.length > 0 && (
          <div className="rounded-3xl border bg-background p-6" data-testid="proofs">
            <p className="flex items-center gap-2 font-semibold"><FileCheck2 className="size-4 text-muted-foreground" /> Bukti bayar</p>
            <ul className="mt-3 divide-y text-sm">
              {b.proofs.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div>
                    <p className="font-medium tabular-nums">{rupiah(p.amount)} · {p.bankName} a.n. {p.accountName}</p>
                    <p className="text-xs text-muted-foreground">
                      {fmtDateTime(p.createdAt, tz)}
                      {mine && <> · <a href={`/api/proof/${p.id}`} target="_blank" rel="noreferrer" className="underline">lihat</a></>}
                    </p>
                    {p.status === "REJECTED" && p.reviewNote && <p className="mt-1 text-xs text-destructive">Alasan: {p.reviewNote}</p>}
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${PROOF_CLASS[p.status]}`}>{PROOF_LABEL[p.status]}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {showOnline && (
          <div className="rounded-3xl border-2 border-primary/30 bg-background p-6" id="bayar">
            <OnlinePay code={b.code} options={payOptions} channels={payChannels} pending={pendingView} />
          </div>
        )}

        {b.status !== "CANCELLED" && due - pendingProof > 0 && !pendingOnline && (
          <div className="rounded-3xl border bg-background p-6" data-testid="proof-form">
            {showOnline && <p className="mb-3 text-sm font-semibold text-muted-foreground">Atau transfer manual & upload bukti</p>}
            {mine ? (
              <ProofForm
                code={b.code}
                suggested={b.status === "PENDING_DP" ? Math.max(0, depositDue - pendingProof) : due - pendingProof}
                label={b.status === "PENDING_DP" ? "Upload bukti bayar DP" : "Upload bukti pelunasan"}
              />
            ) : (
              <LoginHint code={b.code} text="Masuk ke akun kamu untuk upload bukti bayar." />
            )}
          </div>
        )}

        {changeable && (
          <div className="space-y-3 rounded-3xl border bg-background p-6" data-testid="booking-actions">
            <div className="flex flex-wrap gap-3">
              <AddToCalendar icsUrl={`/api/b/${b.code}/ics`} googleUrl={googleCalendarUrl(bookingEvent(b))} />
              {mine && !pendingRs && b.rescheduleCount < RESCHEDULE_LIMIT && (
                <RescheduleButton code={b.code} minDate={minDate} current={fmtDateTime(b.startAt, tz)} />
              )}
              {mine && <CancelButton code={b.code} paid={b.paidAmount > 0 ? rupiah(b.paidAmount) : null} />}
            </div>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="size-3.5" />
              {b.rescheduleCount >= RESCHEDULE_LIMIT
                ? "Jatah reschedule sudah terpakai."
                : `Reschedule maks. ${RESCHEDULE_LIMIT}x, wajib dikonfirmasi tim.`}{" "}
              Pembatalan: DP tidak dapat dikembalikan.
            </p>
            {!mine && <LoginHint code={b.code} text="Masuk ke akun kamu untuk reschedule atau membatalkan." />}
          </div>
        )}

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

function LoginHint({ code, text }: { code: string; text: string }) {
  return (
    <Link href={`/masuk?next=${encodeURIComponent(`/b/${code}`)}`} className="flex items-center gap-2 text-sm font-medium text-primary hover:underline">
      <LogIn className="size-4" /> {text}
    </Link>
  );
}
