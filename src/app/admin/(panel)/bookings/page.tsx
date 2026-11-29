import Link from "next/link";
import type { BookingStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { cityScope, requirePagePerm } from "@/lib/auth";
import { rupiah } from "@/lib/pricing";
import { fmtDateTime } from "@/lib/util";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/status";
import { SlaBadge } from "@/components/SlaBadge";

const STATUSES = Object.keys(STATUS_LABEL) as BookingStatus[];

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: { status?: string; kota?: string; q?: string };
}) {
  const user = await requirePagePerm("bookings.view");
  const scope = cityScope(user, "bookings.view");
  const cities = await db.city.findMany({ where: scope.cityId ? { id: scope.cityId } : {}, orderBy: { name: "asc" } });

  const where: Prisma.BookingWhereInput = { ...scope };
  if (searchParams.status && STATUSES.includes(searchParams.status as BookingStatus)) {
    where.status = searchParams.status as BookingStatus;
  }
  if (searchParams.kota) where.city = { slug: searchParams.kota };
  if (searchParams.q) {
    where.OR = [
      { code: { contains: searchParams.q.toUpperCase() } },
      { client: { name: { contains: searchParams.q, mode: "insensitive" } } },
      { client: { phone: { contains: searchParams.q } } },
    ];
  }
  const bookings = await db.booking.findMany({
    where,
    orderBy: { startAt: "desc" },
    take: 200,
    include: { client: true, city: true, package: { include: { service: true } } },
  });

  return (
    <div className="stack">
      <h1>Booking &amp; Galeri</h1>
      <form className="row">
        <input name="q" placeholder="Cari nama, kode, no. HP" defaultValue={searchParams.q} style={{ maxWidth: 260 }} />
        <select name="status" defaultValue={searchParams.status ?? ""} style={{ maxWidth: 200 }}>
          <option value="">Semua status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{STATUS_LABEL[s]}</option>
          ))}
        </select>
        {cities.length > 1 && (
          <select name="kota" defaultValue={searchParams.kota ?? ""} style={{ maxWidth: 180 }}>
            <option value="">Semua kota</option>
            {cities.map((c) => (
              <option key={c.id} value={c.slug}>{c.name}</option>
            ))}
          </select>
        )}
        <button className="btn small">Filter</button>
      </form>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Jadwal</th><th>Kode</th><th>Klien</th><th>Paket</th><th>Status</th><th>SLA</th>
              <th className="num">Total</th><th className="num">Sisa</th>
            </tr>
          </thead>
          <tbody>
            {bookings.length === 0 && (
              <tr><td colSpan={8} className="muted">Tidak ada booking.</td></tr>
            )}
            {bookings.map((b) => (
              <tr key={b.id}>
                <td className="nowrap">{fmtDateTime(b.startAt, b.city.timezone)}<br /><small>{b.city.name}</small></td>
                <td><Link href={`/admin/bookings/${b.id}`}>{b.code}</Link></td>
                <td>{b.client.name}<br /><small>{b.client.phone}</small></td>
                <td>{b.package.service.name}<br /><small>{b.package.name}</small></td>
                <td><span className={`badge ${STATUS_TONE[b.status]}`}>{STATUS_LABEL[b.status]}</span></td>
                <td><SlaBadge shotAt={b.shotAt} publishedAt={b.publishedAt} /></td>
                <td className="num">{rupiah(b.total)}</td>
                <td className="num">{rupiah(b.total - b.paidAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
