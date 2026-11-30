import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionForm } from "@/components/action-form";
import { AdminPage, Panel } from "@/components/admin/page";
import { Check, F } from "@/components/admin/form-bits";
import { db } from "@/lib/db";
import { requirePagePerm, userCan } from "@/lib/auth";
import { durationLabel } from "@/lib/catalog";
import { savePricing } from "../../actions";

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ kota?: string }> }) {
  const { kota } = await searchParams;
  const user = await requirePagePerm("pricing.manage");
  const cities = (await db.city.findMany({ orderBy: { name: "asc" } })).filter((c) => userCan(user, "pricing.manage", c.id));
  const city = cities.find((c) => c.slug === kota) ?? cities[0];
  if (!city) return <AdminPage title="Harga & Pajak"><p>Belum ada kota.</p></AdminPage>;

  const [services, addOns, prices] = await Promise.all([
    db.service.findMany({ orderBy: { sort: "asc" }, include: { packages: { orderBy: { sort: "asc" } } } }),
    db.addOn.findMany({ orderBy: { sort: "asc" } }),
    db.price.findMany({ where: { cityId: city.id } }),
  ]);
  const pkgPrice = new Map(prices.filter((p) => p.packageId).map((p) => [p.packageId!, p.amount]));
  const addPrice = new Map(prices.filter((p) => p.addOnId).map((p) => [p.addOnId!, p.amount]));
  const priceInput = (name: string, value?: number) => (
    <Input name={name} inputMode="numeric" defaultValue={value ?? ""} placeholder="tidak dijual" className="ml-auto h-8 w-36 text-right tabular-nums" />
  );

  return (
    <AdminPage
      title="Harga & Pajak"
      description="Kosongkan harga = tidak dijual di kota itu. Perubahan tidak mengubah booking yang sudah ada."
      actions={
        cities.length > 1 &&
        cities.map((c) => (
          <Button key={c.id} asChild size="sm" variant={c.id === city.id ? "default" : "outline"} className="rounded-full">
            <Link href={`/admin/harga?kota=${c.slug}`}>{c.name}</Link>
          </Button>
        ))
      }
    >
      <ActionForm action={savePricing} submitLabel={`Simpan harga ${city.name}`} key={city.id}>
        <input type="hidden" name="cityId" value={city.id} />
        <Panel title={`Pajak di ${city.name}`} description="Kewajiban dan tarif pajak tergantung status usaha (PKP/non-PKP) dan omzet. Pastikan ke konsultan pajak sebelum mengaktifkan.">
          <div className="space-y-4">
            <Check label="Kenakan pajak" name="taxEnabled" defaultChecked={city.taxEnabled} />
            <div className="grid gap-3 sm:grid-cols-3">
              <F label="Nama pajak" name="taxName" defaultValue={city.taxName} />
              <F label="Tarif (%)" name="taxRate" inputMode="decimal" defaultValue={city.taxRateBp / 100} />
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="pricesIncludeTax">Harga</label>
                <NativeSelect id="pricesIncludeTax" name="pricesIncludeTax" defaultValue={city.pricesIncludeTax ? "1" : "0"} className="w-full">
                  <NativeSelectOption value="1">sudah termasuk pajak</NativeSelectOption>
                  <NativeSelectOption value="0">belum termasuk (ditambah saat checkout)</NativeSelectOption>
                </NativeSelect>
              </div>
            </div>
          </div>
        </Panel>

        {services.map((s) => (
          <div key={s.id} className="overflow-hidden rounded-2xl border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>{s.name}{!s.active && " (nonaktif)"}</TableHead>
                  <TableHead>Durasi</TableHead>
                  <TableHead className="text-right">Harga (Rp)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {s.packages.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{p.name}{!p.active && <span className="text-xs text-muted-foreground"> (nonaktif)</span>}</TableCell>
                    <TableCell className="text-muted-foreground">{durationLabel(p.durationMin)}</TableCell>
                    <TableCell className="text-right">{priceInput(`pkg_${p.id}`, pkgPrice.get(p.id))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ))}
        {addOns.length > 0 && (
          <div className="overflow-hidden rounded-2xl border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Add-on</TableHead>
                  <TableHead className="text-right">Harga (Rp)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {addOns.map((a) => (
                  <TableRow key={a.id} data-testid={`addon-${a.name}`}>
                    <TableCell>{a.name}{a.extraMinutes ? <span className="text-xs text-muted-foreground"> · tambah {a.extraMinutes} menit</span> : null}</TableCell>
                    <TableCell className="text-right">{priceInput(`add_${a.id}`, addPrice.get(a.id))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </ActionForm>
    </AdminPage>
  );
}
