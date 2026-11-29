import Link from "next/link";
import { db } from "@/lib/db";
import { cityScope, requirePagePerm } from "@/lib/auth";
import { onTimeRate } from "@/lib/schedule";
import { rupiah } from "@/lib/pricing";
import { fmtDateTime } from "@/lib/util";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/status";
import { SlaBadge } from "@/components/SlaBadge";

export default async function Dashboard() {
  const user = await requirePagePerm("bookings.view");
  const scope = cityScope(user, "bookings.view");
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [monthBookings, published, payments, upcoming, running] = await Promise.all([
    db.booking.count({ where: { ...scope, status: { not: "CANCELLED" }, startAt: { gte: monthStart } } }),
    db.booking.findMany({
      where: { ...scope, publishedAt: { gte: monthStart } },
      select: { shotAt: true, publishedAt: true },
    }),
    db.payment.aggregate({ where: { paidAt: { gte: monthStart }, booking: scope }, _sum: { amount: true } }),
    db.booking.findMany({
      where: { ...scope, status: { in: ["PENDING_DP", "CONFIRMED"] }, startAt: { gte: now } },
      orderBy: { startAt: "asc" },
      take: 8,
      include: { client: true, city: true, package: { include: { service: true } } },
    }),
    db.booking.findMany({
      where: { ...scope, status: "SHOT" },
      orderBy: { shotAt: "asc" },
      include: { client: true, city: true },
    }),
  ]);
  const rate = onTimeRate(published);

  return (
    <div className="stack">
      <h1>Dashboard</h1>
      <div className="kpis">
        <div className="kpi">
          <div className="l">Sesi bulan ini</div>
          <div className="v">{monthBookings}</div>
          <small>gerbang Fase 1: 50/bulan</small>
        </div>
        <div className="kpi">
          <div className="l">Galeri tepat 24 jam</div>
          <div className="v">{rate === null ? "–" : `${rate.toLocaleString("id-ID", { maximumFractionDigits: 0 })}%`}</div>
          <small>{published.length} galeri terbit · target 95%</small>
        </div>
        <div className="kpi">
          <div className="l">Uang masuk bulan ini</div>
          <div className="v">{rupiah(payments._sum.amount ?? 0)}</div>
        </div>
        <div className="kpi">
          <div className="l">Galeri dikerjakan</div>
          <div className="v">{running.length}</div>
        </div>
      </div>

      {running.length > 0 && (
        <>
          <h2>Antrian galeri (SLA berjalan)</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Klien</th><th>Kota</th><th>Selesai dipotret</th><th>SLA</th></tr>
              </thead>
              <tbody>
                {running.map((b) => (
                  <tr key={b.id}>
                    <td><Link href={`/admin/bookings/${b.id}`}>{b.client.name}</Link></td>
                    <td>{b.city.name}</td>
                    <td>{b.shotAt && fmtDateTime(b.shotAt, b.city.timezone)}</td>
                    <td><SlaBadge shotAt={b.shotAt} publishedAt={b.publishedAt} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <h2>Sesi mendatang</h2>
      {upcoming.length === 0 ? (
        <p className="muted">Belum ada sesi terjadwal.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Jadwal</th><th>Klien</th><th>Paket</th><th>Status</th></tr>
            </thead>
            <tbody>
              {upcoming.map((b) => (
                <tr key={b.id}>
                  <td className="nowrap">{fmtDateTime(b.startAt, b.city.timezone)}</td>
                  <td><Link href={`/admin/bookings/${b.id}`}>{b.client.name}</Link><br /><small>{b.location}</small></td>
                  <td>{b.package.service.name} · {b.package.name}</td>
                  <td><span className={`badge ${STATUS_TONE[b.status]}`}>{STATUS_LABEL[b.status]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
