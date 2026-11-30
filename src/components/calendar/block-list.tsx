import { Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { deleteTimeBlock } from "@/app/admin/actions";

type B = { id: string; startAt: Date; endAt: Date; reason: string | null; who?: string };

/** Daftar blok mendatang + tombol hapus. */
export function BlockList({ blocks, tz, canDelete }: { blocks: B[]; tz: string; canDelete: (b: B) => boolean }) {
  if (!blocks.length) return <p className="text-sm text-muted-foreground">Belum ada.</p>;
  const fmt = (d: Date) => d.toLocaleString("id-ID", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <ul className="divide-y rounded-2xl border text-sm" data-testid="block-list">
      {blocks.map((b) => (
        <li key={b.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
          <span>
            <span className="font-medium">{b.reason ?? "Tidak tersedia"}</span>
            {b.who && <span className="text-muted-foreground"> · {b.who}</span>}
            <span className="block text-xs text-muted-foreground">{fmt(b.startAt)} → {fmt(b.endAt)}</span>
          </span>
          {canDelete(b) && (
            <form action={deleteTimeBlock.bind(null, b.id)}>
              <ConfirmButton message="Hapus blok ini?" className="rounded-full p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label={`Hapus ${b.reason ?? "blok"}`}>
                <Trash2 className="size-4" />
              </ConfirmButton>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
}
