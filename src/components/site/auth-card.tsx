import { Logo } from "./logo";

export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <main className="relative grid min-h-svh place-items-center overflow-hidden bg-brand px-4 py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 text-white opacity-[0.1]"
        style={{ backgroundImage: "radial-gradient(currentColor 1px, transparent 1.3px)", backgroundSize: "22px 22px" }}
      />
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
