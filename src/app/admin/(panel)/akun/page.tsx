import { requireUser } from "@/lib/auth";
import { ActionForm } from "@/components/ActionForm";
import { changePassword } from "../../actions";

export default async function AccountPage() {
  const me = await requireUser();
  return (
    <div className="stack" style={{ maxWidth: 480 }}>
      <h1>Akun saya</h1>
      <p className="muted">{me.name} · {me.email} · {me.roleNames.join(", ")}</p>
      <ActionForm action={changePassword} submitLabel="Ganti password" className="card">
        <div className="field"><label htmlFor="current">Password lama</label><input id="current" name="current" type="password" autoComplete="current-password" required /></div>
        <div className="field"><label htmlFor="next">Password baru (min. 10)</label><input id="next" name="next" type="password" autoComplete="new-password" minLength={10} required /></div>
        <div className="field"><label htmlFor="confirm">Ulangi password baru</label><input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required /></div>
      </ActionForm>
    </div>
  );
}
