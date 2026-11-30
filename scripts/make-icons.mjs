// Ikon PWA dari logo: node scripts/make-icons.mjs → public/icons/*
import sharp from "sharp";

const logo = await sharp("public/logo.webp").trim({ threshold: 20 }).png().toBuffer();
async function icon(size, pad, file) {
  const inner = Math.round(size * (1 - pad * 2));
  const art = await sharp(logo).resize(inner, inner, { fit: "contain", background: "#ffffff" }).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: "#ffffff" } })
    .composite([{ input: art, gravity: "center" }])
    .png()
    .toFile(`public/icons/${file}`);
}
await icon(192, 0.08, "icon-192.png");
await icon(512, 0.08, "icon-512.png");
await icon(512, 0.18, "maskable-512.png"); // zona aman 80% untuk ikon Android berbentuk bulat
await icon(180, 0.1, "apple-touch-icon.png");
console.log("ikon dibuat");
