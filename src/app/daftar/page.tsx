import Link from "next/link";
import { redirect } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionForm } from "@/components/action-form";
import { AuthCard } from "@/components/site/auth-card";
import { currentClient } from "@/lib/client-auth";
import { getI18n } from "@/i18n/server";
import { clientRegisterAction } from "../akun/actions";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t("auth.register"), robots: { index: false, follow: true } };
}

export default async function ClientRegister({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const { t, lp } = await getI18n();
  const safe = next?.startsWith("/") && !next.startsWith("//") ? next : lp("/akun");
  if (await currentClient()) redirect(safe);
  const field = (id: string, label: string, props: React.ComponentProps<"input">) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} required className="h-11" {...props} />
    </div>
  );
  return (
    <AuthCard title={t("auth.register")} subtitle={t("auth.registerSub")}>
      <ActionForm action={clientRegisterAction} submitLabel={t("auth.createAccount")} submitClassName="h-11 w-full rounded-full text-base">
        <input type="hidden" name="next" value={safe} />
        {field("name", t("booking.name"), { autoComplete: "name" })}
        {field("phone", t("booking.phone"), { type: "tel", inputMode: "tel", autoComplete: "tel", placeholder: t("booking.phonePh") })}
        {field("email", t("booking.email"), { type: "email", autoComplete: "email" })}
        {field("password", t("auth.passwordMin"), { type: "password", autoComplete: "new-password", minLength: 8 })}
        <p className="text-xs text-muted-foreground">
          {t("auth.agreeA")} <Link href={lp("/syarat")} target="_blank" className="underline">{t("footer.terms")}</Link> {t("booking.legalAnd")}{" "}
          <Link href={lp("/privasi")} target="_blank" className="underline">{t("footer.privacy")}</Link>{t("booking.legalB")}
        </p>
      </ActionForm>
      <p className="text-center text-sm text-muted-foreground">
        {t("booking.haveAccount")}{" "}
        <Link className="font-medium text-primary hover:underline" href={lp(`/masuk?next=${encodeURIComponent(safe)}`)}>
          {t("auth.loginTitle")}
        </Link>
      </p>
    </AuthCard>
  );
}
