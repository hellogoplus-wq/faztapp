// Uji kalibrasi preset dari pasangan foto + peringatan HALD.
//   BASE_URL=http://localhost:3000 node e2e/calibrate.js   (server uji)
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const path = require("path");
const fs = require("fs");
const sharp = require("sharp");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "owner@fazt.photo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ganti-password-ini";
const DB = process.env.TEST_DATABASE_URL || "postgresql://fazt:fazt@localhost:5432/fazt";
const OUT = path.join(__dirname, "output", "calib");
fs.mkdirSync(OUT, { recursive: true });
const RUN = Date.now().toString(36).slice(-5).toUpperCase();
const sql = (q) => execFileSync("psql", [DB, "-qtAc", q]).toString().trim();
const seen = (loc, timeout = 10000) => loc.first().waitFor({ timeout }).then(() => true).catch(() => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error("GAGAL: " + msg);
  console.log("✓", msg);
};
const toast = (page, text, t = 10000) => seen(page.locator("[data-sonner-toast]", { hasText: text }), t);

// "Preset Lightroom" yang ingin ditiru: airy, hangat, kontras turun.
const preset = (s) => s.linear([0.8, 0.78, 0.74], [56, 52, 46]).modulate({ saturation: 0.88 });
async function photo(seed, file) {
  const w = 1200, h = 800, px = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      px[i] = 128 + 120 * Math.sin((x + seed * 37) / 61);
      px[i + 1] = 128 + 110 * Math.sin((y + seed * 13) / 43 + x / 120);
      px[i + 2] = 128 + 100 * Math.cos((x * y) / 15000 + seed);
    }
  const base = sharp(px, { raw: { width: w, height: h, channels: 3 } }).blur(3);
  const before = path.join(OUT, `${file}-sebelum.jpg`), after = path.join(OUT, `${file}-sesudah.jpg`);
  await base.clone().jpeg({ quality: 92 }).toFile(before);
  await preset(sharp(await base.clone().png().toBuffer())).jpeg({ quality: 92 }).toFile(after);
  return [before, after];
}

