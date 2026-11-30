import { db } from "@/lib/db";
import { bookingEvent } from "@/lib/booking-event";
import { buildIcs } from "@/lib/ics";

export const dynamic = "force-dynamic";

// File .ics untuk menambahkan sesi ke kalender HP (pengingat 1 jam sebelum).
export async function GET(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const b = await db.booking.findUnique({ where: { code }, include: { city: true, package: { include: { service: true } } } });
  if (!b || b.status === "CANCELLED") return new Response("Tidak ditemukan", { status: 404 });
  return new Response(buildIcs(bookingEvent(b)), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="fazt-${b.code}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
