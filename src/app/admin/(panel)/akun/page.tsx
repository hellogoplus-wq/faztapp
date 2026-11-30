import { ActionForm } from "@/components/action-form";
import { AdminPage, Panel } from "@/components/admin/page";
import { F } from "@/components/admin/form-bits";
import { requireUser } from "@/lib/auth";
import { changePassword } from "../../actions";

export default async function AccountPage() {
  const me = await requireUser();
  return (
    <AdminPage title="Akun saya" description={`${me.name} · ${me.email} · ${me.roleNames.join(", ")}`}>
      <Panel title="Ganti password" className="max-w-md">
        <ActionForm action={changePassword} submitLabel="Ganti password">
          <F label="Password lama" id="current" name="current" type="password" autoComplete="current-password" required />
          <F label="Password baru (min. 8)" id="next" name="next" type="password" autoComplete="new-password" minLength={8} required />
          <F label="Ulangi password baru" id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
        </ActionForm>
      </Panel>
    </AdminPage>
  );
}
