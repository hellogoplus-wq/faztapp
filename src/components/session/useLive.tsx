"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveState } from "@/lib/session";

export type Live = NonNullable<LiveState>;

/** Ambil status sesi berkala + jam lokal yang disinkronkan dengan jam server. */
export function useLive(code: string, initial: Live, intervalMs = 5000) {
  const [live, setLive] = useState<Live>(initial);
  // Render pertama memakai jam server (sama di server & browser) agar tidak terjadi hydration mismatch.
  const [now, setNow] = useState(() => new Date(initial.now).getTime());
  const skew = useRef(new Date(initial.now).getTime() - Date.now());

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/b/${code}/live`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const s: Live = await res.json();
      skew.current = new Date(s.now).getTime() - Date.now();
      setLive(s);
    }
  }, [code]);

  useEffect(() => {
    const active = live.status === "CONFIRMED";
    if (!active) return;
    const t = setInterval(refresh, intervalMs);
    const onVis = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [live.status, refresh, intervalMs]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const serverNow = now + skew.current;
  const endsMs = live.endsAt ? new Date(live.endsAt).getTime() : null;
  // Fase dihitung ulang tiap detik agar notifikasi muncul tepat waktu tanpa menunggu polling.
  const phase =
    live.phase === "running" && endsMs !== null && serverNow >= endsMs ? ("ended" as const) : live.phase;
  return { live, setLive, refresh, phase, remainingMs: endsMs === null ? null : endsMs - serverNow };
}

export function fmtClock(ms: number) {
  const s = Math.max(0, Math.floor(Math.abs(ms) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function fmtTime(iso: string, tz: string) {
  return new Date(iso).toLocaleTimeString("id-ID", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
}

/** Bunyi + getar + notifikasi sistem sekali saat sesi berakhir. */
export function useEndAlert(phase: string, title: string, body: string) {
  const fired = useRef(phase === "ended");
  useEffect(() => {
    if (phase !== "ended" || fired.current) return;
    fired.current = true;
    try {
      navigator.vibrate?.([300, 150, 300, 150, 300]);
    } catch {}
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      [0, 0.35, 0.7].forEach((t) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = 880;
        g.gain.setValueAtTime(0.2, ctx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.3);
        o.connect(g).connect(ctx.destination);
        o.start(ctx.currentTime + t);
        o.stop(ctx.currentTime + t + 0.3);
      });
    } catch {}
    try {
      if ("Notification" in window && Notification.permission === "granted") new Notification(title, { body, icon: "/icon.png" });
    } catch {}
  }, [phase, title, body]);
}

export function NotifyButton() {
  const [perm, setPerm] = useState<string>("unsupported");
  useEffect(() => {
    if ("Notification" in window) setPerm(Notification.permission);
  }, []);
  if (perm !== "default") return null;
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium hover:bg-muted"
      onClick={async () => setPerm(await Notification.requestPermission())}
    >
      🔔 Aktifkan notifikasi
    </button>
  );
}
