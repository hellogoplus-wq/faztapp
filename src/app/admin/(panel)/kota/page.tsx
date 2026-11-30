import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ActionForm } from "@/components/action-form";
import { AdminPage } from "@/components/admin/page";
import { Check, F } from "@/components/admin/form-bits";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { deleteCity, saveCity } from "../../actions";
import { CityLocationField } from "@/components/admin/city-location";

type City = Awaited<ReturnType<typeof db.city.findMany>>[number];

function CityForm({ city }: { city?: City }) {
  return (
    <ActionForm action={saveCity} submitLabel={city ? "Simpan kota" : "Tambah kota"} submitSize="default">
      {city && <input type="hidden" name="id" value={city.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <F label="Nama kota" name="name" defaultValue={city?.name} required />
        {!city && <F label="Slug URL" name="slug" placeholder="mis. bitung" />}
        <div className="space-y-1.5">
          <Label>Zona waktu</Label>
          <NativeSelect name="timezone" defaultValue={city?.timezone ?? "Asia/Makassar"} className="w-full">
            <NativeSelectOption value="Asia/Jakarta">WIB (Asia/Jakarta)</NativeSelectOption>
            <NativeSelectOption value="Asia/Makassar">WITA (Asia/Makassar)</NativeSelectOption>
            <NativeSelectOption value="Asia/Jayapura">WIT (Asia/Jayapura)</NativeSelectOption>
          </NativeSelect>
        </div>
        <F label="WhatsApp admin" name="whatsapp" defaultValue={city?.whatsapp ?? ""} placeholder="08xx / 628xx" />
        <F label="DP (%)" name="depositPercent" type="number" min={0} max={100} defaultValue={city?.depositPercent ?? 50} />
        <F label="Jeda antar sesi (menit)" name="bufferMinutes" type="number" min={0} defaultValue={city?.bufferMinutes ?? 60} />
      </div>
      <CityLocationField lat={city?.latitude} lng={city?.longitude} />
      <div className="space-y-1.5">
        <Label>Tentang kota ini (tampil di halaman kota)</Label>
        <Textarea name="about" rows={2} defaultValue={city?.about ?? ""} placeholder="mis. Spot favorit: Pantai Malalayang, Bukit Kasih, Kawasan Megamas." />
      </div>
      <div className="space-y-1.5">
        <Label>Instruksi pembayaran (tampil ke klien)</Label>
        <Textarea name="paymentInstructions" rows={3} defaultValue={city?.paymentInstructions ?? ""} placeholder="Nomor rekening / QRIS dan cara konfirmasi" />
      </div>
      <Check label="Aktif (tampil di situs)" name="active" defaultChecked={city?.active ?? true} />
    </ActionForm>
  );
}

export default async function CitiesPage() {
  await requirePagePerm("cities.manage");
  const cities = await db.city.findMany({ orderBy: { name: "asc" } });
  return (
    <AdminPage title="Kota" description="Kota baru langsung punya halaman booking sendiri setelah aktif dan harganya diisi.">
      <div className="space-y-3">
        {cities.map((c) => (
          <details key={c.id} className="rounded-2xl border">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4">
              <span className="font-medium">{c.name} <span className="text-sm text-muted-foreground">/kota/{c.slug}</span></span>
              <span className="flex gap-2">
                {c.latitude == null && <Badge variant="outline" className="text-amber-700">belum ada GPS</Badge>}
                {!c.active && <Badge variant="outline">nonaktif</Badge>}
              </span>
            </summary>
            <div className="space-y-5 border-t p-5">
              <CityForm city={c} />
              <ActionForm
                action={deleteCity}
                submitLabel={`Hapus ${c.name}`}
                submitVariant="destructive"
                submitSize="default"
                confirmText={`Hapus kota ${c.name}? Harga, hari libur, dan kupon khusus kota ini ikut terhapus.`}
                className="border-t pt-4"
              >
                <input type="hidden" name="id" value={c.id} />
              </ActionForm>
            </div>
          </details>
        ))}
        <details className="rounded-2xl border border-dashed">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 font-medium text-primary"><Plus className="size-4" /> Tambah kota</summary>
          <div className="border-t p-5"><CityForm /></div>
        </details>
      </div>
    </AdminPage>
  );
}
