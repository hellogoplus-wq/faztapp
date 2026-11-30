import "server-only";
import type { Prisma } from "@prisma/client";
import { findConflict } from "./schedule";

type Tx = Prisma.TransactionClient;

/** Cek apakah slot di kota bisa dipakai. Panggil di dalam transaksi setelah advisory lock kota. */
export async function slotProblem(
  tx: Tx,
  city: { id: string; bufferMinutes: number },
  startAt: Date,
  endAt: Date,
  excludeBookingId?: string,
): Promise<"OFF_DAY" | "TAKEN" | null> {
  const offDay = await tx.timeBlock.findFirst({ where: { cityId: city.id, userId: null, startAt: { lt: endAt }, endAt: { gt: startAt } } });
  if (offDay) return "OFF_DAY";
  const windowMs = (city.bufferMinutes + 24 * 60) * 60_000;
  const nearby = await tx.booking.findMany({
    where: {
      cityId: city.id,
      status: { not: "CANCELLED" },
      ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
      startAt: { gte: new Date(startAt.getTime() - windowMs), lte: new Date(endAt.getTime() + windowMs) },
    },
    select: { id: true, startAt: true, endAt: true },
  });
  return findConflict({ startAt, endAt }, nearby, city.bufferMinutes) ? "TAKEN" : null;
}

/** Apakah fotografer bisa di jam itu (tidak ada blok pribadi / sesi lain yang bentrok). */
export async function photographerFree(tx: Tx, userId: string, startAt: Date, endAt: Date, bufferMinutes: number, excludeBookingId: string) {
  const block = await tx.timeBlock.findFirst({ where: { userId, startAt: { lt: endAt }, endAt: { gt: startAt } } });
  if (block) return false;
  const windowMs = (bufferMinutes + 24 * 60) * 60_000;
  const other = await tx.booking.findMany({
    where: {
      photographerId: userId,
      id: { not: excludeBookingId },
      status: { not: "CANCELLED" },
      startAt: { gte: new Date(startAt.getTime() - windowMs), lte: new Date(endAt.getTime() + windowMs) },
    },
    select: { startAt: true, endAt: true },
  });
  return !findConflict({ startAt, endAt }, other, bufferMinutes);
}

export { SLOT_MESSAGE, RESCHEDULE_LIMIT, clientCanChange } from "./slots-pure";
