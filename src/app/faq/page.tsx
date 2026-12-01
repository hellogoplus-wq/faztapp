import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { FaqList } from "@/components/site/faq-list";
import { db } from "@/lib/db";
import { JsonLd } from "@/components/seo/json-ld";
import { faqLd } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "FAQ: harga, DP, jadwal & galeri",
  description: "Jawaban seputar booking Fazt Photo: DP, reschedule, check-in, berapa lama foto jadi, cara download galeri.",
  alternates: { canonical: "/faq" },
};

export default async function FaqPage() {
  const items = await db.faq.findMany({ where: { active: true }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] });
  return (
    <div className="bg-paper">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-12">
        <p className="text-sm font-semibold tracking-widest text-primary uppercase">FAQ</p>
        <h1 className="mt-2 text-4xl md:text-5xl">Pertanyaan yang sering ditanyakan</h1>
        {items.length > 0 && <JsonLd data={faqLd(items)} />}
        <div className="mt-8">
          {items.length ? <FaqList items={items} /> : <p className="text-muted-foreground">Belum ada FAQ.</p>}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
