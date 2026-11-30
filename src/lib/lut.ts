// Auto-tone: 3D LUT dari preset Lightroom.
//
// Cara mendapat LUT tanpa Photoshop: buka gambar "HALD identity" di Lightroom, terapkan preset Fazt,
// export sebagai PNG/TIFF/JPG kualitas 100 (ukuran asli, tanpa crop/watermark). Setiap piksel HALD
// mewakili satu warna, jadi hasil export = "kamus warna" preset tersebut. File .cube juga didukung.
import sharp from "sharp";

export type Lut = { size: number; data: Uint8Array }; // urutan: r tercepat, lalu g, lalu b

/** Gambar HALD identitas level L (kubus L², gambar L³ × L³). Level 8 → 512×512, kubus 64. */
export async function haldIdentity(level = 8): Promise<Buffer> {
  const n = level * level;
  const w = level * level * level;
  const px = Buffer.alloc(w * w * 3);
  for (let i = 0; i < n * n * n; i++) {
    const r = i % n;
    const g = Math.floor(i / n) % n;
    const b = Math.floor(i / (n * n));
    px[i * 3] = Math.round((r * 255) / (n - 1));
    px[i * 3 + 1] = Math.round((g * 255) / (n - 1));
    px[i * 3 + 2] = Math.round((b * 255) / (n - 1));
  }
  return sharp(px, { raw: { width: w, height: w, channels: 3 } }).png({ compressionLevel: 9 }).toBuffer();
}

/** Baca HALD hasil export Lightroom → LUT. */
export async function lutFromHald(file: Buffer): Promise<Lut> {
  const { data, info } = await sharp(file).toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== info.height) throw new Error("Gambar HALD harus persegi. Export tanpa crop & ukuran asli.");
  const level = Math.round(Math.cbrt(info.width));
  if (level ** 3 !== info.width || level < 4 || level > 16) {
    throw new Error(`Ukuran ${info.width}×${info.height} bukan HALD. Pakai file HALD dari panel (512×512) dan export ukuran asli.`);
  }
  const size = level * level;
  return { size, data: new Uint8Array(data.buffer, data.byteOffset, size * size * size * 3).slice() };
}

/** Baca file .cube (Adobe/Resolve) → LUT. */
export function lutFromCube(text: string): Lut {
  let size = 0;
  let min = [0, 0, 0];
  let max = [1, 1, 1];
  const vals: number[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const [k, ...rest] = line.split(/\s+/);
    if (k === "LUT_3D_SIZE") size = Number(rest[0]);
    else if (k === "LUT_1D_SIZE") throw new Error("LUT 1D tidak didukung, pakai LUT 3D");
    else if (k === "DOMAIN_MIN") min = rest.map(Number);
    else if (k === "DOMAIN_MAX") max = rest.map(Number);
    else if (/^[-\d.]/.test(k)) vals.push(Number(k), Number(rest[0]), Number(rest[1]));
  }
  if (!size || size < 2 || size > 65) throw new Error("File .cube tidak valid (LUT_3D_SIZE)");
  if (vals.length !== size ** 3 * 3 || vals.some((v) => !Number.isFinite(v))) throw new Error("Isi file .cube tidak lengkap");
  const data = new Uint8Array(vals.length);
  for (let i = 0; i < vals.length; i++) {
    const c = i % 3;
    const v = (vals[i] - min[c]) / (max[c] - min[c] || 1);
    data[i] = Math.max(0, Math.min(255, Math.round(v * 255)));
  }
  return { size, data };
}

const MAGIC = Buffer.from("FZLUT1");
export function serializeLut(l: Lut): Buffer {
  return Buffer.concat([MAGIC, Buffer.from([l.size]), Buffer.from(l.data)]);
}
export function deserializeLut(b: Buffer): Lut {
  if (!b.subarray(0, 6).equals(MAGIC)) throw new Error("File LUT rusak");
  const size = b[6];
  return { size, data: new Uint8Array(b.subarray(7, 7 + size ** 3 * 3)) };
}

