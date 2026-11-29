"use client";

import { useFormStatus } from "react-dom";
import { fmtClock, fmtTime, NotifyButton, useEndAlert, useLive, type Live } from "./useLive";

function FinishBtn({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn" style={{ width: "100%" }} disabled={pending}>
      {pending ? "Menyimpan…" : label}
    </button>
  );
}

/** Layar fotografer selama sesi: timer, status pilihan klien, tombol akhiri sesi. */
export function StaffSession({
  initial,
  clientName,
  finishAction,
}: {
  initial: Live;
  clientName: string;
  finishAction: () => Promise<void>;
}) {
  const { live, phase, remainingMs } = useLive(initial.code, initial, 4000);
  useEndAlert(phase, "Sesi berakhir", `Waktu sesi ${clientName} habis. Klien memilih tambah waktu atau selesai.`);

  if (phase === "done" || live.status !== "CONFIRMED") {
    return (
      <div className="card" data-phase="done">
        <h3>Sesi selesai ✓</h3>
        <p style={{ margin: 0 }}>
          {live.checkedInAt && <>Mulai {fmtTime(live.checkedInAt, live.timezone)} · </>}
          {live.checkedOutAt && <>selesai {fmtTime(live.checkedOutAt, live.timezone)} ({live.checkoutBy === "CLIENT" ? "dikonfirmasi klien" : "diakhiri fotografer"})</>}
          <br />
          Jam SLA 24 jam berjalan. Upload foto di halaman booking.
        </p>
      </div>
    );
  }

  return (
    <div className={`card session-card ${phase === "ended" ? "ended" : ""}`} data-phase={phase} role={phase === "ended" ? "alert" : undefined}>
      <div className="row spread">
        <h3 style={{ margin: 0 }}>{phase === "ended" ? "⏰ Waktu habis" : "Sesi berjalan"}</h3>
        <NotifyButton />
      </div>
      <div className="timer">{remainingMs === null ? "--:--" : (remainingMs < 0 ? "+" : "") + fmtClock(remainingMs)}</div>
      <p className="muted">
        Check-in {fmtTime(live.checkedInAt!, live.timezone)} · jadwal selesai {fmtTime(live.endsAt!, live.timezone)}
        {live.extraMinutes > 0 && ` · tambahan ${live.extraMinutes} menit`}
      </p>
      {phase === "ended" && (
        <div className="alert info">Menunggu klien memilih <strong>tambah waktu</strong> atau <strong>selesai</strong> di HP-nya.</div>
      )}
      <form
        action={finishAction}
        onSubmit={(e) => {
          if (!window.confirm("Akhiri sesi sekarang? Jam SLA 24 jam mulai berjalan.")) e.preventDefault();
        }}
      >
        <FinishBtn label={phase === "ended" ? "Akhiri sesi (klien setuju selesai)" : "Akhiri sesi lebih awal"} />
      </form>
    </div>
  );
}
