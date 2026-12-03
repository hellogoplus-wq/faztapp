import Link from "next/link";
import { AuthCard } from "@/components/site/auth-card";
import { ResetForm } from "./reset-form";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t("pages.forgotTitle"), robots: { index: false, follow: true } };
}

export default async function ForgotPassword() {
  const { t, lp } = await getI18n();
  return (
    <AuthCard title={t("pages.forgotTitle")} subtitle={t("pages.forgotSub")}>
      <ResetForm kind="CLIENT" />
      <p className="text-center text-sm text-muted-foreground">
        {t("pages.remember")} <Link href={lp("/masuk")} className="font-medium text-primary hover:underline">{t("auth.loginTitle")}</Link>
      </p>
    </AuthCard>
  );
}