(async () => {
  const pairs = await Promise.all([1, 2, 3].map((k) => photo(k, `foto${k}`)));
  const browser = await chromium.launch();
  const errors = [];
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 90)));
  await page.goto(`${BASE}/admin/login`);
  await page.fill("#email", ADMIN_EMAIL);
  await page.fill("#password", ADMIN_PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/admin`);

  await page.goto(`${BASE}/admin/preset`);
  const form = page.locator("[data-testid=calibrate-new]");
  await form.locator("#cal-name").fill(`Airy ${RUN}`);
  await form.locator("#cal-source").selectOption("LR_EXPORT");
  await form.getByRole("button", { name: "Tambah pasangan" }).click();
  await form.getByLabel("Sebelum 1").setInputFiles(pairs[0][0]);
  await form.getByLabel("Sesudah 1 (Lightroom)").setInputFiles(pairs[0][1]);
  await form.getByLabel("Sebelum 2").setInputFiles(pairs[1][0]);
  await form.getByRole("button", { name: "Latih preset" }).click();
  ok(await toast(page, "Setiap pasangan butuh foto sebelum DAN sesudah"), "pasangan tidak lengkap ditolak");
  await form.getByLabel("Sesudah 2 (Lightroom)").setInputFiles(pairs[1][1]);
  await form.getByRole("button", { name: "Latih preset" }).click();
  ok(await toast(page, "Preset dilatih dari pasangan foto", 90000), "preset dilatih dari 2 pasangan foto");
  await page.reload();
  const card = page.locator("[data-testid=preset]", { hasText: `Airy ${RUN}` });
  const score = card.locator("[data-testid=preset-score]");
  ok(await seen(score.getByText(/Sangat mirip Lightroom|Mirip Lightroom/)), "skor uji silang: mirip Lightroom");
  ok(await seen(card.getByText("dari export Lightroom tanpa preset")), "sumber foto 'sebelum' tercatat");
  ok((await score.locator("li").count()) === 2, "2 pasangan tersimpan");

  await score.getByText("Tambah pasangan foto & latih ulang").click();
  const add = card.locator("[data-testid=calibrate-add]");
  await add.getByLabel("Sebelum 1").setInputFiles(pairs[2][0]);
  await add.getByLabel("Sesudah 1 (Lightroom)").setInputFiles(pairs[2][1]);
  await add.getByRole("button", { name: "Tambah & latih ulang" }).click();
  ok(await toast(page, "Preset dilatih", 90000), "tambah pasangan ke-3 & latih ulang");
  await page.reload();
  ok((await card.locator("[data-testid=preset-score] li").count()) === 3, "3 pasangan tersimpan");

  // Pasangan ter-crop ditolak.
  const cropped = path.join(OUT, "crop.jpg");
  await sharp(pairs[0][1]).extract({ left: 0, top: 0, width: 1200, height: 600 }).toFile(cropped);
  await card.locator("[data-testid=preset-score]").getByText("Tambah pasangan foto & latih ulang").click();
  await add.getByLabel("Sebelum 1").setInputFiles(pairs[0][0]);
  await add.getByLabel("Sesudah 1 (Lightroom)").setInputFiles(cropped);
  await add.getByRole("button", { name: "Tambah & latih ulang" }).click();
  ok(await toast(page, "tidak sebanding"), "pasangan yang ter-crop ditolak");

  page.once("dialog", (d) => d.accept());
  await card.locator("[data-testid=preset-score] li").first().getByRole("button", { name: /Hapus pasangan/ }).click();
  ok(await toast(page, "Pasangan dihapus, preset dilatih ulang", 90000), "hapus pasangan → latih ulang");

  // Akurasi: preset hasil kalibrasi pada foto baru yang belum pernah dilihat.
  const presetId = sql(`select id from "ColorPreset" where name='Airy ${RUN}'`);
  const [nb, na] = await photo(7, "baru");
  const res = await page.request.post(`${BASE}/api/admin/preset/${presetId}/try?strength=100`, { multipart: { file: { name: "baru.jpg", mimeType: "image/jpeg", buffer: fs.readFileSync(nb) } } });
  const outImg = await sharp(await res.body()).resize(600).raw().toBuffer();
  const target = await sharp(na).resize(600).raw().toBuffer();
  let err = 0;
  for (let i = 0; i < target.length; i++) err += Math.abs(outImg[i] - target[i]);
  ok(err / target.length < 6, `foto baru mirip target Lightroom (selisih ${(err / target.length).toFixed(1)})`);

  // HALD bermasalah (JPG + tint magenta) → peringatan.
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByText("Cara 2 (lanjutan): HALD").click().then(() => page.getByRole("link", { name: /Download HALD/ }).click())]);
  const hald = path.join(OUT, "hald.png");
  await dl.saveAs(hald);
  const bad = path.join(OUT, "hald-magenta.jpg");
  await sharp(hald).linear([1.1, 0.95, 1.08], [6, 0, 6]).jpeg({ quality: 95 }).toFile(bad);
  const haldForm = page.locator("section", { hasText: "Tambah preset HALD / .cube" }).last();
  await haldForm.locator("input[name=name]").fill(`Hald ${RUN}`);
  await haldForm.locator("input[name=file]").setInputFiles(bad);
  await haldForm.getByRole("button", { name: /Buat preset/ }).click();
  ok(await toast(page, "ada masalah", 20000), "HALD JPG bermagenta: diberi peringatan");
  await page.reload();
  const warn = page.locator("[data-testid=preset]", { hasText: `Hald ${RUN}` }).locator("[data-testid=preset-warnings]");
  ok(await seen(warn.getByText(/berformat JPG/)) && (await seen(warn.getByText(/ungu-magenta/))), "panel peringatan: JPG + putih jadi ungu");

  await page.locator("[data-testid=preset]", { hasText: `Airy ${RUN}` }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(OUT, "preset-page.png"), fullPage: false });
  sql(`delete from "ColorPreset" where name in ('Airy ${RUN}','Hald ${RUN}')`);
  ok(errors.length === 0, `tidak ada error JS ${errors.join(" | ")}`);
  await browser.close();
  console.log("\nSEMUA UJI KALIBRASI LOLOS");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
