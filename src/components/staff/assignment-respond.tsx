"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Textarea } from "@/components/ui/textarea";
import { respondSession } from "@/app/fotografer/actions";

/** Tombol terima / tolak sesi untuk fotografer. */
export function AssignmentRespond({ bookingId, compact }: { bookingId: string; compact?: boolean }) {
  const [declining, setDeclining] = useState(false);
  return (
    <div className="space-y-2" data-testid="assignment-respond">
      {!declining ? (
        <div className="flex flex-wrap gap-2">
          <ActionForm action={respondSession} submitLabel={<><Check /> Terima sesi</>} submitSize={compact ? "default" : "lg"} submitClassName="rounded-full" className="gap-0">
            <input type="hidden" name="bookingId" value={bookingId} />
            <input type="hidden" name="decision" value="accept" />
          </ActionForm>
          <button type="button" onClick={() => setDeclining(true)} className="inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-sm font-medium text-destructive hover:bg-destructive/5">
            <X className="size-4" /> Tolak
          </button>
        </div>
      ) : (
        <ActionForm
          action={respondSession}
          submitLabel="Tolak sesi"
          submitVariant="destructive"
          submitSize="default"
          submitClassName="rounded-full"
          confirmText="Tolak sesi ini? Sesi akan dialihkan ke fotografer lain."
          className="gap-2"
          footer={<button type="button" onClick={() => setDeclining(false)} className="text-sm text-muted-foreground hover:underline">Batal</button>}
        >
          <input type="hidden" name="bookingId" value={bookingId} />
          <input type="hidden" name="decision" value="decline" />
          <Textarea name="reason" rows={2} placeholder="Alasan (opsional), mis. ada acara keluarga" aria-label="Alasan menolak" />
        </ActionForm>
      )}
    </div>
  );
}
