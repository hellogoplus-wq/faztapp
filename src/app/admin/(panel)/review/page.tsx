import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Eye, EyeOff, Lock, Star } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm } from "@/components/action-form";
import { AdminPage } from "@/components/admin/page";
import { db } from "@/lib/db";
import { cityScope, requirePagePerm, userCan } from "@/lib/auth";
import { fmtDateTime } from "@/lib/util";
import { cn } from "@/lib/utils";
import { replyReview, toggleReviewPublished } from "../../actions";

export const metadata = { title: "Review klien" };

export default async function ReviewsAdmin({ searchParams }: { searchParams: Promise<{ kota?: string; bintang?: string; status?: string }> }) {
  const sp = await searchParams;
  const user = await requirePagePerm("bookings.view");
  const scope = cityScope(user, "bookings.view");
  const base: Prisma.ReviewWhereInput = scope.cityId ? { cityId: scope.cityId } : {};
  const where: Prisma.ReviewWhereInput = { ...base };
  if (sp.kota) where.booking = { city: { slug: sp.kota } };
  if (sp.bintang) where.rating = Number(sp.bintang);
  if (sp.status === "tampil") where.published = true;
  if (sp.status === "baru") where.published = false;
  if (sp.status === "rendah") where.rating = { lte: 3 };

  const [reviews, agg, dist, cities, photographers] = await Promise.all([
    db.review.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { booking: { include: { client: true, city: true, photographer: true, package: { include: { service: true } } } } },
    }),
    db.review.aggregate({ where: base, _avg: { rating: true }, _count: { _all: true } }),
    db.review.groupBy({ by: ["rating"], where: base, _count: { _all: true } }),
    db.city.findMany({ where: scope.cityId ? { id: scope.cityId } : {}, orderBy: { name: "asc" } }),
    db.review.groupBy({ by: ["photographerId"], where: { ...base, photographerId: { not: null } }, _avg: { rating: true }, _count: { _all: true } }),
  ]);
  const names = Object.fromEntries(
    (await db.user.findMany({ where: { id: { in: photographers.map((p) => p.photographerId!) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]),
  );
  const count = (n: number) => dist.find((d) => d.rating === n)?._count._all ?? 0;
  const total = agg._count._all;
  const link = (p: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ kota: sp.kota, bintang: sp.bintang, status: sp.status, ...p }).filter(([, v]) => v) as [string, string][]).toString();
    return `/admin/review${q ? `?${q}` : ""}`;
  };
  const chip = (on: boolean) => cn("rounded-full border px-3 py-1 text-sm font-medium", on ? "border-foreground bg-foreground text-background" : "hover:bg-muted");

  return (
    <AdminPage title="Review klien" description="Kartu pos dari klien setelah sesi. Pilih yang tampil di website (hanya jika klien mengizinkan) dan balas review.">
      <div className="grid gap-4 md:grid-cols-[220px_1fr_1fr]">
        <div className="rounded-2xl border p-5">
          <p className="text-sm text-muted-foreground">Rata-rata</p>
          <p className="font-display text-4xl" data-testid="avg-rating">{agg._avg.rating ? agg._avg.rating.toFixed(1) : "–"} <Star className="inline size-6 fill-amber-400 text-amber-400" /></p>
          <p className="text-xs text-muted-foreground">{total} review</p>
        </div>
        <div className="space-y-1.5 rounded-2xl border p-5 text-sm">
          {[5, 4, 3, 2, 1].map((n) => (
            <Link key={n} href={link({ bintang: sp.bintang === String(n) ? undefined : String(n) })} className="flex items-center gap-2 hover:opacity-80">
              <span className="w-8 tabular-nums">{n} ★</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-amber-400" style={{ width: `${total ? (count(n) / total) * 100 : 0}%` }} />
              </span>
              <span className="w-8 text-right tabular-nums text-muted-foreground">{count(n)}</span>
            </Link>
          ))}
        </div>
        <div className="rounded-2xl border p-5 text-sm">
          <p className="mb-2 font-semibold">Rating per fotografer</p>
          {photographers.length === 0 ? (
            <p className="text-muted-foreground">Belum ada.</p>
          ) : (
            <ul className="space-y-1">
              {photographers.sort((a, b) => (b._avg.rating ?? 0) - (a._avg.rating ?? 0)).map((p) => (
                <li key={p.photographerId} className="flex justify-between gap-2">
                  <span className="truncate">{names[p.photographerId!] ?? "–"}</span>
                  <span className="tabular-nums">{p._avg.rating?.toFixed(1)} ★ <span className="text-muted-foreground">({p._count._all})</span></span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href={link({ status: undefined })} className={chip(!sp.status)}>Semua</Link>
        <Link href={link({ status: "baru" })} className={chip(sp.status === "baru")}>Belum tampil</Link>
        <Link href={link({ status: "tampil" })} className={chip(sp.status === "tampil")}>Tampil di website</Link>
        <Link href={link({ status: "rendah" })} className={chip(sp.status === "rendah")}>Rating ≤ 3</Link>
        {cities.length > 1 && cities.map((c) => (
          <Link key={c.id} href={link({ kota: sp.kota === c.slug ? undefined : c.slug })} className={chip(sp.kota === c.slug)}>{c.name}</Link>
        ))}
      </div>

      {reviews.length === 0 && <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">Belum ada review.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {reviews.map((r) => {
          const b = r.booking;
          const canEdit = userCan(user, "content.manage", r.cityId);
          return (
            <article key={r.id} data-testid="admin-review" className={cn("space-y-3 rounded-2xl border p-5", r.rating <= 3 && "border-amber-500/50")}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex gap-0.5">{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={cn("size-4", n <= r.rating ? "fill-amber-400 text-amber-400" : "text-muted")} />)}</div>
                  <p className="mt-1 font-medium">
                    <Link href={`/admin/bookings/${b.id}`} className="hover:underline">{b.client.name}</Link>
                    <span className="font-normal text-muted-foreground"> · {b.package.service.name} · {b.city.name}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">{fmtDateTime(r.updatedAt, b.city.timezone)}{b.photographer ? ` · fotografer ${b.photographer.name}` : ""}</p>
                </div>
                {!r.isPublic ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground"><Lock className="size-3" /> Privat</span>
                ) : canEdit ? (
                  <form action={toggleReviewPublished.bind(null, r.id)}>
                    <button className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium", r.published ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-primary text-primary-foreground")}>
                      {r.published ? <><Eye className="size-3" /> Tampil · sembunyikan</> : <><EyeOff className="size-3" /> Tampilkan di website</>}
                    </button>
                  </form>
                ) : null}
              </div>
              <p className="text-sm whitespace-pre-line">{r.message}</p>
              {canEdit ? (
                <ActionForm action={replyReview} submitLabel={r.reply ? "Ubah balasan" : "Balas"} submitSize="sm" submitVariant="outline" className="gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <Textarea name="reply" rows={2} defaultValue={r.reply ?? ""} placeholder="Balasan tim Fazt (tampil di bawah testimoni)" />
                </ActionForm>
              ) : (
                r.reply && <p className="rounded-lg bg-muted px-3 py-2 text-sm">{r.reply}</p>
              )}
            </article>
          );
        })}
      </div>
    </AdminPage>
  );
}
