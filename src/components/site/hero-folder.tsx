"use client";

import { useI18n } from "@/i18n/client";

import GlassFolder, { type FolderFile } from "@/components/ui/glass-folder-cards";

/** Folder kaca di hero: isinya foto portfolio asli bila ada, kalau belum ada pakai artwork. */
export function HeroFolder({ photos }: { photos: { src: string; label: string }[] }) {
  const { t } = useI18n();
  const files: FolderFile[] = photos.length
    ? photos.slice(0, 4).map((p) => ({ name: p.label, image: p.src, href: "/portfolio" }))
    : [
        { name: "Family", meta: "24 foto", art: "dusk" },
        { name: "Couple", meta: "38 foto", art: "ember" },
        { name: "Wisuda", meta: "19 foto", art: "glacier" },
      ];
  return (
    <GlassFolder
      label={t("home.folderLabel")}
      meta={t("home.folderMeta")}
      tone="dark"
      art="aurora"
      seed={7}
      action="none"
      files={files}
      width={360}
      className="max-w-full"
    />
  );
}
