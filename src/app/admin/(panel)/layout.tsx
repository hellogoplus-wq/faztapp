import { AdminShell, type Alert, type NavItem } from "@/components/admin/admin-shell";
import { cityScope, requireUser, userCan } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Permission } from "@/lib/permissions";
import { slaState } from "@/lib/schedule";
import { logoutAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Panel", robots: { index: false } };

const NAV: (NavItem & { perm: Permission })[] = [
  { href: "/admin", label: "Dashboard", icon: "home", group: "Operasional", perm: "bookings.view" },
  { href: "/admin/bookings", label: "Booking & Galeri", icon: "bookings", group: "Operasional", perm: "bookings.view" },
  { href: "/fotografer", label: "Portal fotografer", icon: "camera", group: "Operasional", perm: "gallery.manage" },
  { href: "/admin/kalender", label: "Kalender", icon: "calendar", group: "Operasional", perm: "bookings.view" },
  { href: "/admin/portfolio", label: "Portfolio", icon: "portfolio", group: "Operasional", perm: "portfolio.manage" },
  { href: "/admin/katalog", label: "Layanan & Paket", icon: "catalog", group: "Pengaturan", perm: "catalog.manage" },
  { href: "/admin/kupon", label: "Kupon", icon: "coupon", group: "Pengaturan", perm: "coupons.manage" },
  { href: "/admin/promo", label: "Promo", icon: "promo", group: "Pengaturan", perm: "content.manage" },
  { href: "/admin/faq", label: "FAQ", icon: "faq", group: "Pengaturan", perm: "content.manage" },
  { href: "/admin/harga", label: "Harga & Pajak", icon: "pricing", group: "Pengaturan", perm: "pricing.manage" },
  { href: "/admin/kota", label: "Kota", icon: "cities", group: "Pengaturan", perm: "cities.manage" },
  { href: "/admin/tim", label: "Tim & Role", icon: "team", group: "Pengaturan", perm: "users.manage" },
  { href: "/admin/akun", label: "Akun saya", icon: "account", group: "Pengaturan", perm: "bookings.view" },
];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const nav = NAV.filter((n) => userCan(user, n.perm)).map(({ perm: _perm, ...n }) => n);
  const running = userCan(user, "bookings.view")
    ? await db.booking.findMany({
        where: { ...cityScope(user, "bookings.view"), status: "SHOT" },
        orderBy: { shotAt: "asc" },
        include: { client: true },
        take: 20,
      })
    : [];
  const alerts: Alert[] = running
    .map((b) => ({ b, s: slaState(b.shotAt, b.publishedAt) }))
    .filter(({ s }) => s.kind === "running" && s.level !== "ok")
    .map(({ b, s }) => ({
      id: b.id,
      title: `Galeri ${b.client.name}`,
      description:
        s.kind === "running" && s.hoursLeft < 0
          ? `Telat ${Math.abs(s.hoursLeft).toFixed(1)} jam dari janji 24 jam`
          : `Sisa ${s.kind === "running" ? s.hoursLeft.toFixed(1) : 0} jam sebelum batas 24 jam`,
      href: `/admin/bookings/${b.id}`,
    }));

  const scope = cityScope(user, "bookings.view");
  const [proofs, reschedules] = userCan(user, "bookings.view")
    ? await Promise.all([
        db.paymentProof.findMany({ where: { status: "PENDING", booking: scope }, include: { booking: { include: { client: true } } }, orderBy: { createdAt: "asc" }, take: 20 }),
        db.rescheduleRequest.findMany({ where: { status: "PENDING", booking: scope }, include: { booking: { include: { client: true } } }, orderBy: { createdAt: "asc" }, take: 20 }),
      ])
    : [[], []];
  alerts.unshift(
    ...proofs.map((p) => ({
      id: `proof-${p.id}`,
      title: `Bukti bayar ${p.booking.client.name}`,
      description: `Rp${p.amount.toLocaleString("id-ID")} dari ${p.bankName}: cek mutasi lalu konfirmasi`,
      href: `/admin/bookings/${p.bookingId}`,
    })),
    ...reschedules.map((r) => ({
      id: `rs-${r.id}`,
      title: `Reschedule ${r.booking.client.name}`,
      description: "Klien minta pindah jadwal: perlu konfirmasi",
      href: `/admin/bookings/${r.bookingId}`,
    })),
  );

  return (
    <AdminShell nav={nav} user={{ name: user.name, email: user.email, roles: user.roleNames.join(", ") }} alerts={alerts} logout={logoutAction}>
      {children}
    </AdminShell>
  );
}
