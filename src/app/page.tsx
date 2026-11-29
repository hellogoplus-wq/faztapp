import Link from "next/link";
import { db } from "@/lib/db";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export const dynamic = "force-dynamic";

export default async function Home() {
  const cities = await db.city.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  const services = await db.service.findMany({ where: { active: true }, orderBy: { sort: "asc" } });

  return (
    <>
      <SiteHeader />
      <section className="hero">
        <div className="wrap">
          <h1>Fazt jadinya,<br />abadi kenangannya.</h1>
          <p>Foto family, couple, wisuda, portrait, dan event. Semua foto di-tone Fazt style dan siap kamu download besok.</p>
          <div className="promise">
            <span>⚡ Galeri siap dalam 24 jam</span>
            <span>Semua foto di-tone edit</span>
            <span>Galeri online pribadi</span>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2>Pilih kota kamu</h2>
          <div className="grid">
            {cities.map((c) => (
              <Link key={c.id} href={`/kota/${c.slug}`} className="card link">
                <h3>{c.name}</h3>
                <p className="muted">Lihat paket &amp; booking →</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <h2>Layanan</h2>
          <div className="grid">
            {services.map((s) => (
              <div key={s.id} className="card">
                <h3>{s.name}</h3>
                <p className="muted">{s.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <SiteFooter />
    </>
  );
}
