import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { applyLut, deserializeLut, exposureCurve, haldIdentity, lutFromCube, lutFromHald, serializeLut, tonePhoto } from "../src/lib/lut";

// "Preset Lightroom" tiruan: warna hangat + saturasi + kontras (transformasi per-piksel yang diketahui).
const preset = (img: sharp.Sharp) => img.modulate({ saturation: 1.3, brightness: 1.04 }).linear([1.08, 1.0, 0.9], [6, 2, -4]);

async function sample() {
  const w = 300, h = 200;
  const px = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      px[i] = (x * 255) / w;
      px[i + 1] = (y * 255) / h;
      px[i + 2] = ((x + y) * 255) / (w + h);
    }
  return { px, w, h };
}
const mae = (a: Uint8Array, b: Uint8Array) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;

describe("auto-tone LUT", () => {
  it("HALD identitas 512×512 → LUT 64, hasilnya tidak mengubah warna", async () => {
    const hald = await haldIdentity(8);
    const meta = await sharp(hald).metadata();
    expect([meta.width, meta.height]).toEqual([512, 512]);
    const lut = await lutFromHald(hald);
    expect(lut.size).toBe(64);
    const { px } = await sample();
    const out = await applyLut(px, lut);
    expect(mae(px, out)).toBeLessThan(0.6);
  });

  it("preset yang diterapkan ke HALD = preset yang diterapkan langsung ke foto", async () => {
    const hald = await haldIdentity(8);
    const graded = await preset(sharp(hald)).png().toBuffer(); // seperti export dari Lightroom
    const lut = await lutFromHald(graded);
    const { px, w, h } = await sample();
    const viaLut = await applyLut(px, lut);
    const direct = await preset(sharp(px, { raw: { width: w, height: h, channels: 3 } })).raw().toBuffer();
    expect(mae(new Uint8Array(direct), viaLut)).toBeLessThan(2);
  });

  it("strength 0 = foto asli, simpan/baca LUT tidak berubah", async () => {
    const lut = await lutFromHald(await preset(sharp(await haldIdentity(8))).png().toBuffer());
    const { px } = await sample();
    expect(mae(px, await applyLut(px, lut, 0))).toBe(0);
    expect(deserializeLut(serializeLut(lut)).data).toEqual(lut.data);
  });

  it("membaca .cube", () => {
    const cube = ["TITLE \"uji\"", "LUT_3D_SIZE 2", "0 0 0", "1 0 0", "0 1 0", "1 1 0", "0 0 1", "1 0 1", "0 1 1", "1 1 1"].join("\n");
    const lut = lutFromCube(cube);
    expect(lut.size).toBe(2);
    expect(Array.from(lut.data.slice(3, 6))).toEqual([255, 0, 0]);
    expect(() => lutFromCube("LUT_3D_SIZE 2\n0 0 0")).toThrow();
  });

  it("ukuran bukan HALD ditolak", async () => {
    const png = await sharp({ create: { width: 600, height: 400, channels: 3, background: "#888" } }).png().toBuffer();
    await expect(lutFromHald(png)).rejects.toThrow(/persegi/);
  });

  it("auto-exposure mencerahkan foto gelap, tidak mengubah foto normal", () => {
    expect(exposureCurve(new Uint8Array(3000).fill(40))![40]).toBeGreaterThan(55);
    expect(exposureCurve(new Uint8Array(3000).fill(115))).toBeNull();
    expect(exposureCurve(new Uint8Array(3000).fill(235))![200]).toBeGreaterThan(185);
  });

  it("foto 24 MP diproses dalam waktu wajar", async () => {
    const lut = await lutFromHald(await preset(sharp(await haldIdentity(8))).png().toBuffer());
    const jpg = await sharp({ create: { width: 6000, height: 4000, channels: 3, background: { r: 120, g: 100, b: 90 } } }).jpeg().toBuffer();
    const t = Date.now();
    const out = await tonePhoto(jpg, { lut, strength: 100, autoExposure: true });
    const ms = Date.now() - t;
    console.log(`24MP auto-tone: ${ms} ms`);
    const meta = await sharp(out).metadata();
    expect([meta.width, meta.height]).toEqual([6000, 4000]);
    expect(ms).toBeLessThan(20000);
  }, 30000);
});
