import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { db } from "./db";

// Email lewat SMTP (Gmail/Google Workspace, Brevo, Resend SMTP, Mailgun, SMTP hosting, dll.).
// Diatur di environment Coolify: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM (opsional SMTP_SECURE).
// EMAIL_TRANSPORT=log → email tidak dikirim, hanya dicatat (untuk uji/dev).

const logMode = () => process.env.EMAIL_TRANSPORT === "log";

export function emailStatus() {
  return {
    configured: logMode() || !!process.env.SMTP_HOST,
    mode: logMode() ? "log" : process.env.SMTP_HOST ? "smtp" : "off",
    host: process.env.SMTP_HOST ?? null,
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER ?? null,
    // Panjang & ciri password (bukan isinya) untuk membantu cek salah ketik / tanda $ yang terpotong di Coolify.
    passLength: process.env.SMTP_PASS?.length ?? 0,
    passTrimmed: !!process.env.SMTP_PASS && process.env.SMTP_PASS !== process.env.SMTP_PASS.trim(),
    passQuoted: /^["'].*["']$/.test(process.env.SMTP_PASS ?? ""),
    from: fromAddress(),
  };
}

function fromAddress() {
  return process.env.EMAIL_FROM || (process.env.SMTP_USER ? `Fazt Photo <${process.env.SMTP_USER}>` : "Fazt Photo <no-reply@fazt.photo>");
}

let transport: Transporter | null = null;
function getTransport(): Transporter | null {
  if (transport) return transport;
  if (logMode()) transport = nodemailer.createTransport({ jsonTransport: true });
  else if (process.env.SMTP_HOST) {
    const port = Number(process.env.SMTP_PORT || 587);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      // Beberapa server (mis. Titan) hanya menerima AUTH LOGIN: SMTP_AUTH_METHOD=LOGIN.
      ...(process.env.SMTP_AUTH_METHOD ? { authMethod: process.env.SMTP_AUTH_METHOD.toUpperCase() } : {}),
    });
  }
  return transport;
}

export type Mail = { to: string; subject: string; html: string; text: string; kind: string };

/** Kirim email. Tidak pernah melempar error: gagal kirim dicatat di EmailLog. */
export async function sendEmail(m: Mail): Promise<boolean> {
  const t = getTransport();
  if (!t) {
    await db.emailLog.create({ data: { to: m.to, subject: m.subject, kind: m.kind, status: "SKIPPED", error: "SMTP belum diatur" } }).catch(() => {});
    return false;
  }
  try {
    await t.sendMail({ from: fromAddress(), to: m.to, subject: m.subject, html: m.html, text: m.text });
    await db.emailLog.create({ data: { to: m.to, subject: m.subject, kind: m.kind, status: "SENT", body: logMode() ? m.text : null } });
    return true;
  } catch (e) {
    await db.emailLog
      .create({ data: { to: m.to, subject: m.subject, kind: m.kind, status: "FAILED", error: (e as Error).message.slice(0, 500) } })
      .catch(() => {});
    return false;
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Template email ber-brand Fazt (aman untuk Gmail/Outlook: tabel + inline style). */
export function layout(opts: { title: string; lines: string[]; cta?: { label: string; url: string }; footer?: string }) {
  const app = process.env.APP_URL ?? "";
  const body = opts.lines.map((l) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#333">${l}</p>`).join("");
  const cta = opts.cta
    ? `<p style="margin:24px 0"><a href="${esc(opts.cta.url)}" style="display:inline-block;background:#0200A9;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;font-size:15px">${esc(opts.cta.label)}</a></p>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f4f3f0;font-family:Montserrat,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f3f0;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:20px;overflow:hidden">
<tr><td style="background:#0200A9;padding:20px 28px"><img src="${app}/icons/icon-192.png" width="36" height="36" alt="Fazt" style="vertical-align:middle;border-radius:8px;background:#fff"> <span style="color:#fff;font-weight:800;font-size:20px;vertical-align:middle;margin-left:8px">FAZT</span></td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:22px;color:#111">${esc(opts.title)}</h1>${body}${cta}
</td></tr>
<tr><td style="padding:18px 28px;background:#fafafa;color:#888;font-size:12px">${opts.footer ?? "Fazt jadinya, abadi kenangannya. Email ini dikirim otomatis, balas via WhatsApp admin jika ada pertanyaan."}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [opts.title, "", ...opts.lines.map((l) =>
      l
        // Versi teks: link tetap terbaca ("label: url").
        .replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gi, (_, url: string, label: string) => (label.replace(/<[^>]+>/g, "") === url ? url : `${label.replace(/<[^>]+>/g, "")}: ${url}`))
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&"),
    ), opts.cta ? `\n${opts.cta.label}: ${opts.cta.url}` : ""].join("\n");
  return { html, text };
}

export { esc };

/** Cek login SMTP (tanpa mengirim email). */
export async function verifySmtp(timeoutMs = 6000): Promise<{ ok: boolean; error?: string }> {
  if (logMode()) return { ok: true };
  const t = getTransport();
  if (!t) return { ok: false, error: "SMTP belum diatur" };
  try {
    await Promise.race([t.verify(), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), timeoutMs))]);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message.slice(0, 160) };
  }
}

/**
 * Diagnosa 535: coba login SMTP dengan kombinasi port (465 SSL / 587 STARTTLS) dan metode (PLAIN / LOGIN),
 * memakai password yang diketik owner (tidak disimpan) atau password di environment.
 */
export async function probeSmtp(typedPass?: string) {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  if (!host || !user) return { envMatches: null, results: [] as { port: number; method: string; ok: boolean; error?: string }[], advertised: [] as string[] };
  const pass = typedPass || process.env.SMTP_PASS || "";
  const envMatches = typedPass ? typedPass === (process.env.SMTP_PASS ?? "") : null;
  const methods = ["PLAIN", "LOGIN", "CRAM-MD5"];
  const combos = [465, 587].flatMap((port) => methods.map((method) => ({ port, method })));
  // Catat metode login yang diumumkan server (baris "AUTH ..." dari EHLO).
  const advertised = new Set<string>();
  const logger = {
    level: () => {},
    trace: () => {},
    info: () => {},
    warn: () => {},
    error: () => {},
    fatal: () => {},
    debug: (_: unknown, msg: string, ...args: unknown[]) => {
      const line = typeof msg === "string" ? msg.replace(/%s/g, () => String(args.shift() ?? "")) : "";
      const m = line.match(/250[ -]AUTH[ =]([^\r\n]+)/i);
      if (m) advertised.add(m[1].trim().toUpperCase());
    },
  };
  const results = await Promise.all(
    combos.map(async ({ port, method }) => {
      const t = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass }, authMethod: method, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000, logger, debug: true });
      try {
        await t.verify();
        return { port, method, ok: true };
      } catch (e) {
        return { port, method, ok: false, error: (e as Error).message.slice(0, 120) };
      } finally {
        t.close();
      }
    }),
  );
  return { envMatches, results, advertised: [...advertised] };
}
