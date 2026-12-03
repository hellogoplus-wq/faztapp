import { ExternalLink, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm } from "@/components/action-form";
import { AdminPage } from "@/components/admin/page";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Check, F } from "@/components/admin/form-bits";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { deletePromo, savePromo } from "../../actions";
import { TranslationFields } from "@/components/admin/translation-fields";

type P = Awaited<ReturnType<typeof db.promo.findMany>>[number];
const TZ = "Asia/Makassar";
const d = (x: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(x);
const t = (x: Date) => x.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const fmt = (x: Date) => x.toLocaleDateString("id-ID", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });

function status(p: P) {
  const now = new Date();
  if (!p.active) return <Badge variant="outline">nonaktif</Badge>;
  if (now < p.startAt) return <Badge variant="secondary">terjadwal</Badge>;
  if (now > p.endAt) return <Badge variant="outline">selesai</Badge>;
  return <Badge>berjalan</Badge>;
}

export default async function PromoAdmin() {
  await requirePagePerm("content.manage");
  const [promos, cities, coupons] = await Promise.all([
    db.promo.findMany({ orderBy: [{ startAt: "desc" }] }),
    db.city.findMany({ orderBy: { name: "asc" } }),
    db.coupon.findMany({ where: { active: true, clientId: null }, orderBy: { createdAt: "desc" }, select: { code: true, name: true } }),
  ]);
  const cityName = new Map(cities.map((c) => [c.id, c.name]));

  const Form = ({ p }: { p?: P }) => (
    <ActionForm action={savePromo} submitLabel={p ? "Simpan promo" : "Buat promo"} submitSize="default" submitVariant={p ? "outline" : "default"}>
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <F label="Judul" name="title" defaultValue={p?.title} placeholder="Launch deal Fazt Manado" required className="sm:col-span-2" />
        <F label="Label kecil (opsional)" name="badge" defaultValue={p?.badge ?? ""} placeholder="Launch deal / Xmas promo" />
      </div>
      <div className="space-y-1.5">
        <Label>Isi / keterangan</Label>
        <Textarea name="body" rows={3} defaultValue={p?.body ?? ""} placeholder="Diskon 20% untuk 20 booking pertama…" />
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <F label="Mulai (tanggal)" name="startDate" type="date" defaultValue={p ? d(p.startAt) : ""} required />
        <F label="Jam mulai" name="startTime" type="time" defaultValue={p ? t(p.startAt) : "00:00"} />
        <F label="Selesai (tanggal)" name="endDate" type="date" defaultValue={p ? d(p.endAt) : ""} required />
        <F label="Jam selesai" name="endTime" type="time" defaultValue={p ? t(p.endAt) : "23:59"} />
      </div>
      <div className="space-y-1.5">
        <Label>Target kota</Label>
        <div className="flex flex-wrap gap-3">
          {cities.map((c) => (
            <label key={c.id} className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5">
              <input type="checkbox" name="cityIds" value={c.id} defaultChecked={p?.cityIds.includes(c.id)} className="accent-[var(--primary)]" />
              {c.name}
            </label>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Tidak dicentang semua = berlaku di semua kota (popup juga tampil di beranda). Dicentang = hanya di halaman kota itu.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor={`cpn-${p?.id ?? "new"}`}>Kode kupon (opsional)</Label>
          <Input id={`cpn-${p?.id ?? "new"}`} name="couponCode" defaultValue={p?.couponCode ?? ""} list="coupon-codes" placeholder="NATAL10" className="uppercase" />
        </div>
        <F label="Teks tombol" name="ctaLabel" defaultValue={p?.ctaLabel ?? ""} placeholder="Booking sekarang" />
        <F label="Link tombol" name="ctaUrl" defaultValue={p?.ctaUrl ?? ""} placeholder="/kota/manado" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-2">
          <Label>Gambar (opsional, maks. 8 MB)</Label>
          <Input name="image" type="file" accept="image/*" />
          {p?.imageKey && (
            <div className="flex items-center gap-3">
              <img src={`/api/promo/${p.id}/image?v=${p.imageKey.split("/").pop()}`} alt="" className="h-14 rounded-md object-cover" />
              <Check label="Hapus gambar" name="removeImage" />
            </div>
          )}
        </div>
        <F label="Urutan" name="sort" type="number" defaultValue={p?.sort ?? 0} />
      </div>
      <TranslationFields
        idPrefix={`promo-${p?.id ?? "new"}`}
        value={p?.i18n}
        fields={[
          { name: "title", label: "Judul" },
          { name: "body", label: "Isi", textarea: true },
          { name: "badge", label: "Badge" },
          { name: "ctaLabel", label: "Teks tombol" },
        ]}
      />
      <div className="flex flex-wrap gap-5">
        <Check label="Tampilkan sebagai popup" name="showPopup" defaultChecked={p?.showPopup ?? true} />
        <Check label="Aktif" name="active" defaultChecked={p?.active ?? true} />
      </div>
    </ActionForm>
  );

  return (
    <AdminPage
      title="Promo"
      description="Launch deal & promo musiman. Tampil di /promo, landing page, halaman kota, dan sebagai popup selama periode berlaku (WITA)."
      actions={<Button asChild variant="outline" size="sm"><Link href="/promo" target="_blank"><ExternalLink /> Lihat halaman</Link></Button>}
    >
      <datalist id="coupon-codes">{coupons.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</datalist>
      <div className="space-y-3">
        {promos.map((p) => (
          <details key={p.id} className="rounded-2xl border" data-testid="promo-row">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-5 py-4">
              <span className="flex items-center gap-3 font-medium">{p.title} {status(p)}</span>
              <span className="text-sm text-muted-foreground">
                {fmt(p.startAt)} – {fmt(p.endAt)} · {p.cityIds.length ? p.cityIds.map((id) => cityName.get(id)).join(", ") : "semua kota"}
              </span>
            </summary>
            <div className="space-y-3 border-t p-5">
              <Form p={p} />
              <form action={deletePromo.bind(null, p.id)}>
                <ConfirmButton message={`Hapus promo "${p.title}"?`} className="inline-flex items-center gap-1.5 text-sm text-destructive hover:underline">
                  <Trash2 className="size-4" /> Hapus promo
                </ConfirmButton>
              </form>
            </div>
          </details>
        ))}
        <details className="rounded-2xl border border-dashed" open={promos.length === 0}>
          <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 font-medium text-primary"><Plus className="size-4" /> Buat promo</summary>
          <div className="border-t p-5"><Form /></div>
        </details>
      </div>
    </AdminPage>
  );
}
