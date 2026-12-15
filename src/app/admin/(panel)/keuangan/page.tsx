import Link from "next/link";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionForm } from "@/components/action-form";
import { AdminPage, Panel } from "@/components/admin/page";
import { db } from "@/lib/db";
import { cityScope, requirePagePerm, userCan } from "@/lib/auth";
import { defaultRule, monthReport, unpaidEarnings } from "@/lib/earnings";
import { ruleLabel } from "@/lib/commission";
import { rupiah } from "@/lib/pricing";
import { decidePayout, payNow, saveFinanceDefaults, saveUserCommission } from "../../actions";

export const metadata = { title: "Keuangan" };

const thisMonth = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Makassar" }).slice(0, 7);
const shift = (m: string, d: number) => {
  const [y, mo] = m.split("-").map(Number);
  const t = new Date(Date.UTC(y, mo - 1 + d, 1));
  return t.toISOString().slice(0, 7);
};
const monthName = (m: string) => new Date(`${m}-15T00:00:00Z`).toLocaleDateString("id-ID", { month: "long", year: "numeric" });

function RuleFields({ type, value, allowDefault }: { type?: string | null; value?: number | null; allowDefault?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <NativeSelect name="commissionType" defaultValue={type ?? ""} className="w-40 [&_select]:h-9" aria-label="Jenis komisi">
        {allowDefault && <NativeSelectOption value="">Pakai default</NativeSelectOption>}
        <NativeSelectOption value="PERCENT">Persen (%)</NativeSelectOption>
        <NativeSelectOption value="FLAT">Rp per sesi</NativeSelectOption>
      </NativeSelect>
      <Input name="commissionValue" defaultValue={value ?? ""} inputMode="numeric" className="h-9 w-28" aria-label="Nilai komisi" placeholder="40" />
    </div>
  );
}

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const sp = await searchParams;
  const user = await requirePagePerm("reports.view");
  const canPay = userCan(user, "payments.manage");
  const month = sp.bulan && /^\d{4}-\d{2}$/.test(sp.bulan) ? sp.bulan : thisMonth();
  const scope = cityScope(user, "reports.view");
  const [r, fallback, requests, photographers] = await Promise.all([
    monthReport(month, scope),
    defaultRule(),
    db.payout.findMany({ where: { status: "REQUESTED" }, orderBy: { requestedAt: "asc" }, include: { user: true, _count: { select: { items: true } } } }),
    db.user.findMany({
      where: { active: true, roles: { some: { role: { permissions: { has: "gallery.manage" } } } } },
      orderBy: { name: "asc" },
    }),
  ]);
  const unpaid = await Promise.all(photographers.map(async (p) => ({ p, u: await unpaidEarnings(p.id) })));

  const kpis = [
    ["Uang masuk", rupiah(r.inflow), `${Object.keys(r.byMethod).length} metode · refund ${rupiah(r.refunds)}`],
    ["Komisi fotografer", rupiah(r.commission), `${r.sessions} sesi selesai · nilai ${rupiah(r.sessionValue)}`],
    ["Estimasi laba kotor", rupiah(r.grossProfit), "uang masuk − refund − komisi"],
    ["Sisa tagihan klien", rupiah(r.outstanding), "semua booking aktif"],
    ["Diskon diberikan", rupiah(r.discounts), `${r.bookingsCreated} booking baru · ${rupiah(r.bookedValue)}`],
    ["Komisi dibayar", rupiah(r.payoutsPaid), "pencairan bulan ini"],
  ];

  return (
    <AdminPage
      title="Keuangan"
      description="Rekap bulanan uang masuk, komisi, dan pencairan fotografer (zona WITA)."
      actions={
        <div className="flex items-center gap-1">
          <Button asChild variant="ghost" size="icon"><Link href={`/admin/keuangan?bulan=${shift(month, -1)}`} aria-label="Bulan sebelumnya"><ChevronLeft /></Link></Button>
          <span className="min-w-36 text-center text-sm font-semibold" data-testid="month">{monthName(month)}</span>
          <Button asChild variant="ghost" size="icon"><Link href={`/admin/keuangan?bulan=${shift(month, 1)}`} aria-label="Bulan berikutnya"><ChevronRight /></Link></Button>
          {canPay && <Button asChild variant="outline" size="sm" className="ml-2"><Link href="/admin/keuangan/rate" data-testid="rate-link">Rate per paket</Link></Button>}
          <Button asChild variant="outline" size="sm" className="ml-2"><a href={`/api/admin/keuangan?bulan=${month}`}><Download /> CSV</a></Button>
        </div>
      }
    >
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="finance-kpis">
        {kpis.map(([label, value, note]) => (
          <div key={label} className="rounded-2xl border p-4">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-1 font-display text-2xl">{value}</p>
            <p className="text-xs text-muted-foreground">{note}</p>
          </div>
        ))}
      </section>

      {requests.length > 0 && canPay && (
        <Panel title={`Pengajuan pencairan (${requests.length})`} description="Transfer ke rekening fotografer, lalu isi no. referensi." data-testid="payout-requests">
          <ul className="divide-y text-sm">
            {requests.map((p) => (
              <li key={p.id} className="flex flex-wrap items-end justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold">{p.user.name} · {rupiah(p.amount)} <span className="font-normal text-muted-foreground">({p._count.items} sesi)</span></p>
                  <p className="text-muted-foreground">{p.bankName} {p.bankAccount} a.n. {p.bankHolder}</p>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <ActionForm action={decidePayout} submitLabel="Sudah ditransfer" submitSize="default" className="flex-row items-end gap-2">
                    <input type="hidden" name="payoutId" value={p.id} />
                    <input type="hidden" name="decision" value="paid" />
                    <Input name="reference" placeholder="No. referensi" className="h-9 w-40" />
                  </ActionForm>
                  <ActionForm action={decidePayout} submitLabel="Tolak" submitVariant="outline" submitSize="default" className="flex-row items-end gap-2">
                    <input type="hidden" name="payoutId" value={p.id} />
                    <input type="hidden" name="decision" value="reject" />
                    <Input name="note" placeholder="Alasan" className="h-9 w-36" />
                  </ActionForm>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Per kota">
          <Table>
            <TableHeader><TableRow><TableHead>Kota</TableHead><TableHead className="text-right">Uang masuk</TableHead><TableHead className="text-right">Sesi</TableHead><TableHead className="text-right">Komisi</TableHead></TableRow></TableHeader>
            <TableBody>
              {r.perCity.map((c) => (
                <TableRow key={c.id}><TableCell>{c.name}</TableCell><TableCell className="text-right tabular-nums">{rupiah(c.inflow)}</TableCell><TableCell className="text-right">{c.sessions}</TableCell><TableCell className="text-right tabular-nums">{rupiah(c.commission)}</TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
        <Panel title="Per metode pembayaran">
          {Object.keys(r.byMethod).length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada pembayaran bulan ini.</p>
          ) : (
            <dl className="divide-y text-sm">
              {Object.entries(r.byMethod).map(([m, v]) => (
                <div key={m} className="flex justify-between py-2"><dt className="capitalize">{m}</dt><dd className="tabular-nums">{rupiah(v)}</dd></div>
              ))}
            </dl>
          )}
        </Panel>
      </div>

      <Panel title="Fotografer" description={`Komisi default: ${ruleLabel(fallback)} dari nilai sesi tanpa pajak, dipakai bila paket belum punya rate (atur di "Rate per paket"). Komisi dihitung saat galeri terbit.`} data-testid="photographer-finance">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fotografer</TableHead>
                <TableHead className="text-right">Sesi {monthName(month)}</TableHead>
                <TableHead className="text-right">Komisi bulan ini</TableHead>
                <TableHead className="text-right">Belum dicairkan (semua)</TableHead>
                {canPay && <TableHead className="min-w-72">Komisi & bayar</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {unpaid.map(({ p, u }) => {
                const m = r.perPhotographer.find((x) => x.id === p.id);
                return (
                  <TableRow key={p.id}>
                    <TableCell>
                      <p className="font-medium">{p.name}</p>
                      <p className="text-xs text-muted-foreground">{u.label}{p.commissionType ? "" : " (default)"} · {p.bankName ? `${p.bankName} ${p.bankAccount}` : "rekening belum diisi"}</p>
                    </TableCell>
                    <TableCell className="text-right">{m?.sessions ?? 0}</TableCell>
                    <TableCell className="text-right tabular-nums">{rupiah(m?.commission ?? 0)}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{rupiah(u.total)}</TableCell>
                    {canPay && (
                      <TableCell className="space-y-2">
                        <ActionForm action={saveUserCommission} submitLabel="Simpan" submitSize="sm" submitVariant="outline" className="flex-row flex-wrap items-center gap-2">
                          <input type="hidden" name="userId" value={p.id} />
                          <RuleFields type={p.commissionType} value={p.commissionValue} allowDefault />
                        </ActionForm>
                        {u.total > 0 && (
                          <ActionForm action={payNow} submitLabel={`Bayar ${rupiah(u.total)}`} submitSize="sm" className="flex-row items-center gap-2" confirmText={`Catat komisi ${p.name} ${rupiah(u.total)} sudah ditransfer?`}>
                            <input type="hidden" name="userId" value={p.id} />
                            <Input name="reference" placeholder="No. referensi transfer" className="h-8 w-44" />
                          </ActionForm>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        {canPay && (
          <ActionForm action={saveFinanceDefaults} submitLabel="Simpan default" submitSize="sm" submitVariant="outline" className="mt-4 flex-row flex-wrap items-center gap-3 border-t pt-4">
            <span className="text-sm font-medium">Komisi default:</span>
            <RuleFields type={fallback.type} value={fallback.value} />
          </ActionForm>
        )}
      </Panel>
    </AdminPage>
  );
}
