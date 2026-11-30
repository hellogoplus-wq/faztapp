import Link from "next/link";
import { redirect } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionForm } from "@/components/action-form";
import { AuthCard } from "@/components/site/auth-card";
import { currentUser, homeFor } from "@/lib/auth";
import { loginAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Masuk tim", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next: raw } = await searchParams;
  const next = raw?.startsWith("/") && !raw.startsWith("//") ? raw : "";
  const me = await currentUser();
  if (me) redirect(next || homeFor(me));
  return (
    <AuthCard title="Masuk tim" subtitle="Owner, admin, editor, dan fotografer Fazt.">
      <ActionForm action={loginAction} submitLabel="Masuk" submitClassName="h-11 w-full rounded-full text-base">
        <input type="hidden" name="next" value={next} />
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="username" required className="h-11" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" required className="h-11" />
          <Link href="/admin/lupa-password" className="block text-right text-xs font-medium text-primary hover:underline">Lupa password?</Link>
        </div>
      </ActionForm>
    </AuthCard>
  );
}
