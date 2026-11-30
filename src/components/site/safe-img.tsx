"use client";

import { useState } from "react";

/** Gambar yang menyembunyikan wadahnya bila file tidak ada (tidak tampil sebagai kotak rusak). */
export function SafeFigure({ figureClassName, children, ...img }: React.ComponentProps<"img"> & { figureClassName?: string; children?: React.ReactNode }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return (
    <figure className={figureClassName}>
      <img {...img} onError={() => setBroken(true)} />
      {children}
    </figure>
  );
}
