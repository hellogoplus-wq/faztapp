import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, ChevronLeft, ExternalLink, MapPin, MessageCircle, Phone, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StaffSession } from "@/components/session/StaffSession";
import { GalleryUploader } from "@/components/staff/gallery-uploader";
import { presetForService } from "@/lib/presets";
import { SlaBadge } from "@/components/SlaBadge";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { UploadDue } from "@/components/staff/upload-due";
import { liveState } from "@/lib/session";
import { STATUS_LABEL } from "@/lib/status";
import { fmtDateTime, waLink } from "@/lib/util";
import { balanceWaText } from "@/lib/balance";
import { rupiah } from "@/lib/pricing";
import { finishSessionAction } from "@/app/admin/actions";
import { RawFilesPanel } from "@/components/staff/raw-files";
import { AssignmentRespond } from "@/components/staff/assignment-respond";

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await db.booking.findUnique({
    where: { id },
    include: {
      client: true,
      city: true,
      package: { include: { service: true } },
      checkedInBy: true,
      rawFiles: { orderBy: { createdAt: "asc" }, include: { uploadedBy: true } },
      gallery: { include: { photos: { orderBy: [{ sort: "asc" }, { createdAt: "asc" }], select: { id: true, filename: true, sort: true } } } },
    },
  });
  if (!b) notFound();
  const me = await requirePagePerm("gallery.manage", b.cityId);
  const partnerRules = await getSetting("partner");
  const live = await liveState(b.code);
  if (!live) notFound();
  const photos = b.gallery?.photos ?? [];
  const [presets, defaultPreset] = await Promise.all([
    db.colorPreset.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, sourceType: true } }),
    presetForService(b.package.serviceId),
  ]);
  const payCfg = await getSetting("payments");
  const balanceBy = new Date(b.startAt.getTime() - payCfg.balanceDays * 86_400_000);
  const canUpload = b.status === "SHOT" || (b.status === "CONFIRMED" && !!b.checkedOutAt);

  return (
    <div className="space-y-6">
      <Link href="/fotografer/booking" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> Booking & Galeri
      </Link>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-4xl">{b.client.name}</h1>
          <p className="text-sm text-muted-foreground">{b.package.service.name} · {b.package.name}</p>
        </div>
        <Badge variant="secondary">{STATUS_LABEL[b.status]}</Badge>
      </div>
      {b.photographerId === me.id && b.photographerStatus === "PENDING" && ["PENDING_DP", "CONFIRMED"].includes(b.status) && (
        <div className="space-y-3 rounded-2xl border-2 border-amber-400/60 bg-amber-400/5 p-4" data-testid="session-confirm">
          <p className="font-semibold">{b.status === "CONFIRMED" ? "Kamu ditugaskan ke sesi ini. Terima?" : "Jadwal sementara: klien belum bayar DP. Kamu tetap bisa menerima atau menolak."}</p>
          <AssignmentRespond bookingId={b.id} />
        </div>
      )}
      {b.photographerId === me.id && b.photographerStatus === "ACCEPTED" && (
        <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700" data-testid="session-accepted">✓ Kamu sudah menerima sesi ini.</p>
      )}
      {b.status === "CONFIRMED" && b.total > b.paidAmount && b.startAt.getTime() > Date.now() && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-rose-500/40 bg-rose-500/5 p-4 text-sm" data-testid="session-balance">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Belum lunas · sisa {rupiah(b.total - b.paidAmount)}</p>
            <p className="text-muted-foreground">
              Pelunasan paling lambat {balanceBy.getTime() > Date.now() ? fmtDateTime(balanceBy, b.city.timezone) : "sebelum sesi dimulai"}.
              {b.balanceReminderAt ? " Tagihan sudah dikirim ke email klien; bantu follow-up." : ""}
            </p>
          </div>
          <Button asChild size="sm" className="rounded-full bg-[#25D366] text-white hover:bg-[#1ebe5b]">
            <a href={waLink(b.client.phone, balanceWaText(b, payCfg.balanceDays, "fotografer"))} target="_blank" rel="noreferrer"><MessageCircle /> Follow-up pelunasan</a>
          </Button>
        </div>
      )}
      <div className="space-y-1.5 rounded-2xl border bg-background p-4 text-sm">
        <p className="flex items-center gap-2"><CalendarDays className="size-4 text-muted-foreground" /> {fmtDateTime(b.startAt, b.city.timezone)}</p>
        <p className="flex items-center gap-2"><MapPin className="size-4 text-muted-foreground" /> {b.location}</p>
        <p className="flex items-center gap-2"><Phone className="size-4 text-muted-foreground" /> {b.client.phone}</p>
        {b.notes && <p className="pt-2 whitespace-pre-line text-muted-foreground">{b.notes}</p>}
        <div className="flex flex-wrap gap-2 pt-3">
          <Button asChild size="sm" variant="outline" className="rounded-full">
            <a href={waLink(b.client.phone, `Halo ${b.client.name}, saya fotografer Fazt untuk sesi kamu.`)} target="_blank" rel="noreferrer">
              <MessageCircle /> WhatsApp klien
            </a>
          </Button>
          {b.checkedInBy && <span className="self-center text-xs text-muted-foreground">check-in oleh {b.checkedInBy.name}</span>}
        </div>
      </div>

      {b.checkedInAt ? (
        <StaffSession initial={live} clientName={b.client.name} finishAction={finishSessionAction.bind(null, b.id)} />
      ) : b.status === "CONFIRMED" ? (
        <div className="space-y-3 rounded-3xl border bg-background p-6 text-center">
          <p className="font-semibold">Belum check-in</p>
          <p className="text-sm text-muted-foreground">Saat bertemu klien, scan QR di halaman booking klien.</p>
          <Button asChild size="lg" className="h-12 rounded-full px-6 text-base">
            <Link href="/fotografer/scan"><ScanLine /> Scan QR</Link>
          </Button>
        </div>
      ) : b.status === "PENDING_DP" ? (
        <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">Menunggu DP klien. QR check-in aktif setelah DP terkonfirmasi.</p>
      ) : null}

      {b.shotAt && b.status !== "CANCELLED" && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-background p-4 text-sm">
          <span className="font-semibold">Penyerahan file</span>
          <UploadDue shotAt={b.shotAt} deliveredAt={b.filesDeliveredAt} hours={partnerRules.uploadHours} tz={b.city.timezone} />
          {!b.filesDeliveredAt && <span className="text-muted-foreground">Upload RAW/JPG atau tempel link Drive di bawah, maks. {partnerRules.uploadHours} jam setelah sesi, supaya galeri klien jadi besok.</span>}
        </div>
      )}
      {(b.checkedOutAt || ["SHOT", "PUBLISHED", "COMPLETED"].includes(b.status) || b.rawLink || b.rawFiles.length > 0) && b.status !== "CANCELLED" && (
        <RawFilesPanel
          bookingId={b.id}
          link={b.rawLink}
          note={b.rawNote}
          files={b.rawFiles.map((r) => ({ id: r.id, filename: r.filename, bytes: r.bytes, by: r.uploadedBy?.name ?? null, at: fmtDateTime(r.createdAt, b.city.timezone) }))}
          canEdit
        />
      )}

      {(canUpload || photos.length > 0) && b.gallery && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-2xl">Foto hasil edit ({photos.length})</h2>
            <div className="flex items-center gap-2">
              <SlaBadge shotAt={b.shotAt} publishedAt={b.publishedAt} days={b.city.deliveryDays} />
              <Button asChild size="sm" variant="ghost">
                <Link href={`/g/${b.gallery.token}`} target="_blank"><ExternalLink /> Pratinjau</Link>
              </Button>
            </div>
          </div>
          {canUpload && (
            <GalleryUploader galleryId={b.gallery.id} startSort={photos.length ? Math.max(...photos.map((p) => p.sort)) + 1 : 0} presets={presets} defaultPresetId={defaultPreset?.id ?? null} />
          )}
          {photos.length > 0 && (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {photos.map((p) => (
                <img key={p.id} src={`/api/g/${b.gallery!.token}/p/${p.id}/thumb`} alt={p.filename} className="aspect-square w-full rounded-lg object-cover" loading="lazy" />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
