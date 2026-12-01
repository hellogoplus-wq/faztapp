import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { crossValidate, fitLut, loadPair, lutWarnings, pairError } from "../src/lib/lut-fit";
import { applyLut } from "../src/lib/lut";

// Foto sintetis bervariasi + "preset" global yang diketahui (termasuk geser magenta yang harus dipelajari, bukan dibuat-buat).
async function photo(seed: number, w = 480, h = 320) {
  const px = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      px[i] = (128 + 120 * Math.sin((x + seed * 37) / 47)) | 0;
      px[i + 1] = (128 + 110 * Math.sin((y + seed * 11) / 31 + x / 90)) | 0;
      px[i + 2] = (128 + 100 * Math.cos((x * y) / 9000 + seed)) | 0;
    }
  return sharp(px, { raw: { width: w, height: h, channels: 3 } }).blur(2);
}
const preset = (s: sharp.Sharp) => s.linear([0.85, 0.82, 0.8], [40, 38, 30]).modulate({ saturation: 0.85 });

describe("kalibrasi pasangan foto", () => {
  it("mempelajari preset global & skor uji silang kecil", async () => {
    const pairs = await Promise.all(
      [1, 2, 3].map(async (k) => {
        const p = await photo(k);
        const before = await p.clone().png().toBuffer();
        const after = await preset(sharp(before)).png().toBuffer();
        return loadPair(before, after);
      }),
    );
    const { lut, coverage } = await fitLut(pairs);
    expect(coverage).toBeGreaterThan(0.02);
    const fresh = await photo(9);
    const fb = await fresh.png().toBuffer();
    const fresh2 = await loadPair(fb, await preset(sharp(fb)).png().toBuffer());
    expect(await pairError(lut, fresh2)).toBeLessThan(4); // foto yang belum pernah dilihat
    const cv = await crossValidate(pairs);
    expect(cv.length).toBe(3);
    cv.forEach((e) => expect(e).toBeLessThan(5));
  }, 60000);

  it("menolak pasangan yang ter-crop", async () => {
    const a = await (await photo(1, 400, 300)).png().toBuffer();
    const b = await (await photo(1, 400, 200)).png().toBuffer();
    await expect(loadPair(a, b)).rejects.toThrow(/tidak sebanding/);
  });

  it("peringatan HALD: putih jadi magenta & highlight terpotong", async () => {
    const N = 17;
    const data = new Uint8Array(N ** 3 * 3);
    for (let i = 0; i < N ** 3; i++) {
      const r = (i % N) * 255 / (N - 1), g = (Math.floor(i / N) % N) * 255 / (N - 1), b = Math.floor(i / N / N) * 255 / (N - 1);
      data[i * 3] = Math.min(255, r * 1.4); data[i * 3 + 1] = g; data[i * 3 + 2] = Math.min(255, b * 1.1);
    }
    const w = await lutWarnings({ size: N, data }, { jpeg: true });
    expect(w.join(" ")).toMatch(/JPG/);
    expect(w.join(" ")).toMatch(/magenta/);
    expect(w.join(" ")).toMatch(/terpotong/);
    const id = new Uint8Array(N ** 3 * 3).map((_, j) => { const i = Math.floor(j / 3), c = j % 3; const v = [i % N, Math.floor(i / N) % N, Math.floor(i / N / N)][c]; return Math.round((v * 255) / (N - 1)); });
    expect(await lutWarnings({ size: N, data: id })).toEqual([]);
    void applyLut;
  });
});
