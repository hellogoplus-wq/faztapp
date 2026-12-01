import "server-only";
import type { City, Prisma } from "@prisma/client";
import { db } from "./db";
import { localToUtc } from "./util";
import { checkSlotPure, hm, slotTimes, type Iv, type Photog, type SlotCheck } from "./availability-pure";

type Tx = Prisma.TransactionClient | typeof db;
type CityLike = Pick<City, "id" | "timezone" | "bufferMinutes" | "openTime" | "closeTime" | "slotStepMin">;

export const MIN_NOTICE_MS = 2 * 3_600_000; // booking paling cepat 2 jam dari sekarang

/** Fotografer yang menerima sesi di kota ini (role dengan izin galeri di kota itu + area layanan). */
export async function cityPhotographers(cityId: string, tx: Tx = db) {
  const users = await tx.user.findMany({
    where: {
      active: true,
      takesSessions: true,
      roles: { some: { role: { permissions: { has: "gallery.manage" } }, OR: [{ cityId: null }, { cityId }] } },
    },
    select: { id: true, name: true, serviceCityIds: true },
  });
  return users.filter((u) => u.serviceCityIds.length === 0 || u.serviceCityIds.includes(cityId));
}

const iv = (s: Date, e: Date): Iv => ({ start: s.getTime(), end: e.getTime() });

/** Muat semua data jadwal yang relevan untuk rentang waktu [from, to]. */
async function loadWindow(city: CityLike, from: Date, to: Date, tx: Tx, excludeBookingId?: string, excludePeople: string[] = []) {
  const pad = (city.bufferMinutes + 60) * 60_000;
  const wFrom = new Date(from.getTime() - pad);
  const wTo = new Date(to.getTime() + pad);
  const people = (await cityPhotographers(city.id, tx)).filter((p) => !excludePeople.includes(p.id));
  const ids = people.map((p) => p.id);
  const monthStart = new Date(from.getTime() - 15 * 86_400_000);
  const monthEnd = new Date(from.getTime() + 15 * 86_400_000);
  const notMe = excludeBookingId ? { id: { not: excludeBookingId } } : {};
  const [blocks, cityBlocks, sessions, cityBookings, loads] = await Promise.all([
    ids.length ? tx.timeBlock.findMany({ where: { userId: { in: ids }, startAt: { lt: wTo }, endAt: { gt: wFrom } } }) : [],
    tx.timeBlock.findMany({ where: { cityId: city.id, userId: null, startAt: { lt: wTo }, endAt: { gt: wFrom } } }),
    // Sesi fotografer di kota MANA PUN (satu orang tidak bisa di dua tempat).
    ids.length ? tx.booking.findMany({ where: { ...notMe, photographerId: { in: ids }, status: { not: "CANCELLED" }, startAt: { lt: wTo }, endAt: { gt: wFrom } }, select: { photographerId: true, startAt: true, endAt: true } }) : [],
    tx.booking.findMany({ where: { ...notMe, cityId: city.id, status: { not: "CANCELLED" }, startAt: { lt: wTo }, endAt: { gt: wFrom } }, select: { photographerId: true, startAt: true, endAt: true } }),
    ids.length ? tx.booking.groupBy({ by: ["photographerId"], where: { photographerId: { in: ids }, status: { not: "CANCELLED" }, startAt: { gte: monthStart, lt: monthEnd } }, _count: { _all: true } }) : [],
  ]);
  const loadOf = Object.fromEntries(loads.map((l) => [l.photographerId, l._count._all]));
  const photogs: Photog[] = people.map((p) => ({
    id: p.id,
    blocks: blocks.filter((b) => b.userId === p.id).map((b) => iv(b.startAt, b.endAt)),
    sessions: sessions.filter((s) => s.photographerId === p.id).map((s) => iv(s.startAt, s.endAt)),
    load: loadOf[p.id] ?? 0,
  }));
  // Booking tanpa fotografer (atau fotografer yang tidak lagi melayani kota ini) ikut memakan kapasitas.
  const unassigned = cityBookings.filter((b) => !people.length || !b.photographerId || !ids.includes(b.photographerId)).map((b) => iv(b.startAt, b.endAt));
  return { people: photogs, unassigned, cityBlocks: cityBlocks.map((b) => iv(b.startAt, b.endAt)) };
}

function openWindow(city: CityLike, date: string): Iv {
  return { start: localToUtc(date, city.openTime, city.timezone).getTime(), end: localToUtc(date, city.closeTime, city.timezone).getTime() };
}

/**
 * Cek satu jadwal (dipakai saat booking, reschedule, dan approve). Panggil di dalam transaksi
 * setelah `lockSchedule` agar dua booking bersamaan tidak sama-sama lolos.
 */
export async function checkSlot(
  tx: Tx,
  city: CityLike,
  startAt: Date,
  endAt: Date,
  opts: { excludeBookingId?: string; enforceHours?: boolean; enforceNotice?: boolean; excludePhotographerIds?: string[] } = {},
): Promise<SlotCheck> {
  const data = await loadWindow(city, startAt, endAt, tx, opts.excludeBookingId, opts.excludePhotographerIds);
  const date = startAt.toLocaleDateString("en-CA", { timeZone: city.timezone });
  return checkSlotPure({
    slot: iv(startAt, endAt),
    ...data,
    bufferMs: city.bufferMinutes * 60_000,
    open: opts.enforceHours === false ? null : openWindow(city, date),
    earliest: opts.enforceNotice === false ? undefined : Date.now() + MIN_NOTICE_MS,
  });
}

/** Kunci jadwal global (fotografer bisa melayani lebih dari satu kota). */
export async function lockSchedule(tx: Prisma.TransactionClient) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('fazt-schedule'))`;
}

export type DaySlot = { time: string; available: boolean; reason?: "OFF_DAY" | "TAKEN" | "CLOSED" | "PAST" };

/** Semua jam mulai di satu tanggal + ketersediaannya, untuk durasi tertentu. */
export async function daySlots(city: CityLike, date: string, durationMin: number, excludeBookingId?: string): Promise<{ slots: DaySlot[]; offDay: boolean }> {
  const times = slotTimes(city.openTime, city.closeTime, city.slotStepMin, durationMin);
  if (!times.length) return { slots: [], offDay: false };
  const dayStart = localToUtc(date, city.openTime, city.timezone);
  const dayEnd = localToUtc(date, city.closeTime, city.timezone);
  const data = await loadWindow(city, dayStart, dayEnd, db, excludeBookingId);
  const open = openWindow(city, date);
  const earliest = Date.now() + MIN_NOTICE_MS;
  const slots = times.map((time) => {
    const start = localToUtc(date, time, city.timezone).getTime();
    const r = checkSlotPure({ slot: { start, end: start + durationMin * 60_000 }, ...data, bufferMs: city.bufferMinutes * 60_000, open, earliest });
    return r.ok ? { time, available: true } : { time, available: false, reason: r.reason };
  });
  return { slots, offDay: slots.length > 0 && slots.every((s) => s.reason === "OFF_DAY") };
}

export const SLOT_REASON: Record<string, string> = {
  OFF_DAY: "Tanggal/jam itu Fazt sedang libur. Pilih waktu lain ya.",
  TAKEN: "Jadwal itu sudah terisi. Coba jam lain.",
  CLOSED: "Di luar jam operasional. Pilih jam yang tersedia.",
  PAST: "Booking minimal 2 jam dari sekarang.",
};

export { hm };
