import "server-only";
import { db } from "./db";
import { getSetting } from "./settings";
import { esc, layout, sendEmail } from "./email";
import { fmtDateTime, waLink } from "./util";
import { rupiah } from "./pricing";
import { balanceDueAt, DAY_MS, needsBalanceReminder } from "./balance-pure";
import { isLocale, lp } from "@/i18n/config";

export { balanceDueAt, needsBalanceReminder };

/** Link bayar pelunasan untuk klien (halaman booking, tanpa login, langsung ke bagian bayar). */
export function payLinkFor(b: { code: string; locale: string }) {
  return `${process.env.APP_URL ?? ""}${lp(isLocale(b.locale) ? b.locale : "id", `/b/${b.code}`)}?bayar=1#bayar`;
}

/** Teks WhatsApp follow-up pelunasan (dipakai admin & fotografer). */
export function balanceWaText(
  b: { code: string; locale: string; total: number; paidAmount: number; startAt: Date; client: { name: string }; city: { name: string; timezone: string } },
  days: number,
  from: "admin" | "fotografer",
) {
  const due = Math.max(0, b.total - b.paidAmount);
  const by = balanceDueAt(b.startAt, days);
  const deadline = by.getTime() > Date.now() ? fmtDateTime(by, b.city.timezone) : "sebelum sesi dimulai";
  const link = payLinkFor(b);
  if (b.locale !== "id" && isLocale(b.locale))
    return `Hi ${b.client.name}, ${from === "fotografer" ? "this is your Fazt photographer" : "this is Fazt"} for your session on ${fmtDateTime(b.startAt, b.city.timezone, "en-US")} 📸\n\nBooking: ${b.code}\nRemaining balance: *${rupiah(due)}*\nPlease complete the payment ${by.getTime() > Date.now() ? `by ${fmtDateTime(by, b.city.timezone, "en-US")}` : "before the session starts"}.\n\nPay online (QRIS / Virtual Account / e-wallet), confirmed automatically:\n${link}\n\nSee you soon! 🙏`;
  return `Halo ${b.client.name}, ${from === "fotografer" ? "saya fotografer Fazt" : "dari Fazt"} untuk sesi kamu ${fmtDateTime(b.startAt, b.city.timezone)} 📸\n\nKode: ${b.code}\nSisa pelunasan: *${rupiah(due)}*\nMohon dilunasi paling lambat ${deadline}.\n\nBayar online (QRIS / Virtual Account / e-wallet), otomatis terkonfirmasi:\n${link}\n\nSampai ketemu di sesi! 🙏`;
}

/** Email ke fotografer: minta follow-up pelunasan klien. */
async function mailPhotographerBalance(bookingId: string, days: number) {
  const cfg = await getSetting("email");
  if (!cfg.photographerBalance) return;
  const b = await db.booking.findUnique({ where: { id: bookingId }, include: { photographer: true, client: true, city: true, package: { include: { service: true } } } });
  if (!b?.photographer?.email) return;
  const due = b.total - b.paidAmount;
  const when = fmtDateTime(b.startAt, b.city.timezone);
  const mail = {
    subject: `Follow-up pelunasan: ${b.client.name.split(" ")[0]} · ${when}`,
    title: `Halo ${esc(b.photographer.name.split(" ")[0])}, bantu follow-up pelunasan`,
    lines: [
      `Sesi <b>${esc(b.package.service.name)} · ${esc(b.package.name)}</b>, ${esc(when)} · ${esc(b.location)}.`,
      `Klien <b>${esc(b.client.name)}</b> masih punya sisa <b>${rupiah(due)}</b>. Tagihan & link bayar sudah dikirim otomatis ke email klien.`,
      `Mohon sapa klien lewat WhatsApp (pesan sudah disiapkan di portal) supaya pelunasan masuk paling lambat H-${days}.`,
    ],
    cta: { label: "Follow-up via WhatsApp", url: waLink(b.client.phone, balanceWaText(b, days, "fotografer")) },
    footer: "Status lunas otomatis terlihat di portal fotografer setelah klien membayar.",
  };
  const { html, text } = layout(mail);
  await sendEmail({ to: b.photographer.email, subject: mail.subject, html, text, kind: "photographerBalance" });
}

/**
 * Kirim tagihan pelunasan otomatis untuk sesi yang sudah masuk H-N dan belum lunas.
 * Aman dipanggil berkali-kali (ditandai balanceReminderAt). Booking yang dibuat < N hari sebelum sesi ditagih segera.
 */
export async function runBalanceReminders(now = new Date()) {
  const { balanceDays: days } = await getSetting("payments");
  const candidates = await db.booking.findMany({
    where: { status: "CONFIRMED", balanceReminderAt: null, startAt: { gt: now, lte: new Date(now.getTime() + days * DAY_MS) } },
    select: { id: true, status: true, total: true, paidAmount: true, startAt: true, balanceReminderAt: true },
  });
  const { notifyBooking } = await import("./notify");
  let sent = 0;
  for (const c of candidates) {
    if (!needsBalanceReminder(c, days, now)) continue;
    // Klaim dulu supaya dua proses tidak mengirim dobel.
    const claimed = await db.booking.updateMany({ where: { id: c.id, balanceReminderAt: null }, data: { balanceReminderAt: now } });
    if (!claimed.count) continue;
    const due = c.total - c.paidAmount;
    await db.onlinePayment.updateMany({ where: { bookingId: c.id, status: "PENDING", amount: { not: due } }, data: { status: "EXPIRED" } });
    await notifyBooking("balanceRequest", c.id);
    await mailPhotographerBalance(c.id, days);
    await db.auditLog.create({ data: { action: "payment.request.auto", entity: "Booking", entityId: c.id, data: { due, days } } });
    sent++;
  }
  return { checked: candidates.length, sent };
}

/** Sesi fotografer yang perlu di-follow-up pelunasannya (sudah masuk H-N, belum lunas). */
export async function balanceFollowUps(photographerId: string) {
  const { balanceDays: days } = await getSetting("payments");
  const now = new Date();
  const rows = await db.booking.findMany({
    where: { photographerId, status: "CONFIRMED", startAt: { gt: now, lte: new Date(now.getTime() + days * DAY_MS) } },
    orderBy: { startAt: "asc" },
    include: { client: true, city: true, package: { include: { service: true } } },
  });
  return { days, rows: rows.filter((b) => b.total > b.paidAmount).map((b) => ({ b, due: b.total - b.paidAmount, wa: waLink(b.client.phone, balanceWaText(b, days, "fotografer")) })) };
}
