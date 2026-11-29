import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePagePerm, userCan } from "@/lib/auth";
import { percentFromBp, rupiah } from "@/lib/pricing";
import { fmtDateTime, waLink } from "@/lib/util";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/status";
import { SlaBadge } from "@/components/SlaBadge";
import { ActionForm } from "@/components/ActionForm";
import { addPayment, deletePhoto, setBookingStatus } from "../../../actions";
import { Uploader } from "./Uploader";

export default async function BookingDetail({ params }: { params: { id: string } }) {
  const b = await db.booking.findUnique({
    where: { id: params.id },
    include: {
      client: true,
      city: true,
      package: { include: { service: true } },
      items: true,
      payments: { orderBy: { paidAt: "asc" }, include: { recordedBy: true } },
      gallery: { include: { photos: { orderBy: [{ sort: "asc" }, { createdAt: "asc" }] } } },
    },
  });
  if (!b) notFound();
  const user = await requirePagePerm("bookings.view", b.cityId);
  const can = (p: Parameters<typeof userCan>[1]) => userCan(user, p, b.cityId);

  const appUrl = process.env.APP_URL ?? "";
  const galleryUrl = b.gallery ? `${appUrl}/g/${b.gallery.token}` : "";
  const statusUrl = `${appUrl}/b/${b.code}`;
  const due = b.total - b.paidAmount;
  const tz = b.city.timezone;
  const photos = b.gallery?.photos ?? [];
  const loved = photos.filter((p) => p.loved).length;
  const selected = photos.filter((p) => p.selected).length;

  const transitions: { to: string; label: string; perm: Parameters<typeof userCan>[1]; cls?: string; confirm?: string }[] = [];
  if (b.status === "PENDING_DP") transitions.push({ to: "CONFIRMED", label: "Konfirmasi tanpa DP", perm: "bookings.manage", cls: "btn ghost" });
  if (b.status === "CONFIRMED") transitions.push({ to: "SHOT", label: b.checkedInAt ? "Akhiri sesi (manual)" : "Sesi selesai tanpa QR (manual)", perm: "gallery.manage", cls: "btn ghost", confirm: "Tandai sesi selesai? Jam SLA 24 jam mulai berjalan." });
  if (b.status === "SHOT") transitions.push({ to: "PUBLISHED", label: "Approve & terbitkan galeri", perm: "gallery.publish", confirm: "Terbitkan galeri ke klien?" });
  if (b.status === "PUBLISHED") transitions.push({ to: "COMPLETED", label: "Tandai selesai", perm: "bookings.manage", cls: "btn ghost" });
  if (!["COMPLETED", "CANCELLED"].includes(b.status)) transitions.push({ to: "CANCELLED", label: "Batalkan booking", perm: "bookings.manage", cls: "btn danger small", confirm: "Batalkan booking ini?" });

  const waGallery = `Halo ${b.client.name}! Foto sesi Fazt kamu sudah jadi ⚡\n\nBuka & download di sini:\n${galleryUrl}\n\nKamu bisa love, pilih, dan komentar foto langsung di galeri.${due > 0 ? `\n\nSisa pelunasan: ${rupiah(due)}.` : ""}\n\nFazt jadinya, abadi kenangannya. 📸`;
  const waInvoice = `Halo ${b.client.name}, terima kasih sudah booking Fazt ${b.city.name}!\n\nKode: ${b.code}\nJadwal: ${fmtDateTime(b.startAt, tz)}\nLokasi: ${b.location}\nTotal: ${rupiah(b.total)}\nDP: ${rupiah(b.depositAmount)}\n\nDetail & status booking:\n${statusUrl}`;

  return (
    <div className="stack">
      <p><Link href="/admin/bookings">← Semua booking</Link></p>
      <div className="row spread">
        <h1 style={{ margin: 0 }}>{b.client.name}</h1>
        <div className="row">
          <span className={`badge ${STATUS_TONE[b.status]}`}>{STATUS_LABEL[b.status]}</span>
          <SlaBadge shotAt={b.shotAt} publishedAt={b.publishedAt} />
        </div>
      </div>

      <div className="grid">
        <div className="card">
          <h3>Sesi</h3>
          <p>
            <strong>{fmtDateTime(b.startAt, tz)}</strong> – {fmtDateTime(b.endAt, tz).split(" ").pop()}
            <br />
            {b.package.service.name} · {b.package.name}
            {b.people ? ` · ${b.people} orang` : ""}
            <br />
            📍 {b.location}
          </p>
          {b.notes && <p className="muted" style={{ whiteSpace: "pre-line" }}>{b.notes}</p>}
          <p>
            <small>Kode {b.code} · Fazt {b.city.name}</small>
          </p>
        </div>
        <div className="card">
          <h3>Klien</h3>
          <p>
            {b.client.name}
            <br />
            {b.client.phone}
            {b.client.email && <><br />{b.client.email}</>}
          </p>
          <div className="row">
            <a className="btn small" href={waLink(b.client.phone, waInvoice)} target="_blank" rel="noreferrer">
              WA invoice
            </a>
            {(b.status === "PUBLISHED" || b.status === "COMPLETED") && (
              <a className="btn small" href={waLink(b.client.phone, waGallery)} target="_blank" rel="noreferrer">
                WA link galeri
              </a>
            )}
          </div>
        </div>
        <div className="card">
          <h3>Jejak waktu</h3>
          <p style={{ fontSize: 14 }}>
            Dibuat: {fmtDateTime(b.createdAt, tz)}
            <br />
            Terkonfirmasi: {b.confirmedAt ? fmtDateTime(b.confirmedAt, tz) : "–"}
            <br />
            Selesai dipotret: {b.shotAt ? fmtDateTime(b.shotAt, tz) : "–"}
            <br />
            Galeri terbit: {b.publishedAt ? fmtDateTime(b.publishedAt, tz) : "–"}
          </p>
        </div>
      </div>

      {b.checkedInAt && (
        <div className="row">
          <Link className="btn" href={`/admin/sesi/${b.id}`}>
            {b.checkedOutAt ? "Ringkasan sesi" : "⏱ Layar sesi (timer)"}
          </Link>
          <span className="muted">
            Check-in {fmtDateTime(b.checkedInAt, tz)}
            {b.checkedOutAt && ` · selesai ${fmtDateTime(b.checkedOutAt, tz)} (${b.checkoutBy === "CLIENT" ? "klien" : "fotografer"})`}
            {b.extraMinutes > 0 && ` · tambahan ${b.extraMinutes} menit`}
          </span>
        </div>
      )}
      {b.status === "CONFIRMED" && !b.checkedInAt && (
        <div className="alert info">Saat bertemu klien: scan QR check-in di HP klien (halaman booking) untuk memulai sesi.</div>
      )}

      <div className="row">
        {transitions.filter((t) => can(t.perm)).map((t) => (
          <ActionForm key={t.to} action={setBookingStatus} submitLabel={t.label} submitClass={t.cls ?? "btn"} confirmText={t.confirm}>
            <input type="hidden" name="bookingId" value={b.id} />
            <input type="hidden" name="to" value={t.to} />
          </ActionForm>
        ))}
      </div>

      <h2>Pembayaran</h2>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
        <div className="table-wrap">
          <table>
            <tbody>
              {b.items.map((i) => (
                <tr key={i.id}><td>{i.name}</td><td className="num">{rupiah(i.amount)}</td></tr>
              ))}
              {b.taxName && (
                <tr>
                  <td>{b.taxName} {percentFromBp(b.taxRateBp)} {b.taxInclusive ? "(termasuk)" : ""}</td>
                  <td className="num">{rupiah(b.taxAmount)}</td>
                </tr>
              )}
              <tr><td><strong>Total</strong></td><td className="num"><strong>{rupiah(b.total)}</strong></td></tr>
              <tr><td>DP minimal</td><td className="num">{rupiah(b.depositAmount)}</td></tr>
              {b.payments.map((p) => (
                <tr key={p.id}>
                  <td>
                    {p.kind} · {p.method}
                    <br />
                    <small>{fmtDateTime(p.paidAt, tz)}{p.recordedBy ? ` · ${p.recordedBy.name}` : ""}{p.note ? ` · ${p.note}` : ""}</small>
                  </td>
                  <td className="num">{rupiah(p.amount)}</td>
                </tr>
              ))}
              <tr><td><strong>Sisa</strong></td><td className="num"><strong>{rupiah(due)}</strong></td></tr>
            </tbody>
          </table>
        </div>
        {can("payments.manage") && b.status !== "CANCELLED" && (
          <ActionForm action={addPayment} submitLabel="Catat pembayaran" className="card">
            <input type="hidden" name="bookingId" value={b.id} />
            <div className="fields">
              <div className="field">
                <label>Jenis</label>
                <select name="kind" defaultValue={b.paidAmount < b.depositAmount ? "DP" : "PELUNASAN"}>
                  <option value="DP">DP</option>
                  <option value="PELUNASAN">Pelunasan</option>
                  <option value="LAINNYA">Lainnya</option>
                  <option value="REFUND">Refund</option>
                </select>
              </div>
              <div className="field">
                <label>Nominal (Rp)</label>
                <input name="amount" inputMode="numeric" defaultValue={b.paidAmount < b.depositAmount ? b.depositAmount - b.paidAmount : Math.max(due, 0)} required />
              </div>
            </div>
            <div className="fields">
              <div className="field">
                <label>Metode</label>
                <select name="method"><option>transfer</option><option>QRIS</option><option>tunai</option></select>
              </div>
              <div className="field">
                <label>Catatan</label>
                <input name="note" placeholder="mis. BCA a.n. ..." />
              </div>
            </div>
          </ActionForm>
        )}
      </div>

      <h2>Galeri</h2>
      {b.gallery && (
        <div className="stack">
          <div className="row">
            <Link className="btn ghost small" href={`/g/${b.gallery.token}`} target="_blank">
              {b.status === "PUBLISHED" || b.status === "COMPLETED" ? "Buka galeri klien ↗" : "Pratinjau galeri ↗"}
            </Link>
            <span className="muted">{photos.length} foto · ♥ {loved} · ✓ {selected}{b.package.selectionQuota ? `/${b.package.selectionQuota}` : ""}</span>
          </div>
          {can("gallery.manage") && b.status !== "CANCELLED" && <Uploader galleryId={b.gallery.id} startSort={photos.length ? Math.max(...photos.map((p) => p.sort)) + 1 : 0} />}
          {photos.length > 0 && (
            <div className="thumbs">
              {photos.map((p) => (
                <div key={p.id} className="t">
                  <img src={`/api/g/${b.gallery!.token}/p/${p.id}/thumb`} alt={p.filename} loading="lazy" />
                  <small style={{ fontSize: 11 }}>{p.loved ? "♥ " : ""}{p.selected ? "✓ " : ""}{p.filename}</small>
                  {can("gallery.manage") && (
                    <form action={deletePhoto}>
                      <input type="hidden" name="photoId" value={p.id} />
                      <button className="x" title="Hapus foto" aria-label={`Hapus ${p.filename}`}>×</button>
                    </form>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
