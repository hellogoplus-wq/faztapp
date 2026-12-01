"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Slots = { slots: { time: string; available: boolean; reason?: string }[]; offDay: boolean; error?: string };

/** Pilih tanggal → tampil jam yang tersedia (yang penuh dicoret). Mengisi input `date` & `time`. */
export function SlotPicker({ load, minDate, idPrefix = "sp" }: { load: (date: string) => Promise<Slots>; minDate: string; idPrefix?: string }) {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [data, setData] = useState<Slots | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!date) return;
    let stale = false;
    setBusy(true);
    load(date).then((r) => {
      if (stale) return;
      setData(r);
      setBusy(false);
      setTime((t) => (r.slots.some((s) => s.time === t && s.available) ? t : ""));
    });
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-date`}>Tanggal baru</Label>
        <Input id={`${idPrefix}-date`} name="date" type="date" min={minDate} required value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <input type="hidden" name="time" value={time} />
      {date && (
        <div className="space-y-1.5">
          <Label>Jam mulai</Label>
          {busy && !data ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Mengecek jadwal…</p>
          ) : data?.offDay ? (
            <p className="text-sm text-amber-700">Fazt libur di tanggal ini.</p>
          ) : data && data.slots.length ? (
            <div role="radiogroup" aria-label="Jam mulai baru" className={cn("grid grid-cols-4 gap-2", busy && "opacity-60")}>
              {data.slots.map((s) => (
                <button
                  key={s.time}
                  type="button"
                  role="radio"
                  aria-checked={time === s.time}
                  data-slot={s.time}
                  disabled={!s.available}
                  onClick={() => setTime(s.time)}
                  className={cn(
                    "h-9 rounded-lg border text-sm tabular-nums",
                    s.available ? "hover:border-primary" : "cursor-not-allowed bg-muted/50 text-muted-foreground/60 line-through",
                    time === s.time && "border-primary bg-primary text-primary-foreground",
                  )}
                >
                  {s.time}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{data?.error ?? "Tidak ada jam tersedia."}</p>
          )}
        </div>
      )}
    </div>
  );
}
