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
import { cn } from "@/lib/utils";

const STATUSES = Object.keys(STATUS_LABEL) as BookingStatus[];

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ status?: string; kota?: string; q?: string; cek?: string }> }) {
  const sp = await searchParams;
  const user = await requirePagePerm("bookings.view");
  const scope = cityScope(user, "bookings.view");
  const cities = await db.city.findMany({ where: scope.cityId ? { id: scope.cityId } : {}, orderBy: { name: "asc" } });

  const where: Prisma.BookingWhereInput = { ...scope };
  if (sp.status && STATUSES.includes(sp.status as BookingStatus)) where.status = sp.status as BookingStatus;
  if (sp.kota) where.city = { slug: sp.kota };
  if (sp.cek === "bukti") where.proofs = { some: { status: "PENDING" } };
  if (sp.cek === "reschedule") where.reschedules = { some: { status: "PENDING" } };
  if (sp.q) {
    where.OR = [
      { code: { contains: sp.q.toUpperCase() } },
      { client: { name: { contains: sp.q, mode: "insensitive" } } },
      { client: { phone: { contains: sp.q } } },
      { client: { email: { contains: sp.q.toLowerCase() } } },
      { photographer: { name: { contains: sp.q, mode: "insensitive" } } },
    ];
  }
  const bookings = await db.booking.findMany({
    where,
    orderBy: { startAt: "desc" },
    take: 200,
    include: {
      client: true,
      city: true,
      package: { include: { service: true } },
      photographer: true,
      _count: { select: { proofs: { where: { status: "PENDING" } }, reschedules: { where: { status: "PENDING" } } } },
    },
  });
  const [perCity, pendingProofs, pendingRs] = await Promise.all([
    db.booking.groupBy({ by: ["cityId"], where: { ...scope }, _count: { _all: true } }),
    db.booking.count({ where: { ...scope, proofs: { some: { status: "PENDING" } } } }),
    db.booking.count({ where: { ...scope, reschedules: { some: { status: "PENDING" } } } }),
  ]);
  const cityCount = Object.fromEntries(perCity.map((r) => [r.cityId, r._count._all]));
  const link = (p: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ status: sp.status, kota: sp.kota, q: sp.q, cek: sp.cek, ...p }).filter(([, v]) => v) as [string, string][]).toString();
    return `/admin/bookings${q ? `?${q}` : ""}`;
  };
  const chip = (on: boolean) => cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition-colors", on ? "border-foreground bg-foreground text-background" : "hover:bg-muted");

  return (
    <AdminPage title="Booking & Galeri" description={`${bookings.length} booking${bookings.length === 200 ? " (200 terbaru)" : ""}`}>
      <div className="flex flex-wrap gap-2" data-testid="city-tabs">
        <Link href={link({ kota: undefined })} className={chip(!sp.kota)}>
          Semua kota <span className="opacity-60">{perCity.reduce((a, r) => a + r._count._all, 0)}</span>
        </Link>
        {cities.map((c) => (
          <Link key={c.id} href={link({ kota: c.slug })} className={chip(sp.kota === c.slug)}>
            {c.name} <span className="opacity-60">{cityCount[c.id] ?? 0}</span>
          </Link>
        ))}
      </div>
      {(pendingProofs > 0 || pendingRs > 0 || sp.cek) && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Perlu dicek:</span>
          <Link href={link({ cek: sp.cek === "bukti" ? undefined : "bukti" })} className={cn(chip(sp.cek === "bukti"), pendingProofs && sp.cek !== "bukti" && "border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-300")}>
            Bukti bayar <span className="opacity-70">{pendingProofs}</span>
          </Link>
          <Link href={link({ cek: sp.cek === "reschedule" ? undefined : "reschedule" })} className={cn(chip(sp.cek === "reschedule"), pendingRs && sp.cek !== "reschedule" && "border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-300")}>
            Reschedule <span className="opacity-70">{pendingRs}</span>
          </Link>
        </div>
      )}
      <form className="flex flex-wrap gap-2">
        {sp.kota && <input type="hidden" name="kota" value={sp.kota} />}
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
                <TableCell>
                  <div className="flex flex-col items-start gap-1">
                    <StatusBadge status={b.status} />
                    {b._count.proofs > 0 && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">Bukti bayar baru</span>}
                    {b._count.reschedules > 0 && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">Minta reschedule</span>}
                  </div>
                </TableCell>
                <TableCell><SlaBadge shotAt={b.shotAt} publishedAt={b.publishedAt} days={b.city.deliveryDays} /></TableCell>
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
