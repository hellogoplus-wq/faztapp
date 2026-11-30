"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Daftarkan service worker (hanya produksi). */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

const KEY = "fazt-install-dismissed";

/**
 * Ajakan "Pasang aplikasi". Android/Chrome: tombol pasang asli. iPhone (Safari): petunjuk
 * Bagikan → Tambah ke Layar Utama. Tidak tampil jika sudah terpasang atau pernah ditutup (14 hari).
 */
export function InstallPrompt({ label = "Pasang Fazt di HP kamu", hint = "Buka lebih cepat, langsung dari layar utama." }: { label?: string; hint?: string }) {
  const [evt, setEvt] = useState<BIP | null>(null);
  const [ios, setIos] = useState(false);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
    let dismissed = 0;
    try {
      dismissed = Number(localStorage.getItem(KEY) ?? 0);
    } catch {}
    if (standalone || Date.now() - dismissed < 14 * 86_400_000) return;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
    if (isIos) {
      setIos(true);
      setShow(true);
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIP);
      setShow(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!show) return null;
  const close = () => {
    setShow(false);
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {}
  };

  return (
    <div role="dialog" aria-label="Pasang aplikasi" data-testid="install-prompt" className="fixed inset-x-3 bottom-24 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-[#0200A9] p-3 pr-2 text-white shadow-xl md:bottom-6">
      <img src="/icons/icon-192.png" alt="" className="size-11 rounded-xl bg-white" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">{label}</p>
        <p className="text-xs text-white/75">
          {ios ? (
            <>Ketuk <Share className="inline size-3.5" /> Bagikan, lalu &ldquo;Tambah ke Layar Utama&rdquo;.</>
          ) : (
            hint
          )}
        </p>
      </div>
      {evt && (
        <button
          type="button"
          onClick={async () => {
            await evt.prompt();
            await evt.userChoice.catch(() => null);
            setEvt(null);
            setShow(false);
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-sm font-semibold text-[#0200A9]"
        >
          <Download className="size-4" /> Pasang
        </button>
      )}
      <button type="button" onClick={close} aria-label="Tutup" className="rounded-full p-1.5 text-white/70 hover:bg-white/10">
        <X className="size-4" />
      </button>
    </div>
  );
}
