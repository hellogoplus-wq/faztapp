import { LegalPage } from "@/components/legal/legal-page";
import { CLIENT_TERMS, CLIENT_TERMS_DATE, CLIENT_TERMS_SUMMARY, CLIENT_TERMS_VERSION } from "@/lib/legal";

export const metadata = {
  title: "Syarat Layanan",
  description: "Syarat layanan Fazt Photo: booking & DP, reschedule, pembatalan, galeri H+1, dan hak penggunaan foto.",
  alternates: { canonical: "/syarat" },
};

export default function TermsPage() {
  return <LegalPage eyebrow="Ketentuan" title="Syarat Layanan" version={CLIENT_TERMS_VERSION} date={CLIENT_TERMS_DATE} sections={CLIENT_TERMS} summary={CLIENT_TERMS_SUMMARY} other={{ href: "/privasi", label: "Kebijakan Privasi" }} />;
}
