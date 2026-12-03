import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { FaqList } from "@/components/site/faq-list";
import { db } from "@/lib/db";
import { JsonLd } from "@/components/seo/json-ld";
import { faqLd } from "@/lib/seo";
import { getI18n } from "@/i18n/server";
import { LOCALE_META, languageAlternates } from "@/i18n/config";
import { tr } from "@/i18n/content";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t, locale, lp } = await getI18n();
  return {
    title: t("pages.faqMetaTitle"),
    description: t("pages.faqMetaDesc"),
    alternates: { canonical: lp("/faq"), languages: languageAlternates("/faq") },
    openGraph: { locale: LOCALE_META[locale].og },
  };
}

export default async function FaqPage() {
  const { t, locale } = await getI18n();
  const items = (await db.faq.findMany({ where: { active: true }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] })).map((f) => ({ ...f, question: tr(f, locale, "question"), answer: tr(f, locale, "answer") }));
  return (
    <div className="bg-paper">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-12">
        <p className="text-sm font-semibold tracking-widest text-primary uppercase">{t("nav.faq")}</p>
        <h1 className="mt-2 text-4xl md:text-5xl">{t("pages.faqTitle")}</h1>
        {items.length > 0 && <JsonLd data={faqLd(items)} />}
        <div className="mt-8">
          {items.length ? <FaqList items={items} /> : <p className="text-muted-foreground">{t("pages.faqEmpty")}</p>}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
