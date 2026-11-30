import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dateKey, daysTouched, monthGrid, monthLabel, shiftMonth } from "@/lib/calendar";
import { cn } from "@/lib/utils";

export type CalEvent = {
  id: string;
  start: Date;
  end: Date;
  title: string;
  kind: "session" | "offday" | "block";
  href?: string;
  allDay?: boolean;
};

const TONE = {
  session: "bg-primary/10 text-primary",
  offday: "bg-destructive/10 text-destructive",
  block: "bg-muted text-muted-foreground line-through decoration-muted-foreground/40",
};
const DOW = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function time(d: Date, tz: string) {
  return d.toLocaleTimeString("id-ID", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
}

/** Kalender bulanan (server component). Navigasi lewat ?bulan=YYYY-MM. */
export function MonthCalendar({ ym, tz, events, hrefFor }: { ym: string; tz: string; events: CalEvent[]; hrefFor: (ym: string) => string }) {
  const grid = monthGrid(ym);
  const today = dateKey(new Date(), tz);
  const byDay = new Map<string, CalEvent[]>();
  for (const e of events) for (const k of daysTouched(e.start, e.end, tz)) byDay.set(k, [...(byDay.get(k) ?? []), e]);
  for (const list of byDay.values()) list.sort((a, b) => a.start.getTime() - b.start.getTime());
  const monthEvents = [...events].filter((e) => daysTouched(e.start, e.end, tz).some((k) => k.startsWith(ym))).sort((a, b) => a.start.getTime() - b.start.getTime());

  const chip = (e: CalEvent) => {
    const label = `${e.allDay ? "" : `${time(e.start, tz)} `}${e.title}`;
    const cls = cn("block truncate rounded px-1.5 py-0.5 text-[11px] leading-tight font-medium", TONE[e.kind]);
    return e.href ? (
      <Link key={e.id} href={e.href} className={cn(cls, "hover:opacity-80")} title={label}>{label}</Link>
    ) : (
      <span key={e.id} className={cls} title={label}>{label}</span>
    );
  };

  return (
    <div className="space-y-4" data-testid="calendar">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl capitalize">{monthLabel(ym)}</h2>
        <div className="flex gap-1">
          <Button asChild variant="outline" size="icon-lg" className="rounded-full"><Link href={hrefFor(shiftMonth(ym, -1))} aria-label="Bulan sebelumnya"><ChevronLeft /></Link></Button>
          <Button asChild variant="outline" size="lg" className="rounded-full"><Link href={hrefFor(dateKey(new Date(), tz).slice(0, 7))}>Hari ini</Link></Button>
          <Button asChild variant="outline" size="icon-lg" className="rounded-full"><Link href={hrefFor(shiftMonth(ym, 1))} aria-label="Bulan berikutnya"><ChevronRight /></Link></Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-primary" /> Sesi</span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-destructive" /> Libur kota</span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-muted-foreground/50" /> Tidak tersedia</span>
      </div>
      <div className="overflow-hidden rounded-2xl border">
        <div className="grid grid-cols-7 border-b bg-muted/40 text-center text-xs font-semibold text-muted-foreground">
          {DOW.map((d) => <div key={d} className="py-2">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {grid.map((d) => {
            const list = byDay.get(d.key) ?? [];
            const off = list.some((e) => e.kind === "offday");
            return (
              <div
                key={d.key}
                data-day={d.key}
                className={cn(
                  "min-h-16 border-r border-b p-1 last:border-r-0 md:min-h-24 [&:nth-child(7n)]:border-r-0",
                  !d.inMonth && "bg-muted/30 text-muted-foreground/50",
                  off && "bg-destructive/5",
                )}
              >
                <span className={cn("mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs", d.key === today && "bg-primary font-bold text-primary-foreground")}>{d.day}</span>
                <div className="hidden space-y-0.5 md:block">
                  {list.slice(0, 3).map(chip)}
                  {list.length > 3 && <span className="block px-1 text-[11px] text-muted-foreground">+{list.length - 3} lagi</span>}
                </div>
                <div className="flex flex-wrap gap-0.5 md:hidden">
                  {list.slice(0, 4).map((e) => (
                    <i key={e.id} className={cn("size-1.5 rounded-full", e.kind === "session" ? "bg-primary" : e.kind === "offday" ? "bg-destructive" : "bg-muted-foreground/50")} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-semibold">Agenda bulan ini</p>
        {monthEvents.length === 0 && <p className="text-sm text-muted-foreground">Kosong.</p>}
        <ul className="divide-y rounded-2xl border text-sm" data-testid="agenda">
          {monthEvents.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-4 py-2.5">
              <i className={cn("size-2.5 shrink-0 rounded-full", e.kind === "session" ? "bg-primary" : e.kind === "offday" ? "bg-destructive" : "bg-muted-foreground/50")} />
              <span className="w-40 shrink-0 text-muted-foreground">
                {e.start.toLocaleDateString("id-ID", { timeZone: tz, weekday: "short", day: "numeric", month: "short" })}
                {e.allDay ? "" : ` ${time(e.start, tz)}–${time(e.end, tz)}`}
              </span>
              {e.href ? <Link href={e.href} className="truncate hover:underline">{e.title}</Link> : <span className="truncate">{e.title}</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
