import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { db } from "@/lib/db";
import { cityAddOns, cityCatalog } from "@/lib/catalog";
import { currentClient } from "@/lib/client-auth";
import { clientCoupons, ensureBirthdayCoupon } from "@/lib/coupons";
import { BookingForm } from "./BookingForm";
import { getI18n } from "@/i18n/server";
import { cityName, packageName } from "@/i18n/places";
import { isForeign } from "@/lib/money";
import { getSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Booking sesi foto", robots: { index: false, follow: true } };

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ paket?: string }>;
}) {
  const [{ slug }, { paket }] = await Promise.all([params, searchParams]);
  const city = await db.city.findUnique({ where: { slug } });
  if (!city || !city.active) notFound();
  const { t, locale } = await getI18n();
  const note = city.serviceNote ? (locale === "id" ? city.serviceNote : city.currency !== "IDR" ? t("cityFaq.overseasFees") : null) : null;
  const [services, addOns, me] = await Promise.all([cityCatalog(city.id), cityAddOns(city.id), currentClient()]);
  if (me) await ensureBirthdayCoupon(me.id);
  const coupons = me ? (await clientCoupons(me.id)).filter((c) => !c.used && (!c.cityId || c.cityId === city.id)) : [];

  return (
    <div className="bg-paper">
      <SiteHeader />
      <section className="mx-auto max-w-5xl px-4 py-12">
        <p className="text-sm font-semibold tracking-widest text-primary uppercase">{t("booking.eyebrow")}</p>
        <h1 className="mt-2 text-5xl">{t("booking.title", { city: cityName(locale, city.name) })}</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">
          {t("booking.lead", { dp: city.depositPercent })}{locale !== "id" && ` ${t("booking.paidInRupiah")}`}
        </p>
        {note && <p className="mt-3 max-w-xl rounded-xl border border-amber-500/40 bg-amber-500/5 px-4 py-3 text-sm" data-testid="service-note">{note}</p>}
        <div className="mt-8">
          <BookingForm
            citySlug={city.slug}
            me={me ? { name: me.name, phone: me.phone, email: me.email } : null}
            services={services.map((s) => ({
              name: s.name,
              packages: s.packages.map((p) => ({ id: p.id, name: packageName(locale, p.name), price: p.price, foreign: p.foreign, maxPeople: p.maxPeople })),
            }))}
            addOns={addOns.map((a) => ({ id: a.id, name: a.name, price: a.price, maxQty: a.maxQty, unitLabel: a.unitLabel }))}
            defaultPackageId={paket}
            currency={isForeign(city.currency) ? { code: city.currency, rate: ((await getSetting("fx")) as Record<string, number>)[city.currency] } : null}
            myCoupons={coupons.map((c) => ({ code: c.code, name: c.name }))}
          />
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
