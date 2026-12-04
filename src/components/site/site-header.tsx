import Link from "next/link";
import { UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { currentClient } from "@/lib/client-auth";
import { db } from "@/lib/db";
import { Logo } from "./logo";
import { cn } from "@/lib/utils";
import { getI18n } from "@/i18n/server";
import { LangSwitcher } from "./lang-switcher";

/** tone "overlay": transparan di atas foto hero (landing), teks putih, tidak sticky. */
export async function SiteHeader({ tone = "light" }: { tone?: "light" | "dark" | "overlay" }) {
  const [client, cities] = await Promise.all([
    currentClient(),
    db.city.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { slug: true }, take: 2 }),
  ]);
  const avatar = client ? (await db.client.findUnique({ where: { id: client.id }, select: { avatarKey: true } }))?.avatarKey : null;
  const { t, lp } = await getI18n();
  const bookingHref = lp(cities.length === 1 ? `/kota/${cities[0].slug}` : "/#kota");
  const overlay = tone === "overlay";
  const dark = tone !== "light";
  return (
    <header
      className={cn(
        overlay ? "absolute inset-x-0 top-0 z-40 text-white" : "sticky top-0 z-40 border-b backdrop-blur-xl",
        !overlay && (dark ? "border-white/10 bg-brand/80 text-white" : "bg-background/80"),
      )}
    >
      <div className={cn("mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4", overlay && "h-20 md:px-8")}>
        <Logo tone={dark ? "dark" : "light"} href={lp("/")} />
        <nav className={cn("hidden items-center gap-6 text-sm font-medium md:flex", dark ? "text-white/80" : "text-muted-foreground")}>
          <Link href={lp("/kota")} className="hover:text-current">{t("nav.cities")}</Link>
          <Link href={lp("/portfolio")} className="hover:text-current">{t("nav.portfolio")}</Link>
          <Link href={lp("/#layanan")} className="hover:text-current">{t("nav.services")}</Link>
          <Link href={lp("/promo")} className="hover:text-current">{t("nav.promo")}</Link>
          <Link href={lp("/faq")} className="hover:text-current">{t("nav.faq")}</Link>
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <LangSwitcher dark={dark} />
          {client ? (
            <Button asChild variant={dark ? "secondary" : "outline"} size="lg" className="rounded-full">
              <Link href={lp("/akun")}>
                {avatar ? <img src="/api/akun/avatar" alt="" className="-ml-1 size-6 rounded-full object-cover" /> : <UserRound />}{" "}
                <span className="max-w-28 truncate">{client.name.split(" ")[0]}</span>
              </Link>
            </Button>
          ) : (
            <Button asChild variant="ghost" size="lg" className={cn("rounded-full", dark && "text-white hover:bg-white/10 hover:text-white")}>
              <Link href={lp("/masuk")}>{t("common.login")}</Link>
            </Button>
          )}
          {cities.length > 0 && (
            <Button asChild size="lg" className={cn("rounded-full px-4", dark && "bg-white text-brand hover:bg-white/90")}>
              <Link href={bookingHref}>{t("common.booking")}</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
