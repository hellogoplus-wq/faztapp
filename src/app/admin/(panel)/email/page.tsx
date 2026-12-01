import { CheckCircle2, CircleAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ActionForm } from "@/components/action-form";
import { AdminPage, Panel } from "@/components/admin/page";
import { Check } from "@/components/admin/form-bits";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { emailStatus } from "@/lib/email";
import { NOTIFY_LABEL, type NotifyKind } from "@/lib/notify";
import { getSetting } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { diagnoseSmtp, saveEmailSettings, saveTeamEmailSettings, sendTestEmail } from "../../actions";
import { teamRecipients } from "@/lib/notify";

export const metadata = { title: "Email" };

export default async function EmailSettings() {
  const me = await requirePagePerm("users.manage");
  const [status, cfg, logs, team, teamTo] = await Promise.all([
    Promise.resolve(emailStatus()),
    getSetting("email"),
    db.emailLog.findMany({ orderBy: { createdAt: "desc" }, take: 40 }),
    getSetting("team"),
    teamRecipients(),
  ]);

  return (
    <AdminPage title="Email" description="Notifikasi email ke klien & kode OTP lupa password.">
      <Panel title="Status pengiriman">
        {status.configured ? (
          <p className="flex items-start gap-2 text-sm" data-testid="email-status">
            <CheckCircle2 className="mt-0.5 size-4 text-emerald-600" />
            <span>
              Aktif ({status.mode === "log" ? "mode uji: email hanya dicatat, tidak dikirim" : `SMTP ${status.host}:${status.port}`}). Pengirim: <b>{status.from}</b>
            </span>
          </p>
        ) : (
          <div className="flex items-start gap-2 text-sm" data-testid="email-status">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <p className="font-semibold">Email belum aktif.</p>
              <p className="text-muted-foreground">
                Isi environment di Coolify lalu Redeploy: <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code>, <code>SMTP_PASS</code>, <code>EMAIL_FROM</code> (mis. <code>Fazt Photo &lt;halo@fazt.photo&gt;</code>). Panduan di <code>docs/EMAIL.md</code>.
              </p>
            </div>
          </div>
        )}
        {status.mode === "smtp" && (
          <div className="mt-3 rounded-xl bg-muted/50 p-3 text-xs" data-testid="smtp-diagnose">
            <p className="font-semibold">Diagnosa login SMTP</p>
            <ul className="mt-1 space-y-0.5 text-muted-foreground">
              <li>Username: <b className="text-foreground">{status.user ?? "(kosong)"}</b>{status.user && !status.from.includes(status.user) && !/brevo|sendinblue|resend|mailgun|sendgrid|amazonaws|postmark|mailjet/i.test(status.host ?? "") ? " · beda dengan alamat pengirim, Titan/Gmail biasanya menolak" : ""}</li>
              <li>Password: {status.passLength} karakter{status.passTrimmed ? " · ada spasi di awal/akhir!" : ""}{status.passQuoted ? " · diapit tanda kutip, hapus kutipnya!" : ""}</li>
              <li>Error 535 = username/password ditolak server. Cocokkan panjang password di atas dengan password asli. Jika password mengandung <code>$</code>, di Coolify centang <b>Is Literal</b> (tanda $ dianggap variabel dan terpotong).</li>
            </ul>
            <ActionForm action={diagnoseSmtp} submitLabel="Tes login SMTP" submitSize="sm" submitVariant="outline" className="mt-3 flex-row flex-wrap items-end gap-2">
              <Input name="pass" type="password" autoComplete="off" placeholder="Ketik password email (opsional)" className="h-8 w-64 bg-background" aria-label="Password email untuk dites" />
            </ActionForm>
            <p className="mt-1.5 text-muted-foreground">
              Mencoba port 465 &amp; 587 dengan metode PLAIN &amp; LOGIN. Jika password diketik, dicek juga apakah sama dengan yang di Coolify. Password tidak disimpan.
            </p>
          </div>
        )}
        <ActionForm action={sendTestEmail} submitLabel="Kirim email tes" submitSize="default" submitVariant="outline" className="mt-4 flex-row items-end gap-2">
          <Input name="to" type="email" defaultValue={me.email} className="h-9 w-72" aria-label="Email tujuan tes" />
        </ActionForm>
      </Panel>

      <Panel title="Notifikasi ke tim" description="Email otomatis ke owner/admin saat ada kejadian penting." data-testid="team-email">
        <ActionForm action={saveTeamEmailSettings} submitLabel="Simpan" submitSize="default" submitVariant="outline">
          <div className="space-y-1.5">
            <label htmlFor="team-recipients" className="text-sm font-medium">Penerima (pisahkan dengan koma)</label>
            <Input id="team-recipients" name="recipients" defaultValue={team.recipients} placeholder="kosongkan = semua Owner" className="max-w-xl" />
            <p className="text-xs text-muted-foreground">Saat ini dikirim ke: {teamTo.length ? teamTo.join(", ") : "belum ada"}</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Check label="Booking baru masuk dari website" name="newBooking" defaultChecked={team.newBooking} />
            <Check label="Pendaftar fotografer baru" name="newApplication" defaultChecked={team.newApplication} />
          </div>
        </ActionForm>
      </Panel>

      <Panel title="Notifikasi ke klien" description="Dikirim otomatis ke email akun klien. OTP lupa password selalu aktif.">
        <ActionForm action={saveEmailSettings} submitLabel="Simpan" submitSize="default" submitVariant="outline">
          <div className="grid gap-2 sm:grid-cols-2">
            {(Object.keys(NOTIFY_LABEL) as NotifyKind[]).map((k) => (
              <Check key={k} label={NOTIFY_LABEL[k]} name={k} defaultChecked={cfg[k]} />
            ))}
          </div>
        </ActionForm>
      </Panel>

      <Panel title="Log email terbaru" description="Untuk mengecek jika klien bilang tidak menerima email.">
        {logs.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada email.</p>
        ) : (
          <ul className="divide-y text-sm" data-testid="email-log">
            {logs.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{l.subject}</p>
                  <p className="text-xs text-muted-foreground">{l.to} · {l.kind} · {l.createdAt.toLocaleString("id-ID", { timeZone: "Asia/Makassar" })}{l.error ? ` · ${l.error}` : ""}</p>
                </div>
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", l.status === "SENT" ? "bg-emerald-500/15 text-emerald-700" : l.status === "FAILED" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground")}>
                  {l.status === "SENT" ? "Terkirim" : l.status === "FAILED" ? "Gagal" : "Dilewati"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </AdminPage>
  );
}
