"use client";

import { useEffect } from "react";
import { RefreshCw } from "lucide-react";

/** Fallback halaman booking: error tak terduga tidak membuat layar putih. */
export default function BookingError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="mx-auto flex min-h-[60svh] max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-2xl font-semibold">Halaman perlu dimuat ulang</p>
      <p className="text-muted-foreground">Data booking dan pembayaran kamu aman. Muat ulang untuk melihat status terbaru.</p>
      <button
        type="button"
        onClick={() => {
          reset();
          window.location.reload();
        }}
        className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground"
      >
        <RefreshCw className="size-4" /> Muat ulang
      </button>
    </main>
  );
}
