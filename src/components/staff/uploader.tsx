"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, RotateCcw, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

type Item = { name: string; status: "antri" | "upload" | "ok" | "gagal"; error?: string };

/** Upload banyak foto, 3 sekaligus, satu request per file (aman untuk sinyal lemah: yang gagal bisa diulang). */
export function Uploader({
  galleryId,
  startSort = 0,
  endpoint,
  fields,
  title = "Upload foto hasil edit",
  hint = "JPG export Lightroom (Fazt style). Bisa pilih banyak sekaligus.",
}: {
  galleryId?: string;
  startSort?: number;
  endpoint?: string;
  fields?: () => Record<string, string>;
  title?: string;
  hint?: string;
}) {
  const url = endpoint ?? `/api/admin/galleries/${galleryId}/photos`;
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const failed = useRef<File[]>([]);
  const router = useRouter();

  async function run(files: File[]) {
    if (files.length === 0) return;
    setBusy(true);
    failed.current = [];
    const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    setItems(sorted.map((f) => ({ name: f.name, status: "antri" })));
    const set = (i: number, patch: Partial<Item>) => setItems((all) => all.map((x, j) => (j === i ? { ...x, ...patch } : x)));

    let next = 0;
    const worker = async () => {
      while (next < sorted.length) {
        const i = next++;
        set(i, { status: "upload" });
        const body = new FormData();
        body.append("file", sorted[i]);
        body.append("sort", String(startSort + i));
        for (const [k, v] of Object.entries(fields?.() ?? {})) body.append(k, v);
        try {
          const res = await fetch(url, { method: "POST", body });
          if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`);
          set(i, { status: "ok" });
        } catch (e) {
          failed.current.push(sorted[i]);
          set(i, { status: "gagal", error: (e as Error).message });
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setBusy(false);
    router.refresh();
  }

  const done = items.filter((i) => i.status === "ok").length;
  const bad = items.filter((i) => i.status === "gagal");

  return (
    <div className="rounded-2xl border-2 border-dashed p-6 text-center">
      <UploadCloud className="mx-auto size-8 text-muted-foreground" />
      <p className="mt-2 font-semibold">{title}</p>
      <p className="text-sm text-muted-foreground">{hint}</p>
      <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/85 has-[:disabled]:opacity-50">
        <ImagePlus className="size-4" /> Pilih foto
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={busy}
          className="sr-only"
          onChange={(e) => {
            run(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </label>
      {items.length > 0 && (
        <div className="mx-auto mt-5 max-w-sm space-y-2 text-left">
          <Progress value={(done / items.length) * 100} />
          <p className="text-sm">
            {done}/{items.length} terupload{busy ? "…" : "."}
            {bad.length > 0 && !busy && (
              <>
                {" "}
                <span className="text-destructive">{bad.length} gagal.</span>{" "}
                <Button size="sm" variant="outline" type="button" onClick={() => run(failed.current)}>
                  <RotateCcw /> Ulangi yang gagal
                </Button>
              </>
            )}
          </p>
          {bad.length > 0 && (
            <ul className="text-xs text-destructive">
              {bad.map((b) => (
                <li key={b.name}>{b.name}: {b.error}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
