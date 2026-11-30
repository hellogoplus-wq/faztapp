import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AdminPage, Panel } from "@/components/admin/page";
import { MonthCalendar, type CalEvent } from "@/components/calendar/month-calendar";
import { BlockForm } from "@/components/calendar/block-form";
import { BlockList } from "@/components/calendar/block-list";
import { db } from "@/lib/db";
import { cityScope, requirePagePerm, userCan } from "@/lib/auth";
import { currentMonth, validMonth } from "@/lib/calendar";
import { localToUtc } from "@/lib/util";
import { addCityBlock } from "../../actions";

export default async function AdminCalendar({ searchParams }: { searchParams: Promise<{ bulan?: string; kota?: string }> }) {
  const sp = await searchParams;
  const me = await requirePagePerm("bookings.view");
  const scope = cityScope(me, "bookings.view");
  const cities = await db.city.findMany({ where: scope.cityId ? { id: scope.cityId } : {}, orderBy: { name: "asc" } });
  const city = cities.find((c) => c.slug === sp.kota) ?? cities[0];
  if (!city) return <AdminPage title="Kalender"><p>Belum ada kota.</p></AdminPage>;
  const ym = validMonth(sp.bulan) ? sp.bulan : currentMonth(city.timezone);
  const from = localToUtc(`${ym}-01`, "00:00", city.timezone);
  from.setUTCDate(from.getUTCDate() - 7);
  const to = new Date(from.getTime() + 50 * 86_400_000);

  const [bookings, cityBlocks, userBlocks] = await Promise.all([
    db.booking.findMany({
      where: { cityId: city.id, status: { not: "CANCELLED" }, startAt: { lt: to }, endAt: { gt: from } },
      include: { client: true, photographer: true },
    }),
    db.timeBlock.findMany({ where: { cityId: city.id, userId: null, endAt: { gt: from }, startAt: { lt: to } }, orderBy: { startAt: "asc" } }),
    db.timeBlock.findMany({
      where: {
        userId: { not: null },
        endAt: { gt: from },
        startAt: { lt: to },
        user: { roles: { some: { OR: [{ cityId: null }, { cityId: city.id }], role: { permissions: { has: "gallery.manage" } } } } },
      },
      include: { user: true },
    }),
  ]);
  const isAllDay = (s: Date, e: Date) => (e.getTime() - s.getTime()) % 86_400_000 === 0 && s.toLocaleTimeString("en-GB", { timeZone: city.timezone }).startsWith("00:00");
  const events: CalEvent[] = [
    ...bookings.map((b) => ({ id: b.id, start: b.startAt, end: b.endAt, kind: "session" as const, href: `/admin/bookings/${b.id}`, title: `${b.client.name}${b.photographer ? ` · ${b.photographer.name}` : ""}` })),
    ...cityBlocks.map((b) => ({ id: b.id, start: b.startAt, end: b.endAt, kind: "offday" as const, allDay: isAllDay(b.startAt, b.endAt), title: b.reason ?? "Libur" })),
    ...userBlocks.map((b) => ({ id: b.id, start: b.startAt, end: b.endAt, kind: "block" as const, allDay: isAllDay(b.startAt, b.endAt), title: `${b.user!.name}: ${b.reason ?? "tidak tersedia"}` })),
  ];
  const upcoming = await db.timeBlock.findMany({ where: { cityId: city.id, userId: null, endAt: { gt: new Date() } }, orderBy: { startAt: "asc" }, take: 30 });
  const canManage = userCan(me, "schedule.manage", city.id);

  return (
    <AdminPage
      title="Kalender"
      description={`Semua sesi, hari libur, dan jam tidak tersedia fotografer di ${city.name}.`}
      actions={
        cities.length > 1 &&
        cities.map((c) => (
          <Button key={c.id} asChild size="sm" variant={c.id === city.id ? "default" : "outline"} className="rounded-full">
            <Link href={`/admin/kalender?kota=${c.slug}&bulan=${ym}`}>{c.name}</Link>
          </Button>
        ))
      }
    >
      <MonthCalendar ym={ym} tz={city.timezone} events={events} hrefFor={(m) => `/admin/kalender?kota=${city.slug}&bulan=${m}`} />
      {canManage && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Atur hari libur / jam tutup" description="Booking baru di rentang ini ditolak otomatis.">
            <BlockForm action={addCityBlock} hidden={{ cityId: city.id }} submitLabel="Simpan libur" reasonPlaceholder="mis. Libur Natal" />
          </Panel>
          <Panel title="Libur mendatang">
            <BlockList blocks={upcoming} tz={city.timezone} canDelete={() => true} />
          </Panel>
        </div>
      )}
    </AdminPage>
  );
}
