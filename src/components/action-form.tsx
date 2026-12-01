"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import type { VariantProps } from "class-variance-authority";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { FormState } from "@/lib/form";

function Submit({
  label,
  variant,
  size,
  className,
  pending,
}: { label: React.ReactNode; className?: string; pending: boolean } & VariantProps<typeof buttonVariants>) {
  return (
    <Button type="submit" variant={variant} size={size} className={className} disabled={pending}>
      {pending && <Loader2 className="animate-spin" />}
      {label}
    </Button>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  if (state.error)
    return (
      <p role="alert" className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
        <AlertCircle className="mt-0.5 size-4 shrink-0" />
        {state.error}
      </p>
    );
  if (state.ok)
    return (
      <p role="status" className="flex items-start gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
        {state.ok}
      </p>
    );
  return null;
}

/** Form + server action, dengan pesan sukses/error dan tombol loading. */
export function ActionForm({
  action,
  children,
  submitLabel = "Simpan",
  submitVariant,
  submitSize = "lg",
  submitClassName,
  className,
  confirmText,
  footer,
  "data-testid": testId,
}: {
  action: (prev: FormState, f: FormData) => Promise<FormState>;
  children?: React.ReactNode;
  submitLabel?: React.ReactNode;
  submitVariant?: VariantProps<typeof buttonVariants>["variant"];
  submitSize?: VariantProps<typeof buttonVariants>["size"];
  submitClassName?: string;
  className?: string;
  confirmText?: string;
  footer?: React.ReactNode;
  "data-testid"?: string;
}) {
  const [pending, start] = useTransition();
  // Tombol baru aktif setelah halaman siap (hydrated), supaya form tidak terkirim ala browser lama.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <form
      method="post"
      data-testid={testId}
      className={cn("flex flex-col gap-4", className)}
      // Kirim lewat onSubmit (bukan prop action) supaya isian form TIDAK dikosongkan saat ada error.
      onSubmit={(e) => {
        e.preventDefault();
        if (confirmText && !window.confirm(confirmText)) return;
        const data = new FormData(e.currentTarget);
        start(async () => {
          const r = await action({}, data);
          // Popup dipicu langsung dari hasil aksi: tetap muncul walau elemen form hilang (mis. setelah dihapus).
          // Pesan banyak baris (mis. hasil diagnosa) tampil per baris & lebih lama.
          const opts = (m: string) => (m.includes("\n") ? { style: { whiteSpace: "pre-line" as const }, duration: 30000 } : undefined);
          if (r?.error) toast.error(r.error, opts(r.error));
          else if (r?.ok) toast.success(r.ok, opts(r.ok));
        });
      }}
    >
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Submit label={submitLabel} variant={submitVariant} size={submitSize} className={submitClassName} pending={pending || !ready} />
        {footer}
      </div>
    </form>
  );
}
