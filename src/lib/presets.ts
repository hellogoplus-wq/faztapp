import "server-only";
import { Readable } from "node:stream";
import sharp from "sharp";
import type { ColorPreset } from "@prisma/client";
import { db } from "./db";
import { storage } from "./storage";
import { deserializeLut, tonePhoto, type Lut } from "./lut";

const cache = new Map<string, Lut>();

async function readAll(s: Readable) {
  const chunks: Buffer[] = [];
  for await (const c of s) chunks.push(Buffer.from(c));
  return Buffer.concat(chunks);
}

export async function lutOf(p: Pick<ColorPreset, "lutKey">): Promise<Lut> {
  const hit = cache.get(p.lutKey);
  if (hit) return hit;
  const lut = deserializeLut(await readAll(await storage().get(p.lutKey)));
  cache.set(p.lutKey, lut);
  return lut;
}

/** Preset bawaan untuk sebuah layanan: preset khusus layanan itu, atau preset default. */
export async function presetForService(serviceId: string | null) {
  const list = await db.colorPreset.findMany({ where: { active: true }, orderBy: { createdAt: "desc" } });
  return list.find((p) => serviceId && p.serviceId === serviceId) ?? list.find((p) => p.isDefault) ?? null;
}

/** Foto contoh untuk pratinjau: foto galeri terbaru, atau gambar warna sintetis bila belum ada. */
async function sampleImage(): Promise<Buffer> {
  const recent = await db.photo.findMany({ where: { presetId: null }, orderBy: { createdAt: "desc" }, take: 5, select: { webKey: true } });
  for (const p of recent) {
    try {
      return await sharp(await readAll(await storage().get(p.webKey))).resize(800, 800, { fit: "inside" }).jpeg().toBuffer();
    } catch {}
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="533"><defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fa8dc"/><stop offset="1" stop-color="#f4d6b0"/></linearGradient></defs>
<rect width="800" height="533" fill="url(#sky)"/><rect y="360" width="800" height="173" fill="#4f7d4a"/>
<circle cx="400" cy="230" r="80" fill="#e0ac8a"/><rect x="330" y="300" width="140" height="233" rx="40" fill="#c0392b"/>
<circle cx="640" cy="120" r="50" fill="#ffe08a"/></svg>`;
  return sharp(Buffer.from(svg)).jpeg().toBuffer();
}

/** Pratinjau sebelum | sesudah (satu gambar berdampingan). */
export async function renderPreview(p: Pick<ColorPreset, "lutKey" | "strength" | "autoExposure">): Promise<Buffer> {
  const before = await sampleImage();
  const after = await tonePhoto(before, { lut: await lutOf(p), strength: p.strength, autoExposure: p.autoExposure }, 85);
  const { width = 800, height = 533 } = await sharp(before).metadata();
  return sharp({ create: { width: width * 2 + 8, height, channels: 3, background: "#ffffff" } })
    .composite([{ input: before, left: 0, top: 0 }, { input: after, left: width + 8, top: 0 }])
    .jpeg({ quality: 82 })
    .toBuffer();
}
