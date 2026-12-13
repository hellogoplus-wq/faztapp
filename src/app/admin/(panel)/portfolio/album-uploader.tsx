"use client";

import { Uploader } from "@/components/staff/uploader";

export function AlbumUploader({ albumId, startSort }: { albumId: string; startSort: number }) {
  return (
    <Uploader
      endpoint="/api/admin/portfolio"
      startSort={startSort}
      title="Upload foto album"
      hint="Foto final yang sudah di-tone. File asli disimpan untuk download berpassword; situs menampilkan versi web."
      fields={() => ({ albumId })}
    />
  );
}
