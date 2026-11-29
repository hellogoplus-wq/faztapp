import Link from "next/link";
import { requireUser, userCan } from "@/lib/auth";
import type { Permission } from "@/lib/permissions";
import { logoutAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Panel", robots: { index: false } };

const NAV: { href: string; label: string; perm: Permission }[] = [
  { href: "/admin", label: "Dashboard", perm: "bookings.view" },
  { href: "/admin/bookings", label: "Booking & Galeri", perm: "bookings.view" },
  { href: "/admin/katalog", label: "Layanan & Paket", perm: "catalog.manage" },
  { href: "/admin/harga", label: "Harga & Pajak", perm: "pricing.manage" },
  { href: "/admin/kota", label: "Kota", perm: "cities.manage" },
  { href: "/admin/tim", label: "Tim & Role", perm: "users.manage" },
];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="admin">
      <nav className="admin-nav">
        <Link href="/admin" className="brand">
          <img src="/logo.webp" alt="" />
          FAZT
        </Link>
        {NAV.filter((n) => userCan(user, n.perm)).map((n) => (
          <Link key={n.href} href={n.href}>
            {n.label}
          </Link>
        ))}
        <Link href="/admin/akun">Akun saya</Link>
        <Link href="/" target="_blank">
          Lihat situs ↗
        </Link>
        <div className="who">
          {user.name}
          <br />
          {user.roleNames.join(", ")}
          <form action={logoutAction}>
            <button className="btn ghost small" style={{ marginTop: 8, color: "#fff", borderColor: "#555" }}>
              Keluar
            </button>
          </form>
        </div>
      </nav>
      <main className="admin-main">{children}</main>
    </div>
  );
}
