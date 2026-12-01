import "server-only";
import { db } from "./db";
import { checkSlot, lockSchedule } from "./availability";
import { esc, layout, sendEmail } from "./email";
import { getSetting } from "./settings";
import { fmtDateTime } from "./util";

// Penugasan fotografer: booking langsung dapat fotografer (slot tertahan), lalu fotografer diminta
// MENERIMA atau MENOLAK saat DP klien masuk. Ditolak → otomatis dialihkan ke fotografer lain yang bebas.

const appUrl = () => process.env.APP_URL ?? "";

async function mailPhotographer(bookingId: string, kind: "ask" | "cancelled", toUserId?: string) {
  const cfg = await getSetting("email");
  if (!cfg.photographerAsk) return;
  const b = await db.booking.findUnique({ where: { id: bookingId }, include: { photographer: true, city: true, client: true, package: { include: { service: true } } } });
  const to = toUserId && toUserId !== b?.photographerId ? await db.user.findUnique({ where: { id: toUserId } }) : b?.photographer;
  if (!b || !to?.email) return;
  const when = fmtDateTime(b.startAt, b.city.timezone);
  const what = `${esc(b.package.service.name)} · ${esc(b.package.name)}`;
  const link = `${appUrl()}/fotografer/sesi/${b.id}`;
  const mail =
    kind === "ask"
      ? {
          subject: `Sesi baru untukmu: ${when} · ${b.city.name}`,
          title: `Halo ${esc(to.name.split(" ")[0])}, ada sesi baru untukmu`,
          lines: [
            `<b>${what}</b><br>${esc(when)} · ${esc(b.location)}${b.people ? `<br>${b.people} orang` : ""}`,
            `Klien: ${esc(b.client.name.split(" ")[0])} (DP sudah masuk).`,
            "Mohon <b>terima atau tolak</b> di portal fotografer. Jika ditolak, sesi otomatis dialihkan ke fotografer lain.",
          ],
          cta: { label: "Terima / tolak sesi", url: link },
        }
      : {
          subject: `Sesi dibatalkan untukmu: ${when}`,
          title: "Sesi dibatalkan",
          lines: [`Sesi <b>${what}</b> (${esc(when)}, ${esc(b.location)}) dibatalkan atau dialihkan ke fotografer lain. Jadwal kamu kembali kosong di jam itu.`],
          cta: { label: "Buka jadwal", url: `${appUrl()}/fotografer` },
        };
  const { html, text } = layout(mail);
  await sendEmail({ to: to.email, subject: mail.subject, html, text, kind: kind === "ask" ? "photographerAsk" : "photographerCancelled" });
}

/** Minta fotografer mengonfirmasi (dipanggil saat booking terkonfirmasi / fotografer diganti). Aman dipanggil berulang. */
export async function askPhotographer(bookingId: string, opts: { force?: boolean } = {}) {
  try {
    const b = await db.booking.findUnique({ where: { id: bookingId } });
    if (!b?.photographerId || b.status !== "CONFIRMED" || b.photographerStatus === "ACCEPTED") return;
    if (b.photographerAskedAt && !opts.force) return;
    await db.booking.update({ where: { id: b.id }, data: { photographerStatus: "PENDING", photographerAskedAt: new Date() } });
    await mailPhotographer(b.id, "ask");
  } catch (e) {
    console.error("[assignment] ask", (e as Error).message);
  }
}

/** Kabari fotografer (yang sudah diminta konfirmasi) bahwa sesinya batal / dicabut. */
export async function tellPhotographerCancelled(bookingId: string, previousPhotographerId?: string) {
  try {
    const b = await db.booking.findUnique({ where: { id: bookingId } });
    if (previousPhotographerId) await mailPhotographer(bookingId, "cancelled", previousPhotographerId);
    else if (b?.photographerId && b.photographerAskedAt) await mailPhotographer(b.id, "cancelled");
  } catch (e) {
    console.error("[assignment] cancelled", (e as Error).message);
  }
}

/** Data penugasan baru (dipakai saat booking dibuat, diganti admin, atau dialihkan). */
export const assignedData = (photographerId: string | null) => ({
  photographerId,
  photographerStatus: photographerId ? "PENDING" : null,
  photographerAskedAt: null,
  photographerRespondedAt: null,
});

export type RespondResult = { ok: true; message: string } | { ok: false; error: string };

/** Fotografer menerima atau menolak sesi yang ditugaskan kepadanya. */
export async function respondAssignment(bookingId: string, userId: string, accept: boolean, reason?: string): Promise<RespondResult> {
  const b = await db.booking.findUnique({ where: { id: bookingId }, include: { city: true } });
  if (!b || b.photographerId !== userId) return { ok: false, error: "Sesi ini tidak ditugaskan ke kamu" };
  if (!["PENDING_DP", "CONFIRMED"].includes(b.status) || b.checkedInAt) return { ok: false, error: "Sesi ini sudah tidak bisa diubah. Hubungi admin." };
  if (accept) {
    const { termsStatus, TERMS_REQUIRED } = await import("./partner");
    if ((await termsStatus(userId)).needed) return { ok: false, error: TERMS_REQUIRED };
    await db.booking.update({ where: { id: b.id }, data: { photographerStatus: "ACCEPTED", photographerRespondedAt: new Date() } });
    await db.auditLog.create({ data: { userId, action: "assignment.accept", entity: "Booking", entityId: b.id } });
    return { ok: true, message: "Sesi diterima. Sampai jumpa di lokasi!" };
  }
  if (b.photographerStatus === "ACCEPTED") return { ok: false, error: "Sesi yang sudah diterima tidak bisa ditolak dari aplikasi. Hubungi admin." };

  const next = await db.$transaction(async (tx) => {
    await lockSchedule(tx);
    await tx.assignmentDecline.upsert({
      where: { bookingId_userId: { bookingId: b.id, userId } },
      update: { reason: reason?.slice(0, 300) || null },
      create: { bookingId: b.id, userId, reason: reason?.slice(0, 300) || null },
    });
    const declined = (await tx.assignmentDecline.findMany({ where: { bookingId: b.id }, select: { userId: true } })).map((d) => d.userId);
    const slot = await checkSlot(tx, b.city, b.startAt, b.endAt, { excludeBookingId: b.id, enforceHours: false, enforceNotice: false, excludePhotographerIds: declined });
    const nextId = slot.ok ? slot.photographerId : null;
    await tx.booking.update({ where: { id: b.id }, data: assignedData(nextId) });
    return nextId;
  });
  await db.auditLog.create({ data: { userId, action: "assignment.decline", entity: "Booking", entityId: b.id, data: { reason, next } } });
  if (next) await askPhotographer(b.id);
  return {
    ok: true,
    message: next ? "Sesi ditolak dan sudah dialihkan ke fotografer lain. Terima kasih sudah mengabari." : "Sesi ditolak. Belum ada fotografer lain yang bebas, admin sudah diberi tahu.",
  };
}
