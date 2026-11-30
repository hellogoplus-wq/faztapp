"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import { CameraOff, Loader2, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Ambil path check-in dari isi QR (URL lengkap atau hanya token). */
function checkinPath(text: string): string | null {
  const t = text.trim();
  try {
    const u = new URL(t, window.location.origin);
    const m = /\/checkin\/([A-Za-z0-9_\-.]+)$/.exec(u.pathname);
    if (m) return `/checkin/${m[1]}`;
  } catch {}
  return /^[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+$/.test(t) ? `/checkin/${t}` : null;
}

export function Scanner() {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const router = useRouter();
  const [state, setState] = useState<"starting" | "scanning" | "found" | "denied" | "unsupported">("starting");
  const [manual, setManual] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setState("unsupported");
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      } catch {
        return setState("denied");
      }
      const v = video.current!;
      v.srcObject = stream;
      v.setAttribute("playsinline", "true");
      await v.play().catch(() => {});
      setState("scanning");
      const ctx = canvas.current!.getContext("2d", { willReadFrequently: true })!;
      const tick = () => {
        if (stopped) return;
        if (v.readyState === v.HAVE_ENOUGH_DATA) {
          const w = 480;
          const h = Math.round((v.videoHeight / v.videoWidth) * w) || 480;
          canvas.current!.width = w;
          canvas.current!.height = h;
          ctx.drawImage(v, 0, 0, w, h);
          const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
          const path = code ? checkinPath(code.data) : null;
          if (path) {
            setState("found");
            navigator.vibrate?.(80);
            router.push(path);
            return;
          }
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    start();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [router]);

  return (
    <div className="space-y-5">
      <div className="relative aspect-square overflow-hidden rounded-3xl bg-black">
        <video ref={video} muted playsInline className="size-full object-cover" />
        <canvas ref={canvas} className="hidden" />
        {state === "scanning" && (
          <div className="pointer-events-none absolute inset-10 rounded-3xl border-4 border-white/80 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]">
            <ScanLine className="absolute top-1/2 left-1/2 size-10 -translate-x-1/2 -translate-y-1/2 animate-pulse text-white/80" />
          </div>
        )}
        {(state === "starting" || state === "found") && (
          <div className="absolute inset-0 grid place-items-center text-white">
            <Loader2 className="size-8 animate-spin" />
          </div>
        )}
        {(state === "denied" || state === "unsupported") && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white">
            <div>
              <CameraOff className="mx-auto mb-2 size-8" />
              {state === "denied"
                ? "Izin kamera ditolak. Izinkan kamera untuk situs ini di pengaturan browser, atau masukkan link di bawah."
                : "Browser ini tidak mendukung kamera. Pakai kamera HP biasa untuk scan, atau tempel link di bawah."}
            </div>
          </div>
        )}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const path = checkinPath(manual);
          if (path) router.push(path);
          else setErr("Link check-in tidak dikenali");
        }}
      >
        <Input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Atau tempel link check-in" className="h-11" />
        <Button size="lg" className="h-11 rounded-full">Buka</Button>
      </form>
      {err && <p className="text-sm text-destructive">{err}</p>}
    </div>
  );
}
