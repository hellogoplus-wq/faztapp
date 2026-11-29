import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { cityAddOns, cityCatalog } from "@/lib/catalog";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { BookingForm } from "./BookingForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Booking" };

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams: { paket?: string };
}) {
  const city = await db.city.findUnique({ where: { slug: params.slug } });
  if (!city || !city.active) notFound();
  const [services, addOns] = await Promise.all([cityCatalog(city.id), cityAddOns(city.id)]);

  return (
    <>
      <SiteHeader />
      <section className="section">
        <div className="wrap narrow">
          <h1>Booking Fazt {city.name}</h1>
          <p className="muted">
            Isi data di bawah. Setelah kirim, kamu dapat invoice DP {city.depositPercent}%. Jadwal terkunci setelah DP
            diterima.
          </p>
          <BookingForm
            citySlug={city.slug}
            services={services.map((s) => ({
              name: s.name,
              packages: s.packages.map((p) => ({
                id: p.id,
                name: p.name,
                price: p.price,
                maxPeople: p.maxPeople,
              })),
            }))}
            addOns={addOns.map((a) => ({ id: a.id, name: a.name, price: a.price }))}
            defaultPackageId={searchParams.paket}
          />
        </div>
      </section>
      <SiteFooter />
    </>
  );
}
