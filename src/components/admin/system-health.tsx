import { Database, HardDrive, Mail } from "lucide-react";
import { fmtBytes, systemHealth } from "@/lib/health";
import { Panel } from "@/components/admin/page";

function Dot({ ok }: { ok: boolean }) {
  return <span className={`inline-block size-2.5 rounded-full ${ok ? "bg-emerald-500" : "bg-destructive"}`} aria-hidden />;
}

/** Panel status sistem (khusus owner): database, SMTP, storage online & kapasitas. */
export async function SystemHealth() {
  const h = await systemHealth();
  const s = h.storage;
  // Kapasitas: disk server (local) atau kuota yang diatur (STORAGE_QUOTA_GB, mis. 10 untuk R2 gratis).
  const cap = s.quotaBytes ?? (s.totalBytes && s.freeBytes !== undefined ? s.totalBytes : undefined);
  const used = s.quotaBytes ? s.usedBytes : s.totalBytes && s.freeBytes !== undefined ? s.totalBytes - s.freeBytes : s.usedBytes;
  const pct = cap ? Math.min(100, Math.round((used / cap) * 100)) : null;
  const rows = [
    { icon: Database, name: "Database", c: h.database, extra: null },
    { icon: Mail, name: "Email (SMTP)", c: h.email, extra: null },
    {
      icon: HardDrive,
      name: "Storage",
      c: s,
      extra: (
        <div className="mt-2 space-y-1.5" data-testid="storage-capacity">
          {pct !== null && (
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className={`h-full rounded-full ${pct >= 90 ? "bg-destructive" : pct >= 75 ? "bg-amber-500" : "bg-primary"}`} style={{ width: `${Math.max(pct, 2)}%` }} />
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {cap ? `${fmtBytes(used)} dari ${fmtBytes(cap)} terpakai (${pct}%)${s.quotaBytes ? "" : " · disk server"}` : "Kapasitas tidak terbatas / belum diatur (isi STORAGE_QUOTA_GB)"}
            {" · "}foto Fazt {fmtBytes(s.usedBytes)} ({s.photos.toLocaleString("id-ID")} foto + RAW)
          </p>
        </div>
      ),
    },
  ];
  return (
    <Panel title="Status sistem" description={`Dicek ${h.checkedAt.toLocaleTimeString("id-ID", { timeZone: "Asia/Makassar", hour: "2-digit", minute: "2-digit" })} WITA · muat ulang halaman untuk cek lagi.`}>
      <ul className="grid gap-3 md:grid-cols-3" data-testid="system-health">
        {rows.map(({ icon: Icon, name, c, extra }) => (
          <li key={name} className="rounded-2xl border p-4" data-testid={`health-${name.split(" ")[0].toLowerCase()}`}>
            <div className="flex items-center gap-2">
              <Icon className="size-4 text-muted-foreground" />
              <span className="font-semibold">{name}</span>
              <span className={`ml-auto flex items-center gap-1.5 text-sm font-medium ${c.ok ? "text-emerald-600" : "text-destructive"}`}>
                <Dot ok={c.ok} /> {c.label}
              </span>
            </div>
            <p className="mt-1 break-words text-xs text-muted-foreground">{c.detail}</p>
            {extra}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
