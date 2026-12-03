"use client";

import { useTransition } from "react";
import Link from "next/link";
import { ArrowUpRight, Images } from "lucide-react";
import GlassFolder, { type FolderFile } from "@/components/ui/glass-folder-cards";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { setPortfolioConsent } from "./actions";
import { useI18n } from "@/i18n/client";

export type FolderData = {
  bookingId: string;
  token: string;
  label: string;
  date: string;
  count: number;
  cover: string | null;
  photos: { id: string; name: string }[];
  consent: boolean;
};

const ARTS = ["aurora", "dusk", "ember", "glacier", "verdant"] as const;

/** Setiap sesi foto = satu folder kaca. Buka folder → foto muncul; klik foto → galeri lengkap. */
export function GalleryFolders({ folders }: { folders: FolderData[] }) {
  return (
    <div className="grid grid-cols-1 justify-items-center gap-x-10 gap-y-24 pt-20 sm:grid-cols-2 xl:grid-cols-3">
      {folders.map((f, i) => (
        <Folder key={f.bookingId} f={f} i={i} />
      ))}
    </div>
  );
}

function Folder({ f, i }: { f: FolderData; i: number }) {
  const [pending, start] = useTransition();
  const { t, lp: L } = useI18n();
  const files: FolderFile[] = f.photos.map((p) => ({
    name: p.name,
    image: `/api/g/${f.token}/p/${p.id}/thumb`,
    href: L(`/g/${f.token}?foto=${p.id}`),
  }));
  return (
    <div className="flex w-full max-w-[320px] flex-col items-center gap-4" data-testid="gallery-folder">
      <GlassFolder
        label={f.label}
        meta={`${f.date} · ${t("acct.photos", { n: f.count })}`}
        art={f.cover ? "none" : ARTS[i % ARTS.length]}
        image={f.cover ?? undefined}
        seed={i + 3}
        tone={i % 2 ? "dark" : "light"}
        action="none"
        files={files}
        width={300}
        appearDelay={i * 120}
      />
      <div className="flex w-full items-center justify-between gap-3">
        <Button asChild size="lg" className="rounded-full">
          <Link href={L(`/g/${f.token}`)}>
            <Images /> {t("acct.openGallery")} <ArrowUpRight />
          </Link>
        </Button>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Switch
            checked={f.consent}
            disabled={pending}
            onCheckedChange={(v) => start(() => setPortfolioConsent(f.bookingId, v))}
            aria-label={t("acct.allowPortfolio")}
          />
          {t("common.portfolio")}
        </label>
      </div>
    </div>
  );
}
