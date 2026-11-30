import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "./logo";

export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <main className="relative grid min-h-svh place-items-center overflow-hidden bg-brand px-4 pt-20 pb-12">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 text-white opacity-[0.1]"
        style={{ backgroundImage: "radial-gradient(currentColor 1px, transparent 1.3px)", backgroundSize: "22px 22px" }}
      />
      <Link
        href="/"
        className="absolute top-5 left-5 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white backdrop-blur transition-colors hover:bg-white/20"
      >
        <ArrowLeft className="size-4" /> Kembali ke beranda
      </Link>
      <div className="relative w-full max-w-sm space-y-6 rounded-3xl bg-background p-7 shadow-2xl">
        <Logo />
        <div>
          <h1 className="text-4xl">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {children}
      </div>
    </main>
  );
}
