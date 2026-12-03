"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/client";

export function CopyButton({ text }: { text: string }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard?.writeText(text).then(() => toast.success(t("acct.codeCopied")), () => toast.error(t("acct.copyFail")))}
      className="inline-flex h-11 items-center gap-2 rounded-full border-2 border-white/60 px-4 text-sm font-semibold hover:bg-white/10"
    >
      <Copy className="size-4" /> {t("common.copy")}
    </button>
  );
}
