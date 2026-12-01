// Kalibrasi preset dari pasangan foto: "sebelum" (export Lightroom tanpa preset / JPG kamera) → "sesudah"
// (hasil preset Fazt di Lightroom). Sistem mempelajari pemetaan warnanya menjadi 3D LUT.
// Menangkap white balance, profile, kurva, HSL, color grading, dan sebagian besar Highlights/Shadows.
import sharp from "sharp";
import { applyLut, type Lut } from "./lut";

export type Pair = { before: Uint8Array; after: Uint8Array; w: number; h: number };

/** Baca sepasang foto, samakan ukuran (maks. sisi panjang `maxSide`). Tolak bila rasio beda (ter-crop). */
export async function loadPair(beforeBuf: Buffer, afterBuf: Buffer, maxSide = 1600): Promise<Pair> {
  const prep = (b: Buffer) => sharp(b).rotate().toColourspace("srgb").removeAlpha();
  const size = async (b: Buffer) => {
    const m = await sharp(b).metadata().catch(() => null);
    if (!m?.width || !m.height) throw new Error("File bukan gambar yang valid");
    return (m.orientation ?? 1) >= 5 ? { width: m.height, height: m.width } : { width: m.width, height: m.height };
  };
  const [ib, ia] = await Promise.all([size(beforeBuf), size(afterBuf)]);
  const rb = ib.width / ib.height;
  const ra = ia.width / ia.height;
  if (Math.abs(rb - ra) / rb > 0.015) {
    throw new Error(`Ukuran foto sebelum (${ib.width}×${ib.height}) dan sesudah (${ia.width}×${ia.height}) tidak sebanding. Jangan crop/rotate saat export.`);
  }
  const scale = Math.min(1, maxSide / Math.max(ib.width, ib.height));
  const w = Math.max(16, Math.round(ib.width * scale));
  const h = Math.max(16, Math.round(ib.height * scale));
  const [b, a] = await Promise.all([
    prep(beforeBuf).resize(w, h, { fit: "fill" }).raw().toBuffer(),
    prep(afterBuf).resize(w, h, { fit: "fill" }).raw().toBuffer(),
  ]);
  return { before: new Uint8Array(b), after: new Uint8Array(a), w, h };
}

/** Encode pasangan ke JPG kecil untuk disimpan (bisa dilatih ulang nanti). */
export async function pairToJpegs(p: Pair) {
  const enc = (px: Uint8Array) => sharp(Buffer.from(px), { raw: { width: p.w, height: p.h, channels: 3 } }).jpeg({ quality: 93, chromaSubsampling: "4:4:4" }).toBuffer();
  return { before: await enc(p.before), after: await enc(p.after) };
}

export async function pairFromJpegs(before: Buffer, after: Buffer): Promise<Pair> {
  return loadPair(before, after, 100_000);
}

/**
 * Latih LUT N³ dari pasangan foto. Yang dipelajari adalah *selisih* (sesudah − sebelum) per warna;
 * warna yang tidak ada di foto diisi dari tetangganya (difusi), sehingga perubahan tetap halus.
 * Piksel di tepi objek (gradien tajam) dilewati: rentan geser karena texture/clarity/sharpening.
 */
