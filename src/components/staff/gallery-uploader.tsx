"use client";

import { useEffect, useRef, useState } from "react";
import { Wand2 } from "lucide-react";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Uploader } from "./uploader";

/** Uploader galeri + pilihan auto-tone preset warna Fazt. */
export function GalleryUploader({
  galleryId,
  startSort,
  presets,
  defaultPresetId,
}: {
  galleryId: string;
  startSort: number;
  presets: { id: string; name: string; sourceType?: string | null }[];
  defaultPresetId: string | null;
}) {
  const [preset, setPreset] = useState(defaultPresetId ?? "");
  const ref = useRef(preset);
  useEffect(() => {
    ref.current = preset;
  }, [preset]);
  const chosen = presets.find((p) => p.id === preset);
  const name = chosen?.name;
  const source = chosen?.sourceType === "CAMERA_JPG" ? "JPG langsung dari kamera" : chosen?.sourceType === "LR_EXPORT" ? "export Lightroom TANPA preset" : null;
  return (
    <div className="space-y-3">
      {presets.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-primary/5 px-3 py-2 text-sm">
          <Wand2 className="size-4 text-primary" />
          <label htmlFor={`preset-${galleryId}`} className="font-medium">Warna</label>
          <NativeSelect id={`preset-${galleryId}`} value={preset} onChange={(e) => setPreset(e.target.value)} className="w-64 [&_select]:h-8">
            <NativeSelectOption value="">Tanpa auto-tone (foto sudah diedit)</NativeSelectOption>
            {presets.map((p) => (
              <NativeSelectOption key={p.id} value={p.id}>Auto-tone: {p.name}</NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      )}
      <Uploader
        galleryId={galleryId}
        startSort={startSort}
        title={name ? `Upload foto · auto-tone ${name}` : "Upload foto hasil edit"}
        hint={
          name
            ? `Upload ${source ?? "foto yang belum diedit"}. Warna preset diterapkan otomatis di server. Cek hasilnya sebelum terbit.`
            : "JPG export Lightroom (Fazt style). Bisa pilih banyak sekaligus."
        }
        fields={(): Record<string, string> => (ref.current ? { presetId: ref.current } : {})}
        parallel={name ? 2 : 3}
      />
    </div>
  );
}
