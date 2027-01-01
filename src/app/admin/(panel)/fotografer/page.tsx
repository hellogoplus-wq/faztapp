import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { AdminPage, Panel } from "@/components/admin/page";
import { ActionForm } from "@/components/action-form";
import { Check, F } from "@/components/admin/form-bits";
import { getSetting } from "@/lib/settings";
import { savePartnerRules } from "../../actions";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shootRatesText } from "@/lib/shoot-rate";
import { fmtDateTime, waLink } from "@/lib/util";
import { bookingBriefText, photographerIntroText } from "@/lib/photographer-wa";

export const metadata = { title: "Fotografer" };

export default async function PhotographersPage() {
  await requirePagePerm("records.delete");
  const now = new Date();
  const [rules, delivered, people, cities, done, upcoming, declines, ratings] = await Promise.all([
    getSetting("partner"),
    db.booking.findMany({
      where: { photographerId: { not: null }, shotAt: { not: null }, status: { not: "CANCELLED" } },
      select: { photographerId: true, shotAt: true, filesDeliveredAt: true },
    }),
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
  // Sesi mendatang per fotografer (untuk tombol "Kirim detail klien").
  const nextSessions = await db.booking.findMany({
    where: { photographerId: { in: people.map((p) => p.id) }, status: "CONFIRMED", startAt: { gte: now } },
    orderBy: { startAt: "asc" },
    include: { client: true, city: true, items: true, photographer: true, package: { include: { service: true } } },
  });
  const cityName = Object.fromEntries(cities.map((c) => [c.id, c.name]));
  const count = (rows: { photographerId: string | null; _count: { _all: number } }[]) => Object.fromEntries(rows.map((r) => [r.photographerId, r._count._all]));
  const doneBy = count(done);
  const upBy = count(upcoming);
  const declBy = Object.fromEntries(declines.map((d) => [d.userId, d._count._all]));
  const rateBy = Object.fromEntries(ratings.map((r) => [r.photographerId, r]));
  // Ketepatan penyerahan file: file masuk ≤ batas jam setelah sesi selesai.
  const onTime: Record<string, { ok: number; all: number }> = {};
  for (const d of delivered) {
    const k = d.photographerId!;
    const limit = d.shotAt!.getTime() + rules.uploadHours * 3_600_000;
    if (!d.filesDeliveredAt && Date.now() < limit) continue; // masih dalam batas
    onTime[k] ??= { ok: 0, all: 0 };
    onTime[k].all++;
    if (d.filesDeliveredAt && d.filesDeliveredAt.getTime() <= limit) onTime[k].ok++;
  }

  return (
    <AdminPage
      title="Fotografer"
      description={`${people.filter((p) => p.active).length} fotografer aktif. Ubah role, kota, dan komisi di Tim & Role. Khusus Owner.`}
    >
      <Panel title="Aturan mitra & S&K" description={`Syarat & Ketentuan Mitra versi ${rules.termsVersion} (${rules.termsDate}). Angka di bawah otomatis masuk ke teks S&K.`} data-testid="partner-rules">
        <ActionForm action={savePartnerRules} submitLabel="Simpan aturan" submitSize="default" submitVariant="outline">
          <div className="grid gap-3 sm:grid-cols-3">
            <F label="Batas upload file (jam setelah sesi)" name="uploadHours" type="number" min={1} max={48} defaultValue={rules.uploadHours} />
            <F label="Batal minimal (jam sebelum sesi)" name="cancelNoticeHours" type="number" min={1} max={168} defaultValue={rules.cancelNoticeHours} />
            <F label="Pencairan diproses maks. (hari kerja)" name="payoutDays" type="number" min={1} max={14} defaultValue={rules.payoutDays} />
          </div>
          <Check name="bump" label="Terbitkan sebagai versi S&K baru (semua mitra wajib setuju ulang sebelum menerima sesi)" />
          <p className="text-xs text-muted-foreground">
            <Link href="/syarat-fotografer" target="_blank" className="text-primary hover:underline">Lihat teks S&K Mitra</Link>
          </p>
        </ActionForm>
      </Panel>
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
              <dl className="grid grid-cols-5 gap-2 text-center">
                {[
                  ["Selesai", doneBy[p.id] ?? 0],
                  ["Mendatang", upBy[p.id] ?? 0],
                  ["Rating", rating?._avg.rating ? `★ ${rating._avg.rating.toFixed(1)}` : "–"],
                  ["Menolak", declBy[p.id] ?? 0],
                  ["Upload tepat", onTime[p.id] ? `${Math.round((onTime[p.id].ok / onTime[p.id].all) * 100)}%` : "–"],
                ].map(([k, v]) => (
                  <div key={String(k)} className="rounded-xl bg-muted/50 px-2 py-2">
                    <dd className="font-semibold tabular-nums">{v}</dd>
                    <dt className="text-[11px] text-muted-foreground">{k}</dt>
                  </div>
                ))}
              </dl>
              <p className="text-sm" data-testid="terms-status">
                <span className="text-muted-foreground">S&K mitra: </span>
                {p.termsVersion === rules.termsVersion ? (
                  <span className="text-emerald-700">disetujui v{p.termsVersion} · {p.termsAcceptedAt?.toLocaleDateString("id-ID", { timeZone: "Asia/Makassar" })}{p.termsAcceptedIp ? ` · IP ${p.termsAcceptedIp}` : ""}</span>
                ) : (
                  <span className="font-medium text-amber-700">{p.termsVersion ? `baru v${p.termsVersion}, perlu setuju ulang` : "belum disetujui"}</span>
                )}
              </p>
              <p className="text-sm"><span className="text-muted-foreground">Area: </span>{areas.length ? areas.join(", ") : "–"}</p>
              <p className="text-sm" data-testid="photographer-rates"><span className="text-muted-foreground">Rate shoot only: </span>{shootRatesText(p) ?? "belum diisi"}</p>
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
              {p.phone ? (
                <div className="space-y-2" data-testid="photographer-wa">
                  <Button asChild size="sm" className="bg-[#25D366] text-white hover:bg-[#1ebe5b]">
                    <a href={waLink(p.phone, photographerIntroText(p))} target="_blank" rel="noreferrer" data-testid="wa-intro"><MessageCircle /> Intro Fazt & panduan foto</a>
                  </Button>
                  {nextSessions.some((s) => s.photographerId === p.id) && (
                    <details className="text-sm">
                      <summary className="cursor-pointer text-primary">Kirim detail klien ({nextSessions.filter((s) => s.photographerId === p.id).length} sesi mendatang)</summary>
                      <ul className="mt-2 divide-y rounded-xl border">
                        {nextSessions.filter((s) => s.photographerId === p.id).map((s) => (
                          <li key={s.id} className="flex items-center gap-2 px-3 py-2">
                            <span className="min-w-0 flex-1 truncate">{s.client.name} · {fmtDateTime(s.startAt, s.city.timezone)}</span>
                            <a href={waLink(p.phone!, bookingBriefText(s))} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-[#128C7E] hover:underline" data-testid="wa-brief"><MessageCircle className="size-4" /> Kirim</a>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">Nomor WhatsApp belum diisi, tombol kirim pesan belum bisa dipakai.</p>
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
