import { AdminShell, type Alert, type NavItem } from "@/components/admin/admin-shell";
import { cityScope, requireUser, userCan } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Permission } from "@/lib/permissions";
import { slaHoursFor, slaState } from "@/lib/schedule";
import { logoutAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Panel", robots: { index: false } };

const NAV: (NavItem & { perm: Permission })[] = [
  { href: "/admin", label: "Dashboard", icon: "home", group: "Operasional", perm: "bookings.view" },
  { href: "/admin/bookings", label: "Booking & Galeri", icon: "bookings", group: "Operasional", perm: "bookings.view" },
  { href: "/fotografer", label: "Portal fotografer", icon: "camera", group: "Operasional", perm: "gallery.manage" },
  { href: "/admin/kalender", label: "Kalender", icon: "calendar", group: "Operasional", perm: "bookings.view" },
  { href: "/admin/keuangan", label: "Keuangan", icon: "finance", group: "Operasional", perm: "reports.view" },
  { href: "/admin/pembayaran", label: "Pembayaran online", icon: "payment", group: "Pengaturan", perm: "payments.manage" },
  { href: "/admin/marketing", label: "Marketing", icon: "marketing", group: "Operasional", perm: "reports.view" },
  { href: "/admin/review", label: "Review klien", icon: "review", group: "Operasional", perm: "bookings.view" },
  { href: "/admin/preset", label: "Preset warna", icon: "preset", group: "Operasional", perm: "gallery.publish" },
  { href: "/admin/portfolio", label: "Portfolio", icon: "portfolio", group: "Operasional", perm: "portfolio.manage" },
  { href: "/admin/katalog", label: "Layanan & Paket", icon: "catalog", group: "Pengaturan", perm: "catalog.manage" },
  { href: "/admin/kupon", label: "Kupon", icon: "coupon", group: "Pengaturan", perm: "coupons.manage" },
  { href: "/admin/promo", label: "Promo", icon: "promo", group: "Pengaturan", perm: "content.manage" },
  { href: "/admin/faq", label: "FAQ", icon: "faq", group: "Pengaturan", perm: "content.manage" },
  { href: "/admin/harga", label: "Harga & Pajak", icon: "pricing", group: "Pengaturan", perm: "pricing.manage" },
  { href: "/admin/kota", label: "Kota", icon: "cities", group: "Pengaturan", perm: "cities.manage" },
  { href: "/admin/fotografer", label: "Fotografer", icon: "camera", group: "Pengaturan", perm: "records.delete" },
  { href: "/admin/pelamar", label: "Pendaftar fotografer", icon: "recruit", group: "Pengaturan", perm: "records.delete" },
  { href: "/admin/klien", label: "Klien", icon: "clients", group: "Pengaturan", perm: "records.delete" },
  { href: "/admin/email", label: "Email", icon: "email", group: "Pengaturan", perm: "users.manage" },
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
        include: { client: true, city: { select: { deliveryDays: true } } },
        take: 20,
      })
    : [];
  const alerts: Alert[] = running
    .map((b) => ({ b, s: slaState(b.shotAt, b.publishedAt, new Date(), slaHoursFor(b.city.deliveryDays)) }))
    .filter(({ s }) => s.kind === "running" && s.level !== "ok")
    .map(({ b, s }) => ({
      id: b.id,
      title: `Galeri ${b.client.name}`,
      description:
        s.kind === "running" && s.hoursLeft < 0
          ? `Telat ${Math.abs(s.hoursLeft).toFixed(1)} jam dari janji ${b.city.deliveryDays > 1 ? `${b.city.deliveryDays} hari kerja` : "24 jam"}`
          : `Sisa ${s.kind === "running" ? s.hoursLeft.toFixed(1) : 0} jam sebelum batas ${b.city.deliveryDays > 1 ? `${b.city.deliveryDays} hari kerja` : "24 jam"}`,
      href: `/admin/bookings/${b.id}`,
    }));

  const scope = cityScope(user, "bookings.view");
  const payoutRequests = userCan(user, "payments.manage") ? await db.payout.findMany({ where: { status: "REQUESTED" }, include: { user: true } }) : [];
  const [proofs, reschedules, lowReviews] = userCan(user, "bookings.view")
    ? await Promise.all([
        db.paymentProof.findMany({ where: { status: "PENDING", booking: scope }, include: { booking: { include: { client: true } } }, orderBy: { createdAt: "asc" }, take: 20 }),
        db.rescheduleRequest.findMany({ where: { status: "PENDING", booking: scope }, include: { booking: { include: { client: true } } }, orderBy: { createdAt: "asc" }, take: 20 }),
        // Review rendah yang belum dibalas: segera hubungi klien.
        db.review.findMany({ where: { rating: { lte: 3 }, reply: null, booking: scope }, include: { booking: { include: { client: true } } }, orderBy: { createdAt: "desc" }, take: 10 }),
      ])
    : [[], [], []];
  const staffing = userCan(user, "bookings.manage")
    ? await db.booking.findMany({
        where: {
          ...scope,
          status: "CONFIRMED",
          startAt: { gte: new Date() },
          OR: [{ photographerId: null }, { photographerStatus: "PENDING", photographerAskedAt: { lt: new Date(Date.now() - 12 * 3_600_000) } }],
        },
        include: { client: true, photographer: true },
        orderBy: { startAt: "asc" },
        take: 20,
      })
    : [];
  // File foto belum diserahkan fotografer melewati batas (S&K mitra).
  const lateUploads = userCan(user, "bookings.manage")
    ? await (async () => {
        const { getSetting } = await import("@/lib/settings");
        const { uploadHours } = await getSetting("partner");
        return db.booking.findMany({
          where: { ...scope, status: "SHOT", filesDeliveredAt: null, shotAt: { lt: new Date(Date.now() - uploadHours * 3_600_000), gt: new Date(Date.now() - 3 * 86_400_000) } },
          include: { client: true, photographer: true },
          orderBy: { shotAt: "desc" },
          take: 10,
        });
      })()
    : [];
  alerts.unshift(
    ...lateUploads.map((b) => ({
      id: `late-${b.id}`,
      title: `File belum diupload: ${b.client.name}`,
      description: `${b.photographer?.name ?? "Fotografer"} melewati batas upload. Hubungi segera supaya galeri tetap jadi besok.`,
      href: `/admin/bookings/${b.id}`,
    })),
  );
  const applicants = userCan(user, "records.delete") ? await db.photographerApplication.count({ where: { status: "NEW" } }) : 0;
  if (applicants)
    alerts.unshift({
      id: "applicants",
      title: `${applicants} pendaftar fotografer baru`,
      description: "Hubungi via WhatsApp dan jadwalkan interview Zoom.",
      href: "/admin/pelamar",
    });
  alerts.unshift(
    ...staffing.map((b) => ({
      id: `staff-${b.id}`,
      title: b.photographerId ? `${b.photographer?.name ?? "Fotografer"} belum konfirmasi` : `Butuh fotografer: ${b.client.name}`,
      description: b.photographerId ? "Lebih dari 12 jam belum menjawab. Hubungi atau ganti fotografer." : "Belum ada fotografer yang bebas / semua menolak. Tugaskan manual.",
      href: `/admin/bookings/${b.id}`,
    })),
    ...proofs.map((p) => ({
      id: `proof-${p.id}`,
      title: `Bukti bayar ${p.booking.client.name}`,
      description: `Rp${p.amount.toLocaleString("id-ID")} dari ${p.bankName}: cek mutasi lalu konfirmasi`,
      href: `/admin/bookings/${p.bookingId}`,
    })),
    ...payoutRequests.map((p) => ({
      id: `po-${p.id}`,
      title: `Pencairan ${p.user.name}`,
      description: `Rp${p.amount.toLocaleString("id-ID")} menunggu ditransfer`,
      href: "/admin/keuangan",
    })),
    ...lowReviews.map((r) => ({
      id: `rv-${r.id}`,
      title: `Review ★${r.rating} dari ${r.booking.client.name}`,
      description: "Belum dibalas: hubungi klien & balas review",
      href: "/admin/review?status=rendah",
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
