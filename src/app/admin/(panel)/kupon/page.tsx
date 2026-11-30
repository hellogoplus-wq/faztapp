import { Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ActionForm } from "@/components/action-form";
import { AdminPage, Panel } from "@/components/admin/page";
import { Check, F } from "@/components/admin/form-bits";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { BIRTHDAY_PERCENT } from "@/lib/coupon";
import { rupiah } from "@/lib/pricing";
import { deleteCoupon, saveCoupon } from "../../actions";

type C = Awaited<ReturnType<typeof load>>["coupons"][number];
const ymd = (d: Date | null) => (d ? new Date(d.getTime() + 8 * 3_600_000).toISOString().slice(0, 10) : "");

async function load() {
  const [coupons, cities, birthday] = await Promise.all([
    db.coupon.findMany({
      where: { kind: "MANUAL" },
      orderBy: { createdAt: "desc" },
      include: { city: true, _count: { select: { redemptions: true } } },
    }),
    db.city.findMany({ orderBy: { name: "asc" } }),
    db.coupon.aggregate({ where: { kind: "BIRTHDAY" }, _count: true }),
  ]);
  const usedBirthday = await db.couponRedemption.count({ where: { coupon: { kind: "BIRTHDAY" } } });
  return { coupons, cities, birthday: birthday._count, usedBirthday };
}

export default async function CouponsPage() {
  await requirePagePerm("coupons.manage");
  const { coupons, cities, birthday, usedBirthday } = await load();

  const Form = ({ c }: { c?: C }) => (
    <ActionForm action={saveCoupon} submitLabel={c ? "Simpan kupon" : "Buat kupon"} submitSize="default" submitVariant={c ? "outline" : "default"}>
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="grid gap-3 sm:grid-cols-4">
        <F label="Kode" name="code" defaultValue={c?.code} placeholder="WISUDA25" required className="uppercase" />
        <F label="Nama kupon" name="name" defaultValue={c?.name} placeholder="Promo wisuda Desember" required className="sm:col-span-2" />
        <div className="space-y-1.5">
          <Label>Jenis</Label>
          <NativeSelect name="type" defaultValue={c?.type ?? "PERCENT"} className="w-full">
            <NativeSelectOption value="PERCENT">Persen (%)</NativeSelectOption>
            <NativeSelectOption value="AMOUNT">Potongan harga (Rp)</NativeSelectOption>
          </NativeSelect>
        </div>
        <F label="Nilai (% atau Rp)" name="value" inputMode="numeric" defaultValue={c?.value} required />
        <F label="Maks. potongan (Rp, opsional)" name="maxDiscount" inputMode="numeric" defaultValue={c?.maxDiscount ?? ""} />
        <F label="Min. transaksi (Rp, opsional)" name="minSubtotal" inputMode="numeric" defaultValue={c?.minSubtotal ?? ""} />
        <div className="space-y-1.5">
          <Label>Kota</Label>
          <NativeSelect name="cityId" defaultValue={c?.cityId ?? ""} className="w-full">
            <NativeSelectOption value="">Semua kota</NativeSelectOption>
            {cities.map((x) => <NativeSelectOption key={x.id} value={x.id}>{x.name}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <F label="Berlaku mulai" name="validFrom" type="date" defaultValue={ymd(c?.validFrom ?? null)} />
        <F label="Berlaku sampai" name="validUntil" type="date" defaultValue={ymd(c?.validUntil ?? null)} />
        <F label="Kuota total (opsional)" name="usageLimit" type="number" min={1} defaultValue={c?.usageLimit ?? ""} />
        <F label="Maks. per klien" name="perClientLimit" type="number" min={1} defaultValue={c?.perClientLimit ?? 1} />
      </div>
      <Check label="Aktif" name="active" defaultChecked={c?.active ?? true} />
    </ActionForm>
  );

  return (
    <AdminPage title="Kupon" description="Potongan dihitung sebelum pajak. Klien memasukkan kode di form booking.">
      <Panel title="Kupon ulang tahun (otomatis)">
        <p className="text-sm text-muted-foreground">
          Klien yang mengisi tanggal lahir di akunnya otomatis mendapat kupon {BIRTHDAY_PERCENT}% pribadi, berlaku 7 hari sebelum
          sampai 30 hari setelah ulang tahun, sekali pakai. Sudah dibuat: {birthday} · dipakai: {usedBirthday}.
        </p>
      </Panel>

      <div className="space-y-3">
        {coupons.map((c) => (
          <details key={c.id} className="rounded-2xl border" data-testid="coupon-row">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-5 py-4">
              <span className="flex items-center gap-3">
                <span className="rounded-md bg-primary/10 px-2 py-1 font-mono text-sm font-semibold text-primary">{c.code}</span>
                <span className="font-medium">{c.name}</span>
                {!c.active && <Badge variant="outline">nonaktif</Badge>}
              </span>
              <span className="text-sm text-muted-foreground">
                {c.type === "PERCENT" ? `${c.value}%` : rupiah(c.value)} · {c.city?.name ?? "semua kota"} · dipakai {c._count.redemptions}
                {c.usageLimit ? `/${c.usageLimit}` : ""}
              </span>
            </summary>
            <div className="space-y-4 border-t p-5">
              <Form c={c} />
              <form action={deleteCoupon.bind(null, c.id)}>
                <button className="inline-flex items-center gap-1.5 text-sm text-destructive hover:underline">
                  <Trash2 className="size-4" /> {c._count.redemptions ? "Nonaktifkan (sudah pernah dipakai)" : "Hapus kupon"}
                </button>
              </form>
            </div>
          </details>
        ))}
        <details className="rounded-2xl border border-dashed" open={coupons.length === 0}>
          <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 font-medium text-primary"><Plus className="size-4" /> Buat kupon</summary>
          <div className="border-t p-5"><Form /></div>
        </details>
      </div>
    </AdminPage>
  );
}
