"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionForm } from "@/components/action-form";
import type { FormState } from "@/lib/form";

/** Form blok waktu: seharian (bisa beberapa hari) atau jam tertentu. */
export function BlockForm({
  action,
  hidden,
  submitLabel,
  reasonPlaceholder,
}: {
  action: (prev: FormState, f: FormData) => Promise<FormState>;
  hidden: Record<string, string>;
  submitLabel: string;
  reasonPlaceholder: string;
}) {
  const [allDay, setAllDay] = useState(true);
  return (
    <ActionForm action={action} submitLabel={submitLabel} submitSize="default">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="flex gap-2 text-sm">
        {[true, false].map((v) => (
          <button
            key={String(v)}
            type="button"
            onClick={() => setAllDay(v)}
            className={`rounded-full border px-3 py-1 font-medium ${allDay === v ? "border-foreground bg-foreground text-background" : ""}`}
          >
            {v ? "Seharian" : "Jam tertentu"}
          </button>
        ))}
      </div>
      <input type="hidden" name="allDay" value={allDay ? "1" : "0"} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="blk-date">{allDay ? "Dari tanggal" : "Tanggal"}</Label>
          <Input id="blk-date" name="date" type="date" required />
        </div>
        {allDay ? (
          <div className="space-y-1.5">
            <Label htmlFor="blk-until">Sampai tanggal (opsional)</Label>
            <Input id="blk-until" name="untilDate" type="date" />
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="blk-start">Mulai</Label>
              <Input id="blk-start" name="start" type="time" step={900} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="blk-end">Selesai</Label>
              <Input id="blk-end" name="end" type="time" step={900} required />
            </div>
          </>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="blk-reason">Keterangan</Label>
        <Input id="blk-reason" name="reason" placeholder={reasonPlaceholder} />
      </div>
    </ActionForm>
  );
}
