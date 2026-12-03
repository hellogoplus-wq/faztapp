"use client";

import { useState } from "react";
import { CalendarClock, Upload, XCircle } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/form";
import { cancelMyBooking, getRescheduleSlots, requestReschedule, uploadPaymentProof } from "./actions";
import { SlotPicker } from "@/components/site/slot-picker";
import { useI18n } from "@/i18n/client";

/** Jalankan aksi lalu tutup dialog bila berhasil. */
function closing(action: (p: FormState, f: FormData) => Promise<FormState>, close: () => void) {
  return async (p: FormState, f: FormData) => {
    const r = await action(p, f);
    if (r.ok) close();
    return r;
  };
}

export function RescheduleButton({ code, minDate, current }: { code: string; minDate: string; current: string }) {
  const [open, setOpen] = useState(false);
  const { t } = useI18n();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg" className="rounded-full">
          <CalendarClock /> {t("bk.rsBtn")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("bk.rsTitle")}</DialogTitle>
          <DialogDescription>
            {t("bk.rsDesc", { current })}
          </DialogDescription>
        </DialogHeader>
        <ActionForm action={closing(requestReschedule, () => setOpen(false))} submitLabel={t("bk.rsSend")} submitClassName="rounded-full">
          <input type="hidden" name="code" value={code} />
          <SlotPicker idPrefix="rs" minDate={minDate} load={(d) => getRescheduleSlots(code, d)} />
          <div className="space-y-1.5">
            <Label htmlFor="rs-reason">{t("bk.rsReason")}</Label>
            <Textarea id="rs-reason" name="reason" rows={3} required minLength={5} placeholder={t("bk.rsReasonPh")} />
          </div>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

export function CancelButton({ code, paid }: { code: string; paid: string | null }) {
  const [open, setOpen] = useState(false);
  const { t } = useI18n();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="lg" className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive">
          <XCircle /> {t("bk.cancelBtn")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("bk.cancelTitle")}</DialogTitle>
          <DialogDescription>
            <strong className="text-destructive">{t("bk.cancelNoRefund")}</strong>
            {paid ? t("bk.cancelPaid", { paid }) : ""}{t("bk.cancelOnlyRs")}
          </DialogDescription>
        </DialogHeader>
        <ActionForm
          action={closing(cancelMyBooking, () => setOpen(false))}
          submitLabel={t("bk.cancelConfirm")}
          submitVariant="destructive"
          submitClassName="rounded-full"
          confirmText={t("bk.cancelSure")}
        >
          <input type="hidden" name="code" value={code} />
          <div className="space-y-1.5">
            <Label htmlFor="cc-reason">{t("bk.cancelReason")}</Label>
            <Textarea id="cc-reason" name="reason" rows={3} required minLength={3} />
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="agree" required className="mt-0.5 size-4 accent-[var(--destructive)]" />
            {t("bk.cancelAgree")}
          </label>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

export function ProofForm({ code, suggested, label }: { code: string; suggested: number; label: string }) {
  const [name, setName] = useState<string | null>(null);
  const { t } = useI18n();
  return (
    <ActionForm action={uploadPaymentProof} submitLabel={<><Upload /> {t("bk.proofSend")}</>} submitClassName="rounded-full" className="gap-3">
      <input type="hidden" name="code" value={code} />
      <p className="text-sm font-semibold">{label}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="pf-amount">{t("bk.proofAmount")}</Label>
          <Input id="pf-amount" name="amount" inputMode="numeric" defaultValue={suggested || ""} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-bank">{t("bk.proofBank")}</Label>
          <Input id="pf-bank" name="bankName" placeholder={t("bk.proofBankPh")} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-holder">{t("bk.proofHolder")}</Label>
          <Input id="pf-holder" name="accountName" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-number">{t("bk.proofNumber")}</Label>
          <Input id="pf-number" name="accountNumber" inputMode="numeric" />
        </div>
      </div>
      <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed bg-muted/40 px-4 py-5 text-center text-sm hover:border-primary/50">
        <Upload className="size-5 text-muted-foreground" />
        <span className="font-medium">{name ?? t("bk.proofPick")}</span>
        <span className="text-xs text-muted-foreground">{t("bk.proofTypes")}</span>
        <input
          type="file"
          name="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          required
          className="sr-only"
          aria-label={t("bk.proofFile")}
          onChange={(e) => setName(e.target.files?.[0]?.name ?? null)}
        />
      </label>
    </ActionForm>
  );
}