export async function fitLut(pairs: Pair[], N = 33): Promise<{ lut: Lut; coverage: number }> {
  const cells = N ** 3;
  const acc = new Float64Array(cells * 3);
  const wsum = new Float64Array(cells);
  const s = (N - 1) / 255;
  for (const p of pairs) {
    await new Promise((r) => setImmediate(r));
    const { before: src, after: dst, w, h } = p;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = (y * w + x) * 3;
        const lum = (j: number) => 0.3 * src[j] + 0.59 * src[j + 1] + 0.11 * src[j + 2];
        const gx = lum(i + 3) - lum(i - 3);
        const gy = lum(i + w * 3) - lum(i - w * 3);
        if (gx * gx + gy * gy > 900) continue; // tepi tajam
        const fr = src[i] * s, fg = src[i + 1] * s, fb = src[i + 2] * s;
        const r0 = Math.floor(fr), g0 = Math.floor(fg), b0 = Math.floor(fb);
        const dr = fr - r0, dg = fg - g0, db = fb - b0;
        const o0 = dst[i] - src[i], o1 = dst[i + 1] - src[i + 1], o2 = dst[i + 2] - src[i + 2];
        for (let c = 0; c < 8; c++) {
          const ir = c & 1, ig = (c >> 1) & 1, ib = (c >> 2) & 1;
          const wt = (ir ? dr : 1 - dr) * (ig ? dg : 1 - dg) * (ib ? db : 1 - db);
          if (wt < 1e-4) continue;
          const cell = Math.min(N - 1, r0 + ir) + Math.min(N - 1, g0 + ig) * N + Math.min(N - 1, b0 + ib) * N * N;
          wsum[cell] += wt;
          acc[cell * 3] += wt * o0;
          acc[cell * 3 + 1] += wt * o1;
          acc[cell * 3 + 2] += wt * o2;
        }
      }
    }
  }
  const known = new Float32Array(cells);
  const data0 = new Float32Array(cells * 3);
  let covered = 0;
  for (let c = 0; c < cells; c++) {
    if (wsum[c] > 0.5) covered++;
    known[c] = Math.min(1, wsum[c] / 6);
    if (wsum[c] > 0) for (let k = 0; k < 3; k++) data0[c * 3 + k] = acc[c * 3 + k] / wsum[c];
  }
  // Difusi: sel berdata tetap dekat datanya, sel kosong mengikuti tetangga.
  let off = data0.slice();
  let next = new Float32Array(cells * 3);
  const N2 = N * N;
  for (let it = 0; it < 220; it++) {
    for (let b = 0; b < N; b++) {
      for (let g = 0; g < N; g++) {
        for (let r = 0; r < N; r++) {
          const c = r + g * N + b * N2;
          let cnt = 0, s0 = 0, s1 = 0, s2 = 0;
          const add = (n: number) => {
            s0 += off[n * 3]; s1 += off[n * 3 + 1]; s2 += off[n * 3 + 2]; cnt++;
          };
          if (r > 0) add(c - 1);
          if (r < N - 1) add(c + 1);
          if (g > 0) add(c - N);
          if (g < N - 1) add(c + N);
          if (b > 0) add(c - N2);
          if (b < N - 1) add(c + N2);
          const kw = known[c];
          next[c * 3] = kw * (0.8 * data0[c * 3] + 0.2 * (s0 / cnt)) + (1 - kw) * (s0 / cnt);
          next[c * 3 + 1] = kw * (0.8 * data0[c * 3 + 1] + 0.2 * (s1 / cnt)) + (1 - kw) * (s1 / cnt);
          next[c * 3 + 2] = kw * (0.8 * data0[c * 3 + 2] + 0.2 * (s2 / cnt)) + (1 - kw) * (s2 / cnt);
        }
      }
    }
    [off, next] = [next, off];
    if (it % 10 === 9) await new Promise((r) => setImmediate(r)); // jangan blok server
  }
  const data = new Uint8Array(cells * 3);
  for (let c = 0; c < cells; c++) {
    const base = [c % N, Math.floor(c / N) % N, Math.floor(c / N2)];
    for (let k = 0; k < 3; k++) data[c * 3 + k] = Math.max(0, Math.min(255, Math.round((base[k] * 255) / (N - 1) + off[c * 3 + k])));
  }
  return { lut: { size: N, data }, coverage: covered / cells };
}

/** Selisih rata-rata (0–255) antara hasil LUT dan target. */
export async function pairError(lut: Lut, p: Pair): Promise<number> {
  const out = await applyLut(p.before, lut);
  let s = 0;
  for (let i = 0; i < out.length; i++) s += Math.abs(out[i] - p.after[i]);
  return s / out.length;
}

