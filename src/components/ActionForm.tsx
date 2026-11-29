"use client";

import { useFormState, useFormStatus } from "react-dom";
import type { FormState } from "@/app/admin/actions";

function SubmitButton({ label, className }: { label: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className ?? "btn"} disabled={pending}>
      {pending ? "Menyimpan…" : label}
    </button>
  );
}

/** Form dengan pesan sukses/error dari server action. */
export function ActionForm({
  action,
  children,
  submitLabel = "Simpan",
  submitClass,
  className,
  confirmText,
}: {
  action: (prev: FormState, f: FormData) => Promise<FormState>;
  children: React.ReactNode;
  submitLabel?: string;
  submitClass?: string;
  className?: string;
  confirmText?: string;
}) {
  const [state, formAction] = useFormState(action, {});
  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
    >
      {state.error && <div className="alert error">{state.error}</div>}
      {state.ok && <div className="alert ok">{state.ok}</div>}
      {children}
      <SubmitButton label={submitLabel} className={submitClass} />
    </form>
  );
}
