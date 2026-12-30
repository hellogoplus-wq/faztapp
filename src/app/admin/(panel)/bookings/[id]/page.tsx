import Link from "next/link";
import { FileDown } from "lucide-react";
import { notFound } from "next/navigation";
import { Wand2 } from "lucide-react";
import { CalendarDays, ExternalLink, Heart, MapPin, MessageCircle, Star, Timer, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ActionForm } from "@/components/action-form";
import { AdminPage, Panel } from "@/components/admin/page";
import { StatusBadge } from "@/components/admin/status-badge";
import { SlaBadge } from "@/components/SlaBadge";
import { GalleryUploader } from "@/components/staff/gallery-uploader";
import { presetForService } from "@/lib/presets";
import { db } from "@/lib/db";
import { requirePagePerm, userCan } from "@/lib/auth";
import type { Permission } from "@/lib/permissions";
import { percentFromBp, rupiah } from "@/lib/pricing";
import { fmtDateTime, waLink } from "@/lib/util";
import { balanceDueAt, balanceNoticeAt, balanceWaText } from "@/lib/balance";
import { bookingBriefText, photographerIntroText } from "@/lib/photographer-wa";
import { cn } from "@/lib/utils";
import { requestBalance, setDiscount, adminReschedule, deleteExtraItem, addPayment, assignPhotographer, decideReschedule, deleteBooking, deleteGallery, deletePayment, deletePhoto, reviewProof, setBookingStatus, togglePortfolioPhoto } from "../../../actions";
import { Textarea } from "@/components/ui/textarea";
import { RawFilesPanel } from "@/components/staff/raw-files";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { CopyLink } from "@/components/admin/copy-link";
import { getSetting } from "@/lib/settings";
import { isLocale, lp as lpFor } from "@/i18n/config";

type Transition = { to: string; label: string; perm: Permission; variant?: "default" | "outline" | "destructive"; confirm?: string };

