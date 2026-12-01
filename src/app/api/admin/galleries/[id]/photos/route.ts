import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { db } from "@/lib/db";
import { currentUser, userCan } from "@/lib/auth";
import { storage } from "@/lib/storage";
import { VARIANTS } from "@/lib/gallery";
import { tonePhoto } from "@/lib/lut";
import { lutOf } from "@/lib/presets";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_BYTES = 80 * 1024 * 1024;
const ACCEPT = ["image/jpeg", "image/png", "image/webp", "image/tiff"];

// Upload satu foto hasil edit (JPG dari Lightroom) ke galeri. Dipanggil per file oleh uploader.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const params = await ctx.params;
  const user = await currentUser();
  if (!user) return Response.json({ error: "Belum login" }, { status: 401 });
  const gallery = await db.gallery.findUnique({ where: { id: params.id }, include: { booking: true } });
  if (!gallery) return Response.json({ error: "Galeri tidak ditemukan" }, { status: 404 });
  if (!userCan(user, "gallery.manage", gallery.booking.cityId)) {
    return Response.json({ error: "Tidak punya izin upload" }, { status: 403 });
  }
  if (gallery.booking.status === "CANCELLED") return Response.json({ error: "Booking dibatalkan" }, { status: 409 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "File tidak ada" }, { status: 400 });
  if (!ACCEPT.includes(file.type)) return Response.json({ error: `Format ${file.type || "?"} tidak didukung` }, { status: 415 });
  if (file.size > MAX_BYTES) return Response.json({ error: "File lebih dari 80 MB" }, { status: 413 });

  const input = Buffer.from(await file.arrayBuffer());
  let meta: sharp.Metadata;
  try {
    meta = await sharp(input).metadata();
  } catch {
    return Response.json({ error: "File bukan gambar yang valid" }, { status: 400 });
  }

  const id = randomUUID();
  const prefix = `g/${gallery.id}/${id}`;
  // Auto-tone: warna preset Lightroom Fazt diterapkan di server (resolusi penuh).
  const presetId = String(form?.get("presetId") ?? "");
  const preset = presetId ? await db.colorPreset.findFirst({ where: { id: presetId, active: true } }) : null;
  if (presetId && !preset) return Response.json({ error: "Preset warna tidak ditemukan / nonaktif" }, { status: 400 });
  // Tanpa preset: file asli apa adanya bila JPEG; format lain dikonversi ke JPEG kualitas tinggi.
  const original = preset
    ? await tonePhoto(input, { lut: await lutOf(preset), strength: preset.strength, autoExposure: preset.autoExposure })
    : file.type === "image/jpeg"
      ? input
      : await sharp(input).rotate().jpeg({ quality: 95, mozjpeg: true }).toBuffer();
  const source = preset ? original : input;
  const [web, thumb] = await Promise.all([
    sharp(source).rotate().resize({ width: VARIANTS.web, height: VARIANTS.web, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85, mozjpeg: true }).withMetadata({ icc: "srgb" }).toBuffer({ resolveWithObject: true }),
    sharp(source).rotate().resize({ width: VARIANTS.thumb, height: VARIANTS.thumb * 2, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toBuffer(),
  ]);

  const keys = { originalKey: `${prefix}/original.jpg`, webKey: `${prefix}/web.jpg`, thumbKey: `${prefix}/thumb.jpg` };
  await Promise.all([
    storage().put(keys.originalKey, original, "image/jpeg"),
    storage().put(keys.webKey, web.data, "image/jpeg"),
    storage().put(keys.thumbKey, thumb, "image/jpeg"),
  ]);

  // Urutan dikirim uploader (sudah diurutkan per nama file). Fallback: taruh di akhir.
  const sortField = form?.get("sort");
  const sortRaw = sortField == null || sortField === "" ? NaN : Number(sortField);
  const sort = Number.isInteger(sortRaw) && sortRaw >= 0 ? sortRaw : await db.photo.count({ where: { galleryId: gallery.id } });
  const filename = file.name.replace(/\.[^.]+$/, "") + ".jpg";
  const photo = await db.photo.create({
    data: {
      id,
      galleryId: gallery.id,
      filename,
      ...keys,
      width: web.info.width,
      height: web.info.height,
      bytes: original.length,
      sort,
      presetId: preset?.id ?? null,
    },
  });
  await (await import("@/lib/partner")).markFilesDelivered(gallery.bookingId);
  return Response.json({ id: photo.id, filename, width: meta.width, height: meta.height }, { status: 201 });
}
