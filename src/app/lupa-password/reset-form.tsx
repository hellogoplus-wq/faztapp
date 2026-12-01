"use client";

import { useState, useTransition } from "react";
import { Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionForm } from "@/components/action-form";
import { resetPassword, sendOtp } from "./actions";

/** Lupa password: 1) kirim kode OTP ke email, 2) masukkan kode + password baru. */
export function ResetForm({ kind }: { kind: "CLIENT" | "STAFF" }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      const r = await sendOtp(kind, email);
      if (r.error) return void toast.error(r.error);
      toast.success(r.ok);
      setSent(true);
    });

  if (!sent)
    return (
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="rp-email">Email akun</Label>
          <Input id="rp-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-11" />
        </div>
        <Button type="submit" size="lg" className="h-11 w-full rounded-full" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} Kirim kode OTP
        </Button>
      </form>
    );

  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 rounded-xl bg-primary/5 p-3 text-sm">
        <MailCheck className="mt-0.5 size-4 shrink-0 text-primary" /> <span className="min-w-0">
          Kode dikirim ke <b className="break-all">{email}</b> (berlaku 10 menit).
        </span>
      </p>
      <ActionForm action={resetPassword.bind(null, kind)} submitLabel="Simpan password baru" submitClassName="h-11 w-full rounded-full">
        <input type="hidden" name="email" value={email} />
        <div className="space-y-1.5">
          <Label htmlFor="rp-code">Kode OTP</Label>
          <Input id="rp-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" required className="h-12 text-center font-mono text-2xl tracking-[0.5em]" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rp-pass">Password baru (min. 8)</Label>
          <Input id="rp-pass" name="password" type="password" autoComplete="new-password" minLength={8} required className="h-11" />
        </div>
      </ActionForm>
      <button type="button" onClick={send} disabled={pending} className="w-full text-center text-sm font-medium text-primary hover:underline">
        Kirim ulang kode
      </button>
    </div>
  );
}
