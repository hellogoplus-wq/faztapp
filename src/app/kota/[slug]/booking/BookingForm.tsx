"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { attributionPayload, track } from "@/lib/track-client";
import { AlertCircle, Loader2, Minus, Plus, TicketPercent, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import { createBooking, getSlots, previewCoupon, type BookingFormState, type SlotsResult } from "./actions";
import { cn } from "@/lib/utils";

type Pkg = { id: string; name: string; price: number; foreign?: number | null; maxPeople: number | null };
type Props = {
  citySlug: string;
  me: { name: string; phone: string; email: string } | null;
  services: { name: string; packages: Pkg[] }[];
  addOns: { id: string; name: string; price: number; maxQty: number; unitLabel: string | null }[];
  defaultPackageId?: string;
  myCoupons?: { code: string; name: string }[];
  /** Kota luar negeri: harga tampil dalam mata uang kota, ditagih Rupiah sesuai kurs. */
  currency?: { code: string; rate: number } | null;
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

export function BookingForm({ citySlug, me, services, addOns, defaultPackageId, myCoupons = [], currency = null }: Props) {
  const [state, action, pending] = useActionState<BookingFormState, FormData>(createBooking, {});
  const router = useRouter();
  // Tombol aktif setelah halaman siap: mencegah form terkirim lewat URL (berisi password) sebelum JS jalan.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const pathname = usePathname();
  const search = useSearchParams();
  const all = services.flatMap((s) => s.packages);
  const [pkgId, setPkgId] = useState(all.some((p) => p.id === defaultPackageId) ? defaultPackageId! : all[0]?.id ?? "");
  const [qty, setQty] = useState<Record<string, number>>({});
  const picked = addOns.filter((a) => (qty[a.id] ?? 0) > 0).map((a) => ({ id: a.id, qty: qty[a.id] }));
  const pkg = all.find((p) => p.id === pkgId);
  const gross = (pkg?.price ?? 0) + addOns.reduce((s, a) => s + a.price * (qty[a.id] ?? 0), 0);
  // Pilihan jam: diambil dari server sesuai tanggal & durasi paket (kapasitas fotografer + jeda antar sesi).
  const qDate = search.get("tanggal") ?? "";
  const qTime = search.get("jam") ?? "";
  const [date, setDate] = useState(/^\d{4}-\d{2}-\d{2}$/.test(qDate) ? qDate : "");
  const [time, setTime] = useState("");
  const [slots, setSlots] = useState<SlotsResult | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const wantTime = useRef(/^\d{2}:\d{2}$/.test(qTime) ? qTime : "");
  useEffect(() => {
    if (!date || !pkgId) {
      setSlots(null);
      return;
    }
    let stale = false;
    setLoadingSlots(true);
    getSlots({ citySlug, packageId: pkgId, date }).then((r) => {
      if (stale) return;
      setSlots(r);
      setLoadingSlots(false);
      setTime((cur) => {
        const keep = cur || wantTime.current;
        wantTime.current = "";
        return r.slots.some((x) => x.time === keep && x.available) ? keep : "";
      });
    });
    return () => {
      stale = true;
    };
  }, [date, pkgId, citySlug]);
  const setAddOn = (id: string, n: number) => {
    const next = { ...qty, [id]: n };
    setQty(next);
    if (applied) applyCoupon(applied.code, pkgId, addOns.filter((a) => (next[a.id] ?? 0) > 0).map((a) => ({ id: a.id, qty: next[a.id] })));
  };
  const [codeInput, setCodeInput] = useState("");
  const [applied, setApplied] = useState<{ code: string; name: string; discount: number } | null>(null);
  const [checking, setChecking] = useState(false);
  const est = Math.max(0, gross - (applied?.discount ?? 0));

  async function applyCoupon(code: string, pkgOverride = pkgId, addOverride = picked) {
    if (!code.trim()) return;
    setChecking(true);
    const r = await previewCoupon({ citySlug, packageId: pkgOverride, addOns: addOverride, code });
    setChecking(false);
    if (r.ok) {
      setApplied({ code: r.code, name: r.name, discount: r.discount });
      toast.success(`Kupon ${r.code} dipakai: hemat Rp${r.discount.toLocaleString("id-ID")}`);
      setCodeInput(r.code);
    } else {
      setApplied(null);
      toast.error(`Kupon: ${r.reason}`);
    }
  }
  // Diisi setelah halaman siap: tanggal dari jam browser bisa beda dengan server saat lewat tengah malam.
  const [today, setToday] = useState<string | undefined>(undefined);
  useEffect(() => setToday(new Date().toISOString().slice(0, 10)), []);
  useEffect(() => track("InitiateCheckout", { content_name: `Booking ${citySlug}` }), [citySlug]);
  // Datang dari link ajak teman (?ref=KODE): kode langsung terisi di kolom kupon.
  useEffect(() => {
    try {
      const ref = localStorage.getItem("fazt-ref");
      if (ref) setCodeInput((v) => v || ref);
    } catch {}
  }, []);
  const back = `${pathname}${search.toString() ? `?${search}` : ""}`;
  // Jadwal penuh, libur, kupon ditolak, dll. tampil sebagai popup.
  useEffect(() => {
    if (!state.error) return;
    toast.error(state.error, {
      duration: 8000,
      action: state.needLogin ? { label: "Masuk", onClick: () => router.push(`/masuk?next=${encodeURIComponent(back)}`) } : undefined,
    });
  }, [state, back, router]);

  return (
    <form
      method="post"
      className="grid gap-6 lg:grid-cols-[1fr_340px]"
      // onSubmit (bukan prop action): isian tidak hilang saat booking ditolak, mis. jadwal bentrok.
      onSubmit={(e) => {
        e.preventDefault();
        if (!time) {
          toast.error(date ? "Pilih jam mulai yang tersedia" : "Pilih tanggal dulu, lalu pilih jam");
          document.getElementById("slot-grid")?.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
        const data = new FormData(e.currentTarget);
        data.set("attribution", attributionPayload()); // sumber kunjungan (iklan/UTM) untuk laporan marketing
        startTransition(() => action(data));
      }}
    >
      <input type="hidden" name="citySlug" value={citySlug} />
      <div className="space-y-5">
        <Section title="Paket">
          <Field id="packageId" label="Pilih paket">
            <NativeSelect
              id="packageId"
              name="packageId"
              value={pkgId}
              onChange={(e) => {
                setPkgId(e.target.value);
                if (applied) applyCoupon(applied.code, e.target.value);
              }}
              required
              className="w-full"
            >
              {services.map((s) => (
                <NativeSelectOptGroup key={s.name} label={s.name}>
                  {s.packages.map((p) => (
                    <NativeSelectOption key={p.id} value={p.id}>
                      {p.name} · {currency && p.foreign ? `${p.foreign.toLocaleString("en-US")} ${currency.code} (${rp(p.price)})` : rp(p.price)}
                    </NativeSelectOption>
                  ))}
                </NativeSelectOptGroup>
              ))}
            </NativeSelect>
          </Field>
          {addOns.length > 0 && (
            <div className="space-y-2">
              <Label>Tambahan</Label>
              {addOns.map((a) => {
                const n = qty[a.id] ?? 0;
                return (
                  <div key={a.id} data-testid="addon" className={cn("flex items-center gap-3 rounded-lg border p-3 text-sm", n > 0 && "border-primary bg-primary/5")}>
                    <input type="hidden" name={`addon_${a.id}`} value={n} />
                    {a.maxQty > 1 ? (
                      <>
                        <span className="flex-1">
                          {a.name}
                          <span className="block text-xs text-muted-foreground">+{rp(a.price)}{a.unitLabel ? ` / ${a.unitLabel}` : " / item"} · maks. {a.maxQty}</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button type="button" aria-label={`Kurangi ${a.name}`} disabled={n === 0} onClick={() => setAddOn(a.id, n - 1)} className="grid size-8 place-items-center rounded-full border disabled:opacity-40 hover:bg-muted">
                            <Minus className="size-4" />
                          </button>
                          <span className="w-7 text-center font-semibold tabular-nums" aria-live="polite" data-testid={`addon-qty-${a.id}`}>{n}</span>
                          <button type="button" aria-label={`Tambah ${a.name}`} disabled={n >= a.maxQty} onClick={() => setAddOn(a.id, n + 1)} className="grid size-8 place-items-center rounded-full border disabled:opacity-40 hover:bg-muted">
                            <Plus className="size-4" />
                          </button>
                        </div>
                      </>
                    ) : (
                      <label className="flex flex-1 cursor-pointer items-center gap-3">
                        <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={n > 0} onChange={(e) => setAddOn(a.id, e.target.checked ? 1 : 0)} />
                        <span className="flex-1">{a.name}</span>
                        <span className="font-medium">+{rp(a.price)}</span>
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Section>

        <Section title="Jadwal & lokasi">
          <Field id="date" label="Tanggal">
            <Input id="date" name="date" type="date" min={today} required className="h-10 sm:max-w-60" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <div className="space-y-2" id="slot-grid">
            <input type="hidden" name="time" value={time} />
            <Label>Jam mulai</Label>
            {!date ? (
              <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm text-muted-foreground">Pilih tanggal dulu, jam yang tersedia akan muncul di sini.</p>
            ) : loadingSlots && !slots ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Mengecek jadwal…</p>
            ) : slots?.offDay ? (
              <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">Fazt sedang libur di tanggal ini. Pilih tanggal lain ya.</p>
            ) : slots && slots.slots.length ? (
              <>
                <div role="radiogroup" aria-label="Jam mulai" className={cn("grid grid-cols-4 gap-2 sm:grid-cols-6", loadingSlots && "opacity-60")} data-testid="slots">
                  {slots.slots.map((x) => (
                    <button
                      key={x.time}
                      type="button"
                      role="radio"
                      aria-checked={time === x.time}
                      data-slot={x.time}
                      disabled={!x.available}
                      title={x.available ? "Tersedia" : x.reason === "PAST" ? "Sudah lewat / terlalu mepet" : "Penuh"}
                      onClick={() => setTime(x.time)}
                      className={cn(
                        "h-10 rounded-lg border text-sm font-medium tabular-nums transition-colors",
                        x.available ? "hover:border-primary hover:bg-primary/5" : "cursor-not-allowed bg-muted/50 text-muted-foreground/60 line-through",
                        time === x.time && "border-primary bg-primary text-primary-foreground hover:bg-primary",
                      )}
                    >
                      {x.time}
                    </button>
                  ))}
                </div>
                {slots.slots.every((x) => !x.available) ? (
                  <p className="text-sm text-amber-700 dark:text-amber-300">Semua jam di tanggal ini sudah penuh. Coba tanggal lain.</p>
                ) : (
                  <p className="text-xs text-muted-foreground">Jam yang dicoret sudah penuh. Durasi sesi mengikuti paket.</p>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{slots?.error ?? "Tidak ada jam yang cocok untuk paket ini."}</p>
            )}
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
              .filter((a) => (qty[a.id] ?? 0) > 0)
              .map((a) => (
                <div key={a.id} className="flex justify-between gap-3">
                  <span className="text-muted-foreground">{a.name}{qty[a.id] > 1 ? ` × ${qty[a.id]}` : ""}</span>
                  <span>{rp(a.price * qty[a.id])}</span>
                </div>
              ))}
            {date && time && (
              <div className="flex justify-between gap-3 border-t pt-2" data-testid="picked-slot">
                <span className="text-muted-foreground">Jadwal</span>
                <span className="font-medium">{new Date(`${date}T00:00:00`).toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short" })} · {time}</span>
              </div>
            )}
          </div>
          <div className="space-y-2 border-t pt-4">
            <input type="hidden" name="coupon" value={applied?.code ?? ""} />
            {applied ? (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400" data-testid="coupon-applied">
                <span className="flex items-center gap-1.5"><TicketPercent className="size-4" /> {applied.code}</span>
                <span className="flex items-center gap-2">
                  −{rp(applied.discount)}
                  <button type="button" aria-label="Hapus kupon" onClick={() => { setApplied(null); setCodeInput(""); }}><X className="size-4" /></button>
                </span>
              </div>
            ) : (
              <div className="flex gap-2">
                <Input
                  aria-label="Kode kupon"
                  placeholder="Kode kupon"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      applyCoupon(codeInput);
                    }
                  }}
                  className="h-9 uppercase"
                />
                <Button type="button" variant="outline" className="h-9" disabled={checking} onClick={() => applyCoupon(codeInput)}>
                  {checking ? <Loader2 className="animate-spin" /> : "Pakai"}
                </Button>
              </div>
            )}
            {!applied && myCoupons.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {myCoupons.map((c) => (
                  <button key={c.code} type="button" onClick={() => applyCoupon(c.code)} className="rounded-full border border-dashed border-primary/50 px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/5">
                    🎟 {c.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-end justify-between border-t pt-4">
            <span className="text-sm text-muted-foreground">Estimasi</span>
            <span className="font-display text-3xl" data-testid="estimate">{rp(est)}</span>
          </div>
          {currency && (
            <p className="-mt-2 text-right text-xs text-muted-foreground" data-testid="fx-note">
              Dibayar dalam Rupiah · kurs Rp{currency.rate.toLocaleString("id-ID")}/{currency.code}
            </p>
          )}
          <Submit pending={pending || !ready} />
          <p className="text-center text-xs text-muted-foreground" data-testid="booking-legal">
            Dengan mengirim booking, kamu menyetujui{" "}
            <Link href="/syarat" target="_blank" className="underline hover:text-foreground">Syarat Layanan</Link> dan{" "}
            <Link href="/privasi" target="_blank" className="underline hover:text-foreground">Kebijakan Privasi</Link> Fazt.
          </p>
        </div>
      </aside>
    </form>
  );
}
