import { PassThrough, Readable } from "node:stream";
import archiver from "archiver";
import { db } from "@/lib/db";
import { galleryAccess } from "@/lib/gallery";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Download semua foto (atau yang di-love / dipilih) sebagai ZIP, di-stream tanpa menumpuk di memori.
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const params = await ctx.params;
  const access = await galleryAccess(params.token);
  if (!access) return new Response("Not found", { status: 404 });
  if (access.locked) return Response.json({ error: "Lunasi tagihan untuk download semua foto." }, { status: 402 });
  const f = new URL(req.url).searchParams.get("f");
  const where = {
    galleryId: access.gallery.id,
    ...(f === "loved" ? { loved: true } : f === "selected" ? { selected: true } : {}),
  };
  const photos = await db.photo.findMany({ where, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] });
  if (photos.length === 0) return new Response("Tidak ada foto", { status: 404 });

  const zip = archiver("zip", { store: true }); // JPG sudah terkompres
  const out = new PassThrough();
  zip.pipe(out);
  zip.on("error", (e) => out.destroy(e));

  (async () => {
    const used = new Set<string>();
    for (const p of photos) {
      let name = p.filename;
      for (let i = 2; used.has(name); i++) name = p.filename.replace(/(\.\w+)?$/, `-${i}$1`);
      used.add(name);
      try {
        zip.append(await storage().get(p.originalKey), { name });
      } catch {
        // file hilang di storage: lewati, jangan gagalkan seluruh ZIP
      }
    }
    await zip.finalize();
  })().catch((e) => out.destroy(e));

  const suffix = f === "loved" ? "-favorit" : f === "selected" ? "-pilihan" : "";
  return new Response(Readable.toWeb(out) as ReadableStream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="Fazt-${access.booking.code}${suffix}.zip"`,
    },
  });
}
