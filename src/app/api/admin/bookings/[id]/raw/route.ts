import { randomUUID } from "node:crypto";
import { Readable, Transform } from "node:stream";
import { db } from "@/lib/db";
import { currentUser, userCan } from "@/lib/auth";
import { storage } from "@/lib/storage";
import { audit } from "@/lib/util";

export const dynamic = "force-dynamic";
export const maxDuration = 900;

const RAW_MAX_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB per file

// Upload satu file mentah (RAW / ZIP / video). Isi file dikirim langsung sebagai body (bukan form),
// lalu dialirkan ke storage tanpa ditampung di memori.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await currentUser();
  if (!user) return Response.json({ error: "Belum login" }, { status: 401 });
  const b = await db.booking.findUnique({ where: { id } });
  if (!b) return Response.json({ error: "Booking tidak ditemukan" }, { status: 404 });
  if (!userCan(user, "gallery.manage", b.cityId)) return Response.json({ error: "Tidak punya izin upload" }, { status: 403 });
  if (b.status === "CANCELLED") return Response.json({ error: "Booking dibatalkan" }, { status: 409 });
  if (!req.body) return Response.json({ error: "File kosong" }, { status: 400 });

  const rawName = decodeURIComponent(new URL(req.url).searchParams.get("name") ?? "file");
  const filename = rawName.replace(/[/\\]/g, "_").replace(/[^\w.\- ()]/g, "_").slice(0, 180) || "file";
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > RAW_MAX_BYTES) return Response.json({ error: "File lebih dari 2 GB. Pakai link Google Drive." }, { status: 413 });

  let bytes = 0;
  const counter = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      bytes += chunk.length;
      if (bytes > RAW_MAX_BYTES) return cb(new Error("File lebih dari 2 GB"));
      cb(null, chunk);
    },
  });
  const key = `raw/${b.id}/${randomUUID()}-${filename}`;
  try {
    const body = Readable.fromWeb(req.body as import("node:stream/web").ReadableStream).pipe(counter);
    await storage().putStream(key, body, req.headers.get("content-type") || "application/octet-stream");
  } catch (e) {
    await storage().remove(key).catch(() => {});
    return Response.json({ error: (e as Error).message || "Upload gagal" }, { status: 500 });
  }
  if (bytes === 0) {
    await storage().remove(key).catch(() => {});
    return Response.json({ error: "File kosong" }, { status: 400 });
  }
  const raw = await db.rawFile.create({ data: { bookingId: b.id, filename, key, bytes, uploadedById: user.id } });
  await (await import("@/lib/partner")).markFilesDelivered(b.id);
  await audit(user.id, "raw.upload", "Booking", b.id, { filename, bytes });
  return Response.json({ id: raw.id }, { status: 201 });
}
