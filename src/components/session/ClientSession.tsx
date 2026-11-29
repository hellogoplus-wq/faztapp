"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { fmtClock, fmtTime, NotifyButton, useEndAlert, useLive, type Live } from "./useLive";

const rp = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

/** Panel sesi di halaman booking klien: QR check-in → timer → tambah waktu / selesai. */
export function ClientSession({ initial }: { initial: Live }) {
  const { live, setLive, phase, remainingMs } = useLive(initial.code, initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  useEndAlert(phase, "Sesi foto berakhir", "Mau tambah waktu atau selesai?");

  async function post(path: string, body?: object) {
    setBusy(true);
    setErr(null);
    const res = await fetch(`/api/b/${live.code}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (res?.ok && data) {
      setLive(data);
      router.refresh();
    }
    else setErr(data?.error ?? "Gagal. Coba lagi.");
    setBusy(false);
  }

  if (live.status === "CONFIRMED" && phase === "waiting") {
    return live.checkinOpen ? (
      <CheckinQr code={live.code} />
    ) : (
      <div className="card">
        <h3>Check-in</h3>
        <p className="muted" style={{ margin: 0 }}>
          QR check-in muncul di halaman ini mulai 2 jam sebelum jadwal. Tunjukkan ke fotografer saat bertemu.
        </p>
      </div>
    );
  }

  if (live.status === "CONFIRMED" && phase === "running" && remainingMs !== null) {
    return (
      <div className="card session-card" data-phase="running">
        <div className="row spread">
          <h3 style={{ margin: 0 }}>Sesi berjalan</h3>
          <NotifyButton />
        </div>
        <div className="timer">{fmtClock(remainingMs)}</div>
        <p className="muted" style={{ margin: 0 }}>
          Mulai {fmtTime(live.checkedInAt!, live.timezone)} · selesai {fmtTime(live.endsAt!, live.timezone)}
          {live.extraMinutes > 0 && ` · termasuk tambahan ${live.extraMinutes} menit`}
        </p>
        {live.canExtend && live.extras.length > 0 && (
          <Extras live={live} busy={busy} onPick={(id) => post("extend", { addOnId: id })} />
        )}
        {err && <div className="alert error" style={{ marginTop: 12 }}>{err}</div>}
      </div>
    );
  }

  if (live.status === "CONFIRMED" && phase === "ended") {
    return (
      <div className="card session-card ended" data-phase="ended" role="alert">
        <h3>⏰ Waktu sesi habis</h3>
        <p>Mau tambah waktu atau selesai sekarang?</p>
        {live.extras.length > 0 ? (
          <Extras live={live} busy={busy} onPick={(id) => post("extend", { addOnId: id })} />
        ) : (
          <p className="muted" style={{ fontSize: 13 }}>Tambah waktu belum tersedia online. Tanyakan ke fotografer.</p>
        )}
        <button className="btn" style={{ width: "100%", marginTop: 8 }} disabled={busy} onClick={() => post("finish")}>
          ✓ Selesai, terima kasih!
        </button>
        {err && <div className="alert error" style={{ marginTop: 12 }}>{err}</div>}
      </div>
    );
  }

  if (live.checkedOutAt) {
    return (
      <div className="card" data-phase="done">
        <h3>Sesi selesai ✓</h3>
        <p style={{ margin: 0 }}>
          Mulai {fmtTime(live.checkedInAt!, live.timezone)} · selesai {fmtTime(live.checkedOutAt, live.timezone)}
          {live.galleryDeadline && (
            <>
              <br />
              <strong>Galeri siap paling lambat {new Date(live.galleryDeadline).toLocaleString("id-ID", { timeZone: live.timezone, weekday: "short", hour: "2-digit", minute: "2-digit" })}</strong>
            </>
          )}
        </p>
      </div>
    );
  }
  return null;
}

function Extras({ live, busy, onPick }: { live: Live; busy: boolean; onPick: (id: string) => void }) {
  return (
    <div className="stack" style={{ marginTop: 12 }}>
      {live.extras.map((x) => (
        <button key={x.id} className="btn ghost" style={{ width: "100%" }} disabled={busy} onClick={() => onPick(x.id)}>
          + Tambah {x.minutes} menit ({rp(x.price)})
        </button>
      ))}
    </div>
  );
}

/** QR check-in, diperbarui tiap 60 detik. */
function CheckinQr({ code }: { code: string }) {
  const [qr, setQr] = useState<{ svg: string; url: string; expiresAt: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [left, setLeft] = useState(60);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let alive = true;
    const load = async () => {
      const res = await fetch(`/api/b/${code}/qr`, { cache: "no-store" }).catch(() => null);
      const data = await res?.json().catch(() => null);
      if (!alive) return;
      if (res?.ok && data) {
        setQr(data);
        setErr(null);
        timer = setTimeout(load, Math.max(1000, new Date(data.expiresAt).getTime() - Date.now() - 2000));
      } else {
        setErr(data?.error ?? "QR gagal dimuat");
        timer = setTimeout(load, 10_000);
      }
    };
    load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [code]);

  useEffect(() => {
    const t = setInterval(() => {
      if (qr) setLeft(Math.max(0, Math.round((new Date(qr.expiresAt).getTime() - Date.now()) / 1000)));
    }, 500);
    return () => clearInterval(t);
  }, [qr]);

  return (
    <div className="card" style={{ textAlign: "center" }}>
      <h3>QR check-in</h3>
      <p className="muted">Tunjukkan ke fotografer saat bertemu. Sesi dimulai saat QR di-scan.</p>
      {err && <div className="alert error">{err}</div>}
      {qr && (
        <>
          <div className="qr" data-checkin-url={qr.url} dangerouslySetInnerHTML={{ __html: qr.svg }} />
          <p style={{ margin: "8px 0 0", fontWeight: 600 }}>Berganti dalam {left} detik</p>
        </>
      )}
    </div>
  );
}
