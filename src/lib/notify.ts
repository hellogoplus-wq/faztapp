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
    const b = await db.booking.findUnique({ where: { id: bookingId }, include: { client: true, city: true, package: { include: { service: true } }, gallery: true } });
    if (!b) return;
    // Catat alasan email tidak dikirim supaya terlihat di log email panel.
    const skip = (why: string) =>
      db.emailLog.create({ data: { to: b.client.email ?? `(tanpa email) ${b.client.name}`, subject: `${kind} · ${b.code}`, kind, status: "SKIPPED", error: why } }).catch(() => {});
    if (!cfg[kind]) return skip("Notifikasi ini dimatikan di Admin → Email");
    if (!b.client.email) return skip("Klien tidak punya email");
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
            "Bayar online (QRIS / Virtual Account / e-wallet) di halaman booking agar langsung terkonfirmasi, atau transfer lalu upload bukti bayar.",
            `<a href="${app}/api/b/${b.code}/invoice">Download invoice (PDF)</a>`,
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
            `<a href="${app}/api/b/${b.code}/invoice">Download invoice (PDF)</a>`,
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

// ───────── Email ke tim ─────────

/** Penerima email tim: daftar di pengaturan, atau semua Owner aktif. */
export async function teamRecipients(): Promise<string[]> {
  const cfg = await getSetting("team");
  const list = cfg.recipients
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  if (list.length) return [...new Set(list)];
  const owners = await db.user.findMany({ where: { active: true, roles: { some: { role: { key: "owner" }, cityId: null } } }, select: { email: true } });
  return owners.map((o) => o.email);
}

async function mailTeam(kind: string, subject: string, mail: Parameters<typeof layout>[0]) {
  const to = await teamRecipients();
  const { html, text } = layout(mail);
  for (const addr of to) await sendEmail({ to: addr, subject, html, text, kind });
}

/** Email ke tim saat ada booking baru dari website. */
export async function notifyTeamNewBooking(bookingId: string) {
  try {
    if (!(await getSetting("team")).newBooking) return;
    const b = await db.booking.findUnique({
      where: { id: bookingId },
      include: { client: true, city: true, package: { include: { service: true } }, photographer: true, items: true },
    });
    if (!b) return;
    const app = process.env.APP_URL ?? "";
    const { waLink } = await import("./util");
    const when = fmtDateTime(b.startAt, b.city.timezone);
    const addOns = b.items.filter((i) => i.kind === "ADDON").map((i) => `${esc(i.name)}${i.qty > 1 ? ` ×${i.qty}` : ""}`);
    await mailTeam("teamNewBooking", `🆕 Booking baru ${b.code} · ${b.city.name} · ${when}`, {
      title: `Booking baru dari ${esc(b.client.name)}`,
      lines: [
        `<b>${esc(b.package.service.name)} · ${esc(b.package.name)}</b><br>${esc(when)} · ${esc(b.city.name)}<br>${esc(b.location)}`,
        ...(addOns.length ? [`Add-on: ${addOns.join(", ")}`] : []),
        `Total <b>${rupiah(b.total)}</b> · DP ${rupiah(b.depositAmount)} (menunggu pembayaran)`,
        `Klien: <b>${esc(b.client.name)}</b> · ${esc(b.client.phone)}${b.client.email ? ` · ${esc(b.client.email)}` : ""}`,
        `Fotografer: ${b.photographer ? esc(b.photographer.name) : "<b>belum ada</b>, tugaskan manual"}`,
        `<a href="${waLink(b.client.phone, `Halo ${b.client.name.split(" ")[0]}, terima kasih sudah booking Fazt Photo (${b.code}).`)}">Chat klien via WhatsApp</a>`,
      ],
      cta: { label: "Buka booking di panel", url: `${app}/admin/bookings/${b.id}` },
    });
  } catch (e) {
    console.error("[notify] team booking", (e as Error).message);
  }
}

// ───────── Pendaftaran fotografer ─────────

