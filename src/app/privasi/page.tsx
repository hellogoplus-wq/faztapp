import { LegalPage } from "@/components/legal/legal-page";
import { CLIENT_TERMS_DATE, CLIENT_TERMS_VERSION, PRIVACY, PRIVACY_SUMMARY } from "@/lib/legal";

export const metadata = {
  title: "Kebijakan Privasi",
  description: "Bagaimana Fazt Photo mengumpulkan, memakai, dan melindungi data pribadimu sesuai UU PDP.",
  alternates: { canonical: "/privasi" },
};

export default function PrivacyPage() {
  return <LegalPage eyebrow="Privasi" title="Kebijakan Privasi" version={CLIENT_TERMS_VERSION} date={CLIENT_TERMS_DATE} sections={PRIVACY} summary={PRIVACY_SUMMARY} other={{ href: "/syarat", label: "Syarat Layanan" }} />;
}
