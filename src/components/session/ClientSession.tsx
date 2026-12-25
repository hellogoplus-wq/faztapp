"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlarmClock, CheckCircle2, Loader2, Plus, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { fmtClock, fmtTime, NotifyButton, useEndAlert, useLive, type Live } from "./useLive";

const rp = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

function Card({ className, children, ...rest }: React.ComponentProps<"div">) {
  return (
    <div className={cn("rounded-3xl border bg-background p-6", className)} {...rest}>
      {children}
    </div>
  );
}

/** Panel sesi di halaman booking klien: QR check-in → timer → tambah waktu / selesai. */
export function ClientSession({ initial }: { initial: Live }) {
  const { live, setLive, phase, remainingMs } = useLive(initial.code, initial);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  useEndAlert(phase, "Sesi foto berakhir", "Mau tambah waktu atau selesai?");

  async function post(path: string, body?: object) {
    setBusy(true);
    const res = await fetch(`/api/b/${live.code}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (res?.ok && data) {
      setLive(data);
      router.refresh();
    } else toast.error(data?.error ?? "Gagal. Coba lagi.");
    setBusy(false);
  }


  if (live.status === "CONFIRMED" && phase === "waiting") {
    return live.checkinOpen ? (
      <CheckinQr code={live.code} />
    ) : (
      <Card className="flex items-start gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <QrCode className="size-5" />
        </span>
        <div>
          <p className="font-semibold">QR check-in</p>
          <p className="mt-1 text-sm text-muted-foreground">
            QR muncul di halaman ini mulai 2 jam sebelum jadwal. Tunjukkan ke fotografer saat bertemu.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Waktu sesi dihitung dari jam mulai yang kamu booking, jadi datang tepat waktu ya.</p>
        </div>
      </Card>
    );
  }

  if (live.status === "CONFIRMED" && phase === "running" && remainingMs !== null) {
    return (
      <Card data-phase="running">
        <div className="flex items-center justify-between gap-3">
          <p className="font-semibold">Sesi berjalan</p>
          <NotifyButton />
        </div>
        <p className="timer my-3 font-display text-7xl tabular-nums text-primary md:text-8xl">{fmtClock(remainingMs)}</p>
        <p className="text-sm text-muted-foreground">
          Mulai {fmtTime(live.checkedInAt!, live.timezone)} · selesai {fmtTime(live.endsAt!, live.timezone)}
          {live.extraMinutes > 0 && ` · termasuk tambahan ${live.extraMinutes} menit`}
        </p>
        {live.lateMinutes > 0 && !live.timerFromCheckin && (
          <p className="mt-2 rounded-lg bg-amber-500/10 px-3 py-2 text-sm" data-testid="client-late-note">
            Check-in terlambat {live.lateMinutes} menit dari jadwal {fmtTime(live.startAt, live.timezone)}. Sesuai Syarat Layanan, waktu sesi dihitung dari jadwal booking.
          </p>
        )}
        {live.canExtend && live.extras.length > 0 && (
          <Extras live={live} busy={busy} onPick={(id) => post("extend", { addOnId: id })} />
        )}
      </Card>
    );
  }

  if (live.status === "CONFIRMED" && phase === "ended") {
    return (
      <Card data-phase="ended" role="alert" className="border-2 border-amber-500 bg-amber-50 dark:bg-amber-950/30">
        <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
          <AlarmClock className="size-6" />
          <p className="font-display text-3xl">Waktu sesi habis</p>
        </div>
        <p className="mt-1 text-sm">Mau tambah waktu atau selesai sekarang?</p>
        {live.extras.length > 0 ? (
          <Extras live={live} busy={busy} onPick={(id) => post("extend", { addOnId: id })} />
        ) : (
          <p className="mt-3 text-xs text-muted-foreground">Tambah waktu belum tersedia online. Tanyakan ke fotografer.</p>
        )}
        <Button size="lg" className="mt-3 h-12 w-full rounded-full text-base" disabled={busy} onClick={() => post("finish")}>
          {busy ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Selesai, terima kasih!
        </Button>
      </Card>
    );
  }

  if (live.checkedOutAt) {
    return (
      <Card data-phase="done" className="flex items-start gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600">
          <CheckCircle2 className="size-5" />
        </span>
        <div className="text-sm">
          <p className="text-base font-semibold">Sesi selesai</p>
          <p className="mt-1 text-muted-foreground">
            Mulai {fmtTime(live.checkedInAt!, live.timezone)} · selesai {fmtTime(live.checkedOutAt, live.timezone)}
          </p>
          {live.galleryDeadline && (
            <p className="mt-2 font-semibold">
              Galeri siap paling lambat{" "}
              {new Date(live.galleryDeadline).toLocaleString("id-ID", { timeZone: live.timezone, weekday: "short", hour: "2-digit", minute: "2-digit" })}
            </p>
          )}
        </div>
      </Card>
    );
  }
  return null;
}

function Extras({ live, busy, onPick }: { live: Live; busy: boolean; onPick: (id: string) => void }) {
  return (
    <div className="mt-4 grid gap-2">
      {live.extras.map((x) => (
        <Button key={x.id} variant="outline" size="lg" className="h-11 w-full rounded-full" disabled={busy} onClick={() => onPick(x.id)}>
          <Plus /> Tambah {x.minutes} menit ({rp(x.price)})
        </Button>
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
    <Card className="text-center">
      <p className="font-display text-3xl">QR check-in</p>
      <p className="mt-1 text-sm text-muted-foreground">Tunjukkan ke fotografer saat bertemu. Sesi dimulai saat QR di-scan.</p>
      {err && <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p>}
      {qr && (
        <>
          <div
            className="qr mx-auto mt-5 w-[min(280px,75vw)] rounded-2xl bg-white p-3 shadow-sm ring-1 ring-black/5 [&_svg]:block [&_svg]:h-auto [&_svg]:w-full"
            data-checkin-url={qr.url}
            dangerouslySetInnerHTML={{ __html: qr.svg }}
          />
          <div className="mx-auto mt-4 h-1.5 w-40 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-all duration-500" style={{ width: `${(left / 60) * 100}%` }} />
          </div>
          <p className="mt-2 text-sm font-medium">Berganti dalam {left} detik</p>
        </>
      )}
    </Card>
  );
}
