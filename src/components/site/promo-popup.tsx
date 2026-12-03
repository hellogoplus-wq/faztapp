"use client";

import { useI18n } from "@/i18n/client";
import { LOCALE_META } from "@/i18n/config";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Copy, TicketPercent } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { PromoView } from "@/lib/promo";

const KEY = (id: string) => `fazt-promo-seen:${id}`;

/** Popup promo: tampil sekali per promo per pengunjung (disimpan di browser). */
export function PromoPopup({ promos }: { promos: PromoView[] }) {
  const [promo, setPromo] = useState<PromoView | null>(null);
  const { t } = useI18n();
  useEffect(() => {
    const next = promos.find((p) => {
      try {
        return !localStorage.getItem(KEY(p.id));
      } catch {
        return true;
      }
    });
    if (!next) return;
    const t = setTimeout(() => setPromo(next), 900);
    return () => clearTimeout(t);
  }, [promos]);

  const close = () => {
    if (promo) {
      try {
        localStorage.setItem(KEY(promo.id), "1");
      } catch {}
    }
    setPromo(null);
  };

  return (
    <Dialog open={!!promo} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-md overflow-hidden p-0" data-testid="promo-popup">
        {promo && (
          <>
            {promo.image && <img src={promo.image} alt="" className="max-h-64 w-full object-cover" />}
            <div className="space-y-3 p-6">
              {promo.badge && (
                <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary uppercase">{promo.badge}</span>
              )}
              <DialogTitle className="text-3xl">{promo.title}</DialogTitle>
              {promo.body && <DialogDescription className="text-sm whitespace-pre-line">{promo.body}</DialogDescription>}
              <PromoMeta promo={promo} />
              <div className="flex flex-wrap gap-2 pt-1">
                {promo.ctaUrl && (
                  <Button asChild size="lg" className="rounded-full" onClick={close}>
                    <Link href={promo.ctaUrl}>{promo.ctaLabel || t("pages.seePromo")}</Link>
                  </Button>
                )}
                <Button variant="ghost" size="lg" className="rounded-full" onClick={close}>
                  Nanti saja
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function PromoMeta({ promo }: { promo: PromoView }) {
  const { t, locale } = useI18n();
  return (
    <div className="space-y-2">
      {promo.couponCode && (
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(promo.couponCode!).catch(() => {});
            toast.success(t("pages.codeCopied", { code: promo.couponCode! }));
          }}
          className="flex w-full items-center justify-between gap-3 rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 px-4 py-2.5 text-left"
        >
          <span className="flex items-center gap-2 font-mono font-semibold tracking-wider text-primary">
            <TicketPercent className="size-4" /> {promo.couponCode}
          </span>
          <span className="flex items-center gap-1 text-xs text-muted-foreground"><Copy className="size-3.5" /> {t("common.copy")}</span>
        </button>
      )}
      <p className="text-xs text-muted-foreground">
        {t("pages.validUntil", { d: new Date(promo.endAt).toLocaleDateString(LOCALE_META[locale].intl, { timeZone: "Asia/Makassar", day: "numeric", month: "long", year: "numeric" }) })}
        {promo.cities.length ? ` · ${promo.cities.join(", ")}` : " · semua kota"}
      </p>
    </div>
  );
}
