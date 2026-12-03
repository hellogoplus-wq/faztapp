import Link from "next/link";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { TermsDoc } from "@/components/legal/terms-doc";
import type { TermsSection } from "@/lib/partner-terms";
import { getI18n } from "@/i18n/server";
import { LOCALE_META } from "@/i18n/config";

export async function LegalPage({ eyebrow, title, version, date, sections, summary, other }: { eyebrow: string; title: string; version: string; date: string; sections: TermsSection[]; summary: string[]; other: { href: string; label: string } }) {
  const { t, locale, lp: L } = await getI18n();
  return (
    <div className="bg-paper">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-12">
        <p className="text-sm font-semibold tracking-widest text-primary uppercase">{eyebrow}</p>
        <h1 className="mt-2 text-4xl md:text-5xl">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("legal.version", { v: version, d: new Date(date).toLocaleDateString(LOCALE_META[locale].intl, { day: "numeric", month: "long", year: "numeric" }) })}
        </p>
        {locale !== "id" && (
          <p className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/5 px-4 py-3 text-sm" data-testid="legal-prevails">
            {t("legal.prevails")}
          </p>
        )}
        <div className="mt-8">
          <TermsDoc sections={sections} summary={summary} summaryTitle={t("legal.summary")} />
        </div>
        <p className="mt-10 text-sm text-muted-foreground">
          {t("legal.readAlso")} <Link href={L(other.href)} className="text-primary hover:underline">{other.label}</Link>.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
