"use client";

import { useEffect, useRef, useState } from "react";
import { ImageUp, Loader2 } from "lucide-react";
import { toast } from "sonner";

/** Coba preset di foto sendiri: geser untuk membandingkan sebelum / sesudah. */
export function TryPreset({ presetId, strength }: { presetId: string; strength: number }) {
  const [before, setBefore] = useState<string | null>(null);
  const [after, setAfter] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pos, setPos] = useState(50);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => {
    if (before) URL.revokeObjectURL(before);
    if (after) URL.revokeObjectURL(after);
  }, [before, after]);

  async function run(file: File) {
    setBusy(true);
    const body = new FormData();
    body.append("file", file);
    const res = await fetch(`/api/admin/preset/${presetId}/try?strength=${strength}`, { method: "POST", body }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return toast.error((await res?.json().catch(() => null))?.error ?? "Gagal memproses foto");
    setBefore(URL.createObjectURL(file));
    setAfter(URL.createObjectURL(await res.blob()));
  }

  return (
    <div className="space-y-2">
      {before && after ? (
        <div className="relative overflow-hidden rounded-xl select-none" data-testid="try-compare">
          <img src={after} alt="Sesudah" className="block w-full" />
          <img src={before} alt="Sebelum" className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
          <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${pos}%` }} />
          <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">Sebelum</span>
          <span className="absolute top-2 right-2 rounded-full bg-[#0200A9] px-2 py-0.5 text-xs text-white">Sesudah</span>
          <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="Geser bandingkan" className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
        </div>
      ) : null}
      <button type="button" onClick={() => input.current?.click()} disabled={busy} className="inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium hover:bg-muted">
        {busy ? <Loader2 className="size-4 animate-spin" /> : <ImageUp className="size-4" />} Coba di foto kamu
      </button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/tiff"
        className="sr-only"
        aria-label={`Foto untuk mencoba preset ${presetId}`}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) run(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}
