import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ActionForm } from "@/components/action-form";
import { AdminPage } from "@/components/admin/page";
import { Check, F } from "@/components/admin/form-bits";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { deleteCity, saveCity } from "../../actions";
import { TranslationFields } from "@/components/admin/translation-fields";
import { CityLocationField } from "@/components/admin/city-location";
import { cityPhotographers } from "@/lib/availability";

type City = Awaited<ReturnType<typeof db.city.findMany>>[number];

function CityForm({ city, overseas = false }: { city?: City; overseas?: boolean }) {
  return (
    <ActionForm action={saveCity} submitLabel={city ? "Simpan kota" : "Tambah kota"} submitSize="default">
      {city && <input type="hidden" name="id" value={city.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <F label="Nama kota" name="name" defaultValue={city?.name} required />
        {!city && <F label="Slug URL" name="slug" placeholder="mis. bitung" />}
        <div className="space-y-1.5">
          <Label htmlFor={`tz-${city?.id ?? "new"}`}>Zona waktu</Label>
          <Input id={`tz-${city?.id ?? "new"}`} name="timezone" list="tz-list" defaultValue={city?.timezone ?? "Asia/Makassar"} placeholder="mis. Asia/Makassar, Asia/Tokyo" />
        </div>
        <F label="WhatsApp admin" name="whatsapp" defaultValue={city?.whatsapp ?? ""} placeholder="08xx / 628xx" />
        <F label="DP (%)" name="depositPercent" type="number" min={0} max={100} defaultValue={city?.depositPercent ?? 50} />
        <F label="Jeda antar sesi, menit (pindah lokasi + istirahat)" name="bufferMinutes" type="number" min={0} max={600} defaultValue={city?.bufferMinutes ?? 60} />
        <F label="Jam buka (sesi paling awal)" name="openTime" type="time" defaultValue={city?.openTime ?? "07:00"} />
        <F label="Jam tutup (sesi harus selesai)" name="closeTime" type="time" defaultValue={city?.closeTime ?? "18:00"} />
        <div className="space-y-1.5">
          <Label>Pilihan jam tiap</Label>
          <NativeSelect name="slotStepMin" defaultValue={String(city?.slotStepMin ?? 30)} className="w-full">
            {[15, 30, 45, 60, 90, 120].map((m) => <NativeSelectOption key={m} value={String(m)}>{m} menit</NativeSelectOption>)}
          </NativeSelect>
        </div>
      </div>
      <CityLocationField lat={city?.latitude} lng={city?.longitude} />
      <div className="space-y-1.5">
        <Label>Tentang kota ini (tampil di halaman kota)</Label>
        <Textarea name="about" rows={2} defaultValue={city?.about ?? ""} placeholder="mis. Spot favorit: Pantai Malalayang, Bukit Kasih, Kawasan Megamas." />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <F label="Negara" name="country" defaultValue={city?.country ?? (overseas ? "" : "Indonesia")} placeholder="mis. Jepang" />
        <div className="space-y-1.5">
          <Label>Mata uang harga</Label>
          <NativeSelect name="currency" defaultValue={city?.currency ?? (overseas ? "USD" : "IDR")} className="w-full">
            <NativeSelectOption value="IDR">Rupiah (IDR)</NativeSelectOption>
            <NativeSelectOption value="USD">USD (dibayar Rupiah sesuai kurs)</NativeSelectOption>
          </NativeSelect>
        </div>
        <F label="Foto dikirim dalam (hari kerja, 1 = besok)" name="deliveryDays" type="number" min={1} max={30} defaultValue={city?.deliveryDays ?? (overseas ? 7 : 1)} />
      </div>
      <div className="space-y-1.5">
        <Label>Ketentuan tambahan kota (tampil di halaman kota & booking)</Label>
        <Textarea name="serviceNote" rows={2} defaultValue={city?.serviceNote ?? ""} placeholder="mis. Klien menanggung biaya tiket masuk, transportasi & makan selama sesi, termasuk untuk fotografer." />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <F label="Provinsi / negara bagian (untuk SEO & daftar kota)" name="province" defaultValue={city?.province ?? ""} placeholder="mis. Sulawesi Utara" />
        <F label="Keterangan foto hero (alt, untuk SEO)" name="heroAlt" defaultValue={city?.heroAlt ?? ""} placeholder={`mis. Foto wisuda di ${city?.name ?? "kota ini"} oleh Fazt Photo`} />
      </div>
      <div className="space-y-1.5" data-testid="hero-field">
        <Label htmlFor={`hero-${city?.id ?? "new"}`}>Foto hero halaman kota (contoh foto di kota ini, landscape, maks. 9 MB)</Label>
        <div className="flex flex-wrap items-center gap-3">
          {city?.heroKey && <img src={`/api/kota/${city.slug}/hero?v=${city.updatedAt.getTime()}`} alt="" className="h-16 w-28 rounded-lg object-cover" />}
          <input id={`hero-${city?.id ?? "new"}`} name="hero" type="file" accept="image/*" className="text-sm" />
          {city?.heroKey && <Check label="Hapus foto hero" name="removeHero" />}
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Paragraf SEO halaman kota (opsional, kosong = dibuat otomatis)</Label>
        <Textarea name="seoIntro" rows={3} defaultValue={city?.seoIntro ?? ""} placeholder="Ceritakan layanan foto di kota ini: area yang dilayani, spot favorit, jenis sesi populer. Tulis natural, 2–4 kalimat." />
      </div>
      <div className="space-y-1.5">
        <Label>Instruksi pembayaran (tampil ke klien)</Label>
        <Textarea name="paymentInstructions" rows={3} defaultValue={city?.paymentInstructions ?? ""} placeholder="Nomor rekening / QRIS dan cara konfirmasi" />
      </div>
      <TranslationFields
        idPrefix={`city-${city?.id ?? (overseas ? "new-os" : "new")}`}
        value={city?.i18n}
        fields={[
          { name: "about", label: "Tentang kota (hero)", textarea: true },
          { name: "seoIntro", label: "Intro SEO", textarea: true, rows: 3 },
          { name: "serviceNote", label: "Catatan layanan", textarea: true },
        ]}
      />
      <Check label="Aktif (tampil di situs)" name="active" defaultChecked={city?.active ?? true} />
    </ActionForm>
  );
}

export default async function CitiesPage({ searchParams }: { searchParams: Promise<{ wilayah?: string }> }) {
  await requirePagePerm("cities.manage");
  const tab = (await searchParams).wilayah === "overseas" ? "overseas" : "indonesia";
  const all = await db.city.findMany({ orderBy: { name: "asc" } });
  const isOverseas = (c: (typeof all)[number]) => c.country !== "Indonesia" || c.currency !== "IDR";
  const counts = { indonesia: all.filter((c) => !isOverseas(c)).length, overseas: all.filter(isOverseas).length };
  const cities = all.filter((c) => (tab === "overseas") === isOverseas(c));
  const crew = Object.fromEntries(await Promise.all(cities.map(async (c) => [c.id, await cityPhotographers(c.id)] as const)));
  // Indonesia per provinsi, overseas per negara.
  const groups = new Map<string, typeof cities>();
  for (const c of cities) {
    const k = tab === "overseas" ? c.country : c.province || "Provinsi belum diisi";
    groups.set(k, [...(groups.get(k) ?? []), c]);
  }
  const grouped = [...groups.entries()].sort(([a], [b]) => (a === "Provinsi belum diisi" ? 1 : b === "Provinsi belum diisi" ? -1 : a.localeCompare(b)));

  const row = (c: (typeof cities)[number]) => (
    <details key={c.id} className="rounded-2xl border" data-testid="admin-city">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4">
        <span className="font-medium">
          {c.name} <span className="text-sm text-muted-foreground">/kota/{c.slug}{c.currency !== "IDR" ? ` · ${c.currency}` : ""}</span>
        </span>
        <span className="flex gap-2">
          {c.latitude == null && <Badge variant="outline" className="text-amber-700">belum ada GPS</Badge>}
          {!c.active && <Badge variant="outline">nonaktif</Badge>}
        </span>
      </summary>
      <div className="space-y-5 border-t p-5">
        <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm" data-testid="city-capacity">
          {crew[c.id].length ? (
            <>Fotografer yang menerima sesi: <b>{crew[c.id].map((p) => p.name).join(", ")}</b>. Maks. <b>{crew[c.id].length} sesi bersamaan</b>; jam tetap bisa dipilih selama minimal 1 fotografer bebas.</>
          ) : (
            <>Belum ada fotografer yang menerima sesi di kota ini: jadwal dihitung <b>1 sesi sekaligus</b>. Atur di Tim &amp; Role → Jadwal &amp; area, atau fotografer mengaktifkannya di Profil.</>
          )}
        </p>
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
  );

  return (
    <AdminPage title="Kota" description="Kota baru langsung punya halaman booking sendiri setelah aktif dan harganya diisi.">
      <datalist id="tz-list">
        {["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura", "Asia/Singapore", "Asia/Bangkok", "Asia/Taipei", "Asia/Seoul", "Asia/Tokyo", "Australia/Sydney", "Europe/Paris", "Europe/Berlin", "Europe/London", "America/New_York", "America/Vancouver"].map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      <div className="flex flex-wrap gap-2" data-testid="region-tabs">
        {(["indonesia", "overseas"] as const).map((k) => (
          <Link
            key={k}
            href={`/admin/kota?wilayah=${k}`}
            aria-current={tab === k ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-sm ${tab === k ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}
          >
            {k === "indonesia" ? "🇮🇩 Indonesia" : "✈ Overseas"} <span className="opacity-70">({counts[k]})</span>
          </Link>
        ))}
      </div>
      <div className="space-y-8">
        {grouped.map(([name, list]) => (
          <section key={name} className="space-y-3" data-testid="city-group">
            <h2 className="font-sans text-sm font-bold tracking-wide text-muted-foreground uppercase">
              {name} <span className="font-normal">· {list.length} kota</span>
            </h2>
            {list.map(row)}
          </section>
        ))}
        {cities.length === 0 && <p className="text-muted-foreground">Belum ada kota di sini.</p>}
        <details className="rounded-2xl border border-dashed">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 font-medium text-primary">
            <Plus className="size-4" /> Tambah kota {tab === "overseas" ? "luar negeri" : "di Indonesia"}
          </summary>
          <div className="border-t p-5">
            <CityForm overseas={tab === "overseas"} />
          </div>
        </details>
      </div>
    </AdminPage>
  );
}