export default async function BookingDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await db.booking.findUnique({
    where: { id },
    include: {
      client: true,
      city: true,
      package: { include: { service: true } },
      photographer: true,
      coupon: true,
      items: true,
      payments: { orderBy: { paidAt: "asc" }, include: { recordedBy: true } },
      onlinePayments: { orderBy: { createdAt: "desc" }, take: 5 },
      proofs: { orderBy: { createdAt: "desc" }, include: { reviewedBy: true } },
      reschedules: { orderBy: { createdAt: "desc" }, include: { decidedBy: true } },
      rawFiles: { orderBy: { createdAt: "asc" }, include: { uploadedBy: true } },
      declines: { orderBy: { createdAt: "asc" } },
      gallery: { include: { photos: { orderBy: [{ sort: "asc" }, { createdAt: "asc" }] } } },
    },
  });
  if (!b) notFound();
  const user = await requirePagePerm("bookings.view", b.cityId);
  const can = (p: Permission) => userCan(user, p, b.cityId);
  const photographers = can("bookings.manage")
    ? await db.user.findMany({
        where: {
          active: true,
          roles: { some: { role: { permissions: { has: "gallery.manage" } }, OR: [{ cityId: null }, { cityId: b.cityId }] } },
        },
        orderBy: { name: "asc" },
      })
    : [];

  const photographerNames = Object.fromEntries(
    (await db.user.findMany({ where: { id: { in: b.declines.map((d) => d.userId) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]),
  );
  const appUrl = process.env.APP_URL ?? "";
  const galleryUrl = b.gallery ? `${appUrl}/g/${b.gallery.token}` : "";
  const due = b.total - b.paidAmount;
  const tz = b.city.timezone;
  const photos = b.gallery?.photos ?? [];
  const [presets, defaultPreset] = await Promise.all([
    db.colorPreset.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, sourceType: true } }),
    presetForService(b.package.serviceId),
  ]);
  const loved = photos.filter((p) => p.loved).length;
  const selected = photos.filter((p) => p.selected).length;
  const inPortfolio = photos.filter((p) => p.portfolio).length;

  const transitions: Transition[] = [];
  if (b.status === "PENDING_DP") transitions.push({ to: "CONFIRMED", label: "Konfirmasi tanpa DP", perm: "bookings.manage", variant: "outline" });
  if (b.status === "CONFIRMED")
    transitions.push({ to: "SHOT", label: b.checkedInAt ? "Akhiri sesi (manual)" : "Sesi selesai tanpa QR (manual)", perm: "gallery.manage", variant: "outline", confirm: "Tandai sesi selesai? Jam SLA 24 jam mulai berjalan." });
  if (b.status === "SHOT") transitions.push({ to: "PUBLISHED", label: "Approve & terbitkan galeri", perm: "gallery.publish", confirm: "Terbitkan galeri ke klien?" });
  if (b.status === "PUBLISHED") transitions.push({ to: "COMPLETED", label: "Tandai selesai", perm: "bookings.manage", variant: "outline" });
  if (!["COMPLETED", "CANCELLED"].includes(b.status))
    transitions.push({ to: "CANCELLED", label: "Batalkan booking", perm: "bookings.manage", variant: "destructive", confirm: "Batalkan booking ini?" });

  const waGallery = `Halo ${b.client.name}! Foto sesi Fazt kamu sudah jadi ⚡\n\nBuka & download di sini:\n${galleryUrl}\n\nAtau masuk ke akun kamu di ${appUrl}/akun untuk melihat semua galeri.${due > 0 ? `\n\nSisa pelunasan: ${rupiah(due)}.` : ""}\n\nFazt jadinya, abadi kenangannya. 📸`;
  const payLink = `${appUrl}${lpFor(isLocale(b.locale) ? b.locale : "id", `/b/${b.code}`)}?bayar=1#bayar`;
  const payCfg = await getSetting("payments");
  const lastRequest = await db.auditLog.findFirst({ where: { entity: "Booking", entityId: b.id, action: "payment.request" }, orderBy: { createdAt: "desc" }, include: { user: { select: { name: true } } } });
  // Sebelum sesi: tagihan pelunasan H-N (tenggat). Setelah sesi: pelunasan untuk kirim galeri.
  const waBalance = b.startAt.getTime() > Date.now() ? balanceWaText(b, payCfg.balanceDays) :
    b.locale === "id" || !isLocale(b.locale)
      ? `Halo ${b.client.name}, terima kasih sudah sesi bersama Fazt ${b.city.name}! 📸\n\nKode: ${b.code}\nTotal: ${rupiah(b.total)}\nSudah dibayar: ${rupiah(b.paidAmount)}\nSisa pelunasan: *${rupiah(due)}*\n\nBayar online (QRIS / Virtual Account / e-wallet), otomatis terkonfirmasi:\n${payLink}\n\nSetelah lunas, galeri langsung kami kirim. Terima kasih! 🙏`
      : `Hi ${b.client.name}, thank you for your session with Fazt ${b.city.name}! 📸\n\nBooking: ${b.code}\nTotal: ${rupiah(b.total)}\nPaid: ${rupiah(b.paidAmount)}\nRemaining: *${rupiah(due)}*\n\nPay online (QRIS / Virtual Account / e-wallet), confirmed automatically:\n${payLink}\n\nWe'll deliver your gallery as soon as it's paid. Thank you! 🙏`;
  const waInvoice = `Halo ${b.client.name}, terima kasih sudah booking Fazt ${b.city.name}!\n\nKode: ${b.code}\nJadwal: ${fmtDateTime(b.startAt, tz)}\nLokasi: ${b.location}\nTotal: ${rupiah(b.total)}\nDP: ${rupiah(b.depositAmount)}\n\nDetail & status booking:\n${appUrl}/b/${b.code}`;

  return (
    <AdminPage
      title={b.client.name}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <Link href="/admin/bookings" className="hover:underline">Booking</Link> / {b.code} · Fazt {b.city.name}
        </span>
      }
      actions={
        <div className="flex items-center gap-2">
          <StatusBadge status={b.status} />
          <SlaBadge shotAt={b.shotAt} publishedAt={b.publishedAt} days={b.city.deliveryDays} />
        </div>
      }
    >
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Sesi">
          <div className="space-y-1.5 text-sm">
            <p className="flex items-center gap-2 font-medium"><CalendarDays className="size-4 text-muted-foreground" /> {fmtDateTime(b.startAt, tz)}</p>
            <p>{b.package.service.name} · {b.package.name}{b.people ? ` · ${b.people} orang` : ""}</p>
            <p className="flex items-center gap-2 text-muted-foreground"><MapPin className="size-4" /> {b.location}</p>
            {b.notes && <p className="pt-2 whitespace-pre-line text-muted-foreground">{b.notes}</p>}
          </div>
        </Panel>
        <Panel title="Klien">
          <div className="space-y-1 text-sm">
            <p className="font-medium">{b.client.name}</p>
            <p className="text-muted-foreground">{b.client.phone}</p>
            {b.client.email && <p className="text-muted-foreground">{b.client.email}</p>}
            <p className="pt-1 text-xs text-muted-foreground">Portfolio: {b.portfolioConsent ? "diizinkan klien" : "tidak diizinkan"}</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline" className="rounded-full">
              <a href={waLink(b.client.phone, waInvoice)} target="_blank" rel="noreferrer"><MessageCircle /> WA invoice</a>
            </Button>
            {(b.status === "PUBLISHED" || b.status === "COMPLETED") && (
              <Button asChild size="sm" className="rounded-full">
                <a href={waLink(b.client.phone, waGallery)} target="_blank" rel="noreferrer"><MessageCircle /> WA link galeri</a>
              </Button>
            )}
          </div>
        </Panel>
        <Panel title="Jejak waktu">
          <dl className="space-y-1 text-sm">
            {[
              ["Dibuat", b.createdAt],
              ["Terkonfirmasi", b.confirmedAt],
              ["Check-in", b.checkedInAt],
              ["Sesi selesai", b.shotAt],
              ["Galeri terbit", b.publishedAt],
            ].map(([k, v]) => (
              <div key={k as string} className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{k as string}</dt>
                <dd>{v ? fmtDateTime(v as Date, tz) : "–"}</dd>
              </div>
            ))}
            {b.extraMinutes > 0 && <p className="pt-1 text-xs text-muted-foreground">Tambah waktu {b.extraMinutes} menit</p>}
          </dl>
        </Panel>
      </div>

      <div className="flex flex-wrap items-start gap-3">
        {b.checkedInAt && (
          <Button asChild size="lg">
            <Link href={`/fotografer/sesi/${b.id}`}><Timer /> {b.checkedOutAt ? "Ringkasan sesi" : "Layar sesi (timer)"}</Link>
          </Button>
        )}
        {transitions
          .filter((t) => can(t.perm))
          .map((t) => (
            <ActionForm key={t.to} action={setBookingStatus} submitLabel={t.label} submitVariant={t.variant} confirmText={t.confirm} className="gap-2">
              <input type="hidden" name="bookingId" value={b.id} />
              <input type="hidden" name="to" value={t.to} />
            </ActionForm>
          ))}
      </div>
      {b.status === "CONFIRMED" && !b.checkedInAt && (
        <p className="rounded-lg bg-primary/5 px-3 py-2 text-sm text-primary">
          Saat bertemu klien, fotografer scan QR check-in di HP klien (menu Scan QR di portal fotografer).
        </p>
      )}

      {b.status === "CANCELLED" && (
        <p className="rounded-lg bg-destructive/5 px-3 py-2 text-sm text-destructive">
          Dibatalkan {b.cancelledBy === "CLIENT" ? "oleh klien" : b.cancelledBy === "STAFF" ? "oleh tim" : ""}{b.cancelledAt ? ` · ${fmtDateTime(b.cancelledAt, tz)}` : ""}
          {b.cancelReason ? ` · Alasan: ${b.cancelReason}` : ""}. DP non-refundable.
        </p>
      )}

      {can("bookings.manage") && ["PENDING_DP", "CONFIRMED"].includes(b.status) && !b.checkedInAt && (
        <Panel title="Ubah jadwal (admin)" description="Pindahkan jadwal langsung tanpa permintaan klien. Tidak memakai jatah reschedule klien; ketersediaan fotografer tetap dicek." data-testid="admin-reschedule">
          <ActionForm action={adminReschedule} submitLabel="Pindahkan jadwal" submitSize="default" confirmText="Pindahkan jadwal booking ini?">
            <input type="hidden" name="bookingId" value={b.id} />
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_2fr]">
              <div className="space-y-1.5">
                <Label htmlFor="rs-date">Tanggal baru</Label>
                <Input id="rs-date" name="date" type="date" required defaultValue={b.startAt.toLocaleDateString("en-CA", { timeZone: tz })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rs-time">Jam mulai ({tz.split("/").pop()?.replace("_", " ")})</Label>
                <Input id="rs-time" name="time" type="time" step={900} required defaultValue={b.startAt.toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rs-note">Catatan (opsional, tampil ke klien)</Label>
                <Input id="rs-note" name="note" placeholder="mis. permintaan klien via WhatsApp" />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="sendEmail" defaultChecked={!!b.client.email} disabled={!b.client.email} className="accent-[var(--primary)]" />
              Email jadwal baru ke klien{b.client.email ? "" : " (klien tidak punya email)"}
            </label>
          </ActionForm>
        </Panel>
      )}

      {b.reschedules.length > 0 && (
        <Panel title="Reschedule" description={`Jatah klien 1x · terpakai ${b.rescheduleCount}x`} data-testid="admin-reschedules">
          <ul className="divide-y text-sm">
            {b.reschedules.map((r) => (
              <li key={r.id} className="space-y-2 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{fmtDateTime(r.fromStartAt, tz)} → {fmtDateTime(r.toStartAt, tz)}</p>
                    <p className="text-muted-foreground">{r.reason.startsWith("Diubah oleh tim") ? r.reason : `Alasan klien: ${r.reason}`}</p>
                    {r.status !== "PENDING" && (
                      <p className="text-xs text-muted-foreground">
                        {r.status === "APPROVED" ? "Disetujui" : "Ditolak"}{r.decidedBy ? ` oleh ${r.decidedBy.name}` : ""}{r.decidedAt ? ` · ${fmtDateTime(r.decidedAt, tz)}` : ""}{r.decisionNote ? ` · ${r.decisionNote}` : ""}
                      </p>
                    )}
                  </div>
                  <ReviewBadge status={r.status} />
                </div>
                {r.status === "PENDING" && can("bookings.manage") && (
                  <div className="flex flex-wrap items-end gap-3">
                    <ActionForm action={decideReschedule} submitLabel="Setujui jadwal baru" submitSize="default" confirmText="Pindahkan jadwal booking ini?">
                      <input type="hidden" name="requestId" value={r.id} />
                      <input type="hidden" name="decision" value="approve" />
                    </ActionForm>
                    <ActionForm action={decideReschedule} submitLabel="Tolak" submitVariant="outline" submitSize="default" className="flex-row items-end gap-2">
                      <input type="hidden" name="requestId" value={r.id} />
                      <input type="hidden" name="decision" value="reject" />
                      <Input name="note" placeholder="Alasan tolak (tampil ke klien)" className="w-64" />
                    </ActionForm>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {b.proofs.length > 0 && (
        <Panel title="Bukti bayar dari klien" description="Cek mutasi rekening dulu, baru konfirmasi. Disetujui = otomatis tercatat sebagai pembayaran." data-testid="admin-proofs">
          <ul className="divide-y text-sm">
            {b.proofs.map((p) => (
              <li key={p.id} className="flex flex-wrap gap-4 py-3">
                <a href={`/api/proof/${p.id}`} target="_blank" rel="noreferrer" className="shrink-0">
                  {p.imageKey.endsWith(".pdf") ? (
                    <span className="flex size-20 items-center justify-center rounded-lg border bg-muted text-xs font-semibold">PDF</span>
                  ) : (
                    <img src={`/api/proof/${p.id}`} alt="Bukti transfer" className="size-20 rounded-lg border object-cover" />
                  )}
                </a>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold tabular-nums">{rupiah(p.amount)}</p>
                    <ReviewBadge status={p.status} />
                  </div>
                  <p>{p.bankName} · a.n. {p.accountName}{p.accountNumber ? ` · ${p.accountNumber}` : ""}</p>
                  <p className="text-xs text-muted-foreground">
                    Diupload {fmtDateTime(p.createdAt, tz)}{p.note ? ` · ${p.note}` : ""}
                    {p.reviewedBy ? ` · dicek ${p.reviewedBy.name}` : ""}{p.reviewNote ? ` · ${p.reviewNote}` : ""}
                  </p>
                  {p.status === "PENDING" && can("payments.manage") && (
                    <div className="flex flex-wrap items-end gap-3 pt-2">
                      <ActionForm action={reviewProof} submitLabel="Konfirmasi paid" submitSize="default" className="flex-row items-end gap-2">
                        <input type="hidden" name="proofId" value={p.id} />
                        <input type="hidden" name="decision" value="approve" />
                        <Input name="amount" defaultValue={p.amount} inputMode="numeric" className="w-36" aria-label="Nominal diterima" />
                      </ActionForm>
                      <ActionForm action={reviewProof} submitLabel="Tolak" submitVariant="outline" submitSize="default" className="flex-row items-end gap-2">
                        <input type="hidden" name="proofId" value={p.id} />
                        <input type="hidden" name="decision" value="reject" />
                        <Input name="note" placeholder="Alasan (mis. dana belum masuk)" className="w-60" />
                      </ActionForm>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title="Fotografer"
          description={
            b.photographer
              ? `Ditugaskan: ${b.photographer.name} · ${b.photographerStatus === "ACCEPTED" ? "sudah menerima ✓" : b.status === "PENDING_DP" ? "menunggu DP klien sebelum diminta konfirmasi" : "menunggu konfirmasi fotografer"}`
              : b.status === "CONFIRMED" ? "Butuh fotografer: belum ada yang bebas / semua menolak" : "Belum ada fotografer"
          }
          data-testid="photographer-panel"
        >
          {b.declines.length > 0 && (
            <ul className="mb-3 space-y-1 text-xs text-muted-foreground" data-testid="declines">
              {b.declines.map((d) => (
                <li key={d.id}>✗ Ditolak {photographerNames[d.userId] ?? "fotografer"}{d.reason ? `: ${d.reason}` : ""} · {fmtDateTime(d.createdAt, tz)}</li>
              ))}
            </ul>
          )}
          {can("bookings.manage") ? (
            <ActionForm action={assignPhotographer} submitLabel="Simpan penugasan" submitVariant="outline">
              <input type="hidden" name="bookingId" value={b.id} />
              <NativeSelect name="photographerId" defaultValue={b.photographerId ?? ""} className="w-full">
                <NativeSelectOption value="">Belum ditugaskan</NativeSelectOption>
                {photographers.map((p) => (
                  <NativeSelectOption key={p.id} value={p.id}>{p.name}</NativeSelectOption>
                ))}
              </NativeSelect>
            </ActionForm>
          ) : (
            <p className="flex items-center gap-2 text-sm"><UserRound className="size-4" /> {b.photographer?.name ?? "–"}</p>
          )}
          {b.photographer && (
            b.photographer.phone ? (
              <div className="mt-3 flex flex-wrap gap-2" data-testid="photographer-wa">
                <Button asChild size="sm" className="bg-[#25D366] text-white hover:bg-[#1ebe5b]">
                  <a href={waLink(b.photographer.phone, bookingBriefText(b))} target="_blank" rel="noreferrer" data-testid="wa-brief"><MessageCircle /> Kirim detail klien</a>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <a href={waLink(b.photographer.phone, photographerIntroText(b.photographer))} target="_blank" rel="noreferrer" data-testid="wa-intro"><MessageCircle /> Intro & panduan</a>
                </Button>
              </div>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">Nomor WhatsApp {b.photographer.name} belum diisi (Tim & Role / profil fotografer).</p>
            )
          )}
        </Panel>

        <Panel title="Pembayaran">
          <dl className="divide-y text-sm">
            {b.items.map((i) => (
              <div key={i.id} className="flex justify-between gap-3 py-2" data-testid={i.kind === "EXTRA" ? "extra-item" : undefined}>
                <dt>{i.name}{i.kind === "EXTRA" && <span className="ml-1.5 text-xs text-muted-foreground">(biaya tambahan)</span>}</dt>
                <dd className="flex items-start gap-2 tabular-nums">
                  {rupiah(i.amount)}
                  {i.kind === "EXTRA" && can("payments.manage") && (
                    <form action={deleteExtraItem.bind(null, i.id)}>
                      <ConfirmButton
                        message={`Hapus biaya tambahan "${i.name}" ${rupiah(i.amount)}? Total & sisa tagihan dihitung ulang, link bayar lama dengan nominal lama dibatalkan.`}
                        className="rounded p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        aria-label={`Hapus biaya ${i.name}`}
                      >
                        <Trash2 className="size-3.5" />
                      </ConfirmButton>
                    </form>
                  )}
                </dd>
              </div>
            ))}
            {b.discountAmount > 0 && (
              <div className="flex justify-between gap-3 py-2 text-emerald-700 dark:text-emerald-400"><dt>Diskon{b.coupon ? ` (${b.coupon.code})` : b.referralCode ? ` (kode teman ${b.referralCode})` : ""}</dt><dd className="tabular-nums">−{rupiah(b.discountAmount)}</dd></div>
            )}
            {b.taxName && (
              <div className="flex justify-between gap-3 py-2"><dt>{b.taxName} {percentFromBp(b.taxRateBp)} {b.taxInclusive ? "(termasuk)" : ""}</dt><dd className="tabular-nums">{rupiah(b.taxAmount)}</dd></div>
            )}
            <div className="flex justify-between gap-3 py-2 font-semibold"><dt>Total</dt><dd className="tabular-nums">{rupiah(b.total)}</dd></div>
            <div className="flex justify-between gap-3 py-2 text-muted-foreground"><dt>DP minimal</dt><dd className="tabular-nums">{rupiah(b.depositAmount)}</dd></div>
            {b.payments.map((p) => (
              <div key={p.id} className="flex justify-between gap-3 py-2">
                <dt>
                  {p.kind} · {p.method}
                  <span className="block text-xs text-muted-foreground">
                    {fmtDateTime(p.paidAt, tz)}{p.recordedBy ? ` · ${p.recordedBy.name}` : ""}{p.note ? ` · ${p.note}` : ""}
                  </span>
                </dt>
                <dd className="flex items-start gap-2 tabular-nums">
                  {rupiah(p.amount)}
                  {can("payments.delete") && (
                    <form action={deletePayment.bind(null, p.id)}>
                      <ConfirmButton
                        message={`Hapus pembayaran ${p.kind} ${rupiah(p.amount)}? Total terbayar dihitung ulang.`}
                        className="rounded p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        aria-label={`Hapus pembayaran ${p.kind} ${rupiah(p.amount)}`}
                      >
                        <Trash2 className="size-3.5" />
                      </ConfirmButton>
                    </form>
                  )}
                </dd>
              </div>
            ))}
            <div className="flex justify-between gap-3 py-2 font-semibold"><dt>Sisa</dt><dd className="tabular-nums" data-testid="due">{rupiah(due)}</dd></div>
          </dl>
          <a href={`/api/b/${b.code}/invoice`} download className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline" data-testid="admin-invoice-download">
            <FileDown className="size-4" /> Download invoice (PDF)
          </a>
          {b.onlinePayments.length > 0 && (
            <div className="mt-3 rounded-xl bg-muted/40 p-3 text-xs" data-testid="admin-online-payments">
              <p className="font-semibold">Invoice online (Sakurupiah)</p>
              <ul className="mt-1 space-y-1">
                {b.onlinePayments.map((o) => (
                  <li key={o.id} className="flex flex-wrap justify-between gap-2">
                    <span>{o.methodName ?? o.method} · {o.kind} · {fmtDateTime(o.createdAt, tz)} · <span className="font-mono">{o.trxId ?? o.merchantRef}</span></span>
                    <span className="tabular-nums">{rupiah(o.amount)} · <b>{{ PENDING: "menunggu", PAID: "lunas", EXPIRED: "kedaluwarsa", FAILED: "dibatalkan" }[o.status] ?? o.status}</b></span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {can("payments.manage") && b.status !== "CANCELLED" && (
            <ActionForm action={addPayment} submitLabel="Catat pembayaran" className="mt-4 border-t pt-4">
              <input type="hidden" name="bookingId" value={b.id} />
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="kind">Jenis</Label>
                  <NativeSelect id="kind" name="kind" defaultValue={b.paidAmount < b.depositAmount ? "DP" : "PELUNASAN"} className="w-full">
                    <NativeSelectOption value="DP">DP</NativeSelectOption>
                    <NativeSelectOption value="PELUNASAN">Pelunasan</NativeSelectOption>
                    <NativeSelectOption value="LAINNYA">Lainnya</NativeSelectOption>
                    <NativeSelectOption value="REFUND">Refund</NativeSelectOption>
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="amount">Nominal (Rp)</Label>
                  <Input id="amount" name="amount" inputMode="numeric" defaultValue={b.paidAmount < b.depositAmount ? b.depositAmount - b.paidAmount : Math.max(due, 0)} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="method">Metode</Label>
                  <NativeSelect id="method" name="method" className="w-full">
                    <NativeSelectOption>transfer</NativeSelectOption>
                    <NativeSelectOption>QRIS</NativeSelectOption>
                    <NativeSelectOption>tunai</NativeSelectOption>
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="note">Catatan</Label>
                  <Input id="note" name="note" placeholder="mis. BCA a.n. ..." />
                </div>
              </div>
            </ActionForm>
          )}
          {can("payments.manage") && !["CANCELLED", "COMPLETED"].includes(b.status) && (
            <ActionForm action={setDiscount} submitLabel="Simpan diskon" submitSize="default" submitVariant="outline" className="mt-4 border-t pt-4" data-testid="discount-form">
              <input type="hidden" name="bookingId" value={b.id} />
              <p className="font-semibold">Diskon</p>
              <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
                <div className="space-y-1.5">
                  <Label htmlFor="discount">Nominal diskon (Rp)</Label>
                  <Input id="discount" name="discount" inputMode="numeric" defaultValue={b.discountAmount} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="discount-reason">Alasan (opsional)</Label>
                  <Input id="discount-reason" name="reason" placeholder="mis. nego paket, kompensasi telat" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="sendEmail" disabled={!b.client.email} className="accent-[var(--primary)]" />
                Email invoice terbaru ke klien{b.client.email ? "" : " (klien tidak punya email)"}
              </label>
            </ActionForm>
          )}
          {can("payments.manage") && b.status !== "CANCELLED" && (
            <div className="mt-4 border-t pt-4" data-testid="balance-request">
              <p className="font-semibold">{b.status === "PENDING_DP" ? "Biaya tambahan & invoice baru" : "Tagihan pelunasan (link bayar online)"}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {b.status === "PENDING_DP"
                  ? "Klien belum bayar DP. Tambah biaya (transport, tambah orang, dll.) supaya invoice & total ikut diperbarui; klien menerima invoice terbaru. DP minimal tidak berubah."
                  : "Klien bayar sisa tagihan lewat payment gateway tanpa login. Bisa tambah biaya tambahan dulu (transport, tambah foto, dll.); invoice online lama otomatis diganti dengan nominal baru."}
                {lastRequest && <> Terakhir dikirim {fmtDateTime(lastRequest.createdAt, tz)}{lastRequest.user ? ` oleh ${lastRequest.user.name}` : ""}.</>}
              </p>
              {due > 0 && b.status === "CONFIRMED" && (
                <p className="mt-1 text-xs font-medium" data-testid="balance-auto">
                  {b.balanceReminderAt
                    ? `✓ Tagihan otomatis terkirim ${fmtDateTime(b.balanceReminderAt, tz)} (tenggat H-${payCfg.balanceDays}: ${fmtDateTime(balanceDueAt(b.startAt, payCfg.balanceDays), tz)}).`
                    : `⏰ Tagihan otomatis akan dikirim ${fmtDateTime(new Date(Math.max(Date.now(), balanceNoticeAt(b.startAt, payCfg.balanceDays, payCfg.balanceNoticeDays).getTime())), tz)} (tenggat H-${payCfg.balanceDays}).`}
                  {b.balanceDueReminderAt && ` ✓ Pengingat hari tenggat terkirim ${fmtDateTime(b.balanceDueReminderAt, tz)}.`}
                </p>
              )}
              <ActionForm action={requestBalance} submitLabel={b.status === "PENDING_DP" ? "Simpan & buat invoice baru" : due > 0 ? `Kirim tagihan ${rupiah(due)}` : "Tambah biaya & kirim tagihan"} submitSize="default" className="mt-3">
                <input type="hidden" name="bookingId" value={b.id} />
                <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
                  <div className="space-y-1.5">
                    <Label htmlFor="extraName">Biaya tambahan (opsional)</Label>
                    <Input id="extraName" name="extraName" placeholder="mis. Transport ke Bunaken" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="extraAmount">Nominal (Rp)</Label>
                    <Input id="extraAmount" name="extraAmount" inputMode="numeric" placeholder="0" />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="sendEmail" defaultChecked={!!b.client.email} disabled={!b.client.email} className="accent-[var(--primary)]" />
                  Kirim email ke klien{b.client.email ? ` (${b.client.email})` : " (klien tidak punya email)"}
                </label>
              </ActionForm>
              {due > 0 && b.status !== "PENDING_DP" && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button asChild size="sm" className="bg-[#25D366] text-white hover:bg-[#1ebe5b]">
                    <a href={waLink(b.client.phone, waBalance)} target="_blank" rel="noreferrer" data-testid="balance-wa"><MessageCircle /> Kirim via WhatsApp</a>
                  </Button>
                  <CopyLink text={payLink} />
                  <a href={payLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline" data-testid="balance-link"><ExternalLink className="size-4" /> Buka link bayar</a>
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>

      {(b.rawLink || b.rawFiles.length > 0 || can("gallery.manage")) && b.status !== "CANCELLED" && b.status !== "PENDING_DP" && (
        <RawFilesPanel
          bookingId={b.id}
          link={b.rawLink}
          note={b.rawNote}
          files={b.rawFiles.map((r) => ({ id: r.id, filename: r.filename, bytes: r.bytes, by: r.uploadedBy?.name ?? null, at: fmtDateTime(r.createdAt, tz) }))}
          canEdit={can("gallery.manage")}
        />
      )}

      {b.gallery && (
        <Panel
          title="Galeri"
          description={`${photos.length} foto · ♥ ${loved} · ✓ ${selected}${b.package.selectionQuota ? `/${b.package.selectionQuota}` : ""} · ★ ${inPortfolio} portfolio${b.portfolioConsent ? "" : " (klien belum mengizinkan, tidak tampil publik)"}`}
          actions={
            <Button asChild variant="ghost" size="sm">
              <Link href={`/g/${b.gallery.token}`} target="_blank">
                <ExternalLink /> {b.status === "PUBLISHED" || b.status === "COMPLETED" ? "Buka galeri klien" : "Pratinjau galeri"}
              </Link>
            </Button>
          }
        >
          {b.paidAmount < b.total && b.status !== "CANCELLED" && (
            <p className="mb-3 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300" data-testid="gallery-locked-note">
              🔒 Belum lunas: klien hanya melihat pratinjau ber-watermark dengan popup bayar, dan download terkunci sampai lunas.
            </p>
          )}
          {can("gallery.manage") && b.status !== "CANCELLED" && (
            <div className="mb-4">
              <GalleryUploader galleryId={b.gallery.id} startSort={photos.length ? Math.max(...photos.map((p) => p.sort)) + 1 : 0} presets={presets} defaultPresetId={defaultPreset?.id ?? null} />
            </div>
          )}
          {photos.length > 0 && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8" data-testid="admin-photos">
              {photos.map((p) => (
                <figure key={p.id} className="group relative">
                  <img src={`/api/g/${b.gallery!.token}/p/${p.id}/thumb`} alt={p.filename} loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
                  <figcaption className="mt-1 flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                    {p.loved && <Heart className="size-3 fill-rose-500 text-rose-500" />}
                    {p.selected && <span className="font-bold text-primary">✓</span>}
                    {p.presetId && <Wand2 className="size-3 text-primary" aria-label="auto-tone" />}
                    <span className="truncate">{p.filename}</span>
                  </figcaption>
                  <div className="absolute top-1 right-1 flex gap-1">
                    {can("gallery.publish") && (
                      <form action={togglePortfolioPhoto.bind(null, p.id)}>
                        <button
                          className={cn("rounded-full p-1.5 backdrop-blur", p.portfolio ? "bg-amber-400 text-black" : "bg-black/50 text-white opacity-80 hover:opacity-100")}
                          title={p.portfolio ? "Hapus dari portfolio" : "Jadikan portfolio"}
                          aria-label={`${p.portfolio ? "Hapus dari" : "Jadikan"} portfolio ${p.filename}`}
                        >
                          <Star className={cn("size-3.5", p.portfolio && "fill-current")} />
                        </button>
                      </form>
                    )}
                    {can("gallery.manage") && (
                      <form action={deletePhoto}>
                        <input type="hidden" name="photoId" value={p.id} />
                        <button className="rounded-full bg-black/50 p-1.5 text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 focus:opacity-100" title="Hapus foto" aria-label={`Hapus ${p.filename}`}>
                          <Trash2 className="size-3.5" />
                        </button>
                      </form>
                    )}
                  </div>
                </figure>
              ))}
            </div>
          )}
        </Panel>
      )}
      {can("records.delete") && (
        <Panel title="Hapus data" description="Khusus Owner. Tidak bisa dibatalkan; tercatat di audit log." className="border-destructive/30">
          <div className="flex flex-wrap gap-3">
            {b.gallery && photos.length > 0 && (
              <form action={deleteGallery.bind(null, b.id)}>
                <ConfirmButton
                  message={`Hapus semua ${photos.length} foto galeri ini? Link galeri lama tidak bisa dibuka lagi.`}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-destructive/10 px-3 text-sm font-medium text-destructive hover:bg-destructive/20"
                >
                  <Trash2 className="size-4" /> Hapus galeri ({photos.length} foto)
                </ConfirmButton>
              </form>
            )}
            <form action={deleteBooking.bind(null, b.id)}>
              <ConfirmButton
                message={`Hapus booking ${b.code} (${b.client.name}) beserta pembayaran dan galerinya? Tidak bisa dibatalkan.`}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-destructive px-3 text-sm font-medium text-white hover:bg-destructive/90"
              >
                <Trash2 className="size-4" /> Hapus booking
              </ConfirmButton>
            </form>
          </div>
        </Panel>
      )}
    </AdminPage>
  );
}

function ReviewBadge({ status }: { status: "PENDING" | "APPROVED" | "REJECTED" }) {
  const map = {
    PENDING: ["Perlu dicek", "bg-amber-500/15 text-amber-700 dark:text-amber-400"],
    APPROVED: ["Disetujui", "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"],
    REJECTED: ["Ditolak", "bg-destructive/10 text-destructive"],
  } as const;
  const [label, cls] = map[status];
  return <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", cls)}>{label}</span>;
}
