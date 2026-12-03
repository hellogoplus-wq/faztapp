import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ActionForm } from "@/components/action-form";
import { AdminPage, Panel } from "@/components/admin/page";
import { Check, F } from "@/components/admin/form-bits";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { durationLabel } from "@/lib/catalog";
import { saveAddOn, savePackage, saveService } from "../../actions";
import { TranslationFields } from "@/components/admin/translation-fields";

type Pkg = { id: string; name: string; durationMin: number; maxPeople: number | null; selectionQuota: number | null; description: string | null; active: boolean; sort: number };

function PackageForm({ serviceId, pkg }: { serviceId: string; pkg?: Pkg }) {
  return (
    <ActionForm action={savePackage} submitLabel={pkg ? "Simpan paket" : "Tambah paket"} submitVariant={pkg ? "outline" : "default"} submitSize="default">
      <input type="hidden" name="serviceId" value={serviceId} />
      {pkg && <input type="hidden" name="id" value={pkg.id} />}
      <div className="grid gap-3 sm:grid-cols-5">
        <F label="Nama paket" name="name" defaultValue={pkg?.name} placeholder="mis. 1 jam" required className="sm:col-span-2" />
        <F label="Durasi (menit)" name="durationMin" type="number" min={5} defaultValue={pkg?.durationMin} required />
        <F label="Maks. orang" name="maxPeople" type="number" min={1} defaultValue={pkg?.maxPeople ?? ""} />
        <F label="Kuota pilih" name="selectionQuota" type="number" min={1} defaultValue={pkg?.selectionQuota ?? ""} />
      </div>
      <div className="grid gap-3 sm:grid-cols-5">
        <F label="Deskripsi" name="description" defaultValue={pkg?.description ?? ""} className="sm:col-span-4" />
        <F label="Urutan" name="sort" type="number" defaultValue={pkg?.sort ?? 0} />
      </div>
      <Check label="Aktif" name="active" defaultChecked={pkg?.active ?? true} />
    </ActionForm>
  );
}

export default async function CatalogPage() {
  await requirePagePerm("catalog.manage");
  const [services, addOns] = await Promise.all([
    db.service.findMany({ orderBy: { sort: "asc" }, include: { packages: { orderBy: { sort: "asc" } } } }),
    db.addOn.findMany({ orderBy: { sort: "asc" } }),
  ]);

  return (
    <AdminPage title="Layanan & Paket" description="Katalog berlaku untuk semua kota. Harga diatur per kota di menu Harga & Pajak. Paket tanpa harga tidak tampil ke klien.">
      {services.map((s) => (
        <Panel key={s.id} title={s.name} actions={!s.active ? <Badge variant="outline">nonaktif</Badge> : undefined}>
          <ActionForm action={saveService} submitLabel="Simpan layanan" submitVariant="outline" submitSize="default">
            <input type="hidden" name="id" value={s.id} />
            <div className="grid gap-3 sm:grid-cols-5">
              <F label="Nama layanan" name="name" defaultValue={s.name} className="sm:col-span-2" />
              <F label="Deskripsi" name="description" defaultValue={s.description ?? ""} className="sm:col-span-2" />
              <F label="Urutan" name="sort" type="number" defaultValue={s.sort} />
            </div>
            <TranslationFields idPrefix={`svc-${s.id}`} value={s.i18n} fields={[{ name: "name", label: "Nama layanan" }, { name: "description", label: "Deskripsi", textarea: true }]} />
            <Check label="Aktif" name="active" defaultChecked={s.active} />
          </ActionForm>
          <div className="mt-5 space-y-2">
            {s.packages.map((p) => (
              <details key={p.id} className="group rounded-xl border">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className="font-medium">{p.name}</span>
                  <span className="flex items-center gap-3 text-muted-foreground">
                    {durationLabel(p.durationMin)}
                    {p.maxPeople && ` · maks. ${p.maxPeople}`}
                    {!p.active && <Badge variant="outline">nonaktif</Badge>}
                  </span>
                </summary>
                <div className="border-t p-4"><PackageForm serviceId={s.id} pkg={p} /></div>
              </details>
            ))}
            <details className="rounded-xl border border-dashed">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium text-primary"><Plus className="size-4" /> Tambah paket</summary>
              <div className="border-t p-4"><PackageForm serviceId={s.id} /></div>
            </details>
          </div>
        </Panel>
      ))}

      <Panel title="Tambah layanan">
        <ActionForm action={saveService} submitLabel="Tambah layanan" submitSize="default">
          <div className="grid gap-3 sm:grid-cols-5">
            <F label="Nama layanan" name="name" placeholder="mis. Maternity" required className="sm:col-span-2" />
            <F label="Deskripsi" name="description" className="sm:col-span-2" />
            <F label="Urutan" name="sort" type="number" defaultValue={services.length} />
          </div>
          <TranslationFields idPrefix="svc-new" fields={[{ name: "name", label: "Nama layanan" }, { name: "description", label: "Deskripsi", textarea: true }]} />
          <Check label="Aktif" name="active" defaultChecked />
        </ActionForm>
      </Panel>

      <div className="space-y-3">
        <h2 className="text-2xl">Add-on</h2>
        <p className="text-sm text-muted-foreground">Add-on dengan &ldquo;tambah waktu sesi&rdquo; muncul sebagai pilihan klien saat sesi berakhir (harganya diisi per kota). &ldquo;Maks. jumlah&rdquo; &gt; 1 = klien bisa memilih beberapa (mis. tambahan orang × 3), harga dikali jumlahnya.</p>
        <div className="grid gap-4 md:grid-cols-2">
          {addOns.map((a) => (
            <Panel key={a.id}>
              <ActionForm action={saveAddOn} submitLabel="Simpan" submitVariant="outline" submitSize="default">
                <input type="hidden" name="id" value={a.id} />
                <F label="Nama" name="name" defaultValue={a.name} />
                <F label="Deskripsi" name="description" defaultValue={a.description ?? ""} />
                <F label="Tambah waktu sesi (menit)" name="extraMinutes" type="number" min={0} defaultValue={a.extraMinutes ?? ""} placeholder="kosong = bukan tambah waktu" />
                <div className="grid grid-cols-2 gap-3">
                  <F label="Maks. jumlah per booking" name="maxQty" type="number" min={1} max={50} defaultValue={a.maxQty} />
                  <F label="Satuan (opsional)" name="unitLabel" defaultValue={a.unitLabel ?? ""} placeholder="mis. orang" />
                </div>
                <Check label="Aktif" name="active" defaultChecked={a.active} />
              </ActionForm>
            </Panel>
          ))}
          <Panel className="border-dashed">
            <ActionForm action={saveAddOn} submitLabel="Tambah add-on" submitSize="default">
              <F label="Nama add-on baru" name="name" placeholder="mis. Tambahan 1 orang" required />
              <F label="Deskripsi" name="description" />
              <F label="Tambah waktu sesi (menit)" name="extraMinutes" type="number" min={0} placeholder="kosong = bukan tambah waktu" />
              <div className="grid grid-cols-2 gap-3">
                <F label="Maks. jumlah per booking" name="maxQty" type="number" min={1} max={50} defaultValue={1} />
                <F label="Satuan (opsional)" name="unitLabel" placeholder="mis. orang" />
              </div>
              <Check label="Aktif" name="active" defaultChecked />
            </ActionForm>
          </Panel>
        </div>
      </div>
    </AdminPage>
  );
}
