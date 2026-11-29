import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { cityAddOns, cityCatalog, durationLabel } from "@/lib/catalog";
import { percentFromBp, rupiah } from "@/lib/pricing";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export const dynamic = "force-dynamic";

export default async function CityPage({ params }: { params: { slug: string } }) {
  const city = await db.city.findUnique({ where: { slug: params.slug } });
  if (!city || !city.active) notFound();
  const [services, addOns] = await Promise.all([cityCatalog(city.id), cityAddOns(city.id)]);
  const taxNote =
    city.taxEnabled && city.taxRateBp > 0
      ? city.pricesIncludeTax
        ? `Harga sudah termasuk ${city.taxName} ${percentFromBp(city.taxRateBp)}.`
        : `Harga belum termasuk ${city.taxName} ${percentFromBp(city.taxRateBp)}.`
      : null;

  return (
    <>
      <SiteHeader />
      <section className="hero" style={{ paddingBottom: 40 }}>
        <div className="wrap">
          <h1>Fazt {city.name}</h1>
          <p>Satu lokasi per sesi. DP {city.depositPercent}% untuk mengunci jadwal. Galeri siap dalam 24 jam setelah sesi.</p>
        </div>
      </section>
      <section className="section">
        <div className="wrap stack">
          {services.length === 0 && <p>Belum ada paket di kota ini.</p>}
          <div className="grid">
            {services.map((s) => (
              <div key={s.id} className="card">
                <h3>{s.name}</h3>
                <p className="muted">{s.description}</p>
                {s.packages.map((p) => (
                  <div key={p.id} className="pkg">
                    <div>
                      <strong>{p.name}</strong>
                      <div className="muted" style={{ fontSize: 13 }}>
                        {durationLabel(p.durationMin)}
                        {p.maxPeople ? ` · maks. ${p.maxPeople} orang` : ""}
                      </div>
                    </div>
                    <div className="right">
                      <div className="price">{rupiah(p.price)}</div>
                      <Link className="btn small" href={`/kota/${city.slug}/booking?paket=${p.id}`}>
                        Booking
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
          {addOns.length > 0 && (
            <div className="card">
              <h3>Tambahan</h3>
              {addOns.map((a) => (
                <div key={a.id} className="pkg">
                  <span>{a.name}</span>
                  <strong>{rupiah(a.price)}</strong>
                </div>
              ))}
            </div>
          )}
          {taxNote && <p className="muted">{taxNote}</p>}
        </div>
      </section>
      <SiteFooter />
    </>
  );
}
