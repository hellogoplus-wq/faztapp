import Link from "next/link";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { TermsDoc } from "@/components/legal/terms-doc";
import type { TermsSection } from "@/lib/partner-terms";

export function LegalPage({ eyebrow, title, version, date, sections, summary, other }: { eyebrow: string; title: string; version: string; date: string; sections: TermsSection[]; summary: string[]; other: { href: string; label: string } }) {
  return (
    <div className="bg-paper">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-12">
        <p className="text-sm font-semibold tracking-widest text-primary uppercase">{eyebrow}</p>
        <h1 className="mt-2 text-4xl md:text-5xl">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Versi {version} · berlaku sejak {new Date(date).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}
        </p>
        <div className="mt-8">
          <TermsDoc sections={sections} summary={summary} summaryTitle="Intinya" />
        </div>
        <p className="mt-10 text-sm text-muted-foreground">
          Baca juga <Link href={other.href} className="text-primary hover:underline">{other.label}</Link>.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
