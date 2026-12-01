import Link from "next/link";
import { AuthCard } from "@/components/site/auth-card";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Lupa password", robots: { index: false, follow: true } };

export default function ForgotPassword() {
  return (
    <AuthCard title="Lupa password" subtitle="Kami kirim kode OTP ke email akun kamu.">
      <ResetForm kind="CLIENT" />
      <p className="text-center text-sm text-muted-foreground">
        Ingat password? <Link href="/masuk" className="font-medium text-primary hover:underline">Masuk</Link>
      </p>
    </AuthCard>
  );
}
