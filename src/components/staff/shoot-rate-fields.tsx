import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SHOOT_RATES, type ShootRates } from "@/lib/shoot-rate";

/** Tiga isian rate shoot only (30/60/120 menit) untuk form pendaftaran & profil fotografer. */
export function ShootRateFields({ values, inputClassName }: { values?: ShootRates; inputClassName?: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3" data-testid="shoot-rates">
      {SHOOT_RATES.map(({ key, label, placeholder }) => (
        <div key={key} className="space-y-1.5">
          <Label htmlFor={key}>{label} (Rp)</Label>
          <Input id={key} name={key} inputMode="numeric" placeholder={placeholder} className={inputClassName} defaultValue={values?.[key]?.toLocaleString("id-ID") ?? ""} />
        </div>
      ))}
    </div>
  );
}
