"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Heart, MessageCircle, Check, Share2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Comment = { id: string; authorName: string; body: string; createdAt: string };
type Photo = {
  id: string;
  filename: string;
  width: number;
  height: number;
  loved: boolean;
  selected: boolean;
  comments: Comment[];
};
type Filter = "all" | "loved" | "selected";

export function GalleryClient({
  token,
  code,
  quota,
  openId: initialOpen = null,
  photos: initial,
}: {
  token: string;
  code: string;
  quota: number | null;
  openId?: string | null;
  photos: Photo[];
}) {
  const [photos, setPhotos] = useState(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(initial.some((p) => p.id === initialOpen) ? initialOpen : null);
  const [msg, setMsg] = useState<string | null>(null);
  const base = `/api/g/${token}`;

  const shown = useMemo(
    () => photos.filter((p) => (filter === "loved" ? p.loved : filter === "selected" ? p.selected : true)),
    [photos, filter],
  );
  const lovedCount = photos.filter((p) => p.loved).length;
  const selectedCount = photos.filter((p) => p.selected).length;
  const idx = shown.findIndex((p) => p.id === openId);
  const open = idx >= 0 ? shown[idx] : null;

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(null), 3000);
  };

  async function toggle(p: Photo, field: "loved" | "selected") {
    const next = !p[field];
    setPhotos((all) => all.map((x) => (x.id === p.id ? { ...x, [field]: next } : x)));
    const res = await fetch(`${base}/p/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: next }),
    });
    if (!res.ok) {
      setPhotos((all) => all.map((x) => (x.id === p.id ? { ...x, [field]: !next } : x)));
      flash((await res.json().catch(() => ({}))).error ?? "Gagal menyimpan");
    }
  }

  async function comment(p: Photo, body: string) {
    const res = await fetch(`${base}/p/${p.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    });
    if (!res.ok) return flash("Komentar gagal dikirim");
    const c = await res.json();
    setPhotos((all) =>
      all.map((x) => (x.id === p.id ? { ...x, comments: [...x.comments, { ...c, createdAt: c.createdAt }] } : x)),
    );
  }

  async function share(p: Photo) {
    const url = `${base}/p/${p.id}/web`;
    try {
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], p.filename.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: "Foto oleh @fazt.photo ⚡ Fazt jadinya, abadi kenangannya." });
        return;
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
    // Desktop / browser tanpa share file: unduh, lalu unggah manual ke Instagram.
    const a = document.createElement("a");
    a.href = `${base}/p/${p.id}/web?dl=1`;
    a.click();
    flash("Foto diunduh. Buka Instagram untuk mengunggahnya, tag @fazt.photo ya!");
  }

  const go = useCallback(
    (d: number) => {
      if (idx < 0 || shown.length === 0) return;
      setOpenId(shown[(idx + d + shown.length) % shown.length].id);
    },
    [idx, shown],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, go]);

  const tab = (f: Filter, label: React.ReactNode) => (
    <button
      type="button"
      onClick={() => setFilter(f)}
      className={cn(
        "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
        filter === f ? "border-foreground bg-foreground text-background" : "hover:bg-muted",
      )}
    >
      {label}
    </button>
  );

  return (
    <>
      <div className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap gap-2" role="tablist">
            {tab("all", <>Semua ({photos.length})</>)}
            {tab("loved", <>♥ Favorit ({lovedCount})</>)}
            {tab("selected", <>✓ Dipilih ({selectedCount}{quota ? `/${quota}` : ""})</>)}
          </div>
          <Button asChild size="lg" className="rounded-full">
            <a href={`${base}/zip${filter === "all" ? "" : `?f=${filter}`}`}>
              <Download /> Download {filter === "all" ? "semua" : filter === "loved" ? "favorit" : "pilihan"} (ZIP)
            </a>
          </Button>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4">
        {msg && <p className="mt-4 rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary">{msg}</p>}
        {shown.length === 0 ? (
          <p className="py-16 text-center text-muted-foreground">
            {photos.length === 0 ? "Foto sedang diproses. Cek lagi sebentar ya." : "Belum ada foto di sini."}
          </p>
        ) : (
          <div className="columns-2 gap-2 py-4 md:columns-3 md:gap-3 lg:columns-4">
            {shown.map((p) => (
              <button
                type="button"
                key={p.id}
                data-testid="photo-tile"
                className="group relative mb-2 block w-full cursor-zoom-in break-inside-avoid overflow-hidden rounded-xl bg-muted md:mb-3"
                onClick={() => setOpenId(p.id)}
              >
                <img
                  src={`${base}/p/${p.id}/thumb`}
                  alt={p.filename}
                  width={p.width}
                  height={p.height}
                  loading="lazy"
                  className="w-full transition-transform duration-500 group-hover:scale-[1.03]"
                />
                <span className="absolute top-2 right-2 flex gap-1">
                  {p.loved && <span className="rounded-full bg-white/90 px-2 py-0.5 text-xs font-bold text-rose-600">♥</span>}
                  {p.selected && <span className="rounded-full bg-white/90 px-2 py-0.5 text-xs font-bold text-primary">✓</span>}
                  {p.comments.length > 0 && <span className="rounded-full bg-white/90 px-2 py-0.5 text-xs font-bold text-foreground">💬 {p.comments.length}</span>}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 grid grid-rows-[1fr_auto] bg-black/95 text-white" role="dialog" aria-modal="true" aria-label={open.filename}>
          <div className="relative flex min-h-0 items-center justify-center p-3">
            <img src={`${base}/p/${open.id}/web`} alt={open.filename} className="max-h-full max-w-full object-contain" />
            <button className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full bg-white/10 p-3 hover:bg-white/20" onClick={() => go(-1)} aria-label="Sebelumnya">
              <ChevronLeft />
            </button>
            <button className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-white/10 p-3 hover:bg-white/20" onClick={() => go(1)} aria-label="Berikutnya">
              <ChevronRight />
            </button>
            <button className="absolute top-3 right-3 rounded-full bg-white/10 p-2 hover:bg-white/20" onClick={() => setOpenId(null)} aria-label="Tutup">
              <X />
            </button>
          </div>
          <div className="max-h-[40vh] overflow-y-auto border-t border-white/10 bg-neutral-950 px-4 py-3">
            <div className="mx-auto max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <LbButton on={open.loved} onClick={() => toggle(open, "loved")}>
                  <Heart className={cn("size-4", open.loved && "fill-current")} /> {open.loved ? "Favorit" : "Love"}
                </LbButton>
                <LbButton on={open.selected} onClick={() => toggle(open, "selected")}>
                  <Check className="size-4" /> {open.selected ? "Dipilih" : "Pilih"}
                </LbButton>
                <LbButton href={`${base}/p/${open.id}/full?dl=1`}>
                  <Download className="size-4" /> Download
                </LbButton>
                <LbButton onClick={() => share(open)}>
                  <Share2 className="size-4" /> Share
                </LbButton>
                <span className="ml-auto text-xs text-white/50">
                  {idx + 1}/{shown.length} · {code}
                </span>
              </div>
              {open.comments.map((c) => (
                <p key={c.id} className="mt-2 border-t border-white/10 pt-2 text-sm">
                  <span className="font-semibold">{c.authorName}</span>: {c.body}
                </p>
              ))}
              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const input = e.currentTarget.elements.namedItem("c") as HTMLInputElement;
                  if (input.value.trim()) comment(open, input.value.trim());
                  input.value = "";
                }}
              >
                <div className="relative flex-1">
                  <MessageCircle className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/40" />
                  <input
                    name="c"
                    placeholder="Tulis komentar (mis. tolong cerahkan sedikit)"
                    maxLength={1000}
                    className="h-10 w-full rounded-full border border-white/15 bg-white/5 pr-3 pl-9 text-sm outline-none placeholder:text-white/40 focus:border-white/40"
                  />
                </div>
                <Button type="submit" size="lg" className="h-10 rounded-full bg-white text-black hover:bg-white/90">
                  Kirim
                </Button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function LbButton({
  on,
  onClick,
  href,
  children,
}: {
  on?: boolean;
  onClick?: () => void;
  href?: string;
  children: React.ReactNode;
}) {
  const cls = cn(
    "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
    on ? "border-white bg-white text-black" : "border-white/20 hover:bg-white/10",
  );
  return href ? (
    <a href={href} className={cls}>
      {children}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {children}
    </button>
  );
}
