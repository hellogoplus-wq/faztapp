import Link from "next/link";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { AdminPage, Panel } from "@/components/admin/page";
import { Check, F } from "@/components/admin/form-bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { rupiah } from "@/lib/pricing";
import { fmtDateTime } from "@/lib/util";
import { listChannels, merchantBalance, sakurupiahConfigured, sakurupiahMode, type Channel } from "@/lib/sakurupiah";
import { cn } from "@/lib/utils";
import { savePaymentSettings } from "./actions";

export const metadata = { title: "Pembayaran online" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { PENDING: "Menunggu", PAID: "Lunas", EXPIRED: "Kedaluwarsa", FAILED: "Dibatalkan" };

export default async function PaymentsPage() {
  await requirePagePerm("payments.manage");
  const cfg = await getSetting("payments");
  const configured = sakurupiahConfigured();
  let channels: Channel[] = [];
  let balance: Awaited<ReturnType<typeof merchantBalance>> | null = null;
  let error: string | null = null;
  if (configured) {
    try {
      [channels, balance] = await Promise.all([listChannels(true), merchantBalance().catch(() => null)]);
    } catch (e) {
      error = (e as Error).message;
    }
  }
  const recent = await db.onlinePayment.findMany({ orderBy: { createdAt: "desc" }, take: 30, include: { booking: { include: { client: true, city: true } } } });
  const allow = cfg.methods.split(",").filter(Boolean);
  const callbackUrl = `${process.env.APP_URL ?? ""}/api/payments/sakurupiah/callback`;

  return (
    <AdminPage title="Pembayaran online" description="QRIS, Virtual Account, e-wallet & gerai retail lewat Sakurupiah. Pembayaran yang berhasil otomatis tercatat dan booking terkonfirmasi.">
      <Panel title="Status koneksi" data-testid="gateway-status">
        {!configured ? (
          <div className="flex gap-3 text-sm">
            <CircleAlert className="size-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Belum terhubung</p>
              <p className="text-muted-foreground">Isi environment di Coolify: <code>SAKURUPIAH_API_ID</code> dan <code>SAKURUPIAH_API_KEY</code> (centang Is Literal), lalu redeploy.</p>
            </div>
          </div>
        ) : error ? (
          <div className="flex gap-3 text-sm">
            <CircleAlert className="size-5 shrink-0 text-destructive" />
            <div>
              <p className="font-semibold text-destructive">Gagal terhubung</p>
              <p className="break-words text-muted-foreground">{error}</p>
              <p className="mt-1 text-muted-foreground">Cek API ID & API Key, dan bila validasi IP aktif di Sakurupiah, daftarkan IP server.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-2 text-sm">
            <p className="flex items-center gap-2 font-semibold text-emerald-700">
              <CheckCircle2 className="size-5" /> Terhubung · mode {sakurupiahMode() === "sandbox" ? "Sandbox (uji)" : "Production (uang asli)"}
            </p>
            {balance && (
              <p data-testid="gateway-balance">
                {balance.merchant}: saldo tersedia <b>{rupiah(balance.available)}</b> · dalam settlement {rupiah(balance.settling)}
              </p>
            )}
            <p className="text-muted-foreground">
              URL callback: <code className="break-all">{callbackUrl}</code> (dikirim otomatis di setiap invoice; boleh juga diisi di dashboard merchant Sakurupiah).
            </p>
          </div>
        )}
      </Panel>

      <Panel title="Aturan">
        <ActionForm action={savePaymentSettings} submitLabel="Simpan" submitSize="default" submitVariant="outline">
          <Check name="onlineEnabled" label="Tampilkan pembayaran online di halaman booking klien" defaultChecked={cfg.onlineEnabled} />
          <Check name="customerPaysFee" label="Biaya channel (QRIS/VA/e-wallet) dibebankan ke klien" defaultChecked={cfg.customerPaysFee} />
          <div className="grid gap-3 sm:grid-cols-2">
            <F label="Batas waktu bayar (jam)" name="expiredHours" type="number" min={1} max={72} defaultValue={cfg.expiredHours} />
            <F label="Kode channel yang ditampilkan (kosong = semua aktif)" name="methods" defaultValue={cfg.methods} placeholder="mis. QRIS,BRIVA,BNIVA,DANA" />
            <F label="Pelunasan paling lambat H-… sebelum sesi" name="balanceDays" type="number" min={0} max={60} defaultValue={cfg.balanceDays} data-testid="balance-days" />
            <F label="Tagihan dikirim … hari sebelum tenggat" name="balanceNoticeDays" type="number" min={0} max={30} defaultValue={cfg.balanceNoticeDays} data-testid="balance-notice" />
          </div>
          <p className="text-xs text-muted-foreground">
            Saat H-{cfg.balanceDays + cfg.balanceNoticeDays}, klien yang belum lunas otomatis menerima email tagihan + link bayar online (tenggat H-{cfg.balanceDays}), dan muncul di daftar "Follow-up pelunasan" di Dashboard admin untuk di-follow-up lewat WhatsApp.
            Tepat di tanggal & jam tenggat, klien yang masih belum lunas menerima email pengingat kedua. Booking yang dibuat lebih mepet ditagih segera setelah DP masuk.
          </p>
        </ActionForm>
      </Panel>

      {channels.length > 0 && (
        <Panel title="Channel dari Sakurupiah" description="Status langsung dari Sakurupiah. Channel yang tidak aktif otomatis disembunyikan dari klien.">
          <div className="overflow-x-auto rounded-xl border">
            <Table data-testid="gateway-channels">
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Kode</TableHead>
                  <TableHead>Nama</TableHead>
                  <TableHead className="text-right">Min – maks</TableHead>
                  <TableHead className="text-right">Biaya</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {channels.map((c) => (
                  <TableRow key={c.code} className={cn(!c.active && "opacity-50")}>
                    <TableCell className="font-mono text-xs">{c.code}</TableCell>
                    <TableCell>{c.name}</TableCell>
                    <TableCell className="text-right text-xs tabular-nums">{rupiah(c.min)} – {rupiah(c.max)}</TableCell>
                    <TableCell className="text-right text-xs tabular-nums">{c.feeType === "Percent" ? `${c.fee}%` : rupiah(c.fee)}{c.extraFee ? ` + ${rupiah(c.extraFee)}` : ""}</TableCell>
                    <TableCell className="text-xs">{!c.active ? "Offline" : allow.length && !allow.includes(c.code.toUpperCase()) ? "Disembunyikan" : "Tampil"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Panel>
      )}

      <Panel title="Transaksi online terbaru">
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada transaksi online.</p>
        ) : (
          <ul className="divide-y text-sm" data-testid="online-transactions">
            {recent.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <Link href={`/admin/bookings/${o.bookingId}`} className="font-medium hover:underline">{o.booking.client.name} · {o.booking.code}</Link>
                  <p className="text-xs text-muted-foreground">
                    {o.methodName ?? o.method} · {o.kind} · {fmtDateTime(o.createdAt, o.booking.city.timezone)} · {o.trxId ?? o.merchantRef}
                  </p>
                </div>
                <span className="flex items-center gap-2">
                  <b className="tabular-nums">{rupiah(o.amount)}</b>
                  <span className={cn("rounded-full px-2 py-0.5 text-xs", o.status === "PAID" ? "bg-emerald-500/15 text-emerald-700" : o.status === "PENDING" ? "bg-amber-500/15 text-amber-700" : "bg-muted text-muted-foreground")}>{STATUS[o.status] ?? o.status}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </AdminPage>
  );
}
