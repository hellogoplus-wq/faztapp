// Mata uang: semua transaksi tetap dalam Rupiah. Kota luar negeri menampilkan harga dalam mata uang kota (mis. USD).

export const isForeign = (currency?: string | null) => !!currency && currency !== "IDR";

/** Rupiah yang ditagih untuk harga asing: dibulatkan ke atas ke ribuan. */
export const foreignToIdr = (amount: number, rate: number) => Math.ceil((amount * rate) / 1000) * 1000;

export const formatForeign = (amount: number, currency: string) => `${amount.toLocaleString("en-US")} ${currency}`;

/** Label harga untuk tampilan: "280 USD" (+ "≈ Rp4.620.000") atau "Rp360.000". */
export function priceLabel(p: { amount: number; foreignAmount?: number | null }, currency?: string | null) {
  const rp = `Rp${p.amount.toLocaleString("id-ID")}`;
  if (isForeign(currency) && p.foreignAmount) return { main: formatForeign(p.foreignAmount, currency!), sub: `≈ ${rp}` };
  return { main: rp, sub: null as string | null };
}
