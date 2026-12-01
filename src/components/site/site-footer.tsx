import Link from "next/link";
import { Logo } from "./logo";

export function SiteFooter() {
  return (
    <footer className="border-t bg-paper">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-[1.5fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-sm text-sm text-muted-foreground">
            Fazt jadinya, abadi kenangannya. Semua foto di-tone Fazt style dan siap download dalam 24 jam.
          </p>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold">Fazt</p>
          <Link className="block text-muted-foreground hover:text-foreground" href="/#portfolio">Portfolio</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href="/#layanan">Layanan & harga</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href="/promo">Promo</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href="/faq">FAQ</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href="/akun">Akun klien</Link>
          <Link className="block text-muted-foreground hover:text-foreground" href="/jadi-fotografer">Jadi fotografer Fazt</Link>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold">Ikuti</p>
          <a className="block text-muted-foreground hover:text-foreground" href="https://instagram.com/fazt.photo" target="_blank" rel="noreferrer">
            Instagram @fazt.photo
          </a>
          <Link className="block text-muted-foreground hover:text-foreground" href="/admin/login">Masuk tim Fazt</Link>
        </div>
      </div>
      <div className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-4 text-xs text-muted-foreground">
          <p className="mr-auto">© {new Date().getFullYear()} Fazt Photo · Fast result, forever memories.</p>
          <Link href="/syarat" className="hover:text-foreground">Syarat Layanan</Link>
          <Link href="/privasi" className="hover:text-foreground">Kebijakan Privasi</Link>
          <Link href="/syarat-fotografer" className="hover:text-foreground">S&K Mitra Fotografer</Link>
        </div>
      </div>
    </footer>
  );
}
