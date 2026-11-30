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
import { cancelMyBooking, requestReschedule, uploadPaymentProof } from "./actions";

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
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg" className="rounded-full">
          <CalendarClock /> Reschedule
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ajukan reschedule</DialogTitle>
          <DialogDescription>
            Jadwal sekarang: {current}. Jatah reschedule hanya <strong>1x</strong> per booking, dan jadwal baru berlaku setelah dikonfirmasi tim Fazt.
          </DialogDescription>
        </DialogHeader>
        <ActionForm action={closing(requestReschedule, () => setOpen(false))} submitLabel="Kirim permintaan" submitClassName="rounded-full">
          <input type="hidden" name="code" value={code} />
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="rs-date">Tanggal baru</Label>
              <Input id="rs-date" name="date" type="date" min={minDate} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rs-time">Jam</Label>
              <Input id="rs-time" name="time" type="time" step={900} required />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rs-reason">Alasan reschedule</Label>
            <Textarea id="rs-reason" name="reason" rows={3} required minLength={5} placeholder="mis. Cuaca / ada acara keluarga mendadak" />
          </div>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

export function CancelButton({ code, paid }: { code: string; paid: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="lg" className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive">
          <XCircle /> Batalkan booking
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Batalkan booking?</DialogTitle>
          <DialogDescription>
            <strong className="text-destructive">DP tidak dapat dikembalikan (non-refundable).</strong>
            {paid ? ` Uang yang sudah masuk (${paid}) tidak dikembalikan.` : ""} Jika hanya ingin ganti jadwal, pilih Reschedule.
          </DialogDescription>
        </DialogHeader>
        <ActionForm
          action={closing(cancelMyBooking, () => setOpen(false))}
          submitLabel="Ya, batalkan booking"
          submitVariant="destructive"
          submitClassName="rounded-full"
          confirmText="Yakin membatalkan? Tindakan ini tidak bisa dibatalkan."
        >
          <input type="hidden" name="code" value={code} />
          <div className="space-y-1.5">
            <Label htmlFor="cc-reason">Alasan pembatalan</Label>
            <Textarea id="cc-reason" name="reason" rows={3} required minLength={3} />
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="agree" required className="mt-0.5 size-4 accent-[var(--destructive)]" />
            Saya mengerti DP tidak dapat dikembalikan.
          </label>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

export function ProofForm({ code, suggested, label }: { code: string; suggested: number; label: string }) {
  const [name, setName] = useState<string | null>(null);
  return (
    <ActionForm action={uploadPaymentProof} submitLabel={<><Upload /> Kirim bukti bayar</>} submitClassName="rounded-full" className="gap-3">
      <input type="hidden" name="code" value={code} />
      <p className="text-sm font-semibold">{label}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="pf-amount">Nominal ditransfer (Rp)</Label>
          <Input id="pf-amount" name="amount" inputMode="numeric" defaultValue={suggested || ""} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-bank">Dari bank / e-wallet</Label>
          <Input id="pf-bank" name="bankName" placeholder="mis. BCA, BRI, Dana" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-holder">Nama pemilik rekening</Label>
          <Input id="pf-holder" name="accountName" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-number">No. rekening (opsional)</Label>
          <Input id="pf-number" name="accountNumber" inputMode="numeric" />
        </div>
      </div>
      <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed bg-muted/40 px-4 py-5 text-center text-sm hover:border-primary/50">
        <Upload className="size-5 text-muted-foreground" />
        <span className="font-medium">{name ?? "Pilih foto / screenshot bukti transfer"}</span>
        <span className="text-xs text-muted-foreground">JPG, PNG, atau PDF · maks. 8 MB</span>
        <input
          type="file"
          name="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          required
          className="sr-only"
          aria-label="File bukti transfer"
          onChange={(e) => setName(e.target.files?.[0]?.name ?? null)}
        />
      </label>
    </ActionForm>
  );
}
