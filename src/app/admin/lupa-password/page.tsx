import Link from "next/link";
import { AuthCard } from "@/components/site/auth-card";
import { ResetForm } from "@/app/lupa-password/reset-form";

export const metadata = { title: "Lupa password tim" };

export default function StaffForgotPassword() {
  return (
    <AuthCard title="Lupa password" subtitle="Akun tim Fazt. Kode OTP dikirim ke email kamu.">
      <ResetForm kind="STAFF" />
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/admin/login" className="font-medium text-primary hover:underline">Kembali ke login tim</Link>
      </p>
    </AuthCard>
  );
}
