import Link from "next/link";
import type { BookingStatus, Prisma } from "@prisma/client";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AdminPage } from "@/components/admin/page";
import { StatusBadge } from "@/components/admin/status-badge";
import { SlaBadge } from "@/components/SlaBadge";
import { db } from "@/lib/db";
import { cityScope, requirePagePerm } from "@/lib/auth";
import { rupiah } from "@/lib/pricing";
import { STATUS_LABEL } from "@/lib/status";
import { fmtDateTime } from "@/lib/util";

const STATUSES = Object.keys(STATUS_LABEL) as BookingStatus[];

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ status?: string; kota?: string; q?: string }> }) {
  const sp = await searchParams;
  const user = await requirePagePerm("bookings.view");
  const scope = cityScope(user, "bookings.view");
  const cities = await db.city.findMany({ where: scope.cityId ? { id: scope.cityId } : {}, orderBy: { name: "asc" } });

  const where: Prisma.BookingWhereInput = { ...scope };
  if (sp.status && STATUSES.includes(sp.status as BookingStatus)) where.status = sp.status as BookingStatus;
  if (sp.kota) where.city = { slug: sp.kota };
  if (sp.q) {
    where.OR = [
      { code: { contains: sp.q.toUpperCase() } },
      { client: { name: { contains: sp.q, mode: "insensitive" } } },
      { client: { phone: { contains: sp.q } } },
      { client: { email: { contains: sp.q.toLowerCase() } } },
    ];
  }
  const bookings = await db.booking.findMany({
    where,
    orderBy: { startAt: "desc" },
    take: 200,
    include: { client: true, city: true, package: { include: { service: true } }, photographer: true },
  });

  return (
    <AdminPage title="Booking & Galeri" description={`${bookings.length} booking${bookings.length === 200 ? " (200 terbaru)" : ""}`}>
      <form className="flex flex-wrap gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" placeholder="Cari nama, kode, HP, email" defaultValue={sp.q} className="h-9 pl-9" />
        </div>
        <NativeSelect name="status" defaultValue={sp.status ?? ""} className="w-44 [&_select]:h-9">
          <NativeSelectOption value="">Semua status</NativeSelectOption>
          {STATUSES.map((s) => (
            <NativeSelectOption key={s} value={s}>{STATUS_LABEL[s]}</NativeSelectOption>
          ))}
        </NativeSelect>
        {cities.length > 1 && (
          <NativeSelect name="kota" defaultValue={sp.kota ?? ""} className="w-40 [&_select]:h-9">
            <NativeSelectOption value="">Semua kota</NativeSelectOption>
            {cities.map((c) => (
              <NativeSelectOption key={c.id} value={c.slug}>{c.name}</NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <Button size="lg" variant="secondary" className="h-9">Filter</Button>
      </form>

      <div className="overflow-hidden rounded-2xl border">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead>Jadwal</TableHead>
              <TableHead>Klien</TableHead>
              <TableHead>Paket</TableHead>
              <TableHead>Fotografer</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>SLA</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">Sisa</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {bookings.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">Tidak ada booking.</TableCell>
              </TableRow>
            )}
            {bookings.map((b) => (
              <TableRow key={b.id} className="cursor-pointer">
                <TableCell className="whitespace-nowrap">
                  <Link href={`/admin/bookings/${b.id}`} className="font-medium hover:underline">{fmtDateTime(b.startAt, b.city.timezone)}</Link>
                  <p className="text-xs text-muted-foreground">{b.code} · {b.city.name}</p>
                </TableCell>
                <TableCell>
                  <Link href={`/admin/bookings/${b.id}`} className="hover:underline">{b.client.name}</Link>
                  <p className="text-xs text-muted-foreground">{b.client.phone}</p>
                </TableCell>
                <TableCell>
                  {b.package.service.name}
                  <p className="text-xs text-muted-foreground">{b.package.name}</p>
                </TableCell>
                <TableCell className="text-sm">{b.photographer?.name ?? <span className="text-muted-foreground">–</span>}</TableCell>
                <TableCell><StatusBadge status={b.status} /></TableCell>
                <TableCell><SlaBadge shotAt={b.shotAt} publishedAt={b.publishedAt} /></TableCell>
                <TableCell className="text-right tabular-nums">{rupiah(b.total)}</TableCell>
                <TableCell className="text-right tabular-nums">{rupiah(b.total - b.paidAmount)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </AdminPage>
  );
}
