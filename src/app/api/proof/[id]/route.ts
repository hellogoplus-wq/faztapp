import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { currentUser, userCan } from "@/lib/auth";
import { currentClient } from "@/lib/client-auth";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

// Bukti bayar: hanya tim yang boleh lihat booking di kota itu, atau klien pemilik booking.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const proof = await db.paymentProof.findUnique({ where: { id }, include: { booking: { select: { cityId: true, clientId: true } } } });
  if (!proof) return new Response("Tidak ditemukan", { status: 404 });
  const [user, client] = await Promise.all([currentUser(), currentClient()]);
  const allowed = (user && userCan(user, "bookings.view", proof.booking.cityId)) || client?.id === proof.booking.clientId;
  if (!allowed) return new Response("Tidak punya akses", { status: 403 });
  try {
    const stream = await storage().get(proof.imageKey);
    const pdf = proof.imageKey.endsWith(".pdf");
    return new Response(Readable.toWeb(stream as Readable) as ReadableStream, {
      headers: {
        "Content-Type": pdf ? "application/pdf" : "image/jpeg",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("File bukti tidak ada di storage", { status: 404 });
  }
}
