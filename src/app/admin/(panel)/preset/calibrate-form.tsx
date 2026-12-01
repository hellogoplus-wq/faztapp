"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Plus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

type Row = { key: number; before: File | null; after: File | null };

function Pick({ file, onPick, label, id }: { file: File | null; onPick: (f: File | null) => void; label: string; id: string }) {
  const [url, setUrl] = useState<string | null>(null);
  return (
    <label htmlFor={id} className="group relative flex aspect-[3/2] cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border-2 border-dashed bg-muted/40 text-center text-xs text-muted-foreground hover:border-primary/50">
      {url ? <img src={url} alt="" className="absolute inset-0 size-full object-cover" /> : <ImagePlus className="size-5" />}
      <span className={url ? "absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-white" : "font-medium"}>{file ? `${label}: ${file.name}` : label}</span>
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/tiff,image/webp"
        className="sr-only"
        aria-label={label}
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null;
          if (url) URL.revokeObjectURL(url);
          setUrl(f ? URL.createObjectURL(f) : null);
          onPick(f);
        }}
      />
    </label>
  );
}

/** Upload pasangan foto (sebelum → sesudah Lightroom). Tanpa presetId = buat preset baru. */
export function CalibrateForm({ presetId, services }: { presetId?: string; services: { id: string; name: string }[] }) {
  const [rows, setRows] = useState<Row[]>([{ key: 0, before: null, after: null }]);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const set = (key: number, p: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...p } : r)));

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ready = rows.filter((r) => r.before || r.after);
    if (!ready.length) return toast.error("Pilih minimal 1 pasangan foto");
    if (ready.some((r) => !r.before || !r.after)) return toast.error("Setiap pasangan butuh foto sebelum DAN sesudah");
    const body = new FormData(e.currentTarget);
    ready.forEach((r, i) => {
      body.append(`before_${i}`, r.before!);
      body.append(`after_${i}`, r.after!);
    });
    if (presetId) body.append("presetId", presetId);
    setBusy(true);
    const res = await fetch("/api/admin/preset/calibrate", { method: "POST", body }).catch(() => null);
    setBusy(false);
    const json = await res?.json().catch(() => null);
    if (!res?.ok) return toast.error(json?.error ?? "Gagal memproses");
    toast.success(`Preset dilatih dari pasangan foto. Selisih uji silang: ${json.fitScore.toFixed(1)} (makin kecil makin mirip Lightroom)`);
    setRows([{ key: Date.now(), before: null, after: null }]);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4" data-testid={presetId ? "calibrate-add" : "calibrate-new"}>
      {!presetId && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="cal-name">Nama preset</Label>
            <Input id="cal-name" name="name" placeholder="Fazt airy" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cal-source">Foto &ldquo;sebelum&rdquo; berupa</Label>
            <NativeSelect id="cal-source" name="sourceType" defaultValue="LR_EXPORT" className="w-full">
              <NativeSelectOption value="LR_EXPORT">Export Lightroom tanpa preset</NativeSelectOption>
              <NativeSelectOption value="CAMERA_JPG">JPG langsung dari kamera</NativeSelectOption>
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cal-service">Untuk layanan</Label>
            <NativeSelect id="cal-service" name="serviceId" defaultValue="" className="w-full">
              <NativeSelectOption value="">Semua layanan</NativeSelectOption>
              {services.map((s) => <NativeSelectOption key={s.id} value={s.id}>{s.name}</NativeSelectOption>)}
            </NativeSelect>
          </div>
        </div>
      )}
      <div className="space-y-3">
        {rows.map((r, i) => (
          <div key={r.key} className="grid grid-cols-[1fr_1fr_auto] items-center gap-3">
            <Pick id={`b-${presetId ?? "new"}-${r.key}`} label={`Sebelum ${i + 1}`} file={r.before} onPick={(f) => set(r.key, { before: f })} />
            <Pick id={`a-${presetId ?? "new"}-${r.key}`} label={`Sesudah ${i + 1} (Lightroom)`} file={r.after} onPick={(f) => set(r.key, { after: f })} />
            <button type="button" aria-label={`Hapus baris ${i + 1}`} onClick={() => setRows((all) => (all.length > 1 ? all.filter((x) => x.key !== r.key) : all))} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted">
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" onClick={() => setRows((all) => (all.length < 8 ? [...all, { key: Date.now(), before: null, after: null }] : all))}>
          <Plus /> Tambah pasangan
        </Button>
        {!presetId && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="isDefault" defaultChecked className="size-4 accent-[var(--primary)]" /> Jadikan preset default
          </label>
        )}
        <Button type="submit" disabled={busy} className="ml-auto">
          {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} {busy ? "Melatih preset… (±10–40 detik)" : presetId ? "Tambah & latih ulang" : "Latih preset"}
        </Button>
      </div>
    </form>
  );
}
