import Link from "next/link";
import { UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { currentClient } from "@/lib/client-auth";
import { db } from "@/lib/db";
import { Logo } from "./logo";
import { cn } from "@/lib/utils";

export async function SiteHeader({ tone = "light" }: { tone?: "light" | "dark" }) {
  const [client, cities] = await Promise.all([
    currentClient(),
    db.city.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { slug: true }, take: 2 }),
  ]);
  const avatar = client ? (await db.client.findUnique({ where: { id: client.id }, select: { avatarKey: true } }))?.avatarKey : null;
  const bookingHref = cities.length === 1 ? `/kota/${cities[0].slug}` : "/#kota";
  const dark = tone === "dark";
  return (
    <header className={cn("sticky top-0 z-40 border-b backdrop-blur-xl", dark ? "border-white/10 bg-brand/80 text-white" : "bg-background/80")}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Logo tone={tone} />
        <nav className={cn("hidden items-center gap-6 text-sm font-medium md:flex", dark ? "text-white/80" : "text-muted-foreground")}>
          <Link href="/kota" className="hover:text-current">Kota</Link>
          <Link href="/portfolio" className="hover:text-current">Portfolio</Link>
          <Link href="/#layanan" className="hover:text-current">Layanan</Link>
          <Link href="/promo" className="hover:text-current">Promo</Link>
          <Link href="/faq" className="hover:text-current">FAQ</Link>
        </nav>
        <div className="flex items-center gap-2">
          {client ? (
            <Button asChild variant={dark ? "secondary" : "outline"} size="lg" className="rounded-full">
              <Link href="/akun">
                {avatar ? <img src="/api/akun/avatar" alt="" className="-ml-1 size-6 rounded-full object-cover" /> : <UserRound />}{" "}
                <span className="max-w-28 truncate">{client.name.split(" ")[0]}</span>
              </Link>
            </Button>
          ) : (
            <Button asChild variant="ghost" size="lg" className={cn("rounded-full", dark && "text-white hover:bg-white/10 hover:text-white")}>
              <Link href="/masuk">Masuk</Link>
            </Button>
          )}
          {cities.length > 0 && (
            <Button asChild size="lg" className={cn("rounded-full px-4", dark && "bg-white text-brand hover:bg-white/90")}>
              <Link href={bookingHref}>Booking</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
