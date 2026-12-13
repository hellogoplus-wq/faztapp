import Link from "next/link";
import { Images } from "lucide-react";
import type { AlbumCard } from "@/lib/album";
import type { Locale } from "@/i18n/config";
import { tr } from "@/i18n/content";
import { cityName } from "@/i18n/places";
import { LOCALE_META } from "@/i18n/config";
import type { translator } from "@/i18n/server";

/** Kartu album portfolio (cover besar + judul). Dipakai di landing, /portfolio, dan halaman kota. */
export function AlbumCards({
  albums,
  locale,
  lp,
  t,
}: {
  albums: AlbumCard[];
  locale: Locale;
  lp: (p: string) => string;
  t: ReturnType<typeof translator>["t"];
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="album-cards">
      {albums.map((a, i) => {
        const meta = [a.service ? tr(a.service, locale, "name") : null, a.city ? cityName(locale, a.city.name) : null].filter(Boolean).join(" · ");
        return (
          <Link
            key={a.id}
            href={lp(`/portfolio/album/${a.slug}`)}
            className={`group relative block overflow-hidden rounded-3xl bg-muted ${i === 0 && albums.length % 2 === 1 && albums.length > 1 ? "sm:col-span-2 lg:col-span-1" : ""}`}
          >
            <img
              src={`${a.cover}/web`}
              alt={tr(a, locale, "title")}
              loading="lazy"
              className="aspect-[4/5] w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
            <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-foreground">
              <Images className="size-3.5" /> {t("album.photos", { n: a.count })}
            </span>
            <div className="absolute inset-x-0 bottom-0 p-5 text-white">
              {meta && <p className="text-xs font-semibold tracking-widest text-white/75 uppercase">{meta}</p>}
              <h3 className="mt-1 font-sans text-2xl leading-tight font-bold tracking-tight">{tr(a, locale, "title")}</h3>
              {(a.subtitle || a.eventDate) && (
                <p className="mt-1 text-sm text-white/80">
                  {[a.subtitle ? tr(a, locale, "subtitle") : null, a.eventDate ? a.eventDate.toLocaleDateString(LOCALE_META[locale].intl, { month: "long", year: "numeric", timeZone: "UTC" }) : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
          </Link>
        );
      })}
    </div>
  );
}
