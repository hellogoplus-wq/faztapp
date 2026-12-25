"use client";

import { useI18n } from "@/i18n/client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Download, Heart, Lock, MessageCircle, Check, Share2, X } from "lucide-react";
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
  locked = null,
  quota,
  openId: initialOpen = null,
  photos: initial,
}: {
  token: string;
  code: string;
  locked?: { amount: string; payUrl: string } | null;
  quota: number | null;
  openId?: string | null;
  photos: Photo[];
}) {
  const { t } = useI18n();
  const [photos, setPhotos] = useState(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(initial.some((p) => p.id === initialOpen) ? initialOpen : null);
  const base = `/api/g/${token}`;
  // Pratinjau terkunci memakai URL berbeda supaya cache browser tidak tertukar setelah lunas.
  const pv = locked ? "?pv=1" : "";
  const [payOpen, setPayOpen] = useState(!!locked);

  const shown = useMemo(
    () => photos.filter((p) => (filter === "loved" ? p.loved : filter === "selected" ? p.selected : true)),
    [photos, filter],
  );
  const lovedCount = photos.filter((p) => p.loved).length;
  const selectedCount = photos.filter((p) => p.selected).length;
  const idx = shown.findIndex((p) => p.id === openId);
  const open = idx >= 0 ? shown[idx] : null;

  const flash = (m: string) => toast(m);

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
      flash((await res.json().catch(() => ({}))).error ?? t("gallery.saveFail"));
    }
  }

  async function comment(p: Photo, body: string) {
    const res = await fetch(`${base}/p/${p.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    });
    if (!res.ok) return flash(t("gallery.commentFail"));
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
        await navigator.share({ files: [file], text: t("gallery.shareText") });
        return;
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
    // Desktop / browser tanpa share file: unduh, lalu unggah manual ke Instagram.
    const a = document.createElement("a");
    a.href = `${base}/p/${p.id}/web?dl=1`;
    a.click();
    flash(t("gallery.downloaded"));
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
            {tab("all", <>{t("gallery.all", { n: photos.length })}</>)}
            {tab("loved", <>{t("gallery.loved", { n: lovedCount })}</>)}
            {tab("selected", <>{t("gallery.selected", { n: `${selectedCount}${quota ? `/${quota}` : ""}` })}</>)}
          </div>
          {locked ? (
            <Button size="lg" className="rounded-full" onClick={() => setPayOpen(true)} data-testid="locked-download">
              <Lock /> {t("gallery.lockBtn")}
            </Button>
          ) : (
            <Button asChild size="lg" className="rounded-full">
              <a href={`${base}/zip${filter === "all" ? "" : `?f=${filter}`}`}>
                <Download /> {filter === "all" ? t("gallery.dlAll") : filter === "loved" ? t("gallery.dlLoved") : t("gallery.dlSelected")}
              </a>
            </Button>
          )}
        </div>
      </div>

      {locked && (
        <div className="mx-auto max-w-6xl px-4 pt-3">
          <button
            type="button"
            onClick={() => setPayOpen(true)}
            data-testid="locked-banner"
            className="flex w-full items-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-left text-sm text-amber-800 dark:text-amber-300"
          >
            <Lock className="size-4 shrink-0" /> {t("gallery.lockBanner", { amount: locked.amount })}
            <span className="ml-auto font-semibold underline">{t("gallery.lockPay")}</span>
          </button>
        </div>
      )}

      <div className="mx-auto max-w-6xl px-4" onContextMenu={locked ? (e) => e.preventDefault() : undefined}>
        {shown.length === 0 ? (
          <p className="py-16 text-center text-muted-foreground">
            {photos.length === 0 ? t("gallery.processing") : t("gallery.emptyFilter")}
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
                  src={`${base}/p/${p.id}/thumb${pv}`}
                  draggable={!locked}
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
            <img
              src={`${base}/p/${open.id}/web${pv}`}
              alt={open.filename}
              draggable={!locked}
              onContextMenu={locked ? (e) => e.preventDefault() : undefined}
              className="max-h-full max-w-full object-contain"
            />
            <button className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full bg-white/10 p-3 hover:bg-white/20" onClick={() => go(-1)} aria-label={t("gallery.prev")}>
              <ChevronLeft />
            </button>
            <button className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-white/10 p-3 hover:bg-white/20" onClick={() => go(1)} aria-label={t("gallery.next")}>
              <ChevronRight />
            </button>
            <button className="absolute top-3 right-3 rounded-full bg-white/10 p-2 hover:bg-white/20" onClick={() => setOpenId(null)} aria-label={t("gallery.close")}>
              <X />
            </button>
          </div>
          <div className="max-h-[40vh] overflow-y-auto border-t border-white/10 bg-neutral-950 px-4 py-3">
            <div className="mx-auto max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <LbButton on={open.loved} onClick={() => toggle(open, "loved")}>
                  <Heart className={cn("size-4", open.loved && "fill-current")} /> {open.loved ? t("gallery.favourite") : t("gallery.love")}
                </LbButton>
                <LbButton on={open.selected} onClick={() => toggle(open, "selected")}>
                  <Check className="size-4" /> {open.selected ? t("gallery.picked") : t("gallery.pick")}
                </LbButton>
                {locked ? (
                  <LbButton onClick={() => setPayOpen(true)}>
                    <Lock className="size-4" /> {t("gallery.lockBtn")}
                  </LbButton>
                ) : (
                  <>
                    <LbButton href={`${base}/p/${open.id}/full?dl=1`}>
                      <Download className="size-4" /> {t("gallery.download")}
                    </LbButton>
                    <LbButton onClick={() => share(open)}>
                      <Share2 className="size-4" /> {t("gallery.share")}
                    </LbButton>
                  </>
                )}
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
                    placeholder={t("gallery.commentPh")}
                    maxLength={1000}
                    className="h-10 w-full rounded-full border border-white/15 bg-white/5 pr-3 pl-9 text-sm outline-none placeholder:text-white/40 focus:border-white/40"
                  />
                </div>
                <Button type="submit" size="lg" className="h-10 rounded-full bg-white text-black hover:bg-white/90">
                  {t("gallery.send")}
                </Button>
              </form>
            </div>
          </div>
        </div>
      )}
      {locked && payOpen && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-4 sm:items-center" role="dialog" aria-modal="true" data-testid="pay-popup">
          <div className="w-full max-w-md rounded-3xl bg-background p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Lock className="size-5" />
              </span>
              <button type="button" onClick={() => setPayOpen(false)} aria-label={t("gallery.close")} className="rounded-full p-1 hover:bg-muted">
                <X className="size-5" />
              </button>
            </div>
            <h2 className="mt-4 text-2xl font-semibold">{t("gallery.lockTitle")}</h2>
            <p className="mt-2 text-sm text-muted-foreground" dangerouslySetInnerHTML={{ __html: t("gallery.lockBody", { amount: locked.amount }) }} />
            <p className="mt-2 text-xs text-muted-foreground">{t("gallery.lockAfter")}</p>
            <Button asChild size="lg" className="mt-5 h-12 w-full rounded-full text-base">
              <a href={locked.payUrl} data-testid="pay-popup-cta">{t("gallery.lockPay")} · {locked.amount}</a>
            </Button>
            <button type="button" onClick={() => setPayOpen(false)} className="mt-2 w-full py-2 text-sm text-muted-foreground hover:text-foreground">
              {t("gallery.lockLater")}
            </button>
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
