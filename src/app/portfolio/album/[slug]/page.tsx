import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, Lock } from "lucide-react";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { db } from "@/lib/db";
import { canDownloadAlbum, canViewAlbum } from "@/lib/album";
import { getI18n } from "@/i18n/server";
import { LOCALE_META, languageAlternates } from "@/i18n/config";
import { cityName } from "@/i18n/places";
import { tr } from "@/i18n/content";
import { AlbumDownload, AlbumGrid, AlbumViewLock } from "./album-client";

export const dynamic = "force-dynamic";

function load(slug: string) {
  return db.portfolioAlbum.findFirst({
    where: { slug, active: true },
    include: {
      service: { select: { name: true, slug: true, i18n: true } },
      city: { select: { name: true, slug: true, active: true } },
      items: { where: { active: true }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }], select: { id: true, width: true, height: true, origKey: true } },
    },
  });
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { t, locale, lp } = await getI18n();
  const a = await load(slug);
  if (!a || a.items.length === 0) return { title: "Album", robots: { index: false } };
  // Album internal: tidak diindeks, tanpa preview foto saat link dibagikan.
  if (a.internal) return { title: a.viewHash ? t("album.privTitle") : tr(a, locale, "title"), robots: { index: false, follow: false } };
  const title = tr(a, locale, "title");
  const where = a.city ? ` · ${cityName(locale, a.city.name)}` : "";
  const path = `/portfolio/album/${a.slug}`;
  const cover = `/api/portfolio/m/${a.coverId ?? a.items[0].id}/web`;
  return {
    title,
    description: t("album.metaDesc", { title, n: a.items.length, where }),
    alternates: { canonical: lp(path), languages: languageAlternates(path) },
    openGraph: { title, url: lp(path), images: [cover], locale: LOCALE_META[locale].og },
  };
}

export default async function AlbumPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { t, locale, lp } = await getI18n();
  const a = await load(slug);
  if (!a || a.items.length === 0) notFound();
  const title = tr(a, locale, "title");
  if (!(await canViewAlbum(a)))
    return (
      <div className="flex min-h-svh flex-col bg-background">
        <SiteHeader />
        <main className="flex flex-1 items-center px-4 py-16"><AlbumViewLock albumId={a.id} /></main>
        <SiteFooter />
      </div>
    );
  const cover = a.items.find((i) => i.id === a.coverId) ?? a.items[0];
  const unlocked = await canDownloadAlbum(a);
  const hasOriginals = a.items.some((i) => i.origKey);
  const meta = [
    a.service ? tr(a.service, locale, "name") : null,
    a.city ? cityName(locale, a.city.name) : null,
    a.eventDate ? a.eventDate.toLocaleDateString(LOCALE_META[locale].intl, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : null,
  ].filter(Boolean);
  const story = a.story ? tr(a, locale, "story") : "";

  return (
    <div className="bg-background">
      <section className="px-2 pt-2 md:px-4 md:pt-4">
        <div className="relative isolate overflow-hidden rounded-[28px] bg-brand text-white md:rounded-[36px]">
          <img src={`/api/portfolio/m/${cover.id}/web`} alt="" aria-hidden className="absolute inset-0 -z-20 size-full object-cover" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-black/50 via-black/10 to-black/70" />
          <SiteHeader tone="overlay" />
          <div className="mx-auto flex min-h-[70vh] max-w-5xl flex-col items-center justify-end px-4 pt-32 pb-14 text-center md:min-h-[80vh]">
            {a.internal ? (
              <span className="mb-6 inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-white/25 backdrop-blur" data-testid="album-private-badge">
                <Lock className="size-3.5" /> {t("album.privTitle")}
              </span>
            ) : (
              <Link href={lp("/portfolio#album")} className="mb-6 inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-white/25 backdrop-blur hover:bg-white/25">
                <ArrowLeft className="size-3.5" /> {t("album.back")}
              </Link>
            )}
            {meta.length > 0 && <p className="text-xs font-semibold tracking-[0.2em] text-white/80 uppercase">{meta.join(" · ")}</p>}
            <h1 className="mt-3 text-5xl leading-[1.02] md:text-7xl">{title}</h1>
            {a.subtitle && <p className="mt-4 text-lg text-white/85 md:text-xl">{tr(a, locale, "subtitle")}</p>}
            <p className="mt-4 text-sm text-white/70">{t("album.photos", { n: a.items.length })}</p>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-12">
        {(story || (a.downloadHash && hasOriginals)) && (
          <div className="mb-10 grid gap-6 md:grid-cols-[1.4fr_1fr] md:items-start">
            {story ? <p className="text-lg leading-relaxed whitespace-pre-line text-muted-foreground">{story}</p> : <div />}
            {a.downloadHash && hasOriginals && <AlbumDownload albumId={a.id} slug={a.slug} unlocked={unlocked} />}
          </div>
        )}
        <AlbumGrid photos={a.items.map(({ id, width, height }) => ({ id, width, height }))} title={title} unlocked={unlocked && hasOriginals} />

        {!a.internal && <div className="mt-14 flex flex-col items-center gap-3 rounded-3xl bg-brand px-6 py-10 text-center text-white">
          <p className="text-2xl font-semibold md:text-3xl">{t("album.bookSame")}</p>
          <Link
            href={lp(a.city?.active ? `/kota/${a.city.slug}` : "/#kota")}
            className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 font-semibold text-brand hover:bg-white/90"
          >
            {t("album.bookCta")} <ArrowRight className="size-4" />
          </Link>
        </div>}
      </main>
      <SiteFooter />
    </div>
  );
}
