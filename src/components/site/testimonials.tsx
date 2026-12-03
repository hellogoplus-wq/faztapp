import { Star } from "lucide-react";
import type { PublicReview } from "@/lib/reviews";
import { cn } from "@/lib/utils";
import { getI18n } from "@/i18n/server";

/** Testimoni klien (hanya review yang diizinkan klien & dipilih tim). */
export async function Testimonials({ reviews, summary, title, className }: { reviews: PublicReview[]; summary: { avg: number | null; count: number }; title?: string; className?: string }) {
  if (!reviews.length) return null;
  const { t } = await getI18n();
  title ??= t("reviews.title");
  return (
    <section className={cn("mx-auto max-w-6xl px-4 py-16", className)} data-testid="testimonials">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold tracking-widest text-primary uppercase">{t("reviews.eyebrow")}</p>
          <h2 className="mt-2 text-4xl md:text-5xl">{title}</h2>
        </div>
        {summary.avg && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="font-display text-3xl text-foreground">{summary.avg.toFixed(1)}</span>
            <Star className="size-5 fill-amber-400 text-amber-400" /> {t("reviews.count", { n: summary.count })}
          </p>
        )}
      </div>
      <div className="mt-8 columns-1 gap-4 md:columns-2 lg:columns-3">
        {reviews.map((r) => (
          <figure key={r.id} className="mb-4 break-inside-avoid rounded-2xl border bg-background p-5">
            <div className="flex gap-0.5">
              {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={cn("size-4", n <= r.rating ? "fill-amber-400 text-amber-400" : "text-muted")} />)}
            </div>
            <blockquote className="mt-3 text-[15px] leading-relaxed whitespace-pre-line">&ldquo;{r.message}&rdquo;</blockquote>
            <figcaption className="mt-4 text-sm">
              <span className="font-semibold">{r.name}</span>
              <span className="text-muted-foreground"> · {r.service} · {r.city}</span>
            </figcaption>
            {r.reply && <p className="mt-3 rounded-xl bg-primary/5 px-3 py-2 text-sm"><span className="font-semibold text-primary">Fazt:</span> {r.reply}</p>}
          </figure>
        ))}
      </div>
    </section>
  );
}
