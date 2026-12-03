import { Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm } from "@/components/action-form";
import { AdminPage } from "@/components/admin/page";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Check, F } from "@/components/admin/form-bits";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { deleteFaq, saveFaq } from "../../actions";
import { TranslationFields } from "@/components/admin/translation-fields";

type Faq = { id: string; question: string; answer: string; sort: number; active: boolean; i18n?: unknown };

function FaqForm({ faq, next }: { faq?: Faq; next?: number }) {
  return (
    <ActionForm action={saveFaq} submitLabel={faq ? "Simpan" : "Tambah FAQ"} submitSize="default" submitVariant={faq ? "outline" : "default"}>
      {faq && <input type="hidden" name="id" value={faq.id} />}
      <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
        <F label="Pertanyaan" name="question" defaultValue={faq?.question} required />
        <F label="Urutan" name="sort" type="number" defaultValue={faq?.sort ?? next ?? 0} />
      </div>
      <div className="space-y-1.5">
        <Label>Jawaban</Label>
        <Textarea name="answer" rows={4} defaultValue={faq?.answer} required />
      </div>
      <TranslationFields idPrefix={`faq-${faq?.id ?? "new"}`} value={faq?.i18n} fields={[{ name: "question", label: "Pertanyaan" }, { name: "answer", label: "Jawaban", textarea: true, rows: 3 }]} />
      <Check label="Tampilkan" name="active" defaultChecked={faq?.active ?? true} />
    </ActionForm>
  );
}

export default async function FaqAdmin() {
  await requirePagePerm("content.manage");
  const faqs = await db.faq.findMany({ orderBy: [{ sort: "asc" }, { createdAt: "asc" }] });
  return (
    <AdminPage title="FAQ" description="Tampil di halaman /faq dan 6 teratas di landing page. Urutan kecil tampil lebih dulu.">
      <div className="space-y-3">
        {faqs.map((f) => (
          <details key={f.id} className="rounded-2xl border" data-testid="faq-row">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4">
              <span className="font-medium"><span className="mr-2 text-muted-foreground tabular-nums">{f.sort}.</span>{f.question}</span>
              {!f.active && <Badge variant="outline">disembunyikan</Badge>}
            </summary>
            <div className="space-y-3 border-t p-5">
              <FaqForm faq={f} />
              <form action={deleteFaq.bind(null, f.id)}>
                <ConfirmButton message="Hapus FAQ ini?" className="inline-flex items-center gap-1.5 text-sm text-destructive hover:underline">
                  <Trash2 className="size-4" /> Hapus
                </ConfirmButton>
              </form>
            </div>
          </details>
        ))}
        <details className="rounded-2xl border border-dashed" open={faqs.length === 0}>
          <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 font-medium text-primary"><Plus className="size-4" /> Tambah FAQ</summary>
          <div className="border-t p-5"><FaqForm next={(faqs.at(-1)?.sort ?? 0) + 1} /></div>
        </details>
      </div>
    </AdminPage>
  );
}
