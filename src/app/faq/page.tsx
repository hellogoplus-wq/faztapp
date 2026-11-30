import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { FaqList } from "@/components/site/faq-list";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "FAQ" };

export default async function FaqPage() {
  const items = await db.faq.findMany({ where: { active: true }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] });
  return (
    <div className="bg-paper">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-12">
        <p className="text-sm font-semibold tracking-widest text-primary uppercase">FAQ</p>
        <h1 className="mt-2 text-4xl md:text-5xl">Pertanyaan yang sering ditanyakan</h1>
        <div className="mt-8">
          {items.length ? <FaqList items={items} /> : <p className="text-muted-foreground">Belum ada FAQ.</p>}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
