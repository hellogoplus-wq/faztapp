import Link from "next/link";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { TermsDoc } from "@/components/legal/terms-doc";
import { loadPartnerTerms } from "@/lib/partner-terms";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Syarat & Ketentuan Mitra Fotografer",
  description: "Perjanjian kemitraan fotografer Fazt Photo: jadwal, penyerahan file, komisi & pencairan, hak cipta, kerahasiaan data klien.",
  alternates: { canonical: "/syarat-fotografer" },
};

export default async function PartnerTermsPage() {
  const { rules, sections, summary } = await loadPartnerTerms();
  return (
    <div className="bg-paper">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-12">
        <p className="text-sm font-semibold tracking-widest text-primary uppercase">Mitra fotografer</p>
        <h1 className="mt-2 text-4xl md:text-5xl">Syarat & Ketentuan Mitra Fotografer</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Versi {rules.termsVersion} · berlaku sejak {new Date(rules.termsDate).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}
        </p>
        <div className="mt-8">
          <TermsDoc sections={sections} summary={summary} />
        </div>
        <p className="mt-10 text-sm text-muted-foreground">
          Mitra menyetujui ketentuan ini secara elektronik di portal fotografer. Belum jadi mitra?{" "}
          <Link href="/jadi-fotografer" className="text-primary hover:underline">Daftar jadi fotografer Fazt</Link>.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
