import Link from "next/link";
import { redirect } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionForm } from "@/components/action-form";
import { AuthCard } from "@/components/site/auth-card";
import { currentClient } from "@/lib/client-auth";
import { getI18n } from "@/i18n/server";
import { clientLoginAction } from "../akun/actions";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t("auth.loginTitle"), robots: { index: false, follow: true } };
}

export default async function ClientLogin({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const { t, lp } = await getI18n();
  const safe = next?.startsWith("/") && !next.startsWith("//") ? next : lp("/akun");
  if (await currentClient()) redirect(safe);
  return (
    <AuthCard title={t("auth.loginTitle")} subtitle={t("auth.loginSub")}>
      <ActionForm action={clientLoginAction} submitLabel={t("auth.loginTitle")} submitClassName="h-11 w-full rounded-full text-base">
        <input type="hidden" name="next" value={safe} />
        <div className="space-y-1.5">
          <Label htmlFor="email">{t("booking.email")}</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required className="h-11" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">{t("auth.password")}</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" required className="h-11" />
          <Link href={lp("/lupa-password")} className="block text-right text-xs font-medium text-primary hover:underline">{t("auth.forgot")}</Link>
        </div>
      </ActionForm>
      <p className="text-center text-sm text-muted-foreground">
        {t("auth.noAccount")}{" "}
        <Link className="font-medium text-primary hover:underline" href={lp(`/daftar?next=${encodeURIComponent(safe)}`)}>
          {t("auth.register")}
        </Link>
      </p>
    </AuthCard>
  );
}