/** Kurva eksposur otomatis ringan: geser terang rata-rata ke ~45% tanpa membakar highlight. */
export function exposureCurve(rgb: Uint8Array, target = 0.45): Uint8Array | null {
  let sum = 0;
  let n = 0;
  const step = Math.max(3, Math.floor(rgb.length / 3 / 40000) * 3);
  for (let i = 0; i + 2 < rgb.length; i += step) {
    sum += (0.2126 * rgb[i] + 0.7152 * rgb[i + 1] + 0.0722 * rgb[i + 2]) / 255;
    n++;
  }
  const mean = Math.min(0.95, Math.max(0.05, sum / Math.max(1, n)));
  // Mencerahkan foto gelap boleh lebih kuat; menggelapkan dibatasi (foto high-key sering sengaja terang).
  const gamma = Math.min(1.12, Math.max(0.74, Math.log(target) / Math.log(mean)));
  if (Math.abs(gamma - 1) < 0.04) return null;
  const curve = new Uint8Array(256);
  for (let i = 0; i < 256; i++) curve[i] = Math.round(255 * Math.pow(i / 255, gamma));
  return curve;
}

/** Terapkan LUT ke buffer RGB (trilinear). Diproses bertahap supaya server tetap responsif. */
export async function applyLut(rgb: Uint8Array, lut: Lut, strength = 1, curve: Uint8Array | null = null): Promise<Uint8Array> {
  const out = new Uint8Array(rgb.length);
  const N = lut.size;
  const N2 = N * N;
  const d = lut.data;
  const s = (N - 1) / 255;
  const k = Math.max(0, Math.min(1, strength));
  const CHUNK = 3 * 400_000;
  for (let start = 0; start < rgb.length; start += CHUNK) {
    const end = Math.min(rgb.length, start + CHUNK);
    for (let i = start; i < end; i += 3) {
      let r = rgb[i];
      let g = rgb[i + 1];
      let b = rgb[i + 2];
      if (curve) {
        r = curve[r];
        g = curve[g];
        b = curve[b];
      }
      const fr = r * s, fg = g * s, fb = b * s;
      const r0 = fr | 0, g0 = fg | 0, b0 = fb | 0;
      const r1 = r0 < N - 1 ? r0 + 1 : r0, g1 = g0 < N - 1 ? g0 + 1 : g0, b1 = b0 < N - 1 ? b0 + 1 : b0;
      const dr = fr - r0, dg = fg - g0, db = fb - b0;
      const i000 = (r0 + g0 * N + b0 * N2) * 3, i100 = (r1 + g0 * N + b0 * N2) * 3;
      const i010 = (r0 + g1 * N + b0 * N2) * 3, i110 = (r1 + g1 * N + b0 * N2) * 3;
      const i001 = (r0 + g0 * N + b1 * N2) * 3, i101 = (r1 + g0 * N + b1 * N2) * 3;
      const i011 = (r0 + g1 * N + b1 * N2) * 3, i111 = (r1 + g1 * N + b1 * N2) * 3;
      for (let c = 0; c < 3; c++) {
        const c00 = d[i000 + c] + (d[i100 + c] - d[i000 + c]) * dr;
        const c10 = d[i010 + c] + (d[i110 + c] - d[i010 + c]) * dr;
        const c01 = d[i001 + c] + (d[i101 + c] - d[i001 + c]) * dr;
        const c11 = d[i011 + c] + (d[i111 + c] - d[i011 + c]) * dr;
        const c0 = c00 + (c10 - c00) * dg;
        const c1 = c01 + (c11 - c01) * dg;
        const v = c0 + (c1 - c0) * db;
        const src = c === 0 ? r : c === 1 ? g : b;
        out[i + c] = Math.round(src + (v - src) * k);
      }
    }
    if (end < rgb.length) await new Promise((res) => setImmediate(res));
  }
  return out;
}

/** Foto (JPG/PNG/WEBP/TIFF) → JPG berwarna preset, resolusi penuh. */
export async function tonePhoto(input: Buffer, preset: { lut: Lut; strength: number; autoExposure: boolean }, quality = 95): Promise<Buffer> {
  const { data, info } = await sharp(input).rotate().toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = new Uint8Array(data.buffer, data.byteOffset, data.length);
  const curve = preset.autoExposure ? exposureCurve(px) : null;
  const toned = await applyLut(px, preset.lut, preset.strength / 100, curve);
  return sharp(Buffer.from(toned.buffer, toned.byteOffset, toned.length), { raw: { width: info.width, height: info.height, channels: 3 } })
    .jpeg({ quality, mozjpeg: true })
    .withMetadata({ icc: "srgb" })
    .toBuffer();
}
