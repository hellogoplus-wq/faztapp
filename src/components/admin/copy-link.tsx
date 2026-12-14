"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";

/** Tombol salin teks untuk panel admin. */
export function CopyLink({ text, label = "Salin link" }: { text: string; label?: string }) {
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard?.writeText(text).then(() => toast.success("Tersalin"), () => toast.error("Gagal menyalin"))}
      className="inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-medium hover:bg-muted"
    >
      <Copy className="size-4" /> {label}
    </button>
  );
}
