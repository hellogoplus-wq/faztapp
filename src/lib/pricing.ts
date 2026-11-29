// Perhitungan harga, pajak, dan DP. Semua angka dalam Rupiah (integer).

export type TaxConfig = {
  enabled: boolean;
  name: string;
  rateBp: number; // basis poin: 1100 = 11%
  inclusive: boolean; // true = harga yang tampil sudah termasuk pajak
};

export type Quote = {
  subtotal: number; // jumlah harga item seperti yang tampil di pricelist
  dpp: number; // dasar pengenaan pajak
  taxAmount: number;
  total: number; // yang dibayar klien
  depositAmount: number;
  taxName: string | null;
  taxRateBp: number;
  taxInclusive: boolean;
};

export function quote(itemAmounts: number[], tax: TaxConfig, depositPercent: number): Quote {
  for (const a of itemAmounts) {
    if (!Number.isInteger(a) || a < 0) throw new Error(`Harga tidak valid: ${a}`);
  }
  if (depositPercent < 0 || depositPercent > 100) throw new Error("Persen DP harus 0–100");
  const subtotal = itemAmounts.reduce((s, a) => s + a, 0);

  let dpp = subtotal;
  let taxAmount = 0;
  let total = subtotal;
  const taxOn = tax.enabled && tax.rateBp > 0;

  if (taxOn && tax.inclusive) {
    dpp = Math.round((subtotal * 10000) / (10000 + tax.rateBp));
    taxAmount = subtotal - dpp;
    total = subtotal;
  } else if (taxOn) {
    taxAmount = Math.round((subtotal * tax.rateBp) / 10000);
    total = subtotal + taxAmount;
  }

  // DP dibulatkan ke atas ke ribuan terdekat, tidak melebihi total.
  const rawDeposit = (total * depositPercent) / 100;
  const depositAmount = Math.min(total, Math.ceil(rawDeposit / 1000) * 1000);

  return {
    subtotal,
    dpp,
    taxAmount,
    total,
    depositAmount,
    taxName: taxOn ? tax.name : null,
    taxRateBp: taxOn ? tax.rateBp : 0,
    taxInclusive: tax.inclusive,
  };
}

export function rupiah(n: number): string {
  const sign = n < 0 ? "-" : "";
  return `${sign}Rp${Math.abs(n).toLocaleString("id-ID")}`;
}

export function percentFromBp(bp: number): string {
  return `${(bp / 100).toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
}
