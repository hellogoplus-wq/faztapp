import "server-only";
import { db } from "./db";
import { PdfPage, hex } from "./pdf";
import { percentFromBp, rupiah } from "./pricing";
import { fmtDate, fmtDateTime } from "./util";

const BRAND = hex("#0200A9");
const MUTED = hex("#6b6b6b");

export function invoiceStatus(b: { status: string; total: number; paidAmount: number; depositAmount: number }) {
  if (b.status === "CANCELLED") return { label: "DIBATALKAN", color: hex("#b42318") };
  if (b.paidAmount >= b.total) return { label: "LUNAS", color: hex("#067647") };
  if (b.paidAmount >= b.depositAmount && b.paidAmount > 0) return { label: "DP DIBAYAR", color: hex("#b54708") };
  return { label: "BELUM DIBAYAR", color: hex("#b42318") };
}

/** PDF invoice booking (A4, brand Fazt). */
export async function invoicePdf(code: string) {
  const b = await db.booking.findUnique({
    where: { code },
    include: { client: true, city: true, items: true, coupon: true, package: { include: { service: true } }, payments: { orderBy: { paidAt: "asc" } } },
  });
  if (!b) return null;
  const tz = b.city.timezone;
  const app = (process.env.APP_URL ?? "https://fazt.photo").replace(/\/+$/, "");
  const p = new PdfPage();
  const L = 48, R = p.width - 48;

  // Kop
  p.rect(0, 0, p.width, 96, BRAND);
  p.text("FAZT PHOTO", L, 46, { size: 22, bold: true, color: [1, 1, 1] });
  p.text("Foto Sekarang, Besok Jadi!", L, 66, { size: 10, color: [0.85, 0.85, 1] });
  p.text("INVOICE", R, 46, { size: 22, bold: true, color: [1, 1, 1], align: "right" });
  p.text(`No. INV-${b.code.replace(/^FZ-/, "")}`, R, 66, { size: 10, color: [0.85, 0.85, 1], align: "right" });

  // Info
  let y = 130;
  const st = invoiceStatus(b);
  p.text("Ditagihkan kepada", L, y, { size: 9, color: MUTED });
  p.text("Detail invoice", 330, y, { size: 9, color: MUTED });
  y += 16;
  p.text(b.client.name, L, y, { size: 12, bold: true });
  p.text("Tanggal", 330, y, { size: 10, color: MUTED });
  p.text(fmtDate(b.createdAt, tz), R, y, { size: 10, align: "right" });
  y += 15;
  p.text(b.client.phone, L, y, { size: 10 });
  p.text("Kode booking", 330, y, { size: 10, color: MUTED });
  p.text(b.code, R, y, { size: 10, bold: true, align: "right" });
  y += 15;
  if (b.client.email) p.text(b.client.email, L, y, { size: 10 });
  p.text("Status", 330, y, { size: 10, color: MUTED });
  p.text(st.label, R, y, { size: 10, bold: true, color: st.color, align: "right" });

  // Sesi
  y += 30;
  p.rect(L, y - 14, R - L, 70, hex("#f4f3f0"));
  p.text("Sesi foto", L + 12, y + 2, { size: 9, color: MUTED });
  p.text(`${b.package.service.name} - ${b.package.name}`, L + 12, y + 18, { size: 11, bold: true });
  p.text(`${fmtDateTime(b.startAt, tz)} - Fazt ${b.city.name}`, L + 12, y + 33, { size: 10 });
  p.wrap(`Lokasi: ${b.location}`, L + 12, y + 46, R - L - 24, { size: 9, color: MUTED, lineGap: 1.2 });

  // Item
  y += 80;
  p.text("Deskripsi", L, y, { size: 9, bold: true, color: MUTED });
  p.text("Qty", 360, y, { size: 9, bold: true, color: MUTED, align: "right" });
  p.text("Harga", 440, y, { size: 9, bold: true, color: MUTED, align: "right" });
  p.text("Jumlah", R, y, { size: 9, bold: true, color: MUTED, align: "right" });
  y += 8;
  p.line(L, y, R, y, [0.7, 0.7, 0.7]);
  for (const i of b.items) {
    y += 18;
    p.text(i.name.length > 52 ? `${i.name.slice(0, 50)}...` : i.name, L, y, { size: 10 });
    p.text(String(i.qty), 360, y, { size: 10, align: "right" });
    p.text(rupiah(i.unitPrice), 440, y, { size: 10, align: "right" });
    p.text(rupiah(i.amount), R, y, { size: 10, align: "right" });
    y += 8;
    p.line(L, y, R, y);
  }
  const row = (label: string, value: string, o: { bold?: boolean; color?: [number, number, number]; size?: number } = {}) => {
    y += 18;
    p.text(label, 360, y, { size: o.size ?? 10, bold: o.bold, color: o.color ?? MUTED });
    p.text(value, R, y, { size: o.size ?? 10, bold: o.bold, color: o.color, align: "right" });
  };
  y += 4;
  row("Subtotal", rupiah(b.subtotal));
  if (b.discountAmount > 0) row(`Diskon${b.coupon ? ` (${b.coupon.code})` : b.referralCode ? ` (kode teman)` : ""}`, `-${rupiah(b.discountAmount)}`, { color: hex("#067647") });
  if (b.taxName && b.taxAmount > 0) row(`${b.taxName} ${percentFromBp(b.taxRateBp)}${b.taxInclusive ? " (termasuk)" : ""}`, rupiah(b.taxAmount));
  y += 6;
  p.line(360, y, R, y, [0.7, 0.7, 0.7]);
  row("Total", rupiah(b.total), { bold: true, color: [0.1, 0.1, 0.1], size: 12 });
  row("Sudah dibayar", rupiah(b.paidAmount));
  const due = Math.max(0, b.total - b.paidAmount);
  row("Sisa tagihan", rupiah(b.status === "CANCELLED" ? 0 : due), { bold: true, color: due > 0 && b.status !== "CANCELLED" ? hex("#b42318") : hex("#067647") });

  if (b.city.currency !== "IDR") {
    y += 22;
    y = p.wrap(`Harga ${b.city.name} ditetapkan dalam ${b.city.currency} dan ditagih dalam Rupiah sesuai kurs saat booking.${b.city.serviceNote ? ` ${b.city.serviceNote}` : ""}`, L, y, R - L, { size: 8.5, color: MUTED });
  }

  // Riwayat pembayaran
  if (b.payments.length) {
    y += 30;
    p.text("Riwayat pembayaran", L, y, { size: 11, bold: true });
    y += 6;
    for (const pay of b.payments) {
      y += 16;
      p.text(fmtDateTime(pay.paidAt, tz), L, y, { size: 9, color: MUTED });
      p.text(`${pay.kind} - ${pay.method}`, 200, y, { size: 9 });
      p.text(rupiah(pay.amount), R, y, { size: 9, align: "right" });
    }
  }

  // Cara bayar
  if (due > 0 && b.status !== "CANCELLED") {
    y += 30;
    p.text("Cara pembayaran", L, y, { size: 11, bold: true });
    y += 16;
    y = p.wrap(`Bayar online (QRIS, Virtual Account, e-wallet) atau upload bukti transfer di: ${app}/b/${b.code}`, L, y, R - L, { size: 9 });
    if (b.city.paymentInstructions) y = p.wrap(b.city.paymentInstructions, L, y + 2, R - L, { size: 9, color: MUTED });
  }

  // Kaki
  p.line(L, p.height - 70, R, p.height - 70);
  p.text("Terima kasih sudah memilih Fazt Photo. Galeri foto siap besok.", L, p.height - 52, { size: 9, color: MUTED });
  p.text(app.replace(/^https?:\/\//, ""), R, p.height - 52, { size: 9, bold: true, color: BRAND, align: "right" });
  p.text("Invoice ini dibuat otomatis dan sah tanpa tanda tangan.", L, p.height - 38, { size: 8, color: MUTED });
  return { buffer: p.toBuffer({ title: `Invoice ${b.code}` }), filename: `Invoice-${b.code}.pdf` };
}
