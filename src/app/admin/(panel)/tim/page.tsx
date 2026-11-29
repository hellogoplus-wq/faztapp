import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { ActionForm } from "@/components/ActionForm";
import { addUserRole, createUser, removeUserRole, saveRole, toggleUser } from "../../actions";

export default async function TeamPage() {
  const me = await requirePagePerm("users.manage");
  const [users, roles, cities] = await Promise.all([
    db.user.findMany({ orderBy: { createdAt: "asc" }, include: { roles: { include: { role: true, city: true } } } }),
    db.role.findMany({ orderBy: { name: "asc" } }),
    db.city.findMany({ orderBy: { name: "asc" } }),
  ]);

  const RoleSelect = () => (
    <select name="roleId" required>
      {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
    </select>
  );
  const CitySelect = () => (
    <select name="cityId">
      <option value="">Semua kota</option>
      {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );

  return (
    <div className="stack">
      <h1>Tim &amp; Role</h1>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Nama</th><th>Role (cakupan)</th><th>Tambah role</th><th></th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} style={{ opacity: u.active ? 1 : 0.5 }}>
                <td>{u.name}<br /><small>{u.email}</small></td>
                <td>
                  {u.roles.map((r) => (
                    <form key={r.id} action={removeUserRole} className="row" style={{ gap: 4, marginBottom: 4 }}>
                      <input type="hidden" name="id" value={r.id} />
                      <span className="badge blue">{r.role.name} · {r.city?.name ?? "semua kota"}</span>
                      <button className="btn ghost small" title="Cabut role" aria-label={`Cabut ${r.role.name}`} style={{ minHeight: 24, padding: "0 8px" }}>×</button>
                    </form>
                  ))}
                </td>
                <td>
                  <ActionForm action={addUserRole} submitLabel="Tambah" submitClass="btn small" className="row">
                    <input type="hidden" name="userId" value={u.id} />
                    <RoleSelect />
                    <CitySelect />
                  </ActionForm>
                </td>
                <td>
                  {u.id !== me.id && (
                    <form action={toggleUser}>
                      <input type="hidden" name="id" value={u.id} />
                      <button className="btn ghost small">{u.active ? "Nonaktifkan" : "Aktifkan"}</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <details className="card">
        <summary className="btn ghost small">+ Tambah anggota tim</summary>
        <div style={{ marginTop: 12 }}>
          <ActionForm action={createUser} submitLabel="Buat akun">
            <div className="fields">
              <div className="field"><label>Nama</label><input name="name" required /></div>
              <div className="field"><label>Email</label><input name="email" type="email" required /></div>
              <div className="field"><label>No. HP</label><input name="phone" /></div>
              <div className="field"><label>Password awal (min. 10)</label><input name="password" type="text" minLength={10} required /></div>
              <div className="field"><label>Role</label><RoleSelect /></div>
              <div className="field"><label>Cakupan kota</label><CitySelect /></div>
            </div>
          </ActionForm>
        </div>
      </details>

      <h2>Role</h2>
      <p className="muted">Role = kumpulan izin. Tambah role baru kapan saja (mis. Admin Kota, Marketing) tanpa ubah program.</p>
      <div className="grid">
        {roles.map((r) => (
          <ActionForm key={r.id} action={saveRole} className="card" submitClass="btn small">
            <input type="hidden" name="id" value={r.id} />
            <div className="field"><label>Nama role</label><input name="name" defaultValue={r.name} /></div>
            {Object.entries(PERMISSIONS).map(([k, label]) => (
              <label key={k} className="check" style={{ fontSize: 13 }}>
                <input type="checkbox" name="permissions" value={k} defaultChecked={r.permissions.includes(k)} disabled={r.key === "owner"} />
                {label}
              </label>
            ))}
          </ActionForm>
        ))}
        <ActionForm action={saveRole} className="card" submitLabel="Buat role" submitClass="btn small">
          <div className="field"><label>Nama role baru</label><input name="name" placeholder="mis. Admin Kota" required /></div>
          {Object.entries(PERMISSIONS).map(([k, label]) => (
            <label key={k} className="check" style={{ fontSize: 13 }}>
              <input type="checkbox" name="permissions" value={k} />
              {label}
            </label>
          ))}
        </ActionForm>
      </div>
    </div>
  );
}
