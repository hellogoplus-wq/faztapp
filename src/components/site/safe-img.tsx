"use client";

import { useEffect, useRef, useState } from "react";

/** Gambar yang menyembunyikan wadahnya bila file tidak ada (tidak tampil sebagai kotak rusak). */
export function SafeFigure({ figureClassName, children, ...img }: React.ComponentProps<"img"> & { figureClassName?: string; children?: React.ReactNode }) {
  const [broken, setBroken] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // Error yang terjadi sebelum halaman siap (hydration) tidak memicu onError, jadi cek manual.
  useEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth === 0) setBroken(true);
  }, []);
  if (broken) return null;
  return (
    <figure className={figureClassName}>
      <img ref={ref} {...img} onError={() => setBroken(true)} />
      {children}
    </figure>
  );
}
