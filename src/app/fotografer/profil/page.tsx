import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm } from "@/components/action-form";
import { F } from "@/components/admin/form-bits";
import { AvatarUpload } from "@/app/akun/avatar";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { saveMyProfile } from "../actions";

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
  const initials = u.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div>
        <p className="text-sm text-muted-foreground">{u.email}</p>
        <h1 className="text-4xl">Profil kamu</h1>
        <p className="mt-1 text-sm text-muted-foreground">Dipakai tim Fazt untuk mencocokkan kamu dengan klien. Data pribadi & rekening hanya terlihat oleh Owner/admin.</p>
      </div>
      <AvatarUpload hasAvatar={!!u.avatarKey} initials={initials} endpoint="/api/staff/avatar" viewUrl={`/api/staff/avatar/${u.id}`} />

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
