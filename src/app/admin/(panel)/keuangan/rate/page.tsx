import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ActionForm } from "@/components/action-form";
import { AdminPage, Panel } from "@/components/admin/page";
import { db } from "@/lib/db";
import { cityScope, requirePagePerm } from "@/lib/auth";
import { defaultRule, loadRates } from "@/lib/earnings";
import { resolveRule, resolvedLabel, RULE_SOURCE_LABEL, sessionCommission } from "@/lib/commission";
import { rupiah } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { savePackageRates } from "../../../actions";

export const metadata = { title: "Rate fotografer" };

export default async function RatePage({ searchParams }: { searchParams: Promise<{ kota?: string; fotografer?: string }> }) {
  const sp = await searchParams;
  const user = await requirePagePerm("payments.manage");
  const scope = cityScope(user, "payments.manage");
  const cities = await db.city.findMany({ where: { ...(scope.cityId ? { id: scope.cityId } : {}), prices: { some: { active: true, packageId: { not: null } } } }, orderBy: { name: "asc" } });
  const city = cities.find((c) => c.slug === sp.kota) ?? cities[0];
  if (!city) return <AdminPage title="Rate fotografer"><p className="text-sm text-muted-foreground">Belum ada kota dengan paket berharga.</p></AdminPage>;

  const [prices, photographers, fallback, rates] = await Promise.all([
    db.price.findMany({
      where: { cityId: city.id, active: true, packageId: { not: null }, package: { active: true, service: { active: true } } },
      include: { package: { include: { service: true } } },
      orderBy: [{ package: { service: { sort: "asc" } } }, { amount: "asc" }],
    }),
    db.user.findMany({
      where: { active: true, roles: { some: { role: { permissions: { has: "gallery.manage" } }, OR: [{ cityId: null }, { cityId: city.id }] } } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, commissionType: true, commissionValue: true },
    }),
    defaultRule(),
    loadRates(),
  ]);
  const who = photographers.find((p) => p.id === sp.fotografer) ?? null;
  const cityRates = rates.filter((r) => r.cityId === city.id);
  const own = (pkgId: string) => cityRates.find((r) => r.packageId === pkgId && r.userId === (who?.id ?? null));
  const branch = (pkgId: string) => cityRates.find((r) => r.packageId === pkgId && r.userId === null);
  const href = (q: { kota?: string; fotografer?: string }) => `/admin/keuangan/rate?${new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][])}`;
  const chip = (to: string, label: string, on: boolean, testid?: string) => (
    <Link key={to} href={to} data-testid={testid} className={cn("rounded-full border px-3 py-1.5 text-sm font-medium", on ? "border-foreground bg-foreground text-background" : "hover:bg-muted")}>
      {label}
    </Link>
  );

  return (
    <AdminPage
      title="Rate fotografer per paket"
      description="Atur bayaran fotografer per paket di tiap cabang. Bisa persen dari nilai sesi atau nominal tetap per sesi (+ persen dari add-on seperti tambah waktu). Rate khusus fotografer menimpa rate cabang; paket tanpa rate memakai komisi umum fotografer / default di Keuangan."
      actions={<Button asChild variant="ghost" size="sm"><Link href="/admin/keuangan"><ArrowLeft /> Keuangan</Link></Button>}
    >
      <div className="flex flex-wrap gap-2" data-testid="rate-cities">
        {cities.map((c) => chip(href({ kota: c.slug }), c.name, c.id === city.id))}
      </div>
      <div className="flex flex-wrap items-center gap-2" data-testid="rate-who">
        <span className="text-sm text-muted-foreground">Atur untuk:</span>
        {chip(href({ kota: city.slug }), `Semua fotografer ${city.name} (rate cabang)`, !who)}
        {photographers.map((p) => chip(href({ kota: city.slug, fotografer: p.id }), p.name, who?.id === p.id, `rate-user-${p.id}`))}
      </div>

      <Panel
        title={who ? `Rate khusus ${who.name} · ${city.name}` : `Rate cabang ${city.name}`}
        description={
          who
            ? "Kosongkan jenis = ikut rate cabang. Isi hanya untuk paket yang bayarannya berbeda (mis. fotografer senior)."
            : `Berlaku untuk semua fotografer di ${city.name}. Kosongkan jenis = pakai komisi umum fotografer / default (${resolvedLabel({ ...fallback, addonPercent: 0, source: "default" })}).`
        }
      >
        <ActionForm action={savePackageRates} submitLabel={who ? `Simpan rate ${who.name}` : `Simpan rate cabang ${city.name}`} submitSize="default" data-testid="rate-form">
          <input type="hidden" name="cityId" value={city.id} />
          {who && <input type="hidden" name="userId" value={who.id} />}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Paket</th>
                  <th className="py-2 pr-3 font-medium">Harga klien</th>
                  <th className="py-2 pr-3 font-medium">Jenis rate</th>
                  <th className="py-2 pr-3 font-medium">Nilai</th>
                  <th className="py-2 pr-3 font-medium">% dari add-on</th>
                  <th className="py-2 font-medium">Bayaran per sesi (sekarang)</th>
                </tr>
              </thead>
              <tbody>
                {prices.map((pr) => {
                  const pkg = pr.package!;
                  const r = own(pkg.id);
                  const b = branch(pkg.id);
                  // Pratinjau untuk fotografer terpilih (atau fotografer tanpa komisi umum bila rate cabang).
                  const eff = resolveRule({ cityId: city.id, packageId: pkg.id, userId: who?.id ?? "-" }, rates, who ?? { commissionType: null, commissionValue: null }, fallback);
                  const pay = sessionCommission({ total: pr.amount, taxAmount: 0, addonAmount: 0 }, eff);
                  return (
                    <tr key={pkg.id} className="border-b last:border-0" data-testid={`rate-row-${pkg.id}`}>
                      <td className="py-2 pr-3">
                        <input type="hidden" name="pkg" value={pkg.id} />
                        <p className="font-medium">{pkg.service.name}</p>
                        <p className="text-xs text-muted-foreground">{pkg.name} · {pkg.durationMin} menit</p>
                      </td>
                      <td className="py-2 pr-3 tabular-nums">{rupiah(pr.amount)}</td>
                      <td className="py-2 pr-3">
                        <NativeSelect name={`t_${pkg.id}`} defaultValue={r?.type ?? ""} className="w-44 [&_select]:h-9" aria-label={`Jenis rate ${pkg.name}`}>
                          <NativeSelectOption value="">{who ? `Ikut cabang${b ? ` (${resolvedLabel({ type: b.type === "FLAT" ? "FLAT" : "PERCENT", value: b.value, addonPercent: b.addonPercent, source: "cabang-paket" })})` : ""}` : "Pakai default"}</NativeSelectOption>
                          <NativeSelectOption value="FLAT">Rp per sesi</NativeSelectOption>
                          <NativeSelectOption value="PERCENT">Persen (%)</NativeSelectOption>
                        </NativeSelect>
                      </td>
                      <td className="py-2 pr-3">
                        <Input name={`v_${pkg.id}`} defaultValue={r?.value ?? ""} inputMode="numeric" className="h-9 w-32" placeholder="150000 / 40" aria-label={`Nilai rate ${pkg.name}`} />
                      </td>
                      <td className="py-2 pr-3">
                        <Input name={`a_${pkg.id}`} defaultValue={r?.type === "FLAT" ? r.addonPercent : ""} inputMode="numeric" className="h-9 w-20" placeholder="50" aria-label={`Persen add-on ${pkg.name}`} />
                      </td>
                      <td className="py-2">
                        <p className="font-semibold tabular-nums" data-testid={`rate-pay-${pkg.id}`}>{rupiah(pay)}</p>
                        <p className="text-xs text-muted-foreground">{resolvedLabel(eff)} · {RULE_SOURCE_LABEL[eff.source]}</p>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">
            Persen = dari nilai sesi tanpa pajak (paket + add-on, setelah diskon). Rp per sesi = nominal tetap untuk paket; kolom “% dari add-on” menambah bagian dari tambah waktu / biaya tambahan. Komisi dihitung saat galeri terbit; yang sudah dicairkan tidak berubah.
          </p>
        </ActionForm>
      </Panel>
    </AdminPage>
  );
}
