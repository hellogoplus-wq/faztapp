// Uji album portfolio: buat album, upload, cover, tampil di landing & /portfolio, halaman album, password download, ZIP.
//   BASE_URL=http://localhost:3000 node e2e/album.js
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const path = require("path");
const fs = require("fs");
const sharp = require("sharp");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const DB = process.env.TEST_DATABASE_URL || "postgresql://fazt:fazt@localhost:5432/fazt";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "owner@fazt.photo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ganti-password-ini";
const OUT = path.join(__dirname, "output");
fs.mkdirSync(OUT, { recursive: true });
const RUN = Date.now().toString(36).slice(-5).toLowerCase();
const sql = (q) => execFileSync("psql", [DB, "-qtAc", q]).toString().trim();
const ok = (cond, msg) => {
  if (!cond) throw new Error("GAGAL: " + msg);
  console.log("✓", msg);
};

(async () => {
  const files = [];
  for (const [i, c] of [[1, "#c0392b"], [2, "#2980b9"], [3, "#27ae60"]].entries()) {
    const f = path.join(OUT, `album-${RUN}-${i + 1}.jpg`);
    await sharp({ create: { width: 1600, height: 1200 - i * 200, channels: 3, background: c[1] } }).jpeg().toFile(f);
    files.push(f);
  }
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext();
  const admin = await ctx.newPage();
  admin.on("pageerror", (e) => errors.push(e.message));

  await admin.goto(`${BASE}/admin/login`);
  await admin.fill("#email", ADMIN_EMAIL);
  await admin.fill("#password", ADMIN_PASSWORD);
  await admin.click("button[type=submit]");
  await admin.waitForURL(/\/admin(?!\/login)/);

  // Buat album baru → diarahkan ke halaman upload
  sql(`delete from "PortfolioAlbum" where title like 'Wedding Uji %'`); // sisa uji sebelumnya
  await admin.goto(`${BASE}/admin/portfolio`);
  const summary = admin.getByText("+ Album baru");
  if (!(await admin.locator("[data-testid=album-form] input[name=title]").first().isVisible())) await summary.click();
  const title = `Wedding Uji ${RUN}`;
  const form = admin.locator("[data-testid=album-form]").first();
  await form.locator("input[name=title]").fill(title);
  await form.locator("input[name=subtitle]").fill("Rina & Dimas");
  await form.locator("textarea[name=story]").fill("Akad pagi di tepi pantai.");
  await form.locator("input[name=downloadPassword]").fill("rahasia123");
  await form.locator("button[type=submit]").click();
  await admin.waitForURL(/\/admin\/portfolio\/album\//);
  const albumId = admin.url().split("/").pop();
  const slug = sql(`select slug from "PortfolioAlbum" where id='${albumId}'`);
  ok(slug.startsWith("wedding-uji-"), `album dibuat dengan link /portfolio/album/${slug}`);
  ok(await admin.locator("[data-testid=album-pw-on]").isVisible(), "password download aktif");
  ok(sql(`select "downloadHash" like '$2%' from "PortfolioAlbum" where id='${albumId}'`) === "t", "password disimpan sebagai hash bcrypt");

  await admin.setInputFiles("input[type=file]", files);
  await admin.locator("[data-testid=album-items] figure").nth(2).waitFor({ timeout: 30000 });
  ok(Number(sql(`select count(*) from "PortfolioItem" where "albumId"='${albumId}' and "origKey" is not null`)) === 3, "3 foto terupload ke album, file asli tersimpan");

  // Jadikan foto ke-2 sebagai cover
  const second = admin.locator("[data-testid=album-items] figure").nth(1);
  await second.hover();
  await second.getByRole("button", { name: "Jadikan cover" }).click();
  await admin.waitForTimeout(800);
  const item2 = sql(`select id from "PortfolioItem" where "albumId"='${albumId}' order by sort, "createdAt" offset 1 limit 1`);
  ok(sql(`select "coverId" from "PortfolioAlbum" where id='${albumId}'`) === item2, "cover album diganti");

  // Publik: landing + /portfolio menampilkan kartu album
  const pub = await browser.newPage();
  pub.on("pageerror", (e) => errors.push(e.message));
  await pub.goto(`${BASE}/`);
  ok(await pub.locator(`[data-testid=album-cards] a[href="/portfolio/album/${slug}"]`).isVisible(), "kartu album tampil di landing");
  ok((await pub.locator(`[data-testid=album-cards] a[href="/portfolio/album/${slug}"] img`).getAttribute("src")).includes(item2), "kartu memakai foto cover");
  await pub.goto(`${BASE}/en/portfolio`);
  ok(await pub.locator(`[data-testid=album-cards] a[href="/en/portfolio/album/${slug}"]`).isVisible(), "kartu album di /en/portfolio (link per bahasa)");
  const gridSrcs = await pub.locator("[data-testid=portfolio-grid] img").evaluateAll((els) => els.map((e) => e.getAttribute("src")));
  ok(!gridSrcs.some((s) => s && s.includes(item2)), "foto album tidak ikut grid portfolio campuran");

  // Halaman album
  await pub.goto(`${BASE}/portfolio/album/${slug}`);
  ok(await pub.getByRole("heading", { level: 1, name: title }).isVisible(), "halaman album: judul");
  ok((await pub.locator("[data-testid=album-grid] img").count()) === 3, "halaman album: 3 foto");
  ok((await pub.locator("[data-testid=album-dl-one]").count()) === 0, "tombol download per foto belum muncul sebelum password");
  const blocked = await pub.request.get(`${BASE}/api/album/${slug}/zip`);
  ok(blocked.status() === 401, "ZIP ditolak tanpa password (401)");
  const blocked1 = await pub.request.get(`${BASE}/api/portfolio/m/${item2}/full`);
  ok(blocked1.status() === 401, "file asli ditolak tanpa password (401)");

  // Lightbox
  await pub.locator("[data-testid=album-grid] button").first().click();
  ok(await pub.getByRole("dialog").isVisible(), "lightbox terbuka");
  await pub.keyboard.press("Escape");

  // Password salah lalu benar
  await pub.locator("[data-testid=album-lock] input[name=password]").fill("salah");
  await pub.locator("[data-testid=album-lock] button[type=submit]").click();
  await pub.locator("[data-testid=album-lock] [role=alert]").waitFor({ timeout: 10000 });
  ok((await pub.locator("[data-testid=album-lock] [role=alert]").textContent()).includes("Password salah"), "password salah ditolak");
  await pub.locator("[data-testid=album-lock] input[name=password]").fill("rahasia123");
  await pub.locator("[data-testid=album-lock] button[type=submit]").click();
  await pub.locator("[data-testid=album-unlocked]").waitFor({ timeout: 10000 });
  ok(true, "password benar → download terbuka");
  ok((await pub.locator("[data-testid=album-dl-one]").count()) === 3, "tombol download per foto muncul");
  const zip = await pub.request.get(`${BASE}/api/album/${slug}/zip`);
  const body = await zip.body();
  ok(zip.status() === 200 && body.slice(0, 2).toString() === "PK" && body.length > 10000, `ZIP berisi foto asli (${Math.round(body.length / 1024)} KB)`);
  const one = await pub.request.get(`${BASE}/api/portfolio/m/${item2}/full`);
  ok(one.status() === 200 && /attachment/.test(one.headers()["content-disposition"] || ""), "download satu foto asli");

  // Ganti password → akses lama gugur
  await admin.reload();
  const edit = admin.locator("[data-testid=album-form]");
  await edit.locator("input[name=downloadPassword]").fill("baru4567");
  await edit.locator("button[type=submit]").click();
  await admin.getByText("Album & password download tersimpan").waitFor({ timeout: 10000 });
  const after = await pub.request.get(`${BASE}/api/album/${slug}/zip`);
  ok(after.status() === 401, "ganti password → akses download lama gugur");

  if (process.env.KEEP) {
    await browser.close();
    return console.log("KEEP: album dibiarkan", slug);
  }
  // Hapus album → file & data hilang
  const keys = sql(`select "origKey" from "PortfolioItem" where "albumId"='${albumId}' limit 1`);
  admin.on("dialog", (d) => d.accept());
  await admin.getByRole("button", { name: /Hapus album/ }).click();
  await admin.waitForURL(/\/admin\/portfolio$/);
  ok(sql(`select count(*) from "PortfolioAlbum" where id='${albumId}'`) === "0" && sql(`select count(*) from "PortfolioItem" where "albumId"='${albumId}'`) === "0", "hapus album: data terhapus");
  const gone = await pub.request.get(`${BASE}/portfolio/album/${slug}`);
  ok(gone.status() === 404, `halaman album 404 setelah dihapus (${keys.split("/")[0]})`);

  ok(errors.length === 0, "tidak ada error JS " + errors.join(" | "));
  await browser.close();
  console.log("\nSEMUA UJI ALBUM LOLOS");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
