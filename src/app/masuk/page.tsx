import Link from "next/link";
import { redirect } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionForm } from "@/components/action-form";
import { AuthCard } from "@/components/site/auth-card";
import { currentClient } from "@/lib/client-auth";
import { clientLoginAction } from "../akun/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Masuk", robots: { index: false, follow: true } };

export default async function ClientLogin({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safe = next?.startsWith("/") && !next.startsWith("//") ? next : "/akun";
  if (await currentClient()) redirect(safe);
  return (
    <AuthCard title="Masuk" subtitle="Lihat jadwal sesi, QR check-in, dan galeri foto kamu.">
      <ActionForm action={clientLoginAction} submitLabel="Masuk" submitClassName="h-11 w-full rounded-full text-base">
        <input type="hidden" name="next" value={safe} />
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required className="h-11" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" required className="h-11" />
          <Link href="/lupa-password" className="block text-right text-xs font-medium text-primary hover:underline">Lupa password?</Link>
        </div>
      </ActionForm>
      <p className="text-center text-sm text-muted-foreground">
        Belum punya akun?{" "}
        <Link className="font-medium text-primary hover:underline" href={`/daftar?next=${encodeURIComponent(safe)}`}>
          Daftar
        </Link>
      </p>
    </AuthCard>
  );
}
