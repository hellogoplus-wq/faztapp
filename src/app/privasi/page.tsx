import { LegalPage } from "@/components/legal/legal-page";
import { CLIENT_TERMS_DATE, CLIENT_TERMS_VERSION, PRIVACY, PRIVACY_SUMMARY } from "@/lib/legal";
import { PRIVACY_EN, PRIVACY_SUMMARY_EN } from "@/lib/legal-en";
import { getI18n } from "@/i18n/server";
import { languageAlternates } from "@/i18n/config";

export async function generateMetadata() {
  const { t, lp } = await getI18n();
  return { title: t("legal.privacy"), description: t("legal.privacyDesc"), alternates: { canonical: lp("/privasi"), languages: languageAlternates("/privasi") } };
}

export default async function PrivacyPage() {
  const { t, locale } = await getI18n();
  const id = locale === "id";
  return (
    <LegalPage
      eyebrow={t("legal.privacyEyebrow")}
      title={t("legal.privacy")}
      version={CLIENT_TERMS_VERSION}
      date={CLIENT_TERMS_DATE}
      sections={id ? PRIVACY : PRIVACY_EN}
      summary={id ? PRIVACY_SUMMARY : PRIVACY_SUMMARY_EN}
      other={{ href: "/syarat", label: t("legal.terms") }}
    />
  );
}
