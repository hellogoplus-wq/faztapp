// Membuat peta daratan (equirectangular) untuk globe titik-titik di fitur review.
// Sekali jalan: node scripts/make-globe.mjs  →  public/globe/land.png
import { createRequire } from "node:module";
import { geoEquirectangular, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import sharp from "sharp";

const require = createRequire(import.meta.url);
const world = require("world-atlas/land-50m.json");
const W = 1024;
const H = 512;
const land = feature(world, world.objects.land);
const proj = geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]);
const d = geoPath(proj)(land);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#000"/><path d="${d}" fill="#fff"/></svg>`;
await sharp(Buffer.from(svg)).greyscale().png({ compressionLevel: 9, palette: true, colors: 2 }).toFile("public/globe/land.png");
console.log("public/globe/land.png");
