import { CheckCircle2 } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { TermsDoc } from "@/components/legal/terms-doc";
import { requirePagePerm } from "@/lib/auth";
import { loadPartnerTerms } from "@/lib/partner-terms";
import { termsStatus } from "@/lib/partner";
import { acceptPartnerTerms } from "../actions";

export const metadata = { title: "Syarat & Ketentuan Mitra" };

export default async function PortalTerms() {
  const me = await requirePagePerm("gallery.manage");
  const [{ rules, sections, summary }, st] = await Promise.all([loadPartnerTerms(), termsStatus(me.id)]);
  const accept = (
    <ActionForm action={acceptPartnerTerms} submitLabel="Saya setuju" submitClassName="h-11 w-full rounded-full text-base sm:w-auto sm:px-8" className="rounded-2xl border-2 border-primary/30 bg-background p-5" data-testid="terms-accept">
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="agree" required className="mt-0.5 size-4 accent-[var(--primary)]" />
        <span>
          Saya, <b>{me.name}</b>, telah membaca, memahami, dan menyetujui Syarat & Ketentuan Mitra Fotografer Fazt Photo versi {rules.termsVersion}, termasuk kewajiban menyerahkan file paling lambat {rules.uploadHours} jam setelah sesi.
        </span>
      </label>
    </ActionForm>
  );
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-4xl">Syarat & Ketentuan Mitra</h1>
        <p className="mt-1 text-sm text-muted-foreground">Versi {rules.termsVersion} · Perjanjian kemitraan antara kamu dan Fazt Photo.</p>
      </div>
      {st.accepted ? (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700" data-testid="terms-accepted">
          <CheckCircle2 className="size-4" /> Kamu menyetujui versi ini pada{" "}
          {st.acceptedAt?.toLocaleString("id-ID", { timeZone: "Asia/Makassar", dateStyle: "long", timeStyle: "short" })} WITA.
        </p>
      ) : (
        accept
      )}
      <TermsDoc sections={sections} summary={summary} />
      {!st.accepted && accept}
    </div>
  );
}
