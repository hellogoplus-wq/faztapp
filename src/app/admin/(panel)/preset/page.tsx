import { Download, Trash2, Wand2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ActionForm } from "@/components/action-form";
import { AdminPage, Panel } from "@/components/admin/page";
import { Check, F } from "@/components/admin/form-bits";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { deletePreset, savePreset } from "../../actions";
import { TryPreset } from "./try-preset";

export const metadata = { title: "Preset warna" };

type Svc = { id: string; name: string };

function PresetFields({ services, p }: { services: Svc[]; p?: { id: string; name: string; strength: number; autoExposure: boolean; serviceId: string | null; isDefault: boolean; active: boolean } }) {
  return (
    <>
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <F label="Nama preset" name="name" defaultValue={p?.name} placeholder="Fazt style" required />
        <div className="space-y-1.5">
          <Label>Untuk layanan</Label>
          <NativeSelect name="serviceId" defaultValue={p?.serviceId ?? ""} className="w-full">
            <NativeSelectOption value="">Semua layanan</NativeSelectOption>
            {services.map((s) => <NativeSelectOption key={s.id} value={s.id}>{s.name}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <F label="Kekuatan (%)" name="strength" type="number" min={0} max={100} defaultValue={p?.strength ?? 100} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`file-${p?.id ?? "new"}`}>{p ? "Ganti file preset (opsional)" : "File HALD hasil export Lightroom, atau .cube"}</Label>
        <input id={`file-${p?.id ?? "new"}`} name="file" type="file" accept="image/png,image/jpeg,image/tiff,.cube" required={!p} className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-primary/10 file:px-3 file:py-2 file:font-medium file:text-primary" />
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <Check label="Auto-exposure ringan (cerahkan foto yang under)" name="autoExposure" defaultChecked={p?.autoExposure ?? true} />
        <Check label="Preset default" name="isDefault" defaultChecked={p?.isDefault ?? false} />
        {p && <Check label="Aktif" name="active" defaultChecked={p.active} />}
      </div>
    </>
  );
}

export default async function PresetsPage() {
  await requirePagePerm("gallery.publish");
  const [presets, services] = await Promise.all([
    db.colorPreset.findMany({ orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }], include: { service: true, _count: { select: { photos: true } } } }),
    db.service.findMany({ where: { active: true }, orderBy: { sort: "asc" }, select: { id: true, name: true } }),
  ]);

  return (
    <AdminPage title="Preset warna (auto-tone)" description="Foto yang diupload otomatis diberi warna preset Lightroom Fazt. Mempercepat SLA 24 jam & menghemat waktu editor.">
      <Panel title="Cara membuat preset dari Lightroom">
        <ol className="list-decimal space-y-1.5 pl-5 text-sm">
          <li>Download gambar HALD di bawah (512×512, terlihat seperti kotak-kotak warna).</li>
          <li>Import ke Lightroom → terapkan <b>preset Fazt style</b>. Jangan crop, jangan pakai masking/healing/vignette (efek lokal tidak terbawa).</li>
          <li>Export: format <b>PNG atau TIFF</b> (atau JPG kualitas 100), color space <b>sRGB</b>, <b>ukuran asli</b> (jangan resize), tanpa watermark.</li>
          <li>Upload file hasil export di form &ldquo;Tambah preset&rdquo;. Selesai. Punya file <code>.cube</code> dari Photoshop/Resolve? Bisa langsung diupload juga.</li>
        </ol>
        <Button asChild variant="outline" className="mt-4">
          <a href="/api/admin/preset/hald" download><Download /> Download HALD (fazt-hald-512.png)</a>
        </Button>
        <p className="mt-3 text-xs text-muted-foreground">
          Yang ikut: warna & tone (white balance relatif, kurva, HSL, split toning, kontras, profile). Yang tidak ikut: exposure per foto, crop, masking, retouch, noise reduction.
        </p>
      </Panel>

      {presets.map((p) => (
        <Panel
          key={p.id}
          title={p.name}
          description={`${p.service?.name ?? "Semua layanan"} · kekuatan ${p.strength}% · ${p._count.photos} foto di-auto-tone`}
          actions={
            <div className="flex gap-1.5">
              {p.isDefault && <Badge>Default</Badge>}
              {!p.active && <Badge variant="outline">Nonaktif</Badge>}
            </div>
          }
          data-testid="preset"
        >
          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <div className="space-y-2">
              {p.previewKey && <img src={`/api/admin/preset/${p.id}/preview?v=${p.previewKey}`} alt={`Pratinjau ${p.name}: sebelum | sesudah`} className="w-full rounded-xl border" />}
              <p className="text-xs text-muted-foreground">Kiri: sebelum · kanan: sesudah</p>
              <TryPreset presetId={p.id} strength={p.strength} />
            </div>
            <div className="space-y-4">
              <ActionForm action={savePreset} submitLabel="Simpan" submitSize="default" submitVariant="outline">
                <PresetFields services={services} p={p} />
              </ActionForm>
              <form action={deletePreset.bind(null, p.id)}>
                <ConfirmButton message={`Hapus preset ${p.name}?`} className="inline-flex items-center gap-1.5 text-sm text-destructive hover:underline">
                  <Trash2 className="size-4" /> Hapus preset
                </ConfirmButton>
              </form>
            </div>
          </div>
        </Panel>
      ))}

      <Panel title="Tambah preset" description={presets.length ? undefined : "Belum ada preset. Buat yang pertama dan jadikan default."}>
        <ActionForm action={savePreset} submitLabel={<><Wand2 /> Buat preset</>} submitSize="default">
          <PresetFields services={services} />
        </ActionForm>
      </Panel>
    </AdminPage>
  );
}
