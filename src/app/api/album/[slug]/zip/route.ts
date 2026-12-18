import { PassThrough, Readable } from "node:stream";
import archiver from "archiver";
import { db } from "@/lib/db";
import { storage } from "@/lib/storage";
import { canDownloadAlbum, canViewAlbum } from "@/lib/album";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Download semua foto asli satu album sebagai ZIP (butuh password album), di-stream.
export async function GET(_: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const album = await db.portfolioAlbum.findFirst({
    where: { slug, active: true },
    include: { items: { where: { active: true }, orderBy: [{ sort: "asc" }, { createdAt: "asc" }] } },
  });
  if (!album) return new Response("Not found", { status: 404 });
  if (!(await canViewAlbum(album)) || !(await canDownloadAlbum(album))) return new Response("Butuh password album", { status: 401 });
  const items = album.items.filter((i) => i.origKey);
  if (items.length === 0) return new Response("Tidak ada foto", { status: 404 });

  const zip = archiver("zip", { store: true });
  const out = new PassThrough();
  zip.pipe(out);
  zip.on("error", (e) => out.destroy(e));
  (async () => {
    const used = new Set<string>();
    for (const [n, p] of items.entries()) {
      const base = p.filename ?? `${album.slug}-${n + 1}.jpg`;
      let name = base;
      for (let i = 2; used.has(name); i++) name = base.replace(/(\.\w+)?$/, `-${i}$1`);
      used.add(name);
      try {
        zip.append(await storage().get(p.origKey!), { name });
      } catch {
        // file hilang: lewati
      }
    }
    await zip.finalize();
  })().catch((e) => out.destroy(e));

  return new Response(Readable.toWeb(out) as ReadableStream, {
    headers: {
      "Content-Type": "application/zip",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="Fazt-${album.slug}.zip"`,
    },
  });
}
