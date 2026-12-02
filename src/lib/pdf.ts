// Generator PDF sederhana tanpa dependensi (1 halaman A4, font standar Helvetica).
// Cukup untuk dokumen bisnis: teks, garis, kotak berwarna, rata kanan.

const W_REG: Record<string, number> = { " ": 278, ".": 278, ",": 278, ":": 278, "-": 333, "(": 333, ")": 333, "/": 278, "%": 889, "@": 1015, "#": 556, "+": 584, "&": 667, "'": 191, i: 222, l: 222, j: 222, f: 278, t: 278, r: 333, I: 278, J: 500, m: 833, w: 722, M: 833, W: 944, R: 722, D: 722, N: 722, H: 722, U: 722, C: 722, G: 778, O: 778, Q: 778, A: 667, B: 667, E: 667, K: 667, P: 667, S: 667, V: 667, X: 667, Y: 667, F: 611, T: 611, Z: 611, L: 556 };
const W_BOLD: Record<string, number> = { ...W_REG, i: 278, l: 278, j: 278, f: 333, t: 333, r: 389, I: 278, p: 611, b: 611, d: 611, g: 611, h: 611, n: 611, o: 611, q: 611, u: 611, R: 722 };

/** Ganti karakter di luar WinAnsi sederhana agar aman di font standar. */
export const pdfSafe = (s: string) =>
  s
    .replace(/[·•]/g, "-")
    .replace(/[–—]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, "...")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "");

const esc = (s: string) => pdfSafe(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

export function textWidth(s: string, size: number, bold = false) {
  const t = bold ? W_BOLD : W_REG;
  let w = 0;
  for (const ch of pdfSafe(s)) w += t[ch] ?? 556;
  return (w / 1000) * size;
}

type RGB = [number, number, number];
export const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const c3 = (c: RGB) => c.map((v) => v.toFixed(3)).join(" ");

export class PdfPage {
  readonly width = 595.28;
  readonly height = 841.89;
  private ops: string[] = [];
  /** y dihitung dari atas halaman (lebih mudah dibaca). */
  text(s: string, x: number, y: number, o: { size?: number; bold?: boolean; color?: RGB; align?: "left" | "right" | "center" } = {}) {
    const size = o.size ?? 10;
    const w = textWidth(s, size, o.bold);
    const tx = o.align === "right" ? x - w : o.align === "center" ? x - w / 2 : x;
    this.ops.push(`BT /${o.bold ? "F2" : "F1"} ${size} Tf ${c3(o.color ?? [0.1, 0.1, 0.1])} rg ${tx.toFixed(2)} ${(this.height - y).toFixed(2)} Td (${esc(s)}) Tj ET`);
    return w;
  }
  /** Teks yang dibungkus ke beberapa baris; mengembalikan y setelah baris terakhir. */
  wrap(s: string, x: number, y: number, maxW: number, o: { size?: number; bold?: boolean; color?: RGB; lineGap?: number } = {}) {
    const size = o.size ?? 10;
    const lh = size * (o.lineGap ?? 1.4);
    for (const para of pdfSafe(s).split(/\n/)) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (textWidth(next, size, o.bold) > maxW && line) {
          this.text(line, x, y, o);
          y += lh;
          line = word;
        } else line = next;
      }
      this.text(line, x, y, o);
      y += lh;
    }
    return y;
  }
  rect(x: number, y: number, w: number, h: number, fill: RGB) {
    this.ops.push(`${c3(fill)} rg ${x.toFixed(2)} ${(this.height - y - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  }
  line(x1: number, y1: number, x2: number, y2: number, color: RGB = [0.85, 0.85, 0.85], width = 0.7) {
    this.ops.push(`${c3(color)} RG ${width} w ${x1.toFixed(2)} ${(this.height - y1).toFixed(2)} m ${x2.toFixed(2)} ${(this.height - y2).toFixed(2)} l S`);
  }
  toBuffer(meta: { title?: string } = {}) {
    const content = this.ops.join("\n");
    const objs = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.width} ${this.height}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
      `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
      `<< /Title (${esc(meta.title ?? "Dokumen")}) /Producer (Fazt Photo) /CreationDate (D:${new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)}Z) >>`,
    ];
    let out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
    const offsets: number[] = [];
    objs.forEach((o, i) => {
      offsets.push(Buffer.byteLength(out, "latin1"));
      out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    });
    const xref = Buffer.byteLength(out, "latin1");
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${objs.length} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Buffer.from(out, "latin1");
  }
}
