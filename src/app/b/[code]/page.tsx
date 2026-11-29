import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { percentFromBp, rupiah } from "@/lib/pricing";
import { fmtDateTime, waLink } from "@/lib/util";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { STATUS_LABEL } from "@/lib/status";
import { liveState } from "@/lib/session";
import { ClientSession } from "@/components/session/ClientSession";

export const dynamic = "force-dynamic";
export const metadata = { title: "Booking kamu", robots: { index: false } };

export default async function BookingStatus({ params }: { params: { code: string } }) {
  const b = await db.booking.findUnique({
    where: { code: params.code },
    include: { city: true, client: true, items: true, gallery: true },
  });
  if (!b) notFound();
  const live = b.status === "CONFIRMED" || b.checkedOutAt ? await liveState(b.code) : null;
  const due = b.total - b.paidAmount;
  const depositDue = Math.max(0, b.depositAmount - b.paidAmount);
  const waText = `Halo Fazt ${b.city.name}, saya ${b.client.name}. Booking ${b.code}. Berikut bukti transfer DP ${rupiah(depositDue)}.`;

  return (
    <>
      <SiteHeader />
      <section className="section">
        <div className="wrap narrow stack">
          <div className="row spread">
            <h1 style={{ margin: 0 }}>{b.code}</h1>
            <span className="badge blue">{STATUS_LABEL[b.status]}</span>
          </div>

          {b.status === "PENDING_DP" && (
            <div className="alert info">
              <strong>Langkah berikutnya: bayar DP {rupiah(depositDue)}</strong>
              <p style={{ margin: "6px 0 0", whiteSpace: "pre-line" }}>{b.city.paymentInstructions}</p>
            </div>
          )}

          {live && (b.status === "CONFIRMED" || b.status === "SHOT") && <ClientSession initial={live} />}

          {b.status === "PUBLISHED" || b.status === "COMPLETED" ? (
            b.gallery && (
              <Link className="btn" href={`/g/${b.gallery.token}`}>
                Buka galeri foto →
              </Link>
            )
          ) : null}

          <div className="card">
            <p>
              <strong>{fmtDateTime(b.startAt, b.city.timezone)}</strong> · Fazt {b.city.name}
              <br />
              <span className="muted">{b.location}</span>
            </p>
            <table>
              <tbody>
                {b.items.map((i) => (
                  <tr key={i.id}>
                    <td>{i.name}</td>
                    <td className="num">{rupiah(i.amount)}</td>
                  </tr>
                ))}
                {b.taxName && !b.taxInclusive && (
                  <tr>
                    <td>
                      {b.taxName} {percentFromBp(b.taxRateBp)}
                    </td>
                    <td className="num">{rupiah(b.taxAmount)}</td>
                  </tr>
                )}
                <tr>
                  <td>
                    <strong>Total</strong>
                    {b.taxName && b.taxInclusive && (
                      <div className="muted" style={{ fontSize: 12 }}>
                        termasuk {b.taxName} {rupiah(b.taxAmount)}
                      </div>
                    )}
                  </td>
                  <td className="num">
                    <strong>{rupiah(b.total)}</strong>
                  </td>
                </tr>
                <tr>
                  <td>Sudah dibayar</td>
                  <td className="num">{rupiah(b.paidAmount)}</td>
                </tr>
                <tr>
                  <td>Sisa</td>
                  <td className="num">{rupiah(due)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {b.city.whatsapp && (
            <a className="btn ghost" href={waLink(b.city.whatsapp, waText)} target="_blank" rel="noreferrer">
              Chat admin via WhatsApp
            </a>
          )}
          <p className="muted" style={{ fontSize: 13 }}>
            Simpan halaman ini. Link galeri juga akan dikirim lewat WhatsApp setelah foto siap.
          </p>
        </div>
      </section>
      <SiteFooter />
    </>
  );
}
