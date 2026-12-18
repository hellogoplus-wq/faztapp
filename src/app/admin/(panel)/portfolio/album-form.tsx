import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ActionForm } from "@/components/action-form";
import { F, Check } from "@/components/admin/form-bits";
import { TranslationFields } from "@/components/admin/translation-fields";
import { saveAlbum } from "../../actions";

type A = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  story: string | null;
  serviceId: string | null;
  cityId: string | null;
  eventDate: Date | null;
  featured: boolean;
  active: boolean;
  sort: number;
  downloadHash: string | null;
  internal: boolean;
  viewHash: string | null;
  i18n: unknown;
};

/** Form buat/ubah album portfolio. Album baru → setelah simpan langsung ke halaman upload foto. */
export function AlbumForm({ a, services, cities }: { a?: A; services: { id: string; name: string }[]; cities: { id: string; name: string }[] }) {
  return (
    <ActionForm action={saveAlbum} submitLabel={a ? "Simpan album" : "Buat album & upload foto"} submitSize="default" data-testid="album-form">
      {a && <input type="hidden" name="id" value={a.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <F label="Judul album" name="title" defaultValue={a?.title} placeholder="Wedding Rina & Dimas" required className="sm:col-span-2" />
        <F label="Subjudul (opsional)" name="subtitle" defaultValue={a?.subtitle ?? ""} placeholder="Akad & resepsi, Bunaken" />
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor={`al-svc-${a?.id ?? "new"}`}>Layanan</Label>
          <NativeSelect id={`al-svc-${a?.id ?? "new"}`} name="serviceId" defaultValue={a?.serviceId ?? ""} className="w-full">
            <NativeSelectOption value="">Tanpa kategori</NativeSelectOption>
            {services.map((s) => <NativeSelectOption key={s.id} value={s.id}>{s.name}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`al-city-${a?.id ?? "new"}`}>Kota</Label>
          <NativeSelect id={`al-city-${a?.id ?? "new"}`} name="cityId" defaultValue={a?.cityId ?? ""} className="w-full">
            <NativeSelectOption value="">–</NativeSelectOption>
            {cities.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <F label="Tanggal acara" name="eventDate" type="date" defaultValue={a?.eventDate ? a.eventDate.toISOString().slice(0, 10) : ""} />
        <F label="Urutan" name="sort" type="number" defaultValue={a?.sort ?? 0} />
      </div>
      <div className="space-y-1.5">
        <Label>Cerita singkat (opsional)</Label>
        <Textarea name="story" rows={3} defaultValue={a?.story ?? ""} placeholder="Pagi yang cerah di Bunaken, akad sederhana bersama keluarga…" />
      </div>
      {a && <F label="Link album" name="slug" defaultValue={a.slug} placeholder="wedding-rina-dimas" />}
      <div className="rounded-xl border bg-muted/30 p-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <F
            label={a?.downloadHash ? "Ganti password download" : "Password download (opsional)"}
            name="downloadPassword"
            type="text"
            autoComplete="off"
            placeholder={a?.downloadHash ? "Kosongkan = tetap pakai password lama" : "mis. rinadimas2026"}
          />
          <div className="flex items-end pb-2 text-sm">
            {a?.downloadHash ? <Check label="Hapus password (matikan download)" name="removePassword" /> : <span className="text-muted-foreground">Kosong = album hanya bisa dilihat, tidak bisa di-download.</span>}
          </div>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Album tetap bisa dilihat semua orang. Download file asli (per foto & ZIP) hanya setelah memasukkan password ini. Password disimpan terenkripsi, jadi catat sebelum dikirim ke klien. Ganti password = akses download lama otomatis gugur.
        </p>
        {a?.downloadHash && <p className="mt-1 text-xs font-semibold text-emerald-700" data-testid="album-pw-on">● Password download aktif</p>}
      </div>
      <div className="rounded-xl border border-primary/30 bg-primary/5 p-3" data-testid="album-internal-box">
        <Check label="Album internal (tidak tampil di landing page, /portfolio & Google; dibagikan lewat link + password)" name="internal" defaultChecked={a?.internal ?? false} />
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <F
            label={a?.viewHash ? "Ganti password lihat album" : "Password lihat album"}
            name="viewPassword"
            type="text"
            autoComplete="off"
            placeholder={a?.viewHash ? "Kosongkan = tetap pakai password lama" : "mis. internal-fazt-2026"}
          />
          <p className="self-end pb-2 text-xs text-muted-foreground">Wajib untuk album internal. Bisa sama atau beda dengan password download.</p>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Siapa pun yang membuka link harus memasukkan password ini dulu untuk melihat foto (berlaku 7 hari per browser). Tim yang login admin bisa langsung melihat. Ganti password = akses lama gugur.
        </p>
        {a?.internal && a.viewHash && <p className="mt-1 text-xs font-semibold text-primary" data-testid="album-view-pw-on">● Album internal, password lihat aktif</p>}
      </div>
      <TranslationFields
        idPrefix={`album-${a?.id ?? "new"}`}
        value={a?.i18n}
        fields={[
          { name: "title", label: "Judul" },
          { name: "subtitle", label: "Subjudul" },
          { name: "story", label: "Cerita", textarea: true },
        ]}
      />
      <div className="flex flex-wrap gap-5">
        <Check label="Tampilkan di landing page (album publik)" name="featured" defaultChecked={a?.featured ?? true} />
        <Check label="Aktif (link bisa dibuka)" name="active" defaultChecked={a?.active ?? true} />
      </div>
    </ActionForm>
  );
}
