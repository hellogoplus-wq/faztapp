import "server-only";
import { db } from "./db";
import { esc, layout, sendEmail } from "./email";
import { getSetting } from "./settings";
import { rupiah } from "./pricing";
import { shootRatesText } from "./shoot-rate";
import { fmtDateTime } from "./util";
import { translator } from "@/i18n/server";
import { isLocale, LOCALE_META, type Locale } from "@/i18n/config";
import { tr } from "@/i18n/content";
import { cityName, packageName } from "@/i18n/places";

export type NotifyKind = "bookingCreated" | "paymentReceived" | "proofRejected" | "rescheduleApproved" | "rescheduleRejected" | "galleryReady" | "cancelled" | "referralReward" | "photographerAsk" | "balanceRequest" | "balanceDue";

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
  balanceRequest: "Tagihan pelunasan ke klien (otomatis sebelum tenggat + manual dari detail booking)",
  balanceDue: "Pengingat ke klien tepat di tanggal & jam tenggat pelunasan (jika belum lunas)",
};

/** Kirim notifikasi email ke klien pemilik booking. Aman dipanggil di mana saja (tidak melempar error). */
export async function notifyBooking(kind: NotifyKind, bookingId: string, extra: { note?: string; amount?: number; updated?: boolean } = {}) {
  try {
    const cfg = await getSetting("email");
    const b = await db.booking.findUnique({ where: { id: bookingId }, include: { client: true, city: true, package: { include: { service: true } }, gallery: true } });
    if (!b) return;
    // Catat alasan email tidak dikirim supaya terlihat di log email panel.
    const skip = (why: string) =>
      db.emailLog.create({ data: { to: b.client.email ?? `(tanpa email) ${b.client.name}`, subject: `${kind} · ${b.code}`, kind, status: "SKIPPED", error: why } }).catch(() => {});
    if (!cfg[kind]) return skip("Notifikasi ini dimatikan di Admin → Email");
    if (!b.client.email) return skip("Klien tidak punya email");
    const locale: Locale = isLocale(b.locale) ? b.locale : isLocale(b.client.locale) ? b.client.locale : "id";
    const { t, lp: L } = translator(locale);
    const app = process.env.APP_URL ?? "";
    const link = `${app}${L(`/b/${b.code}`)}`;
    const invoice = `<a href="${app}/api/b/${b.code}/invoice">${t("mail.invoice")}</a>`;
    const when = fmtDateTime(b.startAt, b.city.timezone, LOCALE_META[locale].intl);
    const name = esc(b.client.name.split(" ")[0]);
    const service = tr(b.package.service, locale, "name");
    const what = `${esc(service)} · ${esc(packageName(locale, b.package.name))}`;
    const reason = t("mail.reason", { r: esc(extra.note ?? "-") });
    let mail: { subject: string; title: string; lines: string[]; cta?: { label: string; url: string }; footer?: string };
    switch (kind) {
      case "bookingCreated":
        mail = {
          subject: t("mail.createdSubject", { code: b.code, amount: rupiah(Math.max(0, b.depositAmount - b.paidAmount)) }),
          title: t("mail.createdTitle", { name }),
          lines: [
            ...(extra.updated ? [t("mail.invUpdated")] : []),
            ...(extra.updated && extra.note ? [t("mail.balExtra", { note: esc(extra.note) })] : []),
            `<b>${what}</b><br>${esc(when)} · Fazt ${esc(cityName(locale, b.city.name))}<br>${esc(b.location)}`,
            t("mail.createdTotal", { total: rupiah(b.total), dp: rupiah(b.depositAmount) }),
            ...(b.city.paymentInstructions && locale === "id" ? [esc(b.city.paymentInstructions)] : []),
            t("mail.createdPay"),
            invoice,
          ],
          cta: { label: t("mail.createdCta"), url: link },
        };
        break;
      case "paymentReceived":
        mail = {
          subject: t("mail.paidSubject", { amount: rupiah(extra.amount ?? 0), code: b.code }),
          title: t("mail.paidTitle"),
          lines: [
            t("mail.paidLine", { amount: rupiah(extra.amount ?? 0), what, when: esc(when) }),
            b.total - b.paidAmount > 0 ? t("mail.paidRest", { amount: rupiah(b.total - b.paidAmount) }) : t("mail.paidFull"),
            b.status === "CONFIRMED" ? t("mail.paidLocked") : "",
            invoice,
          ].filter(Boolean),
          cta: { label: t("mail.openBooking"), url: link },
        };
        break;
      case "proofRejected":
        mail = { subject: t("mail.proofSubject", { code: b.code }), title: t("mail.proofTitle"), lines: [reason, t("mail.proofLine")], cta: { label: t("mail.proofCta"), url: link } };
        break;
      case "rescheduleApproved":
        mail = { subject: t("mail.rsOkSubject", { code: b.code }), title: t("mail.rsOkTitle"), lines: [t("mail.rsOkLine", { when: esc(when) }), t("mail.seeYou")], cta: { label: t("mail.addCal"), url: link } };
        break;
      case "rescheduleRejected":
        mail = { subject: t("mail.rsNoSubject", { code: b.code }), title: t("mail.rsNoTitle"), lines: [reason, t("mail.rsNoLine", { when: esc(when) })], cta: { label: t("mail.openBooking"), url: link } };
        break;
      case "galleryReady":
        mail = {
          subject: t("mail.galSubject", { service }),
          title: t("mail.galTitle", { name }),
          lines: [t("mail.galLine1"), t("mail.galLine2")],
          cta: { label: t("mail.galCta"), url: b.gallery ? `${app}${L(`/g/${b.gallery.token}`)}` : `${app}${L("/akun")}?tab=galeri` },
        };
        break;
      case "balanceRequest": {
        const due = Math.max(0, b.total - b.paidAmount);
        // Sudah pernah dikirimi tagihan untuk booking ini → tegaskan yang berlaku tagihan terbaru.
        const before = await db.emailLog.count({ where: { to: b.client.email ?? "",  kind: { in: ["balanceRequest", "balanceDue"] }, status: "SENT", subject: { contains: b.code } } });
        const { balanceDays } = await getSetting("payments");
        const by = new Date(b.startAt.getTime() - balanceDays * 86_400_000);
        mail = {
          subject: t("mail.balSubject", { amount: rupiah(due), code: b.code }),
          title: t("mail.balTitle", { name }),
          lines: [
            ...(before > 0 || extra.updated ? [t("mail.balLatest")] : []),
            t("mail.balLine", { what, when: esc(when) }),
            t("mail.balAmount", { total: rupiah(b.total), paid: rupiah(b.paidAmount), due: rupiah(due) }),
            ...(extra.note ? [t("mail.balExtra", { note: esc(extra.note) })] : []),
            by.getTime() > Date.now() ? t("mail.balBy", { date: esc(fmtDateTime(by, b.city.timezone, LOCALE_META[locale].intl)) }) : t("mail.balBySession"),
            t(b.startAt.getTime() > Date.now() ? "mail.balHow" : "mail.balHowShot"),
            invoice,
          ],
          cta: { label: t("mail.balCta"), url: `${link}?bayar=1#bayar` },
        };
        break;
      }
      case "balanceDue": {
        const due = Math.max(0, b.total - b.paidAmount);
        const { balanceDays } = await getSetting("payments");
        const by = new Date(b.startAt.getTime() - balanceDays * 86_400_000);
        mail = {
          subject: t("mail.dueSubject", { amount: rupiah(due), code: b.code }),
          title: t("mail.dueTitle", { name }),
          lines: [
            t("mail.dueNow", { date: esc(fmtDateTime(by, b.city.timezone, LOCALE_META[locale].intl)) }),
            t("mail.balLine", { what, when: esc(when) }),
            t("mail.balAmount", { total: rupiah(b.total), paid: rupiah(b.paidAmount), due: rupiah(due) }),
            t("mail.balHow"),
            invoice,
          ],
          cta: { label: t("mail.balCta"), url: `${link}?bayar=1#bayar` },
        };
        break;
      }
      case "cancelled":
        mail = { subject: t("mail.cxSubject", { code: b.code }), title: t("mail.cxTitle"), lines: [t("mail.cxLine", { what, when: esc(when) }), t("mail.cxNote")] };
        break;
      default:
        return;
    }
    mail.footer = t("mail.footer");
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
    const { t, lp: L } = translator(isLocale(c.locale) ? c.locale : "id");
    const { html, text } = layout({
      title: t("mail.refTitle", { amount: rupiah(amount) }),
      lines: [t("mail.refLine", { amount: rupiah(amount) }), `<span style="font-family:monospace;font-size:20px;font-weight:700;color:#0200A9">${esc(couponCode)}</span>`],
      cta: { label: t("mail.refCta"), url: `${process.env.APP_URL ?? ""}${L("/akun")}?tab=kupon` },
      footer: t("mail.footer"),
    });
    await sendEmail({ to: c.email, subject: t("mail.refSubject", { amount: rupiah(amount) }), html, text, kind: "referralReward" });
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
        ...(shootRatesText(a) ? [`Rate shoot only: ${shootRatesText(a)}`] : []),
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
