import { MonthCalendar, type CalEvent } from "@/components/calendar/month-calendar";
import { BlockForm } from "@/components/calendar/block-form";
import { BlockList } from "@/components/calendar/block-list";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { currentMonth, validMonth } from "@/lib/calendar";
import { localToUtc } from "@/lib/util";
import { addMyBlock } from "@/app/admin/actions";

export const metadata = { title: "Kalender" };

export default async function PhotographerCalendar({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const sp = await searchParams;
  const me = await requirePagePerm("gallery.manage");
  // Zona waktu: kota pertama yang dipegang fotografer (fallback WITA).
  const firstCityId = me.grants.find((g) => g.cityId)?.cityId;
  const tz = (firstCityId && (await db.city.findUnique({ where: { id: firstCityId } }))?.timezone) || "Asia/Makassar";
  const ym = validMonth(sp.bulan) ? sp.bulan : currentMonth(tz);
  const from = localToUtc(`${ym}-01`, "00:00", tz);
  from.setUTCDate(from.getUTCDate() - 7);
  const to = new Date(from.getTime() + 50 * 86_400_000);

  const [sessions, blocks, cityOff, upcoming] = await Promise.all([
    db.booking.findMany({
      where: { photographerId: me.id, status: { not: "CANCELLED" }, startAt: { lt: to }, endAt: { gt: from } },
      include: { client: true },
    }),
    db.timeBlock.findMany({ where: { userId: me.id, endAt: { gt: from }, startAt: { lt: to } } }),
    db.timeBlock.findMany({
      where: { userId: null, endAt: { gt: from }, startAt: { lt: to }, ...(me.grants.some((g) => g.cityId === null) ? {} : { cityId: { in: me.grants.map((g) => g.cityId!).filter(Boolean) } }) },
      include: { city: true },
    }),
    db.timeBlock.findMany({ where: { userId: me.id, endAt: { gt: new Date() } }, orderBy: { startAt: "asc" }, take: 30 }),
  ]);
  const allDay = (s: Date, e: Date) => (e.getTime() - s.getTime()) % 86_400_000 === 0 && s.toLocaleTimeString("en-GB", { timeZone: tz }).startsWith("00:00");
  const events: CalEvent[] = [
    ...sessions.map((b) => ({ id: b.id, start: b.startAt, end: b.endAt, kind: "session" as const, href: `/fotografer/sesi/${b.id}`, title: b.client.name })),
    ...blocks.map((b) => ({ id: b.id, start: b.startAt, end: b.endAt, kind: "block" as const, allDay: allDay(b.startAt, b.endAt), title: b.reason ?? "Tidak tersedia" })),
    ...cityOff.map((b) => ({ id: b.id, start: b.startAt, end: b.endAt, kind: "offday" as const, allDay: allDay(b.startAt, b.endAt), title: `${b.reason ?? "Libur"} (${b.city?.name})` })),
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-4xl">Kalender</h1>
        <p className="text-sm text-muted-foreground">Sesi kamu dan jam yang kamu tandai tidak tersedia. Kamu tidak akan ditugaskan di jam itu.</p>
      </div>
      <MonthCalendar ym={ym} tz={tz} events={events} hrefFor={(m) => `/fotografer/kalender?bulan=${m}`} />
      <section className="space-y-3 rounded-3xl border bg-background p-5">
        <h2 className="text-2xl">Blok jam tidak tersedia</h2>
        <BlockForm action={addMyBlock} hidden={{ tz }} submitLabel="Simpan" reasonPlaceholder="mis. Acara keluarga" />
      </section>
      <section className="space-y-3">
        <h2 className="text-2xl">Blok mendatang</h2>
        <BlockList blocks={upcoming} tz={tz} canDelete={() => true} />
      </section>
    </div>
  );
}
