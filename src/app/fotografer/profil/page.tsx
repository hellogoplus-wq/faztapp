import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm } from "@/components/action-form";
import { F } from "@/components/admin/form-bits";
import { AvatarUpload } from "@/app/akun/avatar";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { ShootRateFields } from "@/components/staff/shoot-rate-fields";
import { saveMyArea, saveMyProfile } from "../actions";
import { Check } from "@/components/admin/form-bits";
import { userCan } from "@/lib/auth";

export const metadata = { title: "Profil fotografer" };

function Area({ label, name, value, placeholder, rows = 3 }: { label: string; name: string; value: string | null; placeholder?: string; rows?: number }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={`p-${name}`}>{label}</Label>
      <Textarea id={`p-${name}`} name={name} rows={rows} defaultValue={value ?? ""} placeholder={placeholder} />
    </div>
  );
}

export default async function PhotographerProfile() {
  const me = await requirePagePerm("gallery.manage");
  const u = await db.user.findUniqueOrThrow({ where: { id: me.id } });
  const cities = (await db.city.findMany({ where: { active: true }, orderBy: { name: "asc" } })).filter((c) => userCan(me, "gallery.manage", c.id));
  const initials = u.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div>
        <p className="text-sm text-muted-foreground">{u.email}</p>
        <h1 className="text-4xl">Profil kamu</h1>
        <p className="mt-1 text-sm text-muted-foreground">Dipakai tim Fazt untuk mencocokkan kamu dengan klien. Data pribadi & rekening hanya terlihat oleh Owner/admin.</p>
      </div>
      <AvatarUpload hasAvatar={!!u.avatarKey} initials={initials} endpoint="/api/staff/avatar" viewUrl={`/api/staff/avatar/${u.id}`} />

      <section className="space-y-3 rounded-3xl border bg-background p-5" data-testid="my-area">
        <h2 className="text-2xl">Area & jadwal</h2>
        <p className="text-sm text-muted-foreground">
          Klien hanya bisa memilih jam saat minimal satu fotografer bebas. Tandai jam tidak tersedia di <a href="/fotografer/kalender" className="font-medium text-primary hover:underline">Kalender</a>.
        </p>
        <ActionForm action={saveMyArea} submitLabel="Simpan area" submitVariant="outline" submitSize="default" className="gap-3">
          <Check label="Saya menerima sesi foto (masuk hitungan jadwal booking)" name="takesSessions" defaultChecked={u.takesSessions} />
          <div className="flex flex-wrap gap-2">
            {cities.map((c) => (
              <label key={c.id} className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                <input type="checkbox" name="serviceCityIds" value={c.id} defaultChecked={u.serviceCityIds.includes(c.id)} className="size-4 accent-[var(--primary)]" />
                {c.name}
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Tidak dicentang semua = melayani semua kota yang diizinkan untukmu.</p>
        </ActionForm>
      </section>

      <ActionForm action={saveMyProfile} submitLabel="Simpan profil" submitClassName="rounded-full" className="gap-8">
        <section className="space-y-3">
          <h2 className="text-2xl">Data pribadi</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <F label="Nama lengkap" name="name" defaultValue={u.name} required />
            <F label="WhatsApp" name="phone" defaultValue={u.phone ?? ""} placeholder="08xx" />
            <F label="Instagram" name="instagram" defaultValue={u.instagram ? `@${u.instagram}` : ""} placeholder="@username" />
            <F label="Tanggal lahir" name="birthDate" type="date" defaultValue={u.birthDate ? u.birthDate.toISOString().slice(0, 10) : ""} />
          </div>
          <Area label="Alamat" name="address" value={u.address} rows={2} />
        </section>

        <section className="space-y-3">
          <h2 className="text-2xl">Alat & gaya</h2>
          <Area label="Alat yang dipakai" name="gear" value={u.gear} placeholder="mis. Sony A7 IV, 24-70mm f/2.8, 85mm f/1.8, Godox V1, reflektor" />
          <Area label="Style foto" name="style" value={u.style} placeholder="mis. candid, warm tone, golden hour, editorial, banyak arahan pose" />
          <Area label="Tentang kamu & karakter" name="bio" value={u.bio} rows={4} placeholder="mis. Sabar dengan anak-anak, suka ngobrol biar klien rileks, pengalaman 4 tahun wisuda & keluarga" />
        </section>

        <section className="space-y-3">
          <h2 className="text-2xl">Rate shoot only</h2>
          <p className="text-sm text-muted-foreground">Rate yang kamu ajukan untuk memotret saja, tanpa edit. Hanya terlihat oleh Owner/admin dan tidak mengubah komisi sesi kamu.</p>
          <ShootRateFields values={u} />
        </section>

        <section className="space-y-3">
          <h2 className="text-2xl">Rekening pencairan</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <F label="Bank / e-wallet" name="bankName" defaultValue={u.bankName ?? ""} placeholder="BCA" />
            <F label="No. rekening" name="bankAccount" defaultValue={u.bankAccount ?? ""} inputMode="numeric" />
            <F label="Atas nama" name="bankHolder" defaultValue={u.bankHolder ?? ""} />
          </div>
        </section>
      </ActionForm>
    </div>
  );
}
