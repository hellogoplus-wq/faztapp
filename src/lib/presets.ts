import "server-only";
import { Readable } from "node:stream";
import sharp from "sharp";
import type { ColorPreset } from "@prisma/client";
import { db } from "./db";
import { storage } from "./storage";
import { applyLut, deserializeLut, serializeLut, tonePhoto, type Lut } from "./lut";
import { crossValidate, fitLut, pairFromJpegs, pairToJpegs, type Pair } from "./lut-fit";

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

// ───────── Kalibrasi dari pasangan foto ─────────


/** Pratinjau 3 panel: sebelum | hasil auto-tone | target Lightroom. */
async function renderPairPreview(p: Pair, lut: Awaited<ReturnType<typeof fitLut>>["lut"]) {
  const out = await applyLut(p.before, lut);
  const tile = async (px: Uint8Array, label: string) => {
    const img = await sharp(Buffer.from(px), { raw: { width: p.w, height: p.h, channels: 3 } }).resize(600).jpeg().toBuffer();
    const { height = 400 } = await sharp(img).metadata();
    const tag = Buffer.from(`<svg width="600" height="${height}"><rect x="10" y="10" rx="12" width="${label.length * 11 + 24}" height="30" fill="rgba(0,0,0,.55)"/><text x="22" y="31" font-size="17" font-family="sans-serif" fill="#fff">${label}</text></svg>`);
    return { img: await sharp(img).composite([{ input: tag, top: 0, left: 0 }]).jpeg().toBuffer(), height };
  };
  const t = await Promise.all([tile(p.before, "Sebelum"), tile(out, "Auto-tone"), tile(p.after, "Lightroom")]);
  return sharp({ create: { width: 600 * 3 + 16, height: t[0].height, channels: 3, background: "#ffffff" } })
    .composite(t.map((x, i) => ({ input: x.img, left: i * 608, top: 0 })))
    .jpeg({ quality: 84 })
    .toBuffer();
}

/**
 * Tambah pasangan foto ke preset (atau buat preset baru) lalu latih ulang dari SEMUA pasangan.
 * Mengembalikan skor uji silang per pasangan.
 */
export async function calibrate(opts: {
  presetId?: string;
  create?: { name: string; sourceType: string; serviceId: string | null; isDefault: boolean; strength: number };
  newPairs: { name: string; pair: Pair }[];
}) {
  const existing = opts.presetId
    ? await db.colorPresetPair.findMany({ where: { presetId: opts.presetId }, orderBy: { createdAt: "asc" } })
    : [];
  const old = await Promise.all(
    existing.map(async (e) => ({ id: e.id, name: e.name, pair: await pairFromJpegs(await readAll(await storage().get(e.beforeKey)), await readAll(await storage().get(e.afterKey))) })),
  );
  const all = [...old.map((o) => o.pair), ...opts.newPairs.map((n) => n.pair)];
  if (!all.length) throw new Error("Tambahkan minimal 1 pasangan foto");
  if (all.length > 12) throw new Error("Maksimal 12 pasangan foto per preset");
  const { lut, coverage } = await fitLut(all);
  const scores = await crossValidate(all);
  const fitScore = scores.reduce((s, v) => s + v, 0) / scores.length;
  const lutKey = `presets/${crypto.randomUUID()}.lut`;
  await storage().put(lutKey, serializeLut(lut), "application/octet-stream");
  const previewKey = `presets/${crypto.randomUUID()}-preview.jpg`;
  await storage().put(previewKey, await renderPairPreview(all[0], lut), "image/jpeg");

  const preset = await db.$transaction(async (tx) => {
    if (opts.create?.isDefault) await tx.colorPreset.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
    const prev = opts.presetId ? await tx.colorPreset.findUniqueOrThrow({ where: { id: opts.presetId } }) : null;
    const p = prev
      ? await tx.colorPreset.update({ where: { id: prev.id }, data: { lutKey, size: lut.size, previewKey, fitScore, coverage, method: "PAIRS", warnings: null } })
      : await tx.colorPreset.create({
          data: {
            name: opts.create!.name,
            sourceType: opts.create!.sourceType,
            serviceId: opts.create!.serviceId,
            isDefault: opts.create!.isDefault,
            strength: opts.create!.strength,
            autoExposure: false, // pasangan foto sudah mengajarkan eksposur preset
            method: "PAIRS",
            lutKey,
            size: lut.size,
            previewKey,
            fitScore,
            coverage,
          },
        });
    return { p, prev };
  });
  // File lama dibuang setelah tersimpan yang baru.
  if (preset.prev) await Promise.all([preset.prev.lutKey, preset.prev.previewKey].filter(Boolean).map((k) => storage().remove(k!).catch(() => {})));
  cache.delete(preset.prev?.lutKey ?? "");

  for (const [i, o] of old.entries()) await db.colorPresetPair.update({ where: { id: o.id }, data: { score: scores[i] } });
  for (const [j, n] of opts.newPairs.entries()) {
    const jpg = await pairToJpegs(n.pair);
    const id = crypto.randomUUID();
    const beforeKey = `presets/pairs/${id}-before.jpg`;
    const afterKey = `presets/pairs/${id}-after.jpg`;
    await Promise.all([storage().put(beforeKey, jpg.before, "image/jpeg"), storage().put(afterKey, jpg.after, "image/jpeg")]);
    await db.colorPresetPair.create({ data: { id, presetId: preset.p.id, name: n.name.slice(0, 120), beforeKey, afterKey, score: scores[old.length + j] } });
  }
  return { preset: preset.p, scores, fitScore, coverage };
}

/** Hapus pasangan lalu latih ulang dari sisa pasangan. */
export async function removePair(pairId: string) {
  const pair = await db.colorPresetPair.findUnique({ where: { id: pairId } });
  if (!pair) return null;
  const count = await db.colorPresetPair.count({ where: { presetId: pair.presetId } });
  if (count <= 1) throw new Error("Minimal 1 pasangan foto. Hapus presetnya jika tidak dipakai.");
  await db.colorPresetPair.delete({ where: { id: pairId } });
  await Promise.all([pair.beforeKey, pair.afterKey].map((k) => storage().remove(k).catch(() => {})));
  return calibrate({ presetId: pair.presetId, newPairs: [] });
}
