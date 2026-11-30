"use client";

import { startTransition, useActionState, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import { createBooking, type BookingFormState } from "./actions";

type Pkg = { id: string; name: string; price: number; maxPeople: number | null };
type Props = {
  citySlug: string;
  me: { name: string; phone: string; email: string } | null;
  services: { name: string; packages: Pkg[] }[];
  addOns: { id: string; name: string; price: number }[];
  defaultPackageId?: string;
};

const rp = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-2xl border bg-background p-5 md:p-6">
      <legend className="sr-only">{title}</legend>
      <p className="font-semibold">{title}</p>
      {children}
    </fieldset>
  );
}

function Field({ id, label, children, hint }: { id: string; label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Submit({ pending }: { pending: boolean }) {
  return (
    <Button type="submit" size="lg" className="h-12 w-full rounded-full text-base" disabled={pending}>
      {pending && <Loader2 className="animate-spin" />}
      {pending ? "Mengirim…" : "Kirim booking"}
    </Button>
  );
}

export function BookingForm({ citySlug, me, services, addOns, defaultPackageId }: Props) {
  const [state, action, pending] = useActionState<BookingFormState, FormData>(createBooking, {});
  const pathname = usePathname();
  const search = useSearchParams();
  const all = services.flatMap((s) => s.packages);
  const [pkgId, setPkgId] = useState(all.some((p) => p.id === defaultPackageId) ? defaultPackageId! : all[0]?.id ?? "");
  const [picked, setPicked] = useState<string[]>([]);
  const pkg = all.find((p) => p.id === pkgId);
  const est = (pkg?.price ?? 0) + addOns.filter((a) => picked.includes(a.id)).reduce((s, a) => s + a.price, 0);
  const today = new Date().toISOString().slice(0, 10);
  const back = `${pathname}${search.toString() ? `?${search}` : ""}`;

  return (
    <form
      className="grid gap-6 lg:grid-cols-[1fr_340px]"
      // onSubmit (bukan prop action): isian tidak hilang saat booking ditolak, mis. jadwal bentrok.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
    >
      <input type="hidden" name="citySlug" value={citySlug} />
      <div className="space-y-5">
        <Section title="Paket">
          <Field id="packageId" label="Pilih paket">
            <NativeSelect id="packageId" name="packageId" value={pkgId} onChange={(e) => setPkgId(e.target.value)} required className="w-full">
              {services.map((s) => (
                <NativeSelectOptGroup key={s.name} label={s.name}>
                  {s.packages.map((p) => (
                    <NativeSelectOption key={p.id} value={p.id}>
                      {p.name} · {rp(p.price)}
                    </NativeSelectOption>
                  ))}
                </NativeSelectOptGroup>
              ))}
            </NativeSelect>
          </Field>
          {addOns.length > 0 && (
            <div className="space-y-2">
              <Label>Tambahan</Label>
              {addOns.map((a) => (
                <label key={a.id} className="flex items-center gap-3 rounded-lg border p-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                  <input
                    type="checkbox"
                    name="addOnIds"
                    value={a.id}
                    className="size-4 accent-[var(--primary)]"
                    checked={picked.includes(a.id)}
                    onChange={(e) => setPicked((p) => (e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id)))}
                  />
                  <span className="flex-1">{a.name}</span>
                  <span className="font-medium">+{rp(a.price)}</span>
                </label>
              ))}
            </div>
          )}
        </Section>

        <Section title="Jadwal & lokasi">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="date" label="Tanggal">
              <Input id="date" name="date" type="date" min={today} required className="h-10" />
            </Field>
            <Field id="time" label="Jam mulai">
              <Input id="time" name="time" type="time" step={900} required className="h-10" />
            </Field>
          </div>
          <Field id="location" label="Lokasi" hint="Satu lokasi per sesi. Lokasi kedua dikenakan biaya tambahan.">
            <Input id="location" name="location" placeholder="mis. Pantai Malalayang / rumah di Tikala" required className="h-10" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="people" label={`Jumlah orang${pkg?.maxPeople ? ` (maks. ${pkg.maxPeople})` : ""}`}>
              <Input id="people" name="people" type="number" min={1} max={pkg?.maxPeople ?? undefined} className="h-10" />
            </Field>
          </div>
          <Field id="notes" label="Catatan (konsep, outfit, dll.)">
            <Textarea id="notes" name="notes" rows={3} />
          </Field>
        </Section>

        <Section title={me ? "Data kamu" : "Data & akun kamu"}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="name" label="Nama">
              <Input id="name" name="name" autoComplete="name" defaultValue={me?.name} required className="h-10" />
            </Field>
            <Field id="phone" label="No. WhatsApp">
              <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="08xx" defaultValue={me?.phone} required className="h-10" />
            </Field>
          </div>
          {me ? (
            <p className="text-sm text-muted-foreground">
              Booking akan masuk ke akun <span className="font-medium text-foreground">{me.email}</span>.
            </p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="email" label="Email">
                  <Input id="email" name="email" type="email" autoComplete="email" required className="h-10" />
                </Field>
                <Field id="password" label="Buat password" hint="Minimal 8 karakter. Dipakai untuk masuk ke galeri kamu.">
                  <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required className="h-10" />
                </Field>
              </div>
              <p className="text-sm text-muted-foreground">
                Sudah punya akun?{" "}
                <Link className="font-medium text-primary underline-offset-4 hover:underline" href={`/masuk?next=${encodeURIComponent(back)}`}>
                  Masuk dulu
                </Link>
              </p>
            </>
          )}
          <label className="flex items-start gap-3 rounded-lg bg-muted/60 p-3 text-sm">
            <input type="checkbox" name="portfolioConsent" className="mt-0.5 size-4 accent-[var(--primary)]" />
            <span>
              Boleh tampilkan beberapa foto sesi ini sebagai portfolio Fazt.
              <span className="block text-xs text-muted-foreground">Bisa diubah kapan saja dari akun kamu.</span>
            </span>
          </label>
        </Section>
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="space-y-4 rounded-2xl border bg-background p-5">
          <p className="font-semibold">Ringkasan</p>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">{pkg?.name}</span>
              <span>{rp(pkg?.price ?? 0)}</span>
            </div>
            {addOns
              .filter((a) => picked.includes(a.id))
              .map((a) => (
                <div key={a.id} className="flex justify-between gap-3">
                  <span className="text-muted-foreground">{a.name}</span>
                  <span>{rp(a.price)}</span>
                </div>
              ))}
          </div>
          <div className="flex items-end justify-between border-t pt-4">
            <span className="text-sm text-muted-foreground">Estimasi</span>
            <span className="font-display text-3xl" data-testid="estimate">{rp(est)}</span>
          </div>
          {state.error && (
            <p role="alert" className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>
                {state.error}{" "}
                {state.needLogin && (
                  <Link className="font-semibold underline" href={`/masuk?next=${encodeURIComponent(back)}`}>
                    Masuk
                  </Link>
                )}
              </span>
            </p>
          )}
          <Submit pending={pending} />
        </div>
      </aside>
    </form>
  );
}
