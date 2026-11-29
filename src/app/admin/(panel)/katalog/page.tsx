import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { durationLabel } from "@/lib/catalog";
import { ActionForm } from "@/components/ActionForm";
import { saveAddOn, savePackage, saveService } from "../../actions";

export default async function CatalogPage() {
  await requirePagePerm("catalog.manage");
  const [services, addOns] = await Promise.all([
    db.service.findMany({ orderBy: { sort: "asc" }, include: { packages: { orderBy: { sort: "asc" } } } }),
    db.addOn.findMany({ orderBy: { sort: "asc" } }),
  ]);

  return (
    <div className="stack">
      <h1>Layanan &amp; Paket</h1>
      <p className="muted">Add-on dengan "tambah waktu sesi" muncul sebagai pilihan klien saat sesi berakhir (harganya diisi per kota). Katalog berlaku untuk semua kota. Harga diatur per kota di menu Harga &amp; Pajak. Paket tanpa harga tidak tampil ke klien.</p>

      {services.map((s) => (
        <details key={s.id} className="card" open>
          <summary style={{ cursor: "pointer" }}>
            <strong style={{ fontSize: 18 }}>{s.name}</strong> {!s.active && <span className="badge">nonaktif</span>}
          </summary>
          <div className="stack" style={{ marginTop: 12 }}>
            <ActionForm action={saveService} submitClass="btn small">
              <input type="hidden" name="id" value={s.id} />
              <div className="fields">
                <div className="field"><label>Nama layanan</label><input name="name" defaultValue={s.name} /></div>
                <div className="field"><label>Urutan</label><input name="sort" type="number" defaultValue={s.sort} /></div>
              </div>
              <div className="field"><label>Deskripsi</label><input name="description" defaultValue={s.description ?? ""} /></div>
              <label className="check field"><input type="checkbox" name="active" defaultChecked={s.active} /> Aktif</label>
            </ActionForm>

            <div className="table-wrap">
              <table>
                <thead><tr><th>Paket</th><th>Durasi</th><th>Maks. orang</th><th>Kuota pilih</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {s.packages.map((p) => (
                    <tr key={p.id}>
                      <td colSpan={6} style={{ padding: 0 }}>
                        <details>
                          <summary style={{ padding: "10px 12px", cursor: "pointer", display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr 1fr", gap: 8 }}>
                            <span>{p.name}</span>
                            <span>{durationLabel(p.durationMin)}</span>
                            <span>{p.maxPeople ?? "–"}</span>
                            <span>{p.selectionQuota ?? "–"}</span>
                            <span>{p.active ? "aktif" : "nonaktif"}</span>
                          </summary>
                          <div style={{ padding: "0 12px 12px" }}>
                            <PackageForm pkg={p} serviceId={s.id} />
                          </div>
                        </details>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details>
              <summary className="btn ghost small">+ Tambah paket</summary>
              <div className="card" style={{ marginTop: 8 }}><PackageForm serviceId={s.id} /></div>
            </details>
          </div>
        </details>
      ))}

      <details className="card">
        <summary className="btn ghost small">+ Tambah layanan</summary>
        <div style={{ marginTop: 12 }}>
          <ActionForm action={saveService}>
            <div className="fields">
              <div className="field"><label>Nama layanan</label><input name="name" placeholder="mis. Maternity" required /></div>
              <div className="field"><label>Urutan</label><input name="sort" type="number" defaultValue={services.length} /></div>
            </div>
            <div className="field"><label>Deskripsi</label><input name="description" /></div>
            <label className="check field"><input type="checkbox" name="active" defaultChecked /> Aktif</label>
          </ActionForm>
        </div>
      </details>

      <h2>Add-on</h2>
      <div className="grid">
        {addOns.map((a) => (
          <ActionForm key={a.id} action={saveAddOn} className="card" submitClass="btn small">
            <input type="hidden" name="id" value={a.id} />
            <div className="field"><label>Nama</label><input name="name" defaultValue={a.name} /></div>
            <div className="field"><label>Deskripsi</label><input name="description" defaultValue={a.description ?? ""} /></div>
            <div className="field"><label>Tambah waktu sesi (menit)</label><input name="extraMinutes" type="number" min={0} defaultValue={a.extraMinutes ?? ""} placeholder="kosong = bukan tambah waktu" /></div>
            <label className="check field"><input type="checkbox" name="active" defaultChecked={a.active} /> Aktif</label>
          </ActionForm>
        ))}
        <ActionForm action={saveAddOn} className="card" submitLabel="Tambah add-on" submitClass="btn small">
          <div className="field"><label>Nama add-on baru</label><input name="name" placeholder="mis. Tambahan 1 orang" required /></div>
          <div className="field"><label>Deskripsi</label><input name="description" /></div>
          <div className="field"><label>Tambah waktu sesi (menit)</label><input name="extraMinutes" type="number" min={0} placeholder="kosong = bukan tambah waktu" /></div>
          <label className="check field"><input type="checkbox" name="active" defaultChecked /> Aktif</label>
        </ActionForm>
      </div>
    </div>
  );
}

function PackageForm({
  serviceId,
  pkg,
}: {
  serviceId: string;
  pkg?: { id: string; name: string; durationMin: number; maxPeople: number | null; selectionQuota: number | null; description: string | null; active: boolean; sort: number };
}) {
  return (
    <ActionForm action={savePackage} submitClass="btn small">
      <input type="hidden" name="serviceId" value={serviceId} />
      {pkg && <input type="hidden" name="id" value={pkg.id} />}
      <div className="fields">
        <div className="field"><label>Nama paket</label><input name="name" defaultValue={pkg?.name} placeholder="mis. 1 jam" required /></div>
        <div className="field"><label>Durasi (menit)</label><input name="durationMin" type="number" min={5} defaultValue={pkg?.durationMin} required /></div>
        <div className="field"><label>Maks. orang</label><input name="maxPeople" type="number" min={1} defaultValue={pkg?.maxPeople ?? ""} /></div>
        <div className="field"><label>Kuota pilih foto</label><input name="selectionQuota" type="number" min={1} defaultValue={pkg?.selectionQuota ?? ""} /></div>
        <div className="field"><label>Urutan</label><input name="sort" type="number" defaultValue={pkg?.sort ?? 0} /></div>
      </div>
      <div className="field"><label>Deskripsi</label><input name="description" defaultValue={pkg?.description ?? ""} /></div>
      <label className="check field"><input type="checkbox" name="active" defaultChecked={pkg?.active ?? true} /> Aktif</label>
    </ActionForm>
  );
}
