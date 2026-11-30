"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";

export function CopyButton({ text }: { text: string }) {
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard?.writeText(text).then(() => toast.success("Kode disalin"), () => toast.error("Gagal menyalin"))}
      className="inline-flex h-11 items-center gap-2 rounded-full border-2 border-white/60 px-4 text-sm font-semibold hover:bg-white/10"
    >
      <Copy className="size-4" /> Salin
    </button>
  );
}
