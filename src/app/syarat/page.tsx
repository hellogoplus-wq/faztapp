import { LegalPage } from "@/components/legal/legal-page";
import { CLIENT_TERMS, CLIENT_TERMS_DATE, CLIENT_TERMS_SUMMARY, CLIENT_TERMS_VERSION } from "@/lib/legal";
import { CLIENT_TERMS_EN, CLIENT_TERMS_SUMMARY_EN } from "@/lib/legal-en";
import { getI18n } from "@/i18n/server";
import { languageAlternates } from "@/i18n/config";

export async function generateMetadata() {
  const { t, lp } = await getI18n();
  return { title: t("legal.terms"), description: t("legal.termsDesc"), alternates: { canonical: lp("/syarat"), languages: languageAlternates("/syarat") } };
}

export default async function TermsPage() {
  const { t, locale } = await getI18n();
  const id = locale === "id";
  return (
    <LegalPage
      eyebrow={t("legal.termsEyebrow")}
      title={t("legal.terms")}
      version={CLIENT_TERMS_VERSION}
      date={CLIENT_TERMS_DATE}
      sections={id ? CLIENT_TERMS : CLIENT_TERMS_EN}
      summary={id ? CLIENT_TERMS_SUMMARY : CLIENT_TERMS_SUMMARY_EN}
      other={{ href: "/privasi", label: t("legal.privacy") }}
    />
  );
}
