"use client";

import GlassFolder, { type FolderFile } from "@/components/ui/glass-folder-cards";

/** Folder kaca di hero: isinya foto portfolio asli bila ada, kalau belum ada pakai artwork. */
export function HeroFolder({ photos }: { photos: { id: string; label: string }[] }) {
  const files: FolderFile[] = photos.length
    ? photos.slice(0, 4).map((p) => ({ name: p.label, image: `/api/portfolio/${p.id}/thumb`, href: "#portfolio" }))
    : [
        { name: "Family", meta: "24 foto", art: "dusk" },
        { name: "Couple", meta: "38 foto", art: "ember" },
        { name: "Wisuda", meta: "19 foto", art: "glacier" },
      ];
  return (
    <GlassFolder
      label="Galeri kamu"
      meta="Siap besok ⚡"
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
