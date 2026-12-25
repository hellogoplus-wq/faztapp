import "server-only";
import { db } from "./db";
import { quote } from "./pricing";
import { findConflict, SLA_HOURS } from "./schedule";
import { cityPhotographers } from "./availability";
import {
  canExtend,
  checkinOpen,
  CONFIRM_GRACE_SECONDS,
  lateMinutes,
  sessionBase,
  sessionEndsAt,
  sessionPhase,
  signCheckin,
  verifyCheckin,
} from "./checkin";
import { audit } from "./util";
import { userCan, type SessionUser } from "./auth";

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET belum diisi");
  return s;
}

export function newCheckinToken(bookingId: string) {
  return signCheckin(bookingId, Date.now(), secret());
}

export function checkinUrl(token: string) {
  return `${process.env.APP_URL ?? ""}/checkin/${token}`;
}

const withPkg = { package: { include: { service: true } }, city: true } as const;

/** Opsi tambah waktu yang punya harga di kota ini. */
async function extraOptions(cityId: string) {
  const addOns = await db.addOn.findMany({
    where: { active: true, extraMinutes: { gt: 0 }, prices: { some: { cityId, active: true } } },
    include: { prices: { where: { cityId, active: true } } },
    orderBy: { extraMinutes: "asc" },
  });
  return addOns.map((a) => ({ id: a.id, name: a.name, minutes: a.extraMinutes!, price: a.prices[0].amount }));
}

export type LiveState = Awaited<ReturnType<typeof liveState>>;

export async function liveState(code: string) {
  const b = await db.booking.findUnique({ where: { code }, include: withPkg });
  if (!b) return null;
  const now = Date.now();
  const dur = b.package.durationMin;
  const phase = sessionPhase(b, dur, now);
  const endsAt = b.checkedInAt ? sessionEndsAt(sessionBase({ ...b, checkedInAt: b.checkedInAt }), dur, b.extraMinutes) : null;
  const late = lateMinutes(b);
  const extendable = b.status === "CONFIRMED" && canExtend(b, dur, now);
  return {
    code: b.code,
    status: b.status,
    phase,
    now: new Date(now).toISOString(),
    startAt: b.startAt.toISOString(),
    durationMin: dur,
    extraMinutes: b.extraMinutes,
    checkedInAt: b.checkedInAt?.toISOString() ?? null,
    lateMinutes: late,
    timerFromCheckin: b.timerFromCheckin,
    endsAt: endsAt?.toISOString() ?? null,
    checkedOutAt: b.checkedOutAt?.toISOString() ?? null,
    checkoutBy: b.checkoutBy,
    checkinOpen: b.status === "CONFIRMED" && !b.checkedInAt && checkinOpen(b.startAt, b.endAt, now),
    canExtend: extendable,
    extras: extendable ? await extraOptions(b.cityId) : [],
    total: b.total,
    paidAmount: b.paidAmount,
    galleryDeadline: b.shotAt ? new Date(b.shotAt.getTime() + SLA_HOURS * 3_600_000).toISOString() : null,
    timezone: b.city.timezone,
  };
}

/** Fotografer scan QR di HP klien → sesi resmi dimulai. */
export async function checkIn(token: string, user: SessionUser) {
  const v = verifyCheckin(token, Date.now(), secret(), CONFIRM_GRACE_SECONDS);
  if (!v.ok) throw new Error(v.reason === "expired" ? "QR kedaluwarsa. Minta klien refresh QR lalu scan ulang." : "QR tidak valid");
  const b = await db.booking.findUnique({ where: { id: v.bookingId } });
  if (!b) throw new Error("Booking tidak ditemukan");
  if (!userCan(user, "gallery.manage", b.cityId)) throw new Error("Akun kamu tidak bisa check-in sesi di kota ini");
  if (b.checkedInAt) return b; // sudah check-in (scan dobel): aman
  if (b.status !== "CONFIRMED") throw new Error("Booking belum terkonfirmasi (DP belum masuk)");
  if (!checkinOpen(b.startAt, b.endAt, Date.now())) throw new Error("Check-in hanya bisa 2 jam sebelum jadwal sampai hari sesi");
  // updateMany dengan syarat checkedInAt null: aman dari dua scan bersamaan.
  await db.booking.updateMany({
    where: { id: b.id, checkedInAt: null },
    // Fotografer yang scan otomatis jadi fotografer sesi ini jika belum ditugaskan.
    data: { checkedInAt: new Date(), checkedInById: user.id, photographerId: b.photographerId ?? user.id },
  });
  await audit(user.id, "session.checkin", "Booking", b.id);
  return db.booking.findUniqueOrThrow({ where: { id: b.id } });
}

