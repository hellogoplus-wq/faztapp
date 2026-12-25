import "server-only";
import sharp from "sharp";

/**
 * Pratinjau ber-watermark untuk galeri yang belum lunas: teks "FAZT PHOTO · PREVIEW" diagonal berulang
 * + pita bawah "Lunasi untuk download". Resolusi dibatasi supaya tidak layak cetak.
 */
export async function watermark(input: Buffer, maxSide = 1600): Promise<Buffer> {
  const base = sharp(input).rotate().resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true });
  const { data, info } = await base.jpeg({ quality: 82 }).toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  const fs = Math.max(18, Math.round(Math.min(w, h) / 14));
  const step = fs * 15;
  const rows: string[] = [];
  for (let y = -h; y < h * 2; y += fs * 4.5) {
    for (let x = -w; x < w * 2; x += step) {
      rows.push(`<text x="${x}" y="${y}">FAZT PHOTO · PREVIEW</text>`);
    }
  }
  const band = Math.round(fs * 1.9);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <g transform="rotate(-30 ${w / 2} ${h / 2})" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="${fs}"
     fill="#ffffff" fill-opacity="0.38" stroke="#000000" stroke-opacity="0.18" stroke-width="${Math.max(1, fs / 30)}">${rows.join("")}</g>
  <rect x="0" y="${h - band}" width="${w}" height="${band}" fill="#0200A9" fill-opacity="0.82"/>
  <text x="${w / 2}" y="${h - band / 2}" dominant-baseline="middle" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif"
     font-weight="700" font-size="${Math.round(fs * 0.62)}" fill="#ffffff">fazt.photo · PREVIEW · lunasi untuk download</text>
</svg>`;
  return sharp(data).composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).jpeg({ quality: 80 }).toBuffer();
}
