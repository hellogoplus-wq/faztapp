import { readFile } from "node:fs/promises";
import path from "node:path";

const fontDir = path.join(process.cwd(), "node_modules/@fontsource/montserrat/files");

/** Font Montserrat (brand) untuk ImageResponse: 500 isi, 800 judul. */
export async function ogFonts() {
  const [m500, m800] = await Promise.all([readFile(path.join(fontDir, "montserrat-latin-500-normal.woff")), readFile(path.join(fontDir, "montserrat-latin-800-normal.woff"))]);
  return [
    { name: "Montserrat", data: m500, weight: 500 as const, style: "normal" as const },
    { name: "Montserrat", data: m800, weight: 800 as const, style: "normal" as const },
  ];
}

/** Kartu OpenGraph 1200×630 bergaya brand Fazt (dipakai next/og ImageResponse). */
export async function ogCard({ title, subtitle, badge, footer, bg }: { title: string; subtitle: string; badge?: string; footer?: string; bg?: string }) {
  const logo = await readFile(path.join(process.cwd(), "public/icons/icon-192.png"));
  const src = `data:image/png;base64,${logo.toString("base64")}`;
  const dots = "radial-gradient(rgba(255,255,255,0.14) 2px, transparent 2px)";
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, position: "relative", background: "#0200A9", ...(bg ? {} : { backgroundImage: dots, backgroundSize: "36px 36px" }), color: "white", fontFamily: "Montserrat", fontWeight: 500 }}>
      {bg && <img src={bg} width={1200} height={630} alt="" style={{ position: "absolute", top: 0, left: 0, width: 1200, height: 630, objectFit: "cover" }} />}
      {bg && <div style={{ position: "absolute", top: 0, left: 0, width: 1200, height: 630, display: "flex", backgroundImage: "linear-gradient(to top, rgba(2,0,169,0.92), rgba(2,0,169,0.35))" }} />}
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <img src={src} width={84} height={84} style={{ borderRadius: 18, background: "white" }} alt="" />
        <span style={{ fontSize: 44, fontWeight: 800, letterSpacing: 2 }}>FAZT</span>
        {badge && <span style={{ marginLeft: "auto", background: "white", color: "#0200A9", fontSize: 30, fontWeight: 700, padding: "10px 26px", borderRadius: 999 }}>{badge}</span>}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <span style={{ fontSize: 84, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>{title}</span>
        <span style={{ fontSize: 34, opacity: 0.85 }}>{subtitle}</span>
      </div>
      <span style={{ fontSize: 28, opacity: 0.7 }}>{footer ?? "Fazt jadinya, abadi kenangannya · galeri siap 24 jam"}</span>
    </div>
  );
}