function halves(p: Pair): [Pair, Pair] {
  const mid = Math.floor(p.w / 2);
  const cut = (x0: number, x1: number): Pair => {
    const w = x1 - x0;
    const b = new Uint8Array(w * p.h * 3);
    const a = new Uint8Array(w * p.h * 3);
    for (let y = 0; y < p.h; y++) {
      b.set(p.before.subarray((y * p.w + x0) * 3, (y * p.w + x1) * 3), y * w * 3);
      a.set(p.after.subarray((y * p.w + x0) * 3, (y * p.w + x1) * 3), y * w * 3);
    }
    return { before: b, after: a, w, h: p.h };
  };
  return [cut(0, mid), cut(mid, p.w)];
}

/**
 * Skor jujur per pasangan: LUT dilatih TANPA pasangan itu lalu diuji padanya (leave-one-out).
 * Dengan 1 pasangan: latih separuh kiri, uji separuh kanan.
 */
export async function crossValidate(pairs: Pair[]): Promise<number[]> {
  if (pairs.length === 1) {
    const [l, r] = halves(pairs[0]);
    return [await pairError((await fitLut([l])).lut, r)];
  }
  const out: number[] = [];
  for (let i = 0; i < pairs.length; i++) {
    const { lut } = await fitLut(pairs.filter((_, j) => j !== i));
    out.push(await pairError(lut, pairs[i]));
  }
  return out;
}

export function scoreLabel(err: number | null | undefined) {
  if (err == null) return { label: "–", tone: "muted" as const };
  if (err < 5) return { label: "Sangat mirip Lightroom", tone: "good" as const };
  if (err < 8) return { label: "Mirip Lightroom", tone: "good" as const };
  if (err < 12) return { label: "Cukup mirip", tone: "warn" as const };
  return { label: "Kurang mirip: tambah pasangan foto", tone: "bad" as const };
}

/** Pemeriksaan LUT (untuk HALD/.cube): warna netral bergeser & highlight terpotong. */
export async function lutWarnings(lut: Lut, opts: { jpeg?: boolean } = {}): Promise<string[]> {
  const w: string[] = [];
  if (opts.jpeg) w.push("File HALD berformat JPG: export ulang sebagai PNG atau TIFF agar warna tidak tercampur.");
  let worst = 0;
  let clip = false;
  for (const v of [60, 110, 160, 200, 235]) {
    const o = await applyLut(new Uint8Array([v, v, v]), lut);
    // Ungu/magenta = R dan B sama-sama di atas G; hijau = G di atas R dan B.
    // (Grade hangat/dingin menaikkan salah satu saja, jadi tidak ikut ditandai.)
    const magenta = Math.min(o[0], o[2]) - o[1];
    const green = o[1] - Math.max(o[0], o[2]);
    const shift = magenta > 0 ? magenta : green > 0 ? -green : 0;
    if (Math.abs(shift) > Math.abs(worst)) worst = shift;
    if (v === 200 && (o[0] >= 254 || o[1] >= 254 || o[2] >= 254)) clip = true;
  }
  if (worst > 8) w.push(`Warna putih/abu bergeser ke ungu-magenta (${Math.round(worst)} poin). Biasanya karena Temp/Tint dari RAW ikut di preset. Gunakan Kalibrasi pasangan foto.`);
  if (worst < -8) w.push(`Warna putih/abu bergeser ke hijau (${Math.round(-worst)} poin). Cek Temp/Tint di preset, atau gunakan Kalibrasi pasangan foto.`);
  if (clip) w.push("Highlight terpotong (putih jadi 255). Slider Highlights/Whites/Shadows di Lightroom bekerja per area dan tidak bisa ditiru HALD. Gunakan Kalibrasi pasangan foto.");
  return w;
}
