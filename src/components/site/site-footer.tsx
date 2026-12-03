import Link from "next/link";
import { Logo } from "./logo";
import { getI18n } from "@/i18n/server";

export async function SiteFooter() {
  const { t, lp } = await getI18n();
  return (
    <footer className="border-t bg-paper">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-[1.5fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo href={lp("/")} />
          <p className="max-w-sm text-sm text-muted-foreground">
            {t("footer.tagline")}
          </p>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold">Fazt</p>
          <Link className="block text-muted-foreground hover:text-foreground" href={lp("/kota")}>{t("nav.cities")}</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href={lp("/#portfolio")}>{t("nav.portfolio")}</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href={lp("/#layanan")}>{t("footer.servicesPrices")}</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href={lp("/promo")}>{t("nav.promo")}</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href={lp("/faq")}>{t("nav.faq")}</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href={lp("/akun")}>{t("footer.accountLink")}</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href={lp("/jadi-fotografer")}>{t("footer.join")}</Link>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold">{t("footer.follow")}</p>
          <a className="block text-muted-foreground hover:text-foreground" href="https://instagram.com/fazt.photo" target="_blank" rel="noreferrer">
            Instagram @fazt.photo
          </a>
          <Link className="block text-muted-foreground hover:text-foreground" href="/admin/login">{t("footer.team")}</Link>
        </div>
      </div>
      <div className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-4 text-xs text-muted-foreground">
          <p className="mr-auto">© {new Date().getFullYear()} Fazt Photo · Fast result, forever memories.</p>
          <Link href={lp("/syarat")} className="hover:text-foreground">{t("footer.terms")}</Link>
          <Link href={lp("/privasi")} className="hover:text-foreground">{t("footer.privacy")}</Link>
          <Link href={lp("/syarat-fotografer")} className="hover:text-foreground">{t("footer.partnerTerms")}</Link>
        </div>
      </div>
    </footer>
  );
}