export async function notifyTeamApplication(appId: string) {
  try {
    if (!(await getSetting("team")).newApplication) return;
    const a = await db.photographerApplication.findUnique({ where: { id: appId }, include: { city: true } });
    if (!a) return;
    const app = process.env.APP_URL ?? "";
    await mailTeam("teamNewApplication", `📸 Pendaftar fotografer baru: ${a.name} (${a.city?.name ?? a.cityOther ?? "-"})`, {
      title: `${esc(a.name)} ingin jadi fotografer Fazt`,
      lines: [
        `Kota: <b>${esc(a.city?.name ?? a.cityOther ?? "-")}</b> · WA ${esc(a.phone)} · ${esc(a.email)}`,
        ...(a.instagram ? [`Instagram: ${esc(a.instagram)}`] : []),
        ...(a.portfolioUrl ? [`Portfolio: <a href="${esc(a.portfolioUrl)}">${esc(a.portfolioUrl)}</a>`] : []),
        `Gear: ${esc(a.gear)}`,
        `Pengalaman: ${esc(a.experience)}`,
      ],
      cta: { label: "Proses di panel (chat WA / jadwalkan Zoom)", url: `${app}/admin/pelamar` },
    });
  } catch (e) {
    console.error("[notify] team application", (e as Error).message);
  }
}

export type ApplicantMail = "received" | "interview" | "approved" | "rejected";

/** Email ke pendaftar fotografer. */
export async function notifyApplicant(appId: string, kind: ApplicantMail) {
  try {
    const a = await db.photographerApplication.findUnique({ where: { id: appId }, include: { city: true } });
    if (!a) return;
    const app = process.env.APP_URL ?? "";
    const name = esc(a.name.split(" ")[0]);
    const tz = a.city?.timezone ?? "Asia/Makassar";
    let subject: string;
    let mail: Parameters<typeof layout>[0];
    if (kind === "received") {
      subject = "Pendaftaran fotografer Fazt diterima";
      mail = {
        title: `Terima kasih, ${name}!`,
        lines: ["Pendaftaran kamu sebagai fotografer Fazt sudah kami terima.", "Tim kami akan menghubungi kamu lewat WhatsApp untuk kenalan singkat, lalu menjadwalkan interview online (Zoom)."],
      };
    } else if (kind === "interview") {
      if (!a.interviewAt) return;
      const when = fmtDateTime(a.interviewAt, tz);
      const { googleCalendarUrl } = await import("./ics");
      const cal = googleCalendarUrl({
        uid: `interview-${a.id}`,
        title: "Interview fotografer Fazt Photo",
        start: a.interviewAt,
        end: new Date(a.interviewAt.getTime() + 30 * 60_000),
        location: a.meetingUrl ?? "Online",
        description: a.meetingUrl ? `Link meeting: ${a.meetingUrl}` : undefined,
      });
      subject = `Jadwal interview Fazt: ${when}`;
      mail = {
        title: `${name}, yuk ngobrol online!`,
        lines: [
          `Interview fotografer Fazt dijadwalkan <b>${esc(when)}</b> (±30 menit).`,
          a.meetingUrl ? `Link meeting: <a href="${esc(a.meetingUrl)}">${esc(a.meetingUrl)}</a>` : "Link meeting akan dikirim lewat WhatsApp.",
          "Siapkan 10–20 foto terbaik kamu untuk dibahas bareng.",
          `<a href="${cal}">Tambahkan ke Google Calendar</a>`,
        ],
        ...(a.meetingUrl ? { cta: { label: "Gabung meeting", url: a.meetingUrl } } : {}),
      };
    } else if (kind === "approved") {
      subject = "Selamat bergabung di Fazt Photo! 🎉";
      mail = {
        title: `Selamat, ${name}! Kamu resmi jadi fotografer Fazt`,
        lines: [
          `Akun portal fotografer sudah dibuat dengan email <b>${esc(a.email)}</b>.`,
          "Langkah pertama: buat password lewat <b>Lupa password</b> (kode OTP dikirim ke email ini), lalu setujui Syarat & Ketentuan Mitra dan lengkapi profil, gear, serta rekening pencairan.",
          `Baca S&K Mitra: <a href="${app}/syarat-fotografer">${app}/syarat-fotografer</a>`,
          "Di portal kamu bisa atur jadwal sendiri, terima/tolak sesi, upload foto, dan menarik pendapatan kapan saja.",
        ],
        cta: { label: "Buat password & masuk portal", url: `${app}/admin/lupa-password` },
      };
    } else {
      subject = "Kabar pendaftaran fotografer Fazt";
      mail = {
        title: `Terima kasih, ${name}`,
        lines: ["Terima kasih sudah mendaftar dan meluangkan waktu. Untuk saat ini kami belum bisa melanjutkan pendaftaran kamu.", "Kami simpan data kamu dan akan menghubungi lagi jika ada kebutuhan fotografer di kotamu. Terus berkarya!"],
      };
    }
    const { html, text } = layout(mail);
    await sendEmail({ to: a.email, subject, html, text, kind: `applicant_${kind}` });
  } catch (e) {
    console.error("[notify] applicant", kind, (e as Error).message);
  }
}
