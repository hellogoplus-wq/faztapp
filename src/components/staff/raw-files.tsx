"use client";

import { Download, ExternalLink, FolderArchive, Trash2 } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Uploader } from "@/components/staff/uploader";
import { deleteRawFile, saveRawLink } from "@/app/admin/actions";

type RawRow = { id: string; filename: string; bytes: number; by: string | null; at: string };

const size = (n: number) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(2)} GB` : `${(n / 1024 ** 2).toFixed(1)} MB`);

/** File mentah sesi: link (Google Drive, dll.) dan/atau upload file RAW/ZIP langsung. */
export function RawFilesPanel({ bookingId, link, note, files, canEdit }: { bookingId: string; link: string | null; note: string | null; files: RawRow[]; canEdit: boolean }) {
  return (
    <section className="space-y-4 rounded-2xl border bg-background p-5" data-testid="raw-files">
      <div>
        <h2 className="flex items-center gap-2 font-sans text-base font-semibold tracking-normal"><FolderArchive className="size-4" /> File mentah (RAW)</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">Dari fotografer untuk editor. Upload langsung atau kirim link Google Drive / Dropbox / WeTransfer.</p>
      </div>

      {link && (
        <a href={link} target="_blank" rel="noreferrer" className="flex items-center gap-2 break-all rounded-lg bg-primary/5 px-3 py-2 text-sm font-medium text-primary hover:underline">
          <ExternalLink className="size-4 shrink-0" /> {link}
        </a>
      )}
      {note && <p className="text-sm whitespace-pre-line text-muted-foreground">{note}</p>}

      {files.length > 0 && (
        <ul className="divide-y rounded-lg border text-sm">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{f.filename}</p>
                <p className="text-xs text-muted-foreground">{size(f.bytes)} · {f.at}{f.by ? ` · ${f.by}` : ""}</p>
              </div>
              <a href={`/api/raw/${f.id}`} className="rounded p-1.5 text-muted-foreground hover:bg-muted" aria-label={`Download ${f.filename}`}>
                <Download className="size-4" />
              </a>
              {canEdit && (
                <form action={deleteRawFile.bind(null, f.id)} onSubmit={(e) => !confirm(`Hapus ${f.filename}?`) && e.preventDefault()}>
                  <button className="rounded p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label={`Hapus ${f.filename}`}>
                    <Trash2 className="size-4" />
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit && (
        <>
          <ActionForm action={saveRawLink} submitLabel="Simpan link" submitSize="default" submitVariant="outline" className="gap-3">
            <input type="hidden" name="bookingId" value={bookingId} />
            <div className="space-y-1.5">
              <Label htmlFor={`raw-link-${bookingId}`}>Link folder file mentah</Label>
              <Input id={`raw-link-${bookingId}`} name="rawLink" type="url" defaultValue={link ?? ""} placeholder="https://drive.google.com/…" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`raw-note-${bookingId}`}>Catatan untuk editor (opsional)</Label>
              <Textarea id={`raw-note-${bookingId}`} name="rawNote" rows={2} defaultValue={note ?? ""} placeholder="mis. Foto favorit klien no. 23–40, lighting outdoor sore" />
            </div>
          </ActionForm>
          <Uploader
            endpoint={`/api/admin/bookings/${bookingId}/raw`}
            sendAs="body"
            accept="*"
            acceptLabel="RAW (CR3, NEF, ARW, DNG), JPG, ZIP, video"
            maxSizeMB={2048}
            parallel={2}
            title="Upload file mentah"
            hint="Untuk banyak file sekaligus, ZIP dulu atau pakai link Google Drive."
          />
        </>
      )}
    </section>
  );
}
