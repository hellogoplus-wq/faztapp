import "server-only";
import { db } from "./db";
import { getSetting } from "./settings";
import { fmtDateTime, waLink } from "./util";
import { rupiah } from "./pricing";
import { balanceDueAt, balanceNoticeAt, DAY_MS, needsBalanceDueReminder, needsBalanceReminder } from "./balance-pure";
import { isLocale, lp } from "@/i18n/config";

export { balanceDueAt, balanceNoticeAt, needsBalanceReminder };

/** Link bayar pelunasan untuk klien (halaman booking, tanpa login, langsung ke bagian bayar). */
export function payLinkFor(b: { code: string; locale: string }) {
  return `${process.env.APP_URL ?? ""}${lp(isLocale(b.locale) ? b.locale : "id", `/b/${b.code}`)}?bayar=1#bayar`;
}

/** Teks WhatsApp follow-up pelunasan (dikirim admin). */
export function balanceWaText(
  b: {
    code: string; locale: string; total: number; paidAmount: number; startAt: Date;
    client: { name: string }; city: { name: string; timezone: string }; photographer?: { name: string } | null;
  },
  days: number,
) {
  const due = Math.max(0, b.total - b.paidAmount);
  const by = balanceDueAt(b.startAt, days);
  const open = by.getTime() > Date.now();
  const link = payLinkFor(b);
  const pg = b.photographer?.name.split(" ")[0];
  if (b.locale !== "id" && isLocale(b.locale)) {
    const fmt = (d: Date) => fmtDateTime(d, b.city.timezone, "en-US");
    return [
      `Hi ${b.client.name}, this is Fazt ${b.city.name} 📸`,
      `A reminder about your photo session on ${fmt(b.startAt)}.`,
      ``,
      `Booking: ${b.code}`,
      `Total: ${rupiah(b.total)}`,
      `Paid: ${rupiah(b.paidAmount)}`,
      `Remaining balance: *${rupiah(due)}*`,
      open ? `Please complete the payment by ${fmt(by)} (${days} days before the session).` : `Please complete the payment before your session starts.`,
      ...(pg ? [`Photographer: ${pg}, who will reach out once the payment is received.`] : []),
      ``,
      `Pay online (QRIS / Virtual Account / e-wallet), confirmed automatically:`,
      link,
      ``,
      `Thank you 🙏`,
    ].join("\n");
  }
  return [
    `Halo ${b.client.name}, ini Fazt ${b.city.name} 📸`,
    `Mengingatkan sesi foto kamu pada ${fmtDateTime(b.startAt, b.city.timezone)}.`,
    ``,
    `Kode: ${b.code}`,
    `Total: ${rupiah(b.total)}`,
    `Sudah dibayar: ${rupiah(b.paidAmount)}`,
    `Sisa pelunasan: *${rupiah(due)}*`,
    open ? `Mohon dilunasi paling lambat ${fmtDateTime(by, b.city.timezone)} (H-${days} sebelum sesi).` : `Mohon dilunasi sebelum sesi dimulai.`,
    ...(pg ? [`Fotografer: ${pg}, akan follow-up setelah pelunasan diterima.`] : []),
    ``,
    `Bayar online (QRIS / Virtual Account / e-wallet), otomatis terkonfirmasi:`,
    link,
    ``,
    `Terima kasih 🙏`,
  ].join("\n");
}

/**
 * Kirim tagihan pelunasan otomatis untuk sesi yang sudah masuk H-N dan belum lunas.
 * Aman dipanggil berkali-kali (ditandai balanceReminderAt). Booking yang dibuat < N hari sebelum sesi ditagih segera.
 */
export async function runBalanceReminders(now = new Date()) {
  const { balanceDays: days, balanceNoticeDays: notice } = await getSetting("payments");
  const candidates = await db.booking.findMany({
    where: { status: "CONFIRMED", balanceReminderAt: null, startAt: { gt: now, lte: new Date(now.getTime() + (days + notice) * DAY_MS) } },
    select: { id: true, status: true, total: true, paidAmount: true, startAt: true, balanceReminderAt: true },
  });
  const { notifyBooking } = await import("./notify");
  let sent = 0;
  for (const c of candidates) {
    if (!needsBalanceReminder(c, days, now, notice)) continue;
    // Klaim dulu supaya dua proses tidak mengirim dobel.
    const claimed = await db.booking.updateMany({ where: { id: c.id, balanceReminderAt: null }, data: { balanceReminderAt: now } });
    if (!claimed.count) continue;
    const due = c.total - c.paidAmount;
    await db.onlinePayment.updateMany({ where: { bookingId: c.id, status: "PENDING", amount: { not: due } }, data: { status: "EXPIRED" } });
    await notifyBooking("balanceRequest", c.id);
    await db.auditLog.create({ data: { action: "payment.request.auto", entity: "Booking", entityId: c.id, data: { due, days } } });
    sent++;
  }

  // Pengingat kedua tepat di tanggal & jam tenggat.
  const dueCandidates = await db.booking.findMany({
    where: { status: "CONFIRMED", balanceReminderAt: { not: null }, balanceDueReminderAt: null, startAt: { gt: now, lte: new Date(now.getTime() + days * DAY_MS) } },
    select: { id: true, status: true, total: true, paidAmount: true, startAt: true, balanceReminderAt: true, balanceDueReminderAt: true },
  });
  let dueSent = 0;
  for (const c of dueCandidates) {
    if (!needsBalanceDueReminder(c, days, now)) continue;
    const claimed = await db.booking.updateMany({ where: { id: c.id, balanceDueReminderAt: null }, data: { balanceDueReminderAt: now } });
    if (!claimed.count) continue;
    const due = c.total - c.paidAmount;
    await db.onlinePayment.updateMany({ where: { bookingId: c.id, status: "PENDING", amount: { not: due } }, data: { status: "EXPIRED" } });
    await notifyBooking("balanceDue", c.id);
    await db.auditLog.create({ data: { action: "payment.request.due", entity: "Booking", entityId: c.id, data: { due, days } } });
    dueSent++;
  }
  return { checked: candidates.length, sent, dueSent };
}

/** Booking yang perlu di-follow-up pelunasannya oleh admin (sudah masuk H-N, belum lunas), sesuai cakupan kota admin. */
export async function balanceFollowUps(scope: { cityId?: { in: string[] } }) {
  const { balanceDays: days, balanceNoticeDays: notice } = await getSetting("payments");
  const now = new Date();
  const rows = await db.booking.findMany({
    where: { ...scope, status: "CONFIRMED", startAt: { gt: now, lte: new Date(now.getTime() + (days + notice) * DAY_MS) } },
    orderBy: { startAt: "asc" },
    include: { client: true, city: true, photographer: true, package: { include: { service: true } } },
  });
  return {
    days,
    rows: rows
      .filter((b) => b.total > b.paidAmount)
      .map((b) => ({ b, due: b.total - b.paidAmount, late: balanceDueAt(b.startAt, days).getTime() <= now.getTime(), wa: waLink(b.client.phone, balanceWaText(b, days)) })),
  };
}
