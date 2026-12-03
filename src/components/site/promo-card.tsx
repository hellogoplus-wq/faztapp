import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PromoMeta } from "./promo-popup";
import type { PromoView } from "@/lib/promo";

export async function PromoCard({ promo }: { promo: PromoView }) {
  const { t } = await getI18n();
  return (
    <article className="flex flex-col overflow-hidden rounded-3xl border bg-background" data-testid="promo-card">
      {promo.image && <img src={promo.image} alt="" className="aspect-[16/9] w-full object-cover" loading="lazy" />}
      <div className="flex flex-1 flex-col gap-3 p-6">
        {promo.badge && <span className="w-fit rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary uppercase">{promo.badge}</span>}
        <h3 className="text-2xl">{promo.title}</h3>
        {promo.body && <p className="text-sm whitespace-pre-line text-muted-foreground">{promo.body}</p>}
        <div className="mt-auto space-y-3">
          <PromoMeta promo={promo} />
          {promo.ctaUrl && (
            <Button asChild className="rounded-full">
              <Link href={promo.ctaUrl}>{promo.ctaLabel || t("pages.seePromo")} <ArrowRight /></Link>
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
