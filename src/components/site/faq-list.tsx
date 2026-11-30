import { ChevronDown } from "lucide-react";

export function FaqList({ items }: { items: { id: string; question: string; answer: string }[] }) {
  return (
    <div className="divide-y rounded-3xl border bg-background" data-testid="faq-list">
      {items.map((f) => (
        <details key={f.id} className="group px-5 py-4 md:px-6">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
            {f.question}
            <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">{f.answer}</p>
        </details>
      ))}
    </div>
  );
}
