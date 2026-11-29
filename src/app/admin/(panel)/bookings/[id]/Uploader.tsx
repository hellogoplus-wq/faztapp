"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Item = { name: string; status: "antri" | "upload" | "ok" | "gagal"; error?: string };

/** Upload banyak foto, 3 sekaligus, satu request per file (aman untuk sinyal lemah: yang gagal bisa diulang). */
export function Uploader({ galleryId, startSort }: { galleryId: string; startSort: number }) {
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
        try {
          const res = await fetch(`/api/admin/galleries/${galleryId}/photos`, { method: "POST", body });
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
    <div className="drop">
      <p style={{ marginBottom: 8 }}>
        <strong>Upload foto hasil edit (JPG export Lightroom)</strong>
      </p>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={busy}
        onChange={(e) => {
          run(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      {items.length > 0 && (
        <p style={{ marginTop: 12 }}>
          {done}/{items.length} terupload{busy ? "…" : "."}
          {bad.length > 0 && !busy && (
            <>
              {" "}
              <span style={{ color: "var(--bad)" }}>{bad.length} gagal.</span>{" "}
              <button className="btn small" type="button" onClick={() => run(failed.current)}>
                Ulangi yang gagal
              </button>
            </>
          )}
        </p>
      )}
      {bad.length > 0 && (
        <ul style={{ textAlign: "left", fontSize: 13, color: "var(--bad)" }}>
          {bad.map((b) => (
            <li key={b.name}>{b.name}: {b.error}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
