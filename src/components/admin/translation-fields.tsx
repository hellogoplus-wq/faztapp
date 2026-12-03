"use client";

import { useState } from "react";
import { ChevronDown, Languages } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const LANGS = [
  { code: "en", label: "English" },
  { code: "ko", label: "한국어 (Korea)" },
  { code: "zh", label: "简体中文 (Mandarin)" },
] as const;

export type TrField = { name: string; label: string; textarea?: boolean; rows?: number };

/**
 * Kolom terjemahan opsional untuk konten dari database (dibaca saveX lewat i18nFromForm).
 * Kosong = situs berbahasa asing memakai teks Indonesia (atau menyembunyikannya bila tidak cocok).
 */
export function TranslationFields({ idPrefix, fields, value }: { idPrefix: string; fields: TrField[]; value?: unknown }) {
  const cur = (value ?? {}) as Record<string, Record<string, string>>;
  const filled = LANGS.filter((l) => fields.some((f) => cur[l.code]?.[f.name]?.trim())).length;
  const [open, setOpen] = useState(false);
  // Bukan <details>: baris admin sendiri sudah <details>, dan isian tersembunyi tetap ikut terkirim.
  return (
    <div className="rounded-xl border bg-muted/30 px-3 py-2 sm:col-span-full" data-testid="translation-fields">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 text-left text-sm font-medium">
        <Languages className="size-4 text-muted-foreground" />
        Terjemahan (EN / KO / ZH)
        <span className="text-xs font-normal text-muted-foreground">{filled ? `${filled}/3 bahasa terisi` : "opsional"}</span>
        <ChevronDown className={`ml-auto size-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <div hidden={!open} className="mt-3 space-y-4 pb-1">
        {LANGS.map((l) => (
          <fieldset key={l.code} className="space-y-2">
            <legend className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{l.label}</legend>
            {fields.map((f) => {
              const id = `${idPrefix}-${l.code}-${f.name}`;
              const name = `i18n_${l.code}_${f.name}`;
              const dv = cur[l.code]?.[f.name] ?? "";
              return (
                <div key={f.name} className="space-y-1">
                  <Label htmlFor={id} className="text-xs">{f.label}</Label>
                  {f.textarea ? <Textarea id={id} name={name} rows={f.rows ?? 2} defaultValue={dv} /> : <Input id={id} name={name} defaultValue={dv} />}
                </div>
              );
            })}
          </fieldset>
        ))}
        <p className="text-xs text-muted-foreground">Kosongkan bila belum ada terjemahan. Sebaiknya dicek penutur asli.</p>
      </div>
    </div>
  );
}
