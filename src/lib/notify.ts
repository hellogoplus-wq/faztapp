import "server-only";
import { db } from "./db";
import { esc, layout, sendEmail } from "./email";
import { getSetting } from "./settings";
import { rupiah } from "./pricing";
import { fmtDateTime } from "./util";

export type NotifyKind = "bookingCreated" | "paymentReceived" | "proofRejected" | "rescheduleApproved" | "rescheduleRejected" | "galleryReady" | "cancelled" | "referralReward" | "photographerAsk";

export const NOTIFY_LABEL: Record<NotifyKind, string> = {
  bookingCreated: "Booking dibuat (invoice & instruksi DP)",
  paymentReceived: "Pembayaran diterima",
  proofRejected: "Bukti bayar ditolak",
  rescheduleApproved: "Reschedule disetujui",
  rescheduleRejected: "Reschedule ditolak",
  galleryReady: "Galeri terbit (link + ajakan review)",
  cancelled: "Booking dibatalkan",
  referralReward: "Kredit ajak teman masuk",
  photographerAsk: "Ke fotografer: sesi baru (terima/tolak) & sesi dibatalkan",
};

/** Kirim notifikasi email ke klien pemilik booking. Aman dipanggil di mana saja (tidak melempar error). */
export async function notifyBooking(kind: NotifyKind, bookingId: string, extra: { note?: string; amount?: number } = {}) {
  try {
    const cfg = await getSetting("email");
    if (!cfg[kind]) return;
    const b = await db.booking.findUnique({ where: { id: bookingId }, include: { client: true, city: true, package: { include: { service: true } }, gallery: true } });
    if (!b?.client.email) return;
    const app = process.env.APP_URL ?? "";
    const link = `${app}/b/${b.code}`;
    const when = fmtDateTime(b.startAt, b.city.timezone);
    const name = esc(b.client.name.split(" ")[0]);
    const what = `${esc(b.package.service.name)} · ${esc(b.package.name)}`;
    let mail: { subject: string; title: string; lines: string[]; cta?: { label: string; url: string } };
    switch (kind) {
      case "bookingCreated":
        mail = {
          subject: `Booking ${b.code} diterima · bayar DP ${rupiah(Math.max(0, b.depositAmount - b.paidAmount))}`,
          title: `Halo ${name}, booking kamu sudah masuk!`,
          lines: [
            `<b>${what}</b><br>${esc(when)} · Fazt ${esc(b.city.name)}<br>${esc(b.location)}`,
            `Total <b>${rupiah(b.total)}</b>. Kunci jadwal dengan DP <b>${rupiah(b.depositAmount)}</b>.`,
            ...(b.city.paymentInstructions ? [esc(b.city.paymentInstructions)] : []),
            "Setelah transfer, upload bukti bayar di halaman booking.",
          ],
          cta: { label: "Lihat booking & upload bukti", url: link },
        };
        break;
      case "paymentReceived":
        mail = {
          subject: `Pembayaran ${rupiah(extra.amount ?? 0)} diterima · ${b.code}`,
          title: "Pembayaran diterima, terima kasih!",
          lines: [
            `Pembayaran <b>${rupiah(extra.amount ?? 0)}</b> untuk ${what} (${esc(when)}) sudah kami terima.`,
            b.total - b.paidAmount > 0 ? `Sisa pelunasan: <b>${rupiah(b.total - b.paidAmount)}</b>.` : "Booking kamu sudah <b>lunas</b>.",
            b.status === "CONFIRMED" ? "Jadwal kamu terkunci. QR check-in muncul di halaman booking 2 jam sebelum sesi." : "",
          ].filter(Boolean),
          cta: { label: "Buka halaman booking", url: link },
        };
        break;
      case "proofRejected":
        mail = {
          subject: `Bukti bayar perlu dicek ulang · ${b.code}`,
          title: "Bukti bayar belum bisa kami konfirmasi",
          lines: [`Alasan: <b>${esc(extra.note ?? "-")}</b>`, "Silakan upload ulang bukti yang benar atau hubungi admin via WhatsApp."],
          cta: { label: "Upload ulang bukti bayar", url: link },
        };
        break;
      case "rescheduleApproved":
        mail = { subject: `Jadwal baru dikonfirmasi · ${b.code}`, title: "Reschedule disetujui", lines: [`Jadwal baru sesi kamu: <b>${esc(when)}</b>.`, "Sampai jumpa di sesi foto!"], cta: { label: "Tambah ke kalender", url: link } };
        break;
      case "rescheduleRejected":
        mail = { subject: `Reschedule belum bisa disetujui · ${b.code}`, title: "Reschedule tidak disetujui", lines: [`Alasan: <b>${esc(extra.note ?? "-")}</b>`, `Jadwal tetap: <b>${esc(when)}</b>. Kamu bisa ajukan jadwal lain dari halaman booking.`], cta: { label: "Buka booking", url: link } };
        break;
      case "galleryReady":
        mail = {
          subject: `Foto kamu sudah jadi! ⚡ ${b.package.service.name}`,
          title: `${name}, galeri kamu sudah siap`,
          lines: ["Semua foto sudah di-tone Fazt style. Love, pilih, komentar, dan download satu per satu atau sekaligus.", "Suka hasilnya? Kirim review ke tim kami, ada kupon terima kasih untuk sesi berikutnya 💙"],
          cta: { label: "Buka galeri", url: b.gallery ? `${app}/g/${b.gallery.token}` : `${app}/akun?tab=galeri` },
        };
        break;
      case "cancelled":
        mail = { subject: `Booking ${b.code} dibatalkan`, title: "Booking dibatalkan", lines: [`Booking ${what} (${esc(when)}) sudah dibatalkan.`, "DP yang sudah dibayar tidak dapat dikembalikan. Semoga bisa foto bareng Fazt lain waktu!"] };
        break;
      default:
        return;
    }
    const { html, text } = layout(mail);
    await sendEmail({ to: b.client.email, subject: mail.subject, html, text, kind });
  } catch (e) {
    console.error("[notify]", kind, (e as Error).message);
  }
}

/** Email ke pengajak saat kredit ajak teman masuk. */
export async function notifyReferralReward(clientId: string, couponCode: string, amount: number) {
  try {
    const cfg = await getSetting("email");
    if (!cfg.referralReward) return;
    const c = await db.client.findUnique({ where: { id: clientId } });
    if (!c?.email) return;
    const { html, text } = layout({
      title: `Kredit ${rupiah(amount)} untuk kamu!`,
      lines: [`Teman kamu baru saja booking Fazt pakai kode kamu. Ini kredit <b>${rupiah(amount)}</b> untuk sesi berikutnya:`, `<span style="font-family:monospace;font-size:20px;font-weight:700;color:#0200A9">${esc(couponCode)}</span>`],
      cta: { label: "Lihat kupon saya", url: `${process.env.APP_URL ?? ""}/akun?tab=kupon` },
    });
    await sendEmail({ to: c.email, subject: `Kredit ajak teman ${rupiah(amount)} masuk 🎉`, html, text, kind: "referralReward" });
  } catch (e) {
    console.error("[notify] referral", (e as Error).message);
  }
}
