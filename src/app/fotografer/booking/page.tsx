import Link from "next/link";
import type { BookingStatus, Prisma } from "@prisma/client";
import { CalendarDays, ChevronRight, FolderArchive, Images, MapPin, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { SlaBadge } from "@/components/SlaBadge";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { STATUS_LABEL } from "@/lib/status";
import { fmtDateTime } from "@/lib/util";
import { cn } from "@/lib/utils";

export const metadata = { title: "Booking & Galeri" };

const TABS: { key: string; label: string; status?: BookingStatus[] }[] = [
  { key: "mendatang", label: "Mendatang", status: ["PENDING_DP", "CONFIRMED"] },
  { key: "upload", label: "Perlu upload", status: ["SHOT"] },
  { key: "terbit", label: "Galeri terbit", status: ["PUBLISHED", "COMPLETED"] },
  { key: "semua", label: "Semua" },
];

export default async function PhotographerBookings({ searchParams }: { searchParams: Promise<{ tab?: string; kota?: string; q?: string }> }) {
  const sp = await searchParams;
  const me = await requirePagePerm("gallery.manage");
  const tab = TABS.find((t) => t.key === sp.tab) ?? TABS[0];
  const base: Prisma.BookingWhereInput = { photographerId: me.id, status: { not: "CANCELLED" } };
  const cities = await db.city.findMany({ where: { bookings: { some: base } }, orderBy: { name: "asc" }, select: { slug: true, name: true } });
  const where: Prisma.BookingWhereInput = {
    ...base,
    ...(tab.status ? { status: { in: tab.status } } : {}),
    ...(sp.kota ? { city: { slug: sp.kota } } : {}),
    ...(sp.q
      ? { OR: [{ code: { contains: sp.q.trim().toUpperCase() } }, { client: { name: { contains: sp.q.trim(), mode: "insensitive" } } }] }
      : {}),
  };
  const [bookings, counts] = await Promise.all([
    db.booking.findMany({
      where,
      orderBy: { startAt: tab.key === "mendatang" ? "asc" : "desc" },
      take: 100,
      include: {
        client: true,
        city: true,
        package: { include: { service: true } },
        gallery: { select: { _count: { select: { photos: true } } } },
        _count: { select: { rawFiles: true } },
      },
    }),
    Promise.all(TABS.map((t) => db.booking.count({ where: { ...base, ...(t.status ? { status: { in: t.status } } : {}), ...(sp.kota ? { city: { slug: sp.kota } } : {}) } }))),
  ]);
  const q = (p: { tab?: string; kota?: string }) => {
    const s = new URLSearchParams(Object.entries({ tab: tab.key, kota: sp.kota, ...p }).filter(([, v]) => v) as [string, string][]).toString();
    return `/fotografer/booking${s ? `?${s}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl">Booking & Galeri</h1>
        <p className="text-sm text-muted-foreground">Sesi yang ditugaskan ke kamu: upload file mentah / link, upload hasil edit.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map((t, i) => (
          <Link key={t.key} href={q({ tab: t.key })} className={cn("rounded-full border px-4 py-1.5 text-sm font-medium", t.key === tab.key ? "border-foreground bg-foreground text-background" : "bg-background hover:bg-muted")}>
            {t.label} <span className="opacity-60">{counts[i]}</span>
          </Link>
        ))}
      </div>
      <form className="relative max-w-sm">
        <input type="hidden" name="tab" value={tab.key} />
        {sp.kota && <input type="hidden" name="kota" value={sp.kota} />}
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input name="q" defaultValue={sp.q} placeholder="Cari nama klien / kode booking" className="h-10 rounded-full bg-background pl-9" />
      </form>
      {cities.length > 1 && (
        <div className="flex flex-wrap gap-2" data-testid="fg-cities">
          <Link href={q({ kota: "" })} className={cn("rounded-full px-3 py-1 text-xs font-medium", !sp.kota ? "bg-primary text-primary-foreground" : "bg-muted")}>Semua kota</Link>
          {cities.map((c) => (
            <Link key={c.slug} href={q({ kota: c.slug })} className={cn("rounded-full px-3 py-1 text-xs font-medium", sp.kota === c.slug ? "bg-primary text-primary-foreground" : "bg-muted")}>{c.name}</Link>
          ))}
        </div>
      )}
      <div className="space-y-3">
        {bookings.length === 0 && <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">Tidak ada booking di sini.</p>}
        {bookings.map((b) => (
          <Link key={b.id} href={`/fotografer/sesi/${b.id}`} data-testid="fg-booking" className="flex items-center gap-4 rounded-2xl border bg-background p-4 transition-colors hover:border-primary/40">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{b.client.name}</p>
              <p className="text-sm text-muted-foreground">{b.package.service.name} · {b.package.name} · {b.city.name}</p>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1"><CalendarDays className="size-3.5" /> {fmtDateTime(b.startAt, b.city.timezone)}</span>
                <span className="flex items-center gap-1"><MapPin className="size-3.5" /> {b.location}</span>
                <span className="flex items-center gap-1"><Images className="size-3.5" /> {b.gallery?._count.photos ?? 0} foto</span>
                <span className="flex items-center gap-1"><FolderArchive className="size-3.5" /> {b.rawLink ? "link mentah ✓" : `${b._count.rawFiles} file mentah`}</span>
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              {b.status === "SHOT" ? <SlaBadge shotAt={b.shotAt} publishedAt={b.publishedAt} days={b.city.deliveryDays} /> : <Badge variant="secondary">{STATUS_LABEL[b.status]}</Badge>}
              <ChevronRight className="size-4 text-muted-foreground" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
