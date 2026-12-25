import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { LOCALE_META } from "@/i18n/config";
import { tr } from "@/i18n/content";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { db } from "@/lib/db";
import { galleryAccess } from "@/lib/gallery";
import { currentClient } from "@/lib/client-auth";
import { fmtDate } from "@/lib/util";
import { rupiah } from "@/lib/pricing";
import { Logo } from "@/components/site/logo";
import { GalleryClient } from "./GalleryClient";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t("gallery.metaTitle"), robots: { index: false, follow: false } };
}

export default async function GalleryPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ foto?: string }>;
}) {
  const [{ token }, { foto }] = await Promise.all([params, searchParams]);
  const access = await galleryAccess(token);
  if (!access) notFound();
  const { booking, gallery } = access;
  const [photos, me] = await Promise.all([
    db.photo.findMany({
      where: { galleryId: gallery.id },
      orderBy: [{ sort: "asc" }, { createdAt: "asc" }],
      include: { comments: { orderBy: { createdAt: "asc" } } },
    }),
    currentClient(),
  ]);
  const cover = photos[0];
  const { t, locale, lp } = await getI18n();

  return (
    <div className="min-h-svh bg-background">
      <header className="relative overflow-hidden bg-brand text-white">
        {cover && (
          <img
            src={`/api/g/${token}/p/${cover.id}/web${access.locked ? "?pv=1" : ""}`}
            alt=""
            aria-hidden
            className="absolute inset-0 size-full scale-110 object-cover opacity-30 blur-2xl"
          />
        )}
        <div className="relative mx-auto max-w-6xl px-4 pt-5 pb-12">
          <div className="flex items-center justify-between">
            <Logo tone="dark" href={lp("/")} />
            {me && (
              <Link href={lp("/akun?tab=galeri")} className="flex items-center gap-1 text-sm text-white/80 hover:text-white">
                <ChevronLeft className="size-4" /> {t("gallery.allGalleries")}
              </Link>
            )}
          </div>
          <p className="mt-10 text-sm text-white/70">
            {tr(booking.package.service, locale, "name")} · {locale === "id" ? fmtDate(booking.startAt, booking.city.timezone) : booking.startAt.toLocaleDateString(LOCALE_META[locale].intl, { timeZone: booking.city.timezone, day: "numeric", month: "long", year: "numeric" })}
          </p>
          <h1 className="mt-1 text-5xl md:text-6xl">{booking.client.name}</h1>
          <p className="mt-2 text-sm text-white/70">{t("gallery.photosToned", { n: photos.length })}</p>
          {access.published && (
            <a href={lp(`/b/${booking.code}#review`)} data-testid="review-cta" className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-[#0200A9] hover:bg-white/90">
              {t("gallery.reviewCta")}
            </a>
          )}
        </div>
      </header>
      {!access.published && (
        <div className="mx-auto max-w-6xl px-4 pt-4">
          <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary">{t("gallery.preview")}</p>
        </div>
      )}
      <GalleryClient
        token={token}
        code={booking.code}
        locked={access.locked ? { amount: rupiah(access.due), payUrl: lp(`/b/${booking.code}?bayar=1#bayar`) } : null}
        quota={booking.package.selectionQuota}
        openId={foto ?? null}
        photos={photos.map((p) => ({
          id: p.id,
          filename: p.filename,
          width: p.width,
          height: p.height,
          loved: p.loved,
          selected: p.selected,
          comments: p.comments.map((c) => ({ id: c.id, authorName: c.authorName, body: c.body, createdAt: c.createdAt.toISOString() })),
        }))}
      />
      <footer className="border-t py-8 text-center text-xs text-muted-foreground">{t("gallery.footer")}</footer>
    </div>
  );
}
