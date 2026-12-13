import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { db } from "@/lib/db";
import { currentUser, userCan } from "@/lib/auth";
import { storage } from "@/lib/storage";
import { audit } from "@/lib/util";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Upload satu foto portfolio manual (dipanggil per file oleh uploader).
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user || !userCan(user, "portfolio.manage")) return Response.json({ error: "Tidak punya izin" }, { status: 403 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "File tidak ada" }, { status: 400 });
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return Response.json({ error: "Format tidak didukung" }, { status: 415 });
  if (file.size > 60 * 1024 * 1024) return Response.json({ error: "File lebih dari 60 MB" }, { status: 413 });
  const input = Buffer.from(await file.arrayBuffer());
  let web: { data: Buffer; info: sharp.OutputInfo };
  let thumb: Buffer;
  try {
    [web, thumb] = await Promise.all([
      sharp(input).rotate().resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85, mozjpeg: true }).toBuffer({ resolveWithObject: true }),
      sharp(input).rotate().resize({ width: 600, height: 1200, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toBuffer(),
    ]);
  } catch {
    return Response.json({ error: "File bukan gambar yang valid" }, { status: 400 });
  }
  const id = randomUUID();
  const albumId = String(form?.get("albumId") ?? "") || null;
  const album = albumId ? await db.portfolioAlbum.findUnique({ where: { id: albumId }, select: { id: true, serviceId: true, cityId: true } }) : null;
  if (albumId && !album) return Response.json({ error: "Album tidak ditemukan" }, { status: 404 });
  const keys = { webKey: `portfolio/${id}/web.jpg`, thumbKey: `portfolio/${id}/thumb.jpg` };
  // Foto album: simpan juga file asli untuk download (berpassword).
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const origKey = album ? `portfolio/${id}/original.${ext}` : null;
  await Promise.all([
    storage().put(keys.webKey, web.data, "image/jpeg"),
    storage().put(keys.thumbKey, thumb, "image/jpeg"),
    ...(origKey ? [storage().put(origKey, input, file.type)] : []),
  ]);
  const serviceId = album ? album.serviceId : String(form?.get("serviceId") ?? "") || null;
  const title = album ? null : String(form?.get("title") ?? "").trim() || null;
  const cityId = album ? album.cityId : String(form?.get("cityId") ?? "") || null;
  const sort = album ? await db.portfolioItem.count({ where: { albumId: album.id } }) : 0;
  const filename = (file.name || `foto-${sort + 1}.${ext}`).replace(/[^\w.\-]/g, "_").slice(0, 120);
  const item = await db.portfolioItem.create({
    data: { id, ...keys, origKey, filename: album ? filename : null, albumId: album?.id ?? null, sort, width: web.info.width, height: web.info.height, serviceId, cityId, title },
  });
  await audit(user.id, "portfolio.upload", "PortfolioItem", item.id);
  return Response.json({ id: item.id }, { status: 201 });
}
