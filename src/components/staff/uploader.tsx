"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FaCheckCircle, FaCloudUploadAlt, FaExclamationCircle, FaFileImage, FaTimes } from "react-icons/fa";
import { RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

// Tampilan mengikuti komponen registry "file-upload-1" (src/components/ui/file-upload-1.tsx),
// tapi upload-nya sungguhan: 3 file paralel, progress per file dari XHR, file gagal bisa diulang.

type Status = "queued" | "uploading" | "done" | "error";
type Item = { id: string; file: File; progress: number; status: Status; error?: string; sort: number };

const ACCEPT = "image/jpeg,image/png,image/webp";

function formatBytes(bytes: number) {
  if (bytes === 0) return "0 B";
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${parseFloat((bytes / Math.pow(1024, i)).toFixed(1))} ${["B", "KB", "MB", "GB"][i]}`;
}

function send(url: string, body: FormData | File, onProgress: (p: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    if (body instanceof File) xhr.setRequestHeader("Content-Type", body.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress((e.loaded / e.total) * 100);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let msg = `HTTP ${xhr.status}`;
      try {
        msg = JSON.parse(xhr.responseText).error ?? msg;
      } catch {}
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error("Koneksi terputus"));
    xhr.send(body);
  });
}

/** Upload banyak foto, 3 sekaligus, satu request per file (aman untuk sinyal lemah: yang gagal bisa diulang). */
export function Uploader({
  galleryId,
  startSort = 0,
  endpoint,
  fields,
  title = "Upload foto hasil edit",
  hint = "JPG export Lightroom (Fazt style). Bisa pilih banyak sekaligus.",
  maxSizeMB = 80,
  accept = ACCEPT,
  acceptLabel = "JPG, PNG, WEBP",
  sendAs = "form",
  parallel = 3,
}: {
  galleryId?: string;
  startSort?: number;
  endpoint?: string;
  fields?: () => Record<string, string>;
  title?: string;
  hint?: string;
  maxSizeMB?: number;
  /** Daftar MIME dipisah koma, atau "*" untuk semua jenis file. */
  accept?: string;
  acceptLabel?: string;
  /** "body": isi file dikirim langsung (untuk file besar, nama file di ?name=). */
  sendAs?: "form" | "body";
  parallel?: number;
}) {
  const url = endpoint ?? `/api/admin/galleries/${galleryId}/photos`;
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const dragCount = useRef(0);
  const nextSort = useRef(startSort);
  const router = useRouter();

  const patch = (id: string, p: Partial<Item>) => setItems((all) => all.map((x) => (x.id === id ? { ...x, ...p } : x)));

  async function run(batch: Item[]) {
    if (!batch.length) return;
    setBusy(true);
    let next = 0;
    const worker = async () => {
      while (next < batch.length) {
        const it = batch[next++];
        patch(it.id, { status: "uploading", progress: 0, error: undefined });
        let body: FormData | File = it.file;
        let target = url;
        if (sendAs === "form") {
          body = new FormData();
          body.append("file", it.file);
          body.append("sort", String(it.sort));
          for (const [k, v] of Object.entries(fields?.() ?? {})) body.append(k, v);
        } else {
          target = `${url}${url.includes("?") ? "&" : "?"}name=${encodeURIComponent(it.file.name)}`;
        }
        try {
          await send(target, body, (p) => patch(it.id, { progress: Math.min(p, 99) }));
          patch(it.id, { status: "done", progress: 100 });
        } catch (e) {
          patch(it.id, { status: "error", error: (e as Error).message });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, parallel) }, () => worker()));
    setBusy(false);
    router.refresh();
  }

  function add(list: FileList | File[]) {
    const files = Array.from(list)
      .filter((f) => accept === "*" || accept.split(",").includes(f.type))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const batch: Item[] = files.map((file) => ({
      id: Math.random().toString(36).slice(2, 9),
      file,
      progress: 0,
      status: file.size > maxSizeMB * 1024 * 1024 ? "error" : "queued",
      error: file.size > maxSizeMB * 1024 * 1024 ? `Lebih dari ${maxSizeMB} MB` : undefined,
      sort: nextSort.current++,
    }));
    setItems((prev) => [...prev.filter((x) => x.status !== "done"), ...batch]);
    run(batch.filter((b) => b.status === "queued"));
  }

  const done = items.filter((i) => i.status === "done").length;
  const failed = items.filter((i) => i.status === "error");
  const total = items.reduce((s, i) => s + i.file.size, 0);

  return (
    <Card className="w-full shadow-[0px_0px_0px_1px_rgba(0,0,0,0.06),0px_1px_2px_-1px_rgba(0,0,0,0.06),0px_2px_4px_0px_rgba(0,0,0,0.04)] ring-0">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-base leading-snug font-semibold tracking-tight text-foreground">{title}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{hint}</p>
          </div>
          {items.length > 0 && (
            <Badge variant="secondary" className="shrink-0 tabular-nums">
              {done}&nbsp;/&nbsp;{items.length}
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <button
          type="button"
          aria-label="Tarik & lepas foto atau klik untuk memilih"
          className={[
            "relative flex w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed py-8 transition-all duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
            dragging ? "border-primary bg-primary/5" : "border-border bg-muted/40 hover:border-primary/50 hover:bg-muted/60",
          ].join(" ")}
          onClick={() => input.current?.click()}
          onDragEnter={(e) => {
            e.preventDefault();
            dragCount.current += 1;
            setDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            dragCount.current -= 1;
            if (dragCount.current === 0) setDragging(false);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            dragCount.current = 0;
            setDragging(false);
            if (e.dataTransfer.files.length) add(e.dataTransfer.files);
          }}
        >
          <div
            className={[
              "flex size-11 items-center justify-center rounded-xl border transition-colors duration-200",
              dragging ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground",
            ].join(" ")}
          >
            <FaCloudUploadAlt className="size-5" />
          </div>
          <div className="flex flex-col items-center gap-1 text-center">
            <p className="text-sm font-medium text-foreground">{dragging ? "Lepaskan untuk menambah file" : "Tarik & lepas, atau klik untuk memilih"}</p>
            <p className="text-xs text-muted-foreground">{acceptLabel} · maks. {maxSizeMB >= 1024 ? `${maxSizeMB / 1024} GB` : `${maxSizeMB} MB`} per file</p>
          </div>
        </button>

        {items.length > 0 && (
          <div className="flex max-h-80 flex-col gap-2 overflow-y-auto pr-1">
            {items.map((it) => (
              <div key={it.id} className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
                <div className="flex items-center gap-3">
                  <span className={`shrink-0 ${it.status === "error" ? "text-destructive" : it.status === "done" ? "text-primary" : "text-muted-foreground"}`}>
                    <FaFileImage className="size-4" />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <p className="truncate text-sm leading-none font-medium text-foreground">{it.file.name}</p>
                    <p className={`text-xs ${it.status === "error" ? "text-destructive" : "text-muted-foreground"}`}>
                      {it.status === "error" ? it.error : formatBytes(it.file.size)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {it.status === "done" && <FaCheckCircle className="size-3.5 text-primary" />}
                    {it.status === "error" && <FaExclamationCircle className="size-3.5 text-destructive" />}
                    {(it.status === "uploading" || it.status === "queued") && (
                      <span className="text-xs text-muted-foreground tabular-nums">{Math.round(it.progress)}%</span>
                    )}
                    {it.status !== "uploading" && (
                      <button
                        type="button"
                        aria-label={`Hapus ${it.file.name} dari daftar`}
                        onClick={() => setItems((all) => all.filter((x) => x.id !== it.id))}
                        className="text-muted-foreground transition-colors duration-150 hover:text-destructive"
                      >
                        <FaTimes className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {(it.status === "uploading" || it.status === "queued") && <Progress value={it.progress} className="h-1" />}
              </div>
            ))}
          </div>
        )}
      </CardContent>

      {items.length > 0 && (
        <CardFooter className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">
            {done}/{items.length} terupload{busy ? "…" : "."} · {formatBytes(total)}
          </span>
          <div className="flex items-center gap-2">
            {failed.length > 0 && !busy && (
              <Button size="sm" variant="outline" type="button" onClick={() => run(failed)}>
                <RotateCcw /> Ulangi {failed.length} yang gagal
              </Button>
            )}
            {!busy && (
              <Button size="sm" variant="ghost" type="button" onClick={() => setItems([])}>
                Bersihkan
              </Button>
            )}
          </div>
        </CardFooter>
      )}

      <input
        ref={input}
        type="file"
        accept={accept === "*" ? undefined : accept}
        multiple
        className="sr-only"
        aria-label="Pilih file untuk diupload"
        onChange={(e) => {
          if (e.target.files?.length) add(e.target.files);
          e.target.value = "";
        }}
      />
    </Card>
  );
}
