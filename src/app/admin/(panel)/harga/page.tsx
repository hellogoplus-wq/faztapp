import Link from "next/link";
import { db } from "@/lib/db";
import { requirePagePerm, userCan } from "@/lib/auth";
import { durationLabel } from "@/lib/catalog";
import { ActionForm } from "@/components/ActionForm";
import { savePricing } from "../../actions";

export default async function PricingPage({ searchParams }: { searchParams: { kota?: string } }) {
  const user = await requirePagePerm("pricing.manage");
  const cities = (await db.city.findMany({ orderBy: { name: "asc" } })).filter((c) => userCan(user, "pricing.manage", c.id));
  const city = cities.find((c) => c.slug === searchParams.kota) ?? cities[0];
  if (!city) return <p>Belum ada kota.</p>;

  const [services, addOns, prices] = await Promise.all([
    db.service.findMany({ orderBy: { sort: "asc" }, include: { packages: { orderBy: { sort: "asc" } } } }),
    db.addOn.findMany({ orderBy: { sort: "asc" } }),
    db.price.findMany({ where: { cityId: city.id } }),
  ]);
  const pkgPrice = new Map(prices.filter((p) => p.packageId).map((p) => [p.packageId!, p.amount]));
  const addPrice = new Map(prices.filter((p) => p.addOnId).map((p) => [p.addOnId!, p.amount]));

  return (
    <div className="stack">
      <h1>Harga &amp; Pajak</h1>
      {cities.length > 1 && (
        <div className="tabs">
          {cities.map((c) => (
            <Link key={c.id} href={`/admin/harga?kota=${c.slug}`} className={`btn small ${c.id === city.id ? "" : "ghost"}`}>
              {c.name}
            </Link>
          ))}
        </div>
      )}
      <ActionForm action={savePricing} submitLabel={`Simpan harga ${city.name}`} key={city.id}>
        <input type="hidden" name="cityId" value={city.id} />

        <div className="card" style={{ marginBottom: 16 }}>
          <h3>Pajak di {city.name}</h3>
          <label className="check field">
            <input type="checkbox" name="taxEnabled" defaultChecked={city.taxEnabled} /> Kenakan pajak
          </label>
          <div className="fields">
            <div className="field"><label>Nama pajak</label><input name="taxName" defaultValue={city.taxName} /></div>
            <div className="field"><label>Tarif (%)</label><input name="taxRate" inputMode="decimal" defaultValue={city.taxRateBp / 100} /></div>
            <div className="field">
              <label>Harga di bawah</label>
              <select name="pricesIncludeTax" defaultValue={city.pricesIncludeTax ? "1" : "0"}>
                <option value="1">sudah termasuk pajak</option>
                <option value="0">belum termasuk pajak (ditambah saat checkout)</option>
              </select>
            </div>
          </div>
          <p className="muted" style={{ fontSize: 13, margin: 0 }}>
            Kewajiban dan tarif pajak tergantung status usaha (PKP/non-PKP) dan omzet. Pastikan ke konsultan pajak sebelum mengaktifkan.
          </p>
        </div>

        <p className="muted">Kosongkan harga = paket tidak dijual di {city.name}. Perubahan tidak mengubah booking yang sudah ada.</p>
        {services.map((s) => (
          <div key={s.id} className="table-wrap" style={{ marginBottom: 12 }}>
            <table>
              <thead><tr><th>{s.name}{!s.active && " (nonaktif)"}</th><th>Durasi</th><th className="num">Harga (Rp)</th></tr></thead>
              <tbody>
                {s.packages.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}{!p.active && <small> (nonaktif)</small>}</td>
                    <td>{durationLabel(p.durationMin)}</td>
                    <td className="num">
                      <input name={`pkg_${p.id}`} inputMode="numeric" defaultValue={pkgPrice.get(p.id) ?? ""} placeholder="tidak dijual" style={{ maxWidth: 160, textAlign: "right" }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {addOns.length > 0 && (
          <div className="table-wrap" style={{ marginBottom: 16 }}>
            <table>
              <thead><tr><th>Add-on</th><th className="num">Harga (Rp)</th></tr></thead>
              <tbody>
                {addOns.map((a) => (
                  <tr key={a.id}>
                    <td>{a.name}</td>
                    <td className="num">
                      <input name={`add_${a.id}`} inputMode="numeric" defaultValue={addPrice.get(a.id) ?? ""} placeholder="tidak dijual" style={{ maxWidth: 160, textAlign: "right" }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ActionForm>
    </div>
  );
}
