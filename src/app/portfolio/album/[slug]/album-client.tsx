"use client";

import { useActionState, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Download, Lock, X } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { unlockAlbum, unlockAlbumView } from "./actions";

type P = { id: string; width: number; height: number };

/** Grid foto album + lightbox; tombol download per foto muncul setelah password benar. */
export function AlbumGrid({ photos, title, unlocked }: { photos: P[]; title: string; unlocked: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<number | null>(null);
  const go = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + photos.length) % photos.length)), [photos.length]);
  useEffect(() => {
    if (open === null) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = "";
    };
  }, [open, go]);
  const cur = open !== null ? photos[open] : null;
  return (
    <>
      <div className="columns-2 gap-3 md:columns-3" data-testid="album-grid">
        {photos.map((p, i) => (
          <figure key={p.id} className="group relative mb-3 break-inside-avoid overflow-hidden rounded-xl bg-muted">
            <button type="button" onClick={() => setOpen(i)} className="block w-full cursor-zoom-in" aria-label={`${title} ${i + 1}`}>
              <img src={`/api/portfolio/m/${p.id}/web`} alt={`${title} ${i + 1}`} width={p.width} height={p.height} loading={i < 6 ? "eager" : "lazy"} className="w-full transition-transform duration-500 group-hover:scale-[1.02]" />
            </button>
            {unlocked && (
              <a href={`/api/portfolio/m/${p.id}/full`} download className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold opacity-100 shadow md:opacity-0 md:group-hover:opacity-100" data-testid="album-dl-one">
                <Download className="size-3.5" /> {t("album.dlOne")}
              </a>
            )}
          </figure>
        ))}
      </div>
      {cur && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95" role="dialog" aria-modal onClick={() => setOpen(null)}>
          <img src={`/api/portfolio/m/${cur.id}/web`} alt="" className="max-h-[92vh] max-w-[94vw] object-contain" onClick={(e) => e.stopPropagation()} />
          <button type="button" onClick={() => setOpen(null)} className="absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20" aria-label={t("album.close")}><X /></button>
          {photos.length > 1 && (
            <>
              <button type="button" onClick={(e) => { e.stopPropagation(); go(-1); }} className="absolute left-3 rounded-full bg-white/10 p-2 text-white hover:bg-white/20" aria-label={t("album.prev")}><ChevronLeft /></button>
              <button type="button" onClick={(e) => { e.stopPropagation(); go(1); }} className="absolute right-3 rounded-full bg-white/10 p-2 text-white hover:bg-white/20" aria-label={t("album.next")}><ChevronRight /></button>
            </>
          )}
          <div className="absolute bottom-4 flex items-center gap-3 text-sm text-white/70" onClick={(e) => e.stopPropagation()}>
            {open! + 1} / {photos.length}
            {unlocked && (
              <a href={`/api/portfolio/m/${cur.id}/full`} download className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 font-semibold text-black">
                <Download className="size-3.5" /> {t("album.dlOne")}
              </a>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/** Kotak download: form password, atau tombol ZIP jika sudah terbuka. */
export function AlbumDownload({ albumId, slug, unlocked }: { albumId: string; slug: string; unlocked: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const [state, action, pending] = useActionState(unlockAlbum.bind(null, albumId), null);
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  if (unlocked)
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-paper p-4" data-testid="album-unlocked">
        <a href={`/api/album/${slug}/zip`} className="inline-flex h-11 items-center gap-2 rounded-full bg-foreground px-5 text-sm font-semibold text-background hover:bg-foreground/90" data-testid="album-zip">
          <Download className="size-4" /> {t("album.dlAll")}
        </a>
        <p className="text-sm text-muted-foreground">{t("album.dlReady")}</p>
      </div>
    );
  return (
    <form action={action} className="rounded-2xl border bg-paper p-4" data-testid="album-lock">
      <p className="flex items-center gap-2 font-semibold"><Lock className="size-4 text-primary" /> {t("album.dlTitle")}</p>
      <p className="mt-1 text-sm text-muted-foreground">{t("album.dlLocked")}</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input type="password" name="password" required autoComplete="off" placeholder={t("album.dlPassword")} aria-label={t("album.dlPassword")} className="h-11 flex-1 rounded-full border bg-background px-4 text-sm outline-none focus:ring-2 focus:ring-primary/30" />
        <button type="submit" disabled={pending} className="h-11 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
          {t("album.dlUnlock")}
        </button>
      </div>
      {state?.error && <p className="mt-2 text-sm text-destructive" role="alert">{state.error}</p>}
      <p className="mt-2 text-xs text-muted-foreground">{t("album.dlHint")}</p>
    </form>
  );
}

/** Layar kunci album internal: password untuk melihat foto. */
export function AlbumViewLock({ albumId }: { albumId: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [state, action, pending] = useActionState(unlockAlbumView.bind(null, albumId), null);
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  return (
    <form action={action} className="mx-auto w-full max-w-md rounded-3xl border bg-paper p-6 text-center shadow-sm" data-testid="album-view-lock">
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-primary/10 text-primary"><Lock className="size-5" /></span>
      <p className="mt-3 text-xl font-semibold">{t("album.privTitle")}</p>
      <p className="mt-1 text-sm text-muted-foreground">{t("album.privLocked")}</p>
      <div className="mt-4 flex flex-col gap-2">
        <input type="password" name="password" required autoFocus autoComplete="off" placeholder={t("album.dlPassword")} aria-label={t("album.dlPassword")} className="h-11 rounded-full border bg-background px-4 text-sm outline-none focus:ring-2 focus:ring-primary/30" />
        <button type="submit" disabled={pending} className="h-11 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
          {t("album.privUnlock")}
        </button>
      </div>
      {state?.error && <p className="mt-2 text-sm text-destructive" role="alert">{state.error}</p>}
    </form>
  );
}
