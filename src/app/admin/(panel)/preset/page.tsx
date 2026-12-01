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
import { CalibrateForm } from "./calibrate-form";
import { PairDelete } from "./pair-delete";
import { scoreLabel } from "@/lib/lut-fit";
import { cn } from "@/lib/utils";
import { AlertTriangle } from "lucide-react";

const SOURCE = { LR_EXPORT: "export Lightroom tanpa preset", CAMERA_JPG: "JPG langsung dari kamera" } as const;
const METHOD = { PAIRS: "Kalibrasi pasangan foto", HALD: "HALD", CUBE: ".cube" } as const;

export const metadata = { title: "Preset warna" };

type Svc = { id: string; name: string };

function PresetFields({ services, p }: { services: Svc[]; p?: { id: string; name: string; strength: number; autoExposure: boolean; serviceId: string | null; isDefault: boolean; active: boolean; method: string } }) {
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
      {p?.method !== "PAIRS" && (
        <div className="space-y-1.5">
          <Label htmlFor={`file-${p?.id ?? "new"}`}>{p ? "Ganti file preset (opsional)" : "File HALD hasil export Lightroom, atau .cube"}</Label>
          <input id={`file-${p?.id ?? "new"}`} name="file" type="file" accept="image/png,image/jpeg,image/tiff,.cube" required={!p} className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-primary/10 file:px-3 file:py-2 file:font-medium file:text-primary" />
        </div>
      )}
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
    db.colorPreset.findMany({ orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }], include: { service: true, pairs: { orderBy: { createdAt: "asc" } }, _count: { select: { photos: true } } } }),
    db.service.findMany({ where: { active: true }, orderBy: { sort: "asc" }, select: { id: true, name: true } }),
  ]);

  return (
    <AdminPage title="Preset warna (auto-tone)" description="Foto yang diupload otomatis diberi warna preset Lightroom Fazt. Mempercepat SLA 24 jam & menghemat waktu editor.">
      <Panel title="Cara 1 (disarankan): Kalibrasi dari pasangan foto" description="Sistem belajar langsung dari foto asli & hasil Lightroom-nya. Hasil paling mirip Lightroom, termasuk white balance, profile, HSL, dan efek Highlights/Shadows." data-testid="calibrate-panel">
        <ol className="mb-5 list-decimal space-y-1.5 pl-5 text-sm">
          <li>Pilih <b>3–5 foto</b> dengan cahaya berbeda (siang terik, golden hour, indoor, kulit terang/gelap).</li>
          <li>Export tiap foto <b>2 kali</b> dari Lightroom: tanpa preset (&ldquo;sebelum&rdquo;) dan dengan preset Fazt (&ldquo;sesudah&rdquo;). JPG 2048 px sudah cukup. <b>Jangan crop/rotate</b> di antara keduanya.</li>
          <li>Upload berpasangan di bawah. Nanti fotografer harus upload jenis file yang <b>sama</b> dengan foto &ldquo;sebelum&rdquo; (export Lightroom tanpa preset, atau JPG kamera).</li>
        </ol>
        <CalibrateForm services={services} />
      </Panel>

      <details className="rounded-2xl border">
        <summary className="cursor-pointer px-5 py-4 text-sm font-semibold">Cara 2 (lanjutan): HALD atau file .cube</summary>
        <div className="space-y-3 border-t p-5 text-sm">
          <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-amber-900 dark:text-amber-200">
            Hanya cocok untuk preset <b>tanpa</b> Temp/Tint RAW, Highlights/Shadows/Whites/Blacks, Texture, Clarity, Dehaze, Grain, Vignette, dan Sharpening. Jika preset memakai slider tersebut, gunakan Cara 1.
          </p>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Download gambar HALD (512×512).</li>
            <li>Di Lightroom terapkan preset, lalu export <b>PNG atau TIFF</b>, sRGB, ukuran asli, tanpa sharpening/watermark (jangan JPG).</li>
            <li>Upload di form &ldquo;Tambah preset HALD / .cube&rdquo; paling bawah. Sistem memeriksa otomatis (JPG, putih jadi ungu, highlight terpotong).</li>
          </ol>
          <Button asChild variant="outline">
            <a href="/api/admin/preset/hald" download><Download /> Download HALD (fazt-hald-512.png)</a>
          </Button>
        </div>
      </details>

      {presets.map((p) => (
        <Panel
          key={p.id}
          title={p.name}
          description={`${METHOD[p.method as keyof typeof METHOD] ?? p.method}${p.sourceType ? ` · dari ${SOURCE[p.sourceType as keyof typeof SOURCE] ?? p.sourceType}` : ""} · ${p.service?.name ?? "Semua layanan"} · kekuatan ${p.strength}% · ${p._count.photos} foto di-auto-tone`}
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
              <p className="text-xs text-muted-foreground">{p.method === "PAIRS" ? "Sebelum · hasil auto-tone · target Lightroom" : "Kiri: sebelum · kanan: sesudah"}</p>
              {p.warnings && (
                <div className="space-y-1 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm" data-testid="preset-warnings">
                  {p.warnings.split("\n").map((w) => (
                    <p key={w} className="flex gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" /> {w}</p>
                  ))}
                </div>
              )}
              {p.method === "PAIRS" && (
                <div className="space-y-3 rounded-xl border p-3" data-testid="preset-score">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", { good: "bg-emerald-500/15 text-emerald-700", warn: "bg-amber-500/15 text-amber-700", bad: "bg-destructive/10 text-destructive", muted: "bg-muted" }[scoreLabel(p.fitScore).tone])}>
                      {scoreLabel(p.fitScore).label}
                    </span>
                    <span className="text-muted-foreground">selisih uji silang {p.fitScore?.toFixed(1)} · cakupan warna {((p.coverage ?? 0) * 100).toFixed(0)}% · {p.pairs.length} pasangan</span>
                  </div>
                  <ul className="divide-y text-xs">
                    {p.pairs.map((x) => (
                      <li key={x.id} className="flex items-center justify-between gap-2 py-1.5">
                        <span className="truncate">{x.name}</span>
                        <span className="flex items-center gap-2 tabular-nums text-muted-foreground">selisih {x.score?.toFixed(1) ?? "–"} <PairDelete id={x.id} name={x.name} /></span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-muted-foreground">Skor dihitung jujur: setiap pasangan diuji dengan preset yang dilatih tanpa pasangan itu. Tambah pasangan dengan cahaya berbeda untuk memperbaiki skor.</p>
                  <details>
                    <summary className="cursor-pointer text-sm font-medium text-primary">Tambah pasangan foto & latih ulang</summary>
                    <div className="pt-3"><CalibrateForm presetId={p.id} services={services} /></div>
                  </details>
                </div>
              )}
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

      <Panel title="Tambah preset HALD / .cube" description="Cara 2 (lanjutan). Untuk preset dari Lightroom, Cara 1 di atas lebih akurat.">
        <ActionForm action={savePreset} submitLabel={<><Wand2 /> Buat preset</>} submitSize="default">
          <PresetFields services={services} />
        </ActionForm>
      </Panel>
    </AdminPage>
  );
}
