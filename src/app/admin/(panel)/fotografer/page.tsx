import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { AdminPage } from "@/components/admin/page";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";

export const metadata = { title: "Fotografer" };

export default async function PhotographersPage() {
  await requirePagePerm("records.delete");
  const now = new Date();
  const [people, cities, done, upcoming, declines, ratings] = await Promise.all([
    db.user.findMany({
      where: { OR: [{ takesSessions: true }, { roles: { some: { role: { key: "photographer" } } } }] },
      orderBy: [{ active: "desc" }, { name: "asc" }],
      include: { roles: { include: { role: true, city: true } } },
    }),
    db.city.findMany({ select: { id: true, name: true } }),
    db.booking.groupBy({ by: ["photographerId"], where: { photographerId: { not: null }, status: { in: ["SHOT", "PUBLISHED", "COMPLETED"] } }, _count: { _all: true } }),
    db.booking.groupBy({ by: ["photographerId"], where: { photographerId: { not: null }, status: "CONFIRMED", startAt: { gte: now } }, _count: { _all: true } }),
    db.assignmentDecline.groupBy({ by: ["userId"], _count: { _all: true } }),
    db.review.groupBy({ by: ["photographerId"], where: { photographerId: { not: null } }, _avg: { rating: true }, _count: { _all: true } }),
  ]);
  const cityName = Object.fromEntries(cities.map((c) => [c.id, c.name]));
  const count = (rows: { photographerId: string | null; _count: { _all: number } }[]) => Object.fromEntries(rows.map((r) => [r.photographerId, r._count._all]));
  const doneBy = count(done);
  const upBy = count(upcoming);
  const declBy = Object.fromEntries(declines.map((d) => [d.userId, d._count._all]));
  const rateBy = Object.fromEntries(ratings.map((r) => [r.photographerId, r]));

  return (
    <AdminPage
      title="Fotografer"
      description={`${people.filter((p) => p.active).length} fotografer aktif. Ubah role, kota, dan komisi di Tim & Role. Khusus Owner.`}
    >
      <ul className="grid gap-4 md:grid-cols-2" data-testid="photographer-list">
        {people.map((p) => {
          const roleCities = p.roles.filter((r) => r.role.key === "photographer").map((r) => (r.city ? r.city.name : "Semua kota"));
          const areas = p.serviceCityIds.length ? p.serviceCityIds.map((id) => cityName[id] ?? "?") : roleCities;
          const rating = rateBy[p.id];
          return (
            <li key={p.id} className={`space-y-3 rounded-2xl border p-5 ${p.active ? "" : "opacity-60"}`} data-testid="photographer-card">
              <div className="flex items-center gap-3">
                {p.avatarKey ? (
                  <img src={`/api/staff/avatar/${p.id}`} alt="" className="size-12 rounded-full object-cover" />
                ) : (
                  <span className="grid size-12 place-items-center rounded-full bg-primary/10 font-semibold text-primary">{p.name.slice(0, 1).toUpperCase()}</span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{p.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{[p.email, p.phone].filter(Boolean).join(" · ")}</p>
                  {p.instagram && <p className="text-xs text-muted-foreground">IG {p.instagram}</p>}
                </div>
                <div className="flex flex-col items-end gap-1">
                  {!p.active && <Badge variant="outline">Nonaktif</Badge>}
                  {p.takesSessions ? <Badge variant="secondary">Menerima sesi</Badge> : <Badge variant="outline">Tidak menerima sesi</Badge>}
                </div>
              </div>
              <dl className="grid grid-cols-4 gap-2 text-center">
                {[
                  ["Selesai", doneBy[p.id] ?? 0],
                  ["Mendatang", upBy[p.id] ?? 0],
                  ["Rating", rating?._avg.rating ? `★ ${rating._avg.rating.toFixed(1)}` : "–"],
                  ["Menolak", declBy[p.id] ?? 0],
                ].map(([k, v]) => (
                  <div key={String(k)} className="rounded-xl bg-muted/50 px-2 py-2">
                    <dd className="font-semibold tabular-nums">{v}</dd>
                    <dt className="text-[11px] text-muted-foreground">{k}</dt>
                  </div>
                ))}
              </dl>
              <p className="text-sm"><span className="text-muted-foreground">Area: </span>{areas.length ? areas.join(", ") : "–"}</p>
              {(p.gear || p.style || p.bio) && (
                <details className="text-sm">
                  <summary className="cursor-pointer text-primary">Profil, gear & gaya</summary>
                  <div className="mt-2 space-y-1.5 whitespace-pre-line text-muted-foreground">
                    {p.bio && <p><b className="text-foreground">Tentang:</b> {p.bio}</p>}
                    {p.gear && <p><b className="text-foreground">Gear:</b> {p.gear}</p>}
                    {p.style && <p><b className="text-foreground">Gaya:</b> {p.style}</p>}
                  </div>
                </details>
              )}
              <div className="flex gap-3 text-sm">
                <Link href={`/admin/bookings?q=${encodeURIComponent(p.name)}`} className="text-primary hover:underline">Lihat sesi</Link>
                <Link href="/admin/tim" className="text-primary hover:underline">Atur di Tim & Role</Link>
              </div>
            </li>
          );
        })}
        {people.length === 0 && <li className="text-muted-foreground">Belum ada fotografer. Tambahkan di Tim & Role dengan role Fotografer.</li>}
      </ul>
    </AdminPage>
  );
}
