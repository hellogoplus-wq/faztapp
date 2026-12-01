import type { TermsSection } from "@/lib/partner-terms";

/** Dokumen syarat/kebijakan: daftar isi ringkas + pasal-pasal. Dipakai halaman publik & portal. */
export function TermsDoc({ sections, summary, summaryTitle = "Ringkasan penting" }: { sections: TermsSection[]; summary?: string[]; summaryTitle?: string }) {
  return (
    <div className="space-y-8" data-testid="terms-doc">
      {summary && (
        <div className="rounded-2xl border-2 border-primary/20 bg-primary/5 p-5">
          <p className="font-semibold text-primary">{summaryTitle}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {summary.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}
      {sections.map((sec) => (
        <section key={sec.title} id={sec.title.replace(/^\d+\.\s*/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")} className="scroll-mt-20 space-y-2">
          <h2 className="font-sans text-lg font-bold tracking-normal">{sec.title}</h2>
          <ol className="list-[lower-alpha] space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground marker:text-foreground">
            {sec.items.map((it) => (
              <li key={it}>{it}</li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
