import { uploadDeadline } from "@/lib/partner";

/** Status penyerahan file foto oleh fotografer: diterima / batas waktu / telat. */
export function UploadDue({ shotAt, deliveredAt, hours, tz }: { shotAt: Date | null; deliveredAt: Date | null; hours: number; tz: string }) {
  const due = uploadDeadline(shotAt, hours);
  if (!due) return null;
  const hm = (d: Date) => d.toLocaleTimeString("id-ID", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  if (deliveredAt) {
    const late = deliveredAt > due;
    return (
      <span data-testid="upload-due" className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${late ? "bg-amber-500/15 text-amber-700" : "bg-emerald-500/15 text-emerald-700"}`}>
        File diterima {hm(deliveredAt)}{late ? " (telat)" : " ✓"}
      </span>
    );
  }
  const left = due.getTime() - Date.now();
  if (left < 0) {
    return (
      <span data-testid="upload-due" className="rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-semibold text-destructive">
        Telat upload {Math.ceil(-left / 3_600_000)} jam
      </span>
    );
  }
  return (
    <span data-testid="upload-due" className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
      Upload file sebelum {hm(due)}
    </span>
  );
}
