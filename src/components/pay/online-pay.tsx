"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Copy, ExternalLink, Loader2, QrCode, RefreshCw } from "lucide-react";
import { cancelOnlinePay, checkOnlinePay, startOnlinePay } from "@/app/b/[code]/actions";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/client";

type Ch = { code: string; name: string; group: string; logo: string | null; fee: number; type: "DIRECT" | "REDIRECT" };
type Pending = {
  methodName: string;
  method: string;
  amount: number;
  fee: number;
  payNo: string | null;
  payLink?: string | null;
  qrDataUrl: string | null;
  checkoutUrl: string | null;
  expires: string | null;
  redirect: boolean;
};
const rp = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

export function OnlinePay({ code, options, channels, pending }: { code: string; options: { key: "dp" | "full"; label: string; amount: number }[]; channels: Record<"dp" | "full", Ch[]>; pending: Pending | null }) {
  const router = useRouter();
  const { t } = useI18n();
  const [picked, setOpt] = useState<"dp" | "full">(options[0]?.key ?? "full");
  // Setelah DP lunas, pilihan "DP" hilang: pakai pilihan yang masih ada.
  const opt = options.some((o) => o.key === picked) ? picked : (options[0]?.key ?? "full");
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();
  const [copied, setCopied] = useState(false);
  const run = (key: string, fn: () => Promise<{ ok?: string; error?: string }>) => {
    setBusy(key);
    start(async () => {
      // Jangan biarkan error jaringan / versi halaman lama (setelah deploy) membuat halaman crash.
      try {
        const r = await fn();
        if (r?.error) toast.error(r.error);
        else if (r?.ok) toast.success(r.ok);
        router.refresh();
      } catch {
        toast.error(t("pay.reload"));
        setTimeout(() => window.location.reload(), 1200);
      } finally {
        setBusy(null);
      }
    });
  };

  if (pending) {
    return (
      <div className="min-w-0 space-y-4 overflow-hidden" data-testid="online-invoice">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-semibold">{t("pay.via", { m: pending.methodName })}</p>
          {pending.expires && <p className="text-xs text-muted-foreground">{t("pay.before", { t: pending.expires })}</p>}
        </div>
        <p className="font-display text-3xl tabular-nums" data-testid="online-amount">{rp(pending.amount + pending.fee)}</p>
        {pending.fee > 0 && <p className="-mt-3 text-xs text-muted-foreground">{t("pay.feeIncl", { fee: rp(pending.fee) })}</p>}
        {pending.qrDataUrl && (
          <div className="flex flex-col items-center gap-2 rounded-2xl border bg-white p-4">
            <img src={pending.qrDataUrl} alt="QRIS pembayaran" className="size-64 max-w-full object-contain [image-rendering:pixelated]" data-testid="online-qr" />
            <p className="text-center text-xs text-neutral-600">{t("pay.scan")}</p>
          </div>
        )}
        {pending.payNo && !pending.qrDataUrl && (
          <div className="min-w-0 rounded-2xl border bg-muted/40 p-4">
            <p className="text-xs text-muted-foreground">{/VA|Virtual/i.test(pending.methodName + pending.method) ? t("pay.vaNumber") : t("pay.payCode")}</p>
            <p className="mt-1 font-mono text-xl font-bold tracking-wide break-all sm:text-2xl" data-testid="online-payno">{pending.payNo}</p>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(pending.payNo!);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full border bg-background px-3 text-sm hover:bg-muted"
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? t("pay.copied") : t("pay.copyNumber")}
            </button>
          </div>
        )}
        {pending.payLink && (
          <a href={pending.payLink} rel="noreferrer" data-testid="online-paylink" className="flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90">
            <ExternalLink className="size-4" /> {t("pay.payInApp", { m: pending.methodName.replace(/\s*E-?Wallet/i, "") })}
          </a>
        )}
        <div className="flex flex-wrap gap-2">
          {pending.checkoutUrl && (
            <a href={pending.checkoutUrl} target={pending.redirect ? "_self" : "_blank"} rel="noreferrer" data-testid="online-checkout" className={cn("inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold", pending.redirect && !pending.payLink ? "bg-primary text-primary-foreground hover:bg-primary/90" : "border hover:bg-muted")}>
              <ExternalLink className="size-4" /> {pending.redirect && !pending.payLink ? (/QRIS/i.test(pending.method) ? t("pay.showQris") : t("pay.continueIn", { m: pending.methodName })) : t("pay.openPage")}
            </a>
          )}
          <button type="button" disabled={!!busy} onClick={() => run("check", () => checkOnlinePay(code))} className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
            {busy === "check" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} {t("pay.paidBtn")}
          </button>
          <button type="button" disabled={!!busy} onClick={() => run("cancel", () => cancelOnlinePay(code))} className="inline-flex h-11 items-center rounded-full px-4 text-sm text-muted-foreground hover:bg-muted">
            {t("pay.change")}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">{t("pay.auto")}</p>
      </div>
    );
  }

  const list = channels[opt] ?? [];
  const groups = [...new Set(list.map((c) => c.group))];
  return (
    <div className="space-y-4" data-testid="online-pay">
      <p className="flex items-center gap-2 font-semibold"><QrCode className="size-4 text-primary" /> {t("pay.title")}</p>
      {options.length === 1 && (
        <p className="flex items-baseline justify-between gap-2 rounded-xl bg-muted/50 px-4 py-3" data-testid="pay-single">
          <span className="text-sm font-semibold">{options[0].label}</span>
          <span className="font-display text-2xl tabular-nums">{rp(options[0].amount)}</span>
        </p>
      )}
      {options.length > 1 && (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("pay.amountGroup")}>
          {options.map((o) => (
            <button key={o.key} type="button" role="radio" aria-checked={opt === o.key} onClick={() => setOpt(o.key)} className={cn("rounded-full border px-4 py-2 text-sm", opt === o.key ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
              {o.label} · <b>{rp(o.amount)}</b>
            </button>
          ))}
        </div>
      )}
      {list.length === 0 && <p className="text-sm text-muted-foreground">{t("pay.none")}</p>}
      {groups.map((g) => (
        <div key={g}>
          <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{g}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {list
              .filter((c) => c.group === g)
              .map((c) => (
                <button
                  key={c.code}
                  type="button"
                  disabled={!!busy}
                  data-testid="pay-channel"
                  data-code={c.code}
                  onClick={() => run(c.code, () => startOnlinePay(code, c.code, opt))}
                  className="flex min-h-14 items-center gap-2 rounded-xl border bg-background px-3 py-2 text-left text-sm transition-colors hover:border-primary/50 hover:bg-primary/[0.04] disabled:opacity-60"
                >
                  {busy === c.code ? <Loader2 className="size-5 shrink-0 animate-spin" /> : c.logo ? <img src={c.logo} alt="" className="h-6 w-10 shrink-0 object-contain" loading="lazy" /> : null}
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{c.name}</span>
                    {c.fee > 0 && <span className="block text-xs text-muted-foreground">{t("pay.fee", { fee: rp(c.fee) })}</span>}
                  </span>
                </button>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}
