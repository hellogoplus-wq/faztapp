import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { ActionForm } from "@/components/ActionForm";
import { saveCity } from "../../actions";

type City = Awaited<ReturnType<typeof db.city.findMany>>[number];

export default async function CitiesPage() {
  await requirePagePerm("cities.manage");
  const cities = await db.city.findMany({ orderBy: { name: "asc" } });
  return (
    <div className="stack">
      <h1>Kota</h1>
      <p className="muted">Kota baru langsung punya halaman booking sendiri setelah aktif dan harganya diisi.</p>
      {cities.map((c) => (
        <details key={c.id} className="card">
          <summary style={{ cursor: "pointer" }}>
            <strong>{c.name}</strong> <small>/kota/{c.slug}</small> {!c.active && <span className="badge">nonaktif</span>}
          </summary>
          <div style={{ marginTop: 12 }}><CityForm city={c} /></div>
        </details>
      ))}
      <details className="card">
        <summary className="btn ghost small">+ Tambah kota</summary>
        <div style={{ marginTop: 12 }}><CityForm /></div>
      </details>
    </div>
  );
}

function CityForm({ city }: { city?: City }) {
  return (
    <ActionForm action={saveCity}>
      {city && <input type="hidden" name="id" value={city.id} />}
      <div className="fields">
        <div className="field"><label>Nama kota</label><input name="name" defaultValue={city?.name} required /></div>
        {!city && <div className="field"><label>Slug URL</label><input name="slug" placeholder="mis. bitung" /></div>}
        <div className="field">
          <label>Zona waktu</label>
          <select name="timezone" defaultValue={city?.timezone ?? "Asia/Makassar"}>
            <option value="Asia/Jakarta">WIB (Asia/Jakarta)</option>
            <option value="Asia/Makassar">WITA (Asia/Makassar)</option>
            <option value="Asia/Jayapura">WIT (Asia/Jayapura)</option>
          </select>
        </div>
        <div className="field"><label>WhatsApp admin</label><input name="whatsapp" defaultValue={city?.whatsapp ?? ""} placeholder="08xx / 628xx" /></div>
        <div className="field"><label>DP (%)</label><input name="depositPercent" type="number" min={0} max={100} defaultValue={city?.depositPercent ?? 50} /></div>
        <div className="field"><label>Jeda antar sesi (menit)</label><input name="bufferMinutes" type="number" min={0} defaultValue={city?.bufferMinutes ?? 60} /></div>
      </div>
      <div className="field">
        <label>Instruksi pembayaran (tampil ke klien)</label>
        <textarea name="paymentInstructions" rows={3} defaultValue={city?.paymentInstructions ?? ""} placeholder="Nomor rekening / QRIS dan cara konfirmasi" />
      </div>
      <label className="check field"><input type="checkbox" name="active" defaultChecked={city?.active ?? true} /> Aktif (tampil di situs)</label>
    </ActionForm>
  );
}