/** Klien menambah waktu. Ditolak bila bentrok dengan sesi berikutnya (termasuk jeda perjalanan). */
export async function extendSession(code: string, addOnId: string) {
  return db.$transaction(async (tx) => {
    const b = await tx.booking.findUnique({ where: { code }, include: { package: true, city: true, items: true } });
    if (!b) throw new Error("Booking tidak ditemukan");
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('fazt-schedule'))`;
    const now = Date.now();
    if (b.status !== "CONFIRMED" || !canExtend(b, b.package.durationMin, now)) {
      throw new Error("Tambah waktu hanya bisa saat sesi hampir/sudah berakhir");
    }
    const addOn = await tx.addOn.findFirst({
      where: { id: addOnId, active: true, extraMinutes: { gt: 0 } },
      include: { prices: { where: { cityId: b.cityId, active: true } } },
    });
    if (!addOn || addOn.prices.length === 0) throw new Error("Opsi tambah waktu tidak tersedia");

    const currentEnd = sessionEndsAt(sessionBase({ ...b, checkedInAt: b.checkedInAt! }), b.package.durationMin, b.extraMinutes);
    const newEnd = new Date(currentEnd.getTime() + addOn.extraMinutes! * 60_000);
    // Kota dengan fotografer terdaftar: bentrok dihitung per fotografer (sesi berikutnya miliknya, di kota mana pun).
    // Kota tanpa fotografer terdaftar (1 sesi sekaligus): bentrok dengan sesi mana pun di kota itu.
    const perPhotographer = !!b.photographerId && (await cityPhotographers(b.cityId, tx)).some((p) => p.id === b.photographerId);
    const others = await tx.booking.findMany({
      where: {
        ...(perPhotographer ? { photographerId: b.photographerId } : { cityId: b.cityId }),
        id: { not: b.id },
        status: { not: "CANCELLED" },
        startAt: { lte: new Date(newEnd.getTime() + b.city.bufferMinutes * 60_000) },
        endAt: { gte: b.startAt },
      },
      select: { id: true, startAt: true, endAt: true },
    });
    const blocked = perPhotographer
      ? await tx.timeBlock.findFirst({ where: { userId: b.photographerId, startAt: { lt: newEnd }, endAt: { gt: currentEnd } } })
      : null;
    if (blocked || findConflict({ startAt: currentEnd, endAt: newEnd }, others, b.city.bufferMinutes)) {
      throw new Error("Maaf, waktu tambahan bentrok dengan jadwal sesi berikutnya.");
    }

    const price = addOn.prices[0].amount;
    const amounts = [...b.items.map((i) => i.amount), price];
    const q = quote(
      amounts,
      { enabled: !!b.taxName, name: b.taxName ?? "", rateBp: b.taxRateBp, inclusive: b.taxInclusive },
      0,
      b.discountAmount, // potongan kupon tetap (dibekukan saat booking)
    );
    await tx.bookingItem.create({
      data: { bookingId: b.id, kind: "ADDON", refId: addOn.id, name: addOn.name, qty: 1, unitPrice: price, amount: price },
    });
    // Waktu tambahan menyambung dari akhir sesi (waktu menunggu keputusan tetap terhitung).
    const extra = b.extraMinutes + addOn.extraMinutes!;
    await tx.booking.update({
      where: { id: b.id },
      data: {
        extraMinutes: extra,
        endAt: newEnd > b.endAt ? newEnd : b.endAt,
        subtotal: q.subtotal,
        taxAmount: q.taxAmount,
        total: q.total,
      },
    });
    await tx.auditLog.create({
      data: { action: "session.extend", entity: "Booking", entityId: b.id, data: { addOnId, minutes: addOn.extraMinutes, price } },
    });
    return { minutes: addOn.extraMinutes!, price };
  });
}

/** Fotografer menandai keterlambatan karena dirinya: waktu sesi dihitung dari check-in, bukan dari jadwal. */
export async function photographerLate(bookingId: string, user: SessionUser) {
  const b = await db.booking.findUnique({ where: { id: bookingId } });
  if (!b) throw new Error("Booking tidak ditemukan");
  if (!userCan(user, "gallery.manage", b.cityId)) throw new Error("Tidak punya izin");
  if (b.status !== "CONFIRMED" || !b.checkedInAt || b.checkedOutAt) throw new Error("Sesi tidak sedang berjalan");
  await db.booking.update({ where: { id: b.id }, data: { timerFromCheckin: true } });
  await audit(user.id, "session.photographerLate", "Booking", b.id, { lateMinutes: lateMinutes(b) });
}

/** Akhiri sesi: klien (setelah waktu habis) atau fotografer (kapan saja). Jam SLA 24 jam mulai. */
export async function finishSession(bookingId: string, by: "CLIENT" | "STAFF", user?: SessionUser) {
  const b = await db.booking.findUnique({ where: { id: bookingId }, include: { package: true } });
  if (!b) throw new Error("Booking tidak ditemukan");
  if (by === "STAFF" && (!user || !userCan(user, "gallery.manage", b.cityId))) throw new Error("Tidak punya izin");
  if (b.status !== "CONFIRMED" || !b.checkedInAt || b.checkedOutAt) throw new Error("Sesi tidak sedang berjalan");
  if (by === "CLIENT" && sessionPhase(b, b.package.durationMin, Date.now()) !== "ended") {
    throw new Error("Sesi belum berakhir");
  }
  const now = new Date();
  const res = await db.booking.updateMany({
    where: { id: b.id, checkedOutAt: null },
    data: { status: "SHOT", shotAt: now, checkedOutAt: now, checkoutBy: by },
  });
  if (res.count) await audit(user?.id ?? null, "session.finish", "Booking", b.id, { by });
}
