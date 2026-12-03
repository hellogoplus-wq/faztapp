"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2 } from "lucide-react";
import { useI18n } from "@/i18n/client";

export function AvatarUpload({ hasAvatar, initials, endpoint = "/api/akun/avatar", viewUrl }: { hasAvatar: boolean; initials: string; endpoint?: string; viewUrl?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [v, setV] = useState(0);
  const router = useRouter();
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="group relative size-20 shrink-0 overflow-hidden rounded-full bg-primary/10 text-2xl font-bold text-primary"
        aria-label={t("acct.changePhoto")}
      >
        {hasAvatar || v ? <img src={`${viewUrl ?? endpoint}?v=${v}`} alt="" className="size-full object-cover" data-testid="avatar" /> : initials}
        <span className="absolute inset-0 grid place-items-center bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100">
          {busy ? <Loader2 className="size-5 animate-spin" /> : <Camera className="size-5" />}
        </span>
      </button>
      <div className="text-sm">
        <button type="button" className="font-medium text-primary hover:underline" onClick={() => input.current?.click()}>
          {busy ? t("acct.uploading") : t("acct.changePhoto")}
        </button>
        {err && <p className="text-destructive">{err}</p>}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label={t("acct.photoFile")}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          setErr(null);
          const body = new FormData();
          body.append("file", f);
          const res = await fetch(endpoint, { method: "POST", body }).catch(() => null);
          setBusy(false);
          if (res?.ok) {
            setV(Date.now());
            router.refresh();
          } else setErr((await res?.json().catch(() => null))?.error ?? t("acct.uploadFail"));
          e.target.value = "";
        }}
      />
    </div>
  );
}
