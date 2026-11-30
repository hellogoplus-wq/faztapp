"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser, userCan } from "@/lib/auth";
import { audit } from "@/lib/util";

/** Fotografer mengambil sesi yang belum punya fotografer (siapa cepat, tapi hanya di kotanya). */
export async function claimSession(bookingId: string) {
  const me = await requireUser();
  const b = await db.booking.findUnique({ where: { id: bookingId } });
  if (!b || !userCan(me, "gallery.manage", b.cityId)) return;
  const busy = await db.timeBlock.findFirst({ where: { userId: me.id, startAt: { lt: b.endAt }, endAt: { gt: b.startAt } } });
  if (busy) return; // jam itu ditandai tidak tersedia
  const res = await db.booking.updateMany({
    where: { id: b.id, photographerId: null, status: { in: ["PENDING_DP", "CONFIRMED"] } },
    data: { photographerId: me.id },
  });
  if (res.count) await audit(me.id, "booking.claim", "Booking", b.id);
  revalidatePath("/fotografer");
}
