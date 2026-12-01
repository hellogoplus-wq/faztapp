"use client";

import { useTransition } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deletePresetPair } from "@/app/admin/actions";

export function PairDelete({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      aria-label={`Hapus pasangan ${name}`}
      disabled={pending}
      onClick={() => {
        if (!confirm(`Hapus pasangan ${name} dan latih ulang preset?`)) return;
        start(async () => {
          const r = await deletePresetPair(id);
          if (r.error) toast.error(r.error);
          else toast.success(r.ok);
        });
      }}
      className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
    >
      {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
    </button>
  );
}
