import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionForm } from "@/components/action-form";
import { AdminPage, Panel } from "@/components/admin/page";
import { Check, F } from "@/components/admin/form-bits";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { addUserRole, createUser, deleteUser, removeUserRole, saveRole, saveUserArea, toggleUser } from "../../actions";
import { userCan } from "@/lib/auth";

export default async function TeamPage() {
  const me = await requirePagePerm("users.manage");
  const [users, roles, cities] = await Promise.all([
    db.user.findMany({ orderBy: { createdAt: "asc" }, include: { roles: { include: { role: true, city: true } } } }),
    db.role.findMany({ orderBy: { name: "asc" } }),
    db.city.findMany({ orderBy: { name: "asc" } }),
  ]);
  const ratings = Object.fromEntries(
    (await db.review.groupBy({ by: ["photographerId"], where: { photographerId: { not: null } }, _avg: { rating: true }, _count: { _all: true } })).map((r) => [r.photographerId, r]),
  );
  const RoleSelect = ({ id }: { id?: string }) => (
    <NativeSelect id={id} name="roleId" required className="w-full">
      {roles.map((r) => <NativeSelectOption key={r.id} value={r.id}>{r.name}</NativeSelectOption>)}
    </NativeSelect>
  );
  const CitySelect = ({ id }: { id?: string }) => (
    <NativeSelect id={id} name="cityId" className="w-full">
      <NativeSelectOption value="">Semua kota</NativeSelectOption>
      {cities.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>)}
    </NativeSelect>
  );

  return (
    <AdminPage title="Tim & Role" description="Tambah anggota tim, beri role per kota, atau buat role baru tanpa ubah program.">
      <div className="overflow-hidden rounded-2xl border">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead>Nama</TableHead>
              <TableHead>Role (cakupan)</TableHead>
              <TableHead className="min-w-72">Tambah role</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id} className={u.active ? "" : "opacity-50"}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    {u.avatarKey && <img src={`/api/staff/avatar/${u.id}`} alt="" className="size-8 rounded-full object-cover" />}
                    <div>
                      <p className="font-medium">
                        {u.name}
                        {ratings[u.id] && <span className="ml-2 text-xs font-normal text-amber-600">★ {ratings[u.id]._avg.rating?.toFixed(1)} ({ratings[u.id]._count._all})</span>}
                      </p>
                      <p className="text-xs text-muted-foreground">{u.email}{u.phone ? ` · ${u.phone}` : ""}</p>
                    </div>
                  </div>
                  {u.roles.some((r) => r.role.permissions.includes("gallery.manage")) && (
                    <details className="mt-1 max-w-sm text-xs" data-testid="staff-area">
                      <summary className="cursor-pointer font-medium text-primary">
                        Jadwal & area {u.takesSessions ? `· menerima sesi${u.serviceCityIds.length ? ` (${cities.filter((c) => u.serviceCityIds.includes(c.id)).map((c) => c.name).join(", ")})` : ""}` : "· tidak menerima sesi"}
                      </summary>
                      <ActionForm action={saveUserArea} submitLabel="Simpan" submitSize="sm" submitVariant="outline" className="mt-2 gap-2">
                        <input type="hidden" name="userId" value={u.id} />
                        <Check label="Menerima sesi foto" name="takesSessions" defaultChecked={u.takesSessions} />
                        <div className="flex flex-wrap gap-1.5">
                          {cities.map((c) => (
                            <label key={c.id} className="flex items-center gap-1.5 rounded-full border px-2 py-0.5">
                              <input type="checkbox" name="serviceCityIds" value={c.id} defaultChecked={u.serviceCityIds.includes(c.id)} className="size-3.5" />
                              {c.name}
                            </label>
                          ))}
                        </div>
                      </ActionForm>
                    </details>
                  )}
                  {(u.gear || u.style || u.bio || u.instagram || u.bankAccount || u.address) && (
                    <details className="mt-1 max-w-sm text-xs" data-testid="staff-profile">
                      <summary className="cursor-pointer font-medium text-primary">Profil</summary>
                      <dl className="mt-1 space-y-1 whitespace-pre-line text-muted-foreground">
                        {u.instagram && <div><dt className="inline font-semibold text-foreground">IG: </dt><dd className="inline">@{u.instagram}</dd></div>}
                        {u.gear && <div><dt className="font-semibold text-foreground">Alat</dt><dd>{u.gear}</dd></div>}
                        {u.style && <div><dt className="font-semibold text-foreground">Style</dt><dd>{u.style}</dd></div>}
                        {u.bio && <div><dt className="font-semibold text-foreground">Karakter</dt><dd>{u.bio}</dd></div>}
                        {u.address && <div><dt className="font-semibold text-foreground">Alamat</dt><dd>{u.address}</dd></div>}
                        {u.birthDate && <div><dt className="inline font-semibold text-foreground">Lahir: </dt><dd className="inline">{u.birthDate.toISOString().slice(0, 10)}</dd></div>}
                        {u.bankAccount && <div><dt className="inline font-semibold text-foreground">Rekening: </dt><dd className="inline">{u.bankName} {u.bankAccount} a.n. {u.bankHolder}</dd></div>}
                      </dl>
                    </details>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {u.roles.map((r) => (
                      <form key={r.id} action={removeUserRole}>
                        <input type="hidden" name="id" value={r.id} />
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-0.5 pr-1 pl-2.5 text-xs font-medium text-primary">
                          {r.role.name} · {r.city?.name ?? "semua kota"}
                          <button className="rounded-full p-0.5 hover:bg-primary/20" aria-label={`Cabut ${r.role.name}`}><X className="size-3" /></button>
                        </span>
                      </form>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  <ActionForm action={addUserRole} submitLabel="Tambah" submitVariant="outline" submitSize="sm" className="flex-row flex-wrap items-center gap-2">
                    <input type="hidden" name="userId" value={u.id} />
                    <div className="w-36"><RoleSelect /></div>
                    <div className="w-32"><CitySelect /></div>
                  </ActionForm>
                </TableCell>
                <TableCell>
                  {u.id !== me.id && (
                    <div className="flex items-center gap-1">
                      <form action={toggleUser}>
                        <input type="hidden" name="id" value={u.id} />
                        <Button size="sm" variant="ghost">{u.active ? "Nonaktifkan" : "Aktifkan"}</Button>
                      </form>
                      {userCan(me, "records.delete") && (
                        <ActionForm
                          action={deleteUser}
                          submitLabel="Hapus"
                          submitVariant="destructive"
                          submitSize="sm"
                          confirmText={`Hapus akun ${u.name}? Riwayat tetap ada tanpa nama pengguna.`}
                        >
                          <input type="hidden" name="id" value={u.id} />
                        </ActionForm>
                      )}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Panel title="Tambah anggota tim">
        <ActionForm action={createUser} submitLabel="Buat akun">
          <div className="grid gap-3 sm:grid-cols-3">
            <F label="Nama" name="name" required />
            <F label="Email" name="email" type="email" required />
            <F label="No. HP" name="phone" />
            <F label="Password awal (min. 8)" name="password" type="text" minLength={8} required />
            <div className="space-y-1.5"><label className="text-sm font-medium" htmlFor="new-role">Role</label><RoleSelect id="new-role" /></div>
            <div className="space-y-1.5"><label className="text-sm font-medium" htmlFor="new-city">Cakupan kota</label><CitySelect id="new-city" /></div>
          </div>
        </ActionForm>
      </Panel>

      <div className="space-y-3">
        <h2 className="text-2xl">Role</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {roles.map((r) => (
            <Panel key={r.id}>
              <ActionForm action={saveRole} submitLabel="Simpan role" submitVariant="outline" submitSize="default">
                <input type="hidden" name="id" value={r.id} />
                <F label="Nama role" name="name" defaultValue={r.name} />
                <div className="space-y-1.5">
                  {Object.entries(PERMISSIONS).map(([k, label]) => (
                    <Check key={k} label={label} name="permissions" value={k} defaultChecked={r.permissions.includes(k)} disabled={r.key === "owner"} />
                  ))}
                </div>
              </ActionForm>
            </Panel>
          ))}
          <Panel className="border-dashed">
            <ActionForm action={saveRole} submitLabel="Buat role" submitSize="default">
              <F label="Nama role baru" name="name" placeholder="mis. Admin Kota" required />
              <div className="space-y-1.5">
                {Object.entries(PERMISSIONS).map(([k, label]) => <Check key={k} label={label} name="permissions" value={k} />)}
              </div>
            </ActionForm>
          </Panel>
        </div>
      </div>
    </AdminPage>
  );
}
