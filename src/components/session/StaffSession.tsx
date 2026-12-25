"use client";

import { useFormStatus } from "react-dom";
import { AlarmClock, CheckCircle2, Loader2, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { fmtClock, fmtTime, NotifyButton, useEndAlert, useLive, type Live } from "./useLive";

function FinishBtn({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button size="lg" variant="outline" className="h-12 w-full rounded-full text-base" disabled={pending}>
      {pending ? <Loader2 className="animate-spin" /> : <Square />}
      {pending ? "Menyimpan…" : label}
    </Button>
  );
}

/** Layar fotografer selama sesi: timer, status pilihan klien, tombol akhiri sesi. */
export function StaffSession({
  initial,
  clientName,
  finishAction,
  lateAction,
}: {
  initial: Live;
  clientName: string;
  finishAction: () => Promise<void>;
  lateAction?: () => Promise<void>;
}) {
  const { live, phase, remainingMs } = useLive(initial.code, initial, 4000);
  useEndAlert(phase, "Sesi berakhir", `Waktu sesi ${clientName} habis. Klien memilih tambah waktu atau selesai.`);

  if (phase === "done" || live.status !== "CONFIRMED") {
    return (
      <div className="flex items-start gap-4 rounded-3xl border p-6" data-phase="done">
        <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-emerald-600" />
        <div className="text-sm">
          <p className="text-base font-semibold">Sesi selesai</p>
          <p className="mt-1 text-muted-foreground">
            {live.checkedInAt && <>Mulai {fmtTime(live.checkedInAt, live.timezone)} · </>}
            {live.checkedOutAt && (
              <>
                selesai {fmtTime(live.checkedOutAt, live.timezone)} ({live.checkoutBy === "CLIENT" ? "dikonfirmasi klien" : "diakhiri fotografer"})
              </>
            )}
          </p>
          <p className="mt-1">Jam SLA 24 jam berjalan. Upload foto di bawah.</p>
        </div>
      </div>
    );
  }

  const ended = phase === "ended";
  return (
    <div
      className={cn("rounded-3xl border p-6", ended && "border-2 border-amber-500 bg-amber-50 dark:bg-amber-950/30")}
      data-phase={phase}
      role={ended ? "alert" : undefined}
    >
      <div className="flex items-center justify-between gap-3">
        <p className={cn("flex items-center gap-2 font-semibold", ended && "text-amber-700 dark:text-amber-400")}>
          {ended && <AlarmClock className="size-5" />} {ended ? "Waktu habis" : "Sesi berjalan"}
        </p>
        <NotifyButton />
      </div>
      <p className={cn("timer my-3 font-display text-7xl tabular-nums md:text-8xl", ended ? "text-amber-600" : "text-primary")}>
        {remainingMs === null ? "--:--" : (remainingMs < 0 ? "+" : "") + fmtClock(remainingMs)}
      </p>
      <p className="text-sm text-muted-foreground">
        Check-in {fmtTime(live.checkedInAt!, live.timezone)} · jadwal selesai {fmtTime(live.endsAt!, live.timezone)}
        {live.extraMinutes > 0 && ` · tambahan ${live.extraMinutes} menit`}
      </p>
      {live.lateMinutes > 0 && (
        <div className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm" data-testid="late-note">
          {live.timerFromCheckin ? (
            <p>Terlambat {live.lateMinutes} menit karena fotografer: waktu dihitung sejak check-in (klien dapat durasi penuh).</p>
          ) : (
            <>
              <p>
                Klien terlambat <b>{live.lateMinutes} menit</b>. Sesuai S&K, waktu tetap dihitung dari jadwal {fmtTime(live.startAt, live.timezone)}.
              </p>
              {lateAction && (
                <form
                  action={lateAction}
                  className="mt-1"
                  onSubmit={(e) => {
                    if (!window.confirm("Keterlambatan karena fotografer? Waktu sesi akan dihitung dari check-in sehingga klien mendapat durasi penuh.")) e.preventDefault();
                  }}
                >
                  <button className="text-xs font-medium text-primary underline-offset-2 hover:underline" data-testid="photographer-late">
                    Terlambat karena fotografer? Hitung dari check-in
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      )}
      {ended && (
        <p className="mt-4 rounded-lg bg-amber-500/10 px-3 py-2 text-sm">
          Menunggu klien memilih <strong>tambah waktu</strong> atau <strong>selesai</strong> di HP-nya.
        </p>
      )}
      <form
        action={finishAction}
        className="mt-5"
        onSubmit={(e) => {
          if (!window.confirm("Akhiri sesi sekarang? Jam SLA 24 jam mulai berjalan.")) e.preventDefault();
        }}
      >
        <FinishBtn label={ended ? "Akhiri sesi (klien setuju selesai)" : "Akhiri sesi lebih awal"} />
      </form>
    </div>
  );
}
