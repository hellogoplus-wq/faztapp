import Link from "next/link";
import { CalendarDays, Images, LayoutDashboard, LogOut, ScanLine, UserRound, Wallet } from "lucide-react";
import { Logo } from "@/components/site/logo";
import { homeFor, requirePagePerm } from "@/lib/auth";
import { logoutAction } from "@/app/admin/actions";
import { InstallPrompt } from "@/components/site/pwa";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fotografer", robots: { index: false } };

export default async function PhotographerLayout({ children }: { children: React.ReactNode }) {
  const me = await requirePagePerm("gallery.manage");
  const adminish = homeFor(me) === "/admin";
  return (
    <div className="min-h-svh bg-paper pb-24">
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Logo href="/fotografer" />
          <div className="flex items-center gap-1">
            <span className="mr-2 hidden text-sm text-muted-foreground sm:inline">{me.name}</span>
            {adminish && (
              <Link href="/admin" className="rounded-full p-2 text-muted-foreground hover:bg-muted" aria-label="Panel admin">
                <LayoutDashboard className="size-5" />
              </Link>
            )}
            <form action={logoutAction}>
              <button className="rounded-full p-2 text-muted-foreground hover:bg-muted" aria-label="Keluar">
                <LogOut className="size-5" />
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
      <InstallPrompt label="Pasang portal fotografer" hint="Scan QR & upload lebih cepat dari layar utama." />
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
        <div className="mx-auto grid max-w-3xl grid-cols-5 gap-1 p-2">
          <Link href="/fotografer" className="flex flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-medium hover:bg-muted">
            <CalendarDays className="size-5" /> Jadwal
          </Link>
          <Link href="/fotografer/booking" className="flex flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-medium hover:bg-muted">
            <Images className="size-5" /> Booking
          </Link>
          <Link href="/fotografer/scan" className="flex flex-col items-center gap-0.5 rounded-xl bg-primary py-2 text-[11px] font-medium text-primary-foreground">
            <ScanLine className="size-5" /> Scan QR
          </Link>
          <Link href="/fotografer/pendapatan" className="flex flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-medium hover:bg-muted">
            <Wallet className="size-5" /> Pendapatan
          </Link>
          <Link href="/fotografer/profil" className="flex flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-medium hover:bg-muted">
            <UserRound className="size-5" /> Profil
          </Link>
        </div>
      </nav>
    </div>
  );
}
