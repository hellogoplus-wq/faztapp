import Link from "next/link";
import { redirect } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionForm } from "@/components/action-form";
import { AuthCard } from "@/components/site/auth-card";
import { currentClient } from "@/lib/client-auth";
import { clientRegisterAction } from "../akun/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Daftar", robots: { index: false, follow: true } };

export default async function ClientRegister({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safe = next?.startsWith("/") && !next.startsWith("//") ? next : "/akun";
  if (await currentClient()) redirect(safe);
  const field = (id: string, label: string, props: React.ComponentProps<"input">) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} required className="h-11" {...props} />
    </div>
  );
  return (
    <AuthCard title="Daftar" subtitle="Satu akun untuk semua sesi foto kamu di Fazt.">
      <ActionForm action={clientRegisterAction} submitLabel="Buat akun" submitClassName="h-11 w-full rounded-full text-base">
        <input type="hidden" name="next" value={safe} />
        {field("name", "Nama", { autoComplete: "name" })}
        {field("phone", "No. WhatsApp", { type: "tel", inputMode: "tel", autoComplete: "tel", placeholder: "08xx" })}
        {field("email", "Email", { type: "email", autoComplete: "email" })}
        {field("password", "Password (min. 8 karakter)", { type: "password", autoComplete: "new-password", minLength: 8 })}
        <p className="text-xs text-muted-foreground">
          Dengan membuat akun, kamu menyetujui <Link href="/syarat" target="_blank" className="underline">Syarat Layanan</Link> dan{" "}
          <Link href="/privasi" target="_blank" className="underline">Kebijakan Privasi</Link> Fazt.
        </p>
      </ActionForm>
      <p className="text-center text-sm text-muted-foreground">
        Sudah punya akun?{" "}
        <Link className="font-medium text-primary hover:underline" href={`/masuk?next=${encodeURIComponent(safe)}`}>
          Masuk
        </Link>
      </p>
    </AuthCard>
  );
}
