"use client";

import { Button } from "@/components/ui/button";

export default function PanelError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
      <h1 className="text-4xl">Terjadi kesalahan</h1>
      <p className="text-sm text-muted-foreground">Coba muat ulang. Jika masih terjadi, kabari Owner.</p>
      <Button onClick={reset}>Coba lagi</Button>
    </div>
  );
}
